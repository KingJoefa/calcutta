/**
 * In-memory stand-in for the Prisma calls the auction endpoints make.
 *
 * Every call yields to the event loop, so unlocked read-then-write code interleaves the way it
 * does against Postgres. The event version UPDATE inside a transaction takes a per-row lock that
 * is held until that transaction ends. Not modelled: rollback of a failed transaction.
 */
type Row = Record<string, any>;
const TABLES = ["event", "ruleSet", "player", "team", "lot", "bid", "sale", "ledgerEntry", "teamResult"] as const;
type Table = (typeof TABLES)[number];

const yieldToOthers = () => new Promise<void>((resolve) => setImmediate(resolve));

function matches(row: Row, where: Row = {}): boolean {
	return Object.entries(where).every(([key, cond]) => {
		if (cond === null || typeof cond !== "object") return row[key] === cond;
		if ("not" in cond) return row[key] !== cond.not;
		if ("gt" in cond) return row[key] > cond.gt;
		if ("in" in cond) return cond.in.includes(row[key]);
		throw new Error(`auctionDb: unsupported filter on ${key}`);
	});
}

export function createAuctionDb() {
	const data = {} as Record<Table, Row[]>;
	const locks = new Map<string, Promise<void>>();
	let seq = 0;

	const reset = () => {
		for (const t of TABLES) data[t] = [];
		locks.clear();
		seq = 0;
	};
	reset();

	const byId = (table: Table, id: string) => data[table].find((r) => r.id === id) ?? null;
	const related = (name: string, row: Row) =>
		name === "ruleSet"
			? (data.ruleSet.find((r) => r.eventId === row.id) ?? null)
			: byId(name as Table, row[`${name}Id`]);
	const load = (row: Row | null, include: Row = {}): Row | null => {
		if (!row) return null;
		const out = { ...row };
		for (const [name, opt] of Object.entries(include)) {
			out[name] = load(related(name, row), opt === true ? undefined : opt.include);
		}
		return out;
	};
	const query = (table: Table, { where, orderBy }: Row) => {
		const rows = data[table].filter((r) => matches(r, where));
		if (!orderBy) return rows;
		const [key, dir] = Object.entries(orderBy)[0];
		return rows.sort((a, b) => (Number(a[key]) - Number(b[key])) * (dir === "desc" ? -1 : 1));
	};
	const defaults = (table: Table): Row => {
		// Distinct, increasing timestamps: ordering matters to undo.
		const at = new Date(Date.now() + ++seq);
		if (table === "sale") return { finalizedAt: at };
		if (table !== "lot") return { createdAt: at };
		return {
			status: "pending", openedAt: null, closesAt: null, currentBidCents: 0, highBidderId: null,
			acceptedBidderId: null, pausedAt: null, pauseDurationSeconds: 0,
		};
	};
	const existing = (table: Table, where: Row) => {
		const row = query(table, { where })[0];
		if (!row) throw new Error(`auctionDb: no matching ${table}`);
		return row;
	};

	const insert = (table: Table, values: Row) => {
		const clash =
			(table === "sale" && data.sale.some((s) => s.lotId === values.lotId)) ||
			(table === "lot" &&
				data.lot.some(
					(l) =>
						l.teamId === values.teamId ||
						(l.eventId === values.eventId && l.orderIndex === values.orderIndex),
				));
		if (clash) throw new Error(`Unique constraint failed on ${table}`);
		const row = { ...defaults(table), id: `${table}-${++seq}`, ...values };
		data[table].push(row);
		return { ...row };
	};
	const removeAll = (table: Table, where: Row) => {
		const gone = query(table, { where });
		data[table] = data[table].filter((r) => !gone.includes(r));
		if (table === "lot") {
			for (const { id } of gone) for (const child of ["bid", "sale"] as const) removeAll(child, { lotId: id });
		}
		return { count: gone.length };
	};

	const model = (table: Table) => {
		const first = async (args: Row) => {
			await yieldToOthers();
			return load(query(table, args)[0] ?? null, args.include);
		};
		return {
			findUnique: first,
			findFirst: first,
			findMany: async (args: Row) => {
				await yieldToOthers();
				return query(table, args).map((row) => load(row, args.include)!);
			},
			create: async ({ data: values }: Row) => {
				await yieldToOthers();
				return insert(table, values);
			},
			createMany: async ({ data: rows }: Row) => {
				await yieldToOthers();
				return { count: rows.map((values: Row) => insert(table, values)).length };
			},
			deleteMany: async ({ where }: Row) => {
				await yieldToOthers();
				return removeAll(table, where);
			},
			update: async ({ where, data: values }: Row) => {
				await yieldToOthers();
				return { ...Object.assign(existing(table, where), values) };
			},
			delete: async ({ where }: Row) => {
				await yieldToOthers();
				const row = existing(table, where);
				data[table].splice(data[table].indexOf(row), 1);
				return { ...row };
			},
		};
	};
	const models = Object.fromEntries(TABLES.map((t) => [t, model(t)])) as Record<Table, ReturnType<typeof model>>;

	const $transaction = async (fn: (tx: any) => Promise<unknown>) => {
		const held = new Map<string, () => void>();
		const $queryRaw = async (sql: TemplateStringsArray, id: string) => {
			const table = /UPDATE "(\w+)" SET "version" = "version" \+ 1/.exec(sql.join("?"))?.[1];
			if (!table) throw new Error("auctionDb: only the version update is supported");
			const key = `${table}:${id}`;
			if (!held.has(key)) {
				const previous = locks.get(key);
				locks.set(key, new Promise<void>((release) => held.set(key, release)));
				await previous;
			}
			await yieldToOthers();
			const row = byId((table[0].toLowerCase() + table.slice(1)) as Table, id);
			if (row) row.version = (row.version ?? 0) + 1;
			return row ? [{ id: row.id }] : [];
		};
		try {
			return await fn({ ...models, $queryRaw });
		} finally {
			for (const release of held.values()) release();
		}
	};

	return { prisma: { ...models, $transaction }, data, reset };
}
