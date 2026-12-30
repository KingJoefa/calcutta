import type { Prisma } from "../generated/prisma";
import { prisma } from "@/lib/prisma";
import { computeAntiSnipeExtension } from "@/lib/antiSnipe";
import { HOST_REQUIRED } from "@/lib/hostAccess";
import { validateHostToken, validatePlayerToken } from "@/lib/playerToken";
import { shuffleDeterministic } from "@/lib/rng";

/**
 * The rules for running an auction: set the order, open, bid, pause/resume, sell, undo.
 *
 * Every action locks its event's row first and only then reads the state it decides on, so
 * actions within one auction happen strictly one after another. Do not change a lot, bid or sale
 * during a live auction outside this module, and do not decide anything from data read before the lock.
 * Access is checked before the lock: tokens depend only on ids that never change.
 */

type Tx = Prisma.TransactionClient;

/** Largest value a Postgres INTEGER column can hold. */
const MAX_CENTS = 2_147_483_647;

/** A request the auction rules turn down. The message is safe to show to users. */
export class AuctionError extends Error {
	constructor(
		message: string,
		readonly status: 400 | 403 | 404 = 400,
	) {
		super(message);
		this.name = "AuctionError";
	}
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const secondsFrom = (ms: number, seconds: number) => new Date(ms + seconds * 1000);

function requirePlayerId(value: unknown): string {
	const id = typeof value === "string" ? value.trim() : "";
	if (!id) throw new AuctionError("Player is required");
	return id;
}

function requireCents(value: unknown): number {
	if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > MAX_CENTS) {
		throw new AuctionError("Bid amount must be a whole number of cents");
	}
	return value;
}

/** NO KEY UPDATE still lets unrelated inserts that reference the event go ahead. */
async function lockEvent(tx: Tx, eventId: string): Promise<boolean> {
	const rows = await tx.$queryRaw<Array<{ id: string }>>`
		SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR NO KEY UPDATE`;
	return rows.length > 0;
}

function requireHost(eventId: string, hostToken: string | null) {
	if (!validateHostToken({ eventId, token: hostToken })) throw new AuctionError(HOST_REQUIRED, 403);
}

/** Checks access, locks the lot's event, then reads the lot, so `fn` always sees its latest state. */
function withLockedLot<T>(
	lotId: string,
	authorize: (eventId: string) => void,
	fn: (tx: Tx, lot: Awaited<ReturnType<typeof readLot>>) => Promise<T>,
): Promise<T> {
	return prisma.$transaction(async (tx) => {
		const found = await tx.lot.findUnique({ where: { id: lotId } });
		if (!found) throw new AuctionError("Team not found", 404);
		authorize(found.eventId);
		await lockEvent(tx, found.eventId);
		return fn(tx, await readLot(tx, lotId));
	});
}

async function readLot(tx: Tx, lotId: string) {
	const lot = await tx.lot.findUnique({
		where: { id: lotId },
		include: { event: { include: { ruleSet: true } }, team: true },
	});
	if (!lot) throw new AuctionError("Team not found", 404);
	const { ruleSet } = lot.event;
	if (!ruleSet) throw new AuctionError("Event ruleSet not found. Please configure auction settings.");
	return { ...lot, ruleSet };
}

async function requirePlayerInEvent(tx: Tx, playerId: string, eventId: string) {
	const player = await tx.player.findUnique({ where: { id: playerId } });
	if (!player || player.eventId !== eventId) throw new AuctionError("Invalid player");
}

export function openLot(
	lotId: string,
	hostToken: string | null,
	input: { playerId: unknown; openingBidCents: unknown },
) {
	const hostOnly = (eventId: string) => requireHost(eventId, hostToken);
	const playerId = requirePlayerId(input.playerId);
	const amountCents = requireCents(input.openingBidCents);

	return withLockedLot(lotId, hostOnly, async (tx, lot) => {
		if (lot.status !== "pending") {
			throw new AuctionError(
				`Team is already ${lot.status === "open" ? "open for bidding" : "sold"}. Please refresh the page to see the current status.`,
			);
		}
		const otherOpen = await tx.lot.findFirst({ where: { eventId: lot.eventId, status: "open" } });
		if (otherOpen) throw new AuctionError("Another team is still open. Sell it before opening the next one.");
		if (amountCents < lot.ruleSet.minIncrementCents) {
			throw new AuctionError(`Opening bid must be at least ${dollars(lot.ruleSet.minIncrementCents)}`);
		}
		await requirePlayerInEvent(tx, playerId, lot.eventId);

		const nowMs = Date.now();
		const closesAt = secondsFrom(nowMs, lot.ruleSet.auctionTimerSeconds);
		const bid = await tx.bid.create({ data: { eventId: lot.eventId, lotId, playerId, amountCents } });
		await tx.lot.update({
			where: { id: lotId },
			data: {
				status: "open",
				openedAt: new Date(nowMs),
				closesAt,
				currentBidCents: amountCents,
				highBidderId: playerId,
				acceptedBidderId: null,
				pausedAt: null,
				pauseDurationSeconds: 0,
			},
		});
		return { eventId: lot.eventId, lotId, bidId: bid.id, playerId, amountCents, closesAt };
	});
}

/** A player bids with their own invite token; without one, only the host may enter the bid. */
export function placeBid(
	lotId: string,
	hostToken: string | null,
	input: { playerId: unknown; amountCents: unknown; token?: unknown },
) {
	const playerId = requirePlayerId(input.playerId);
	const amountCents = requireCents(input.amountCents);
	const token = typeof input.token === "string" ? input.token.trim() : "";
	const asHost = !token;
	const authorize = (eventId: string) => {
		if (token) {
			if (!validatePlayerToken({ eventId, playerId, token })) throw new AuctionError("Invalid player token", 403);
		} else if (!validateHostToken({ eventId, token: hostToken })) {
			throw new AuctionError("Use your personal invite link to bid", 403);
		}
	};

	return withLockedLot(lotId, authorize, async (tx, lot) => {
		if (lot.status !== "open") throw new AuctionError("Lot not open");
		if (lot.pausedAt) throw new AuctionError("Bidding is paused");

		const nowMs = Date.now();
		const closesAtMs = lot.closesAt?.getTime() ?? nowMs;
		if (closesAtMs <= nowMs && !asHost) {
			throw new AuctionError("Bidding is closed. Only the host can place bids when the timer reaches 0.");
		}
		const { minIncrementCents, antiSnipeExtensionSeconds } = lot.ruleSet;
		const minimum = lot.currentBidCents + minIncrementCents;
		if (amountCents < minimum) {
			throw new AuctionError(
				`Bid must be at least ${dollars(minimum)} (current bid: ${dollars(lot.currentBidCents)}, minimum increment: ${dollars(minIncrementCents)})`,
			);
		}
		await requirePlayerInEvent(tx, playerId, lot.eventId);

		const { newClosesAtMs } = computeAntiSnipeExtension({
			nowMs,
			closesAtMs: Math.max(closesAtMs, nowMs), // a late host bid extends from now, not from the past
			antiSnipeWindowSeconds: antiSnipeExtensionSeconds,
			extendBySeconds: antiSnipeExtensionSeconds,
		});
		const closesAt = new Date(newClosesAtMs);
		const bid = await tx.bid.create({ data: { eventId: lot.eventId, lotId, playerId, amountCents } });
		await tx.lot.update({
			where: { id: lotId },
			data: { currentBidCents: amountCents, highBidderId: playerId, closesAt },
		});
		return { eventId: lot.eventId, lotId, bidId: bid.id, playerId, amountCents, closesAt };
	});
}

export function togglePause(lotId: string, hostToken: string | null) {
	return withLockedLot(lotId, (eventId) => requireHost(eventId, hostToken), async (tx, lot) => {
		if (lot.status !== "open") throw new AuctionError("Lot must be open to pause/resume");
		if (!lot.closesAt) throw new AuctionError("Lot has no closing time");

		const nowMs = Date.now();
		let { closesAt, pauseDurationSeconds } = lot;
		const action = lot.pausedAt ? ("resumed" as const) : ("paused" as const);
		if (lot.pausedAt) {
			// Shift the close by the whole pause, so the time left is what it was when paused.
			const pausedMs = nowMs - lot.pausedAt.getTime();
			closesAt = new Date(lot.closesAt.getTime() + pausedMs);
			pauseDurationSeconds += Math.floor(pausedMs / 1000);
		} else if (lot.closesAt.getTime() <= nowMs) {
			closesAt = secondsFrom(nowMs, lot.ruleSet.antiSnipeExtensionSeconds);
		}
		const pausedAt = lot.pausedAt ? null : new Date(nowMs);
		await tx.lot.update({ where: { id: lotId }, data: { pausedAt, closesAt, pauseDurationSeconds } });
		return { eventId: lot.eventId, lotId, action, pausedAt, closesAt, pauseDurationSeconds };
	});
}

export function sellLot(lotId: string, hostToken: string | null) {
	return withLockedLot(lotId, (eventId) => requireHost(eventId, hostToken), async (tx, lot) => {
		if (lot.status !== "open") throw new AuctionError("Lot not open");
		if (!lot.highBidderId) throw new AuctionError("No bid to accept");

		const { eventId, highBidderId: playerId, currentBidCents: amountCents } = lot;
		const sale = await tx.sale.create({ data: { eventId, lotId, playerId, amountCents } });
		await tx.lot.update({ where: { id: lotId }, data: { status: "sold", acceptedBidderId: playerId } });
		await tx.ledgerEntry.create({
			data: { eventId, playerId, type: "sale", amountCents, note: `Sale for lot ${lotId}`, refId: sale.id },
		});
		const player = await tx.player.findUnique({ where: { id: playerId } });
		const nextLot = await tx.lot.findFirst({
			where: { eventId, status: "pending" },
			orderBy: { orderIndex: "asc" },
		});
		return {
			eventId,
			lotId,
			saleId: sale.id,
			playerId,
			amountCents,
			teamName: lot.team.name,
			playerName: player?.name ?? "Unknown",
			nextLotId: nextLot?.id ?? null,
		};
	});
}

/**
 * Reverses the most recent step. While a lot is open that is its latest bid (undoing the opening
 * bid returns the lot to pending); otherwise it is the latest sale, which reopens that lot.
 */
export async function undoLast(eventId: string, hostToken: string | null) {
	requireHost(eventId, hostToken);
	return prisma.$transaction(async (tx) => {
		if (!(await lockEvent(tx, eventId))) throw new AuctionError("Event not found", 404);
		const openLot = await tx.lot.findFirst({ where: { eventId, status: "open" } });
		return openLot ? undoBid(tx, openLot.id) : undoSale(tx, eventId);
	});
}

async function undoBid(tx: Tx, lotId: string) {
	// Bids on a lot only ever go up, so the highest is the latest even if timestamps tie.
	const latest = await tx.bid.findFirst({ where: { lotId }, orderBy: { amountCents: "desc" } });
	if (!latest) throw new AuctionError("Nothing to undo");
	await tx.bid.delete({ where: { id: latest.id } });
	const previous = await tx.bid.findFirst({ where: { lotId }, orderBy: { amountCents: "desc" } });

	await tx.lot.update({
		where: { id: lotId },
		data: previous
			? { currentBidCents: previous.amountCents, highBidderId: previous.playerId, acceptedBidderId: null }
			: {
					status: "pending",
					currentBidCents: 0,
					highBidderId: null,
					acceptedBidderId: null,
					openedAt: null,
					closesAt: null,
					pausedAt: null,
					pauseDurationSeconds: 0,
				},
	});
	return { type: "bid" as const, bidId: latest.id, lotId };
}

async function undoSale(tx: Tx, eventId: string) {
	const sale = await tx.sale.findFirst({ where: { eventId }, orderBy: { finalizedAt: "desc" } });
	if (!sale) throw new AuctionError("Nothing to undo");
	const { ruleSet } = await readLot(tx, sale.lotId);

	await tx.ledgerEntry.create({
		data: {
			eventId,
			playerId: sale.playerId,
			type: "reversal",
			amountCents: -sale.amountCents,
			note: `Undo sale ${sale.id}`,
			refId: sale.id,
		},
	});
	await tx.sale.delete({ where: { id: sale.id } });
	await tx.lot.update({
		where: { id: sale.lotId },
		data: {
			status: "open",
			currentBidCents: sale.amountCents,
			highBidderId: sale.playerId,
			acceptedBidderId: null,
			closesAt: secondsFrom(Date.now(), ruleSet.antiSnipeExtensionSeconds),
			pausedAt: null,
		},
	});
	return { type: "sale" as const, saleId: sale.id, lotId: sale.lotId };
}

/** Reshuffles the auction order. Refused once any team has been opened, since it replaces every lot. */
export async function randomizeOrder(eventId: string, hostToken: string | null) {
	requireHost(eventId, hostToken);
	return prisma.$transaction(async (tx) => {
		const { rngSeed } = await requireLockedEvent(tx, eventId);
		const started = await tx.lot.findFirst({ where: { eventId, status: { not: "pending" } } });
		if (started) throw new AuctionError("The auction has started, so the order can no longer change.");

		const teams = await tx.team.findMany({ where: { eventId } });
		if (!teams.length) throw new AuctionError("No teams to randomize");
		await tx.lot.deleteMany({ where: { eventId } });
		await appendLots(tx, eventId, teams, rngSeed, 0);
		return { count: teams.length };
	});
}

/**
 * Adds teams and gives every team without a lot a random place after the existing lots, which keep
 * their order. This is allowed mid-auction. Teams the event already has are skipped.
 */
export async function importTeams(eventId: string, hostToken: string | null, input: unknown) {
	requireHost(eventId, hostToken);
	const teams = requireTeams(input);

	return prisma.$transaction(async (tx) => {
		const { rngSeed } = await requireLockedEvent(tx, eventId);
		const known = new Set((await tx.team.findMany({ where: { eventId } })).map(teamKey));
		const added = teams.filter((team) => {
			const key = teamKey(team);
			return !known.has(key) && known.add(key);
		});
		await tx.team.createMany({ data: added.map((team) => ({ eventId, ...team })) });

		const lots = await tx.lot.findMany({ where: { eventId } });
		const scheduled = new Set(lots.map((lot) => lot.teamId));
		const waiting = (await tx.team.findMany({ where: { eventId } })).filter((team) => !scheduled.has(team.id));
		const firstIndex = Math.max(-1, ...lots.map((lot) => lot.orderIndex)) + 1;
		await appendLots(tx, eventId, waiting, rngSeed, firstIndex);
		return { randomized: lots.length === 0, added: added.length };
	});
}

async function requireLockedEvent(tx: Tx, eventId: string) {
	await lockEvent(tx, eventId);
	const event = await tx.event.findUnique({ where: { id: eventId } });
	if (!event) throw new AuctionError("Event not found", 404);
	return event;
}

async function appendLots(tx: Tx, eventId: string, teams: Array<{ id: string }>, seed: string, firstIndex: number) {
	const shuffled = shuffleDeterministic(teams, seed);
	await tx.lot.createMany({
		data: shuffled.map((team, i) => ({ eventId, teamId: team.id, orderIndex: firstIndex + i })),
	});
}

type TeamInput = { name: string; seed: number | null; region: string | null; bracket: string | null };

const teamKey = ({ name, seed, region, bracket }: TeamInput) =>
	JSON.stringify([name, seed, region, bracket]).toLowerCase();

function requireTeams(input: unknown): TeamInput[] {
	if (!Array.isArray(input) || input.length === 0) throw new AuctionError("No teams");
	const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
	return input.map((team) => {
		const name = text(team?.name);
		if (!name) throw new AuctionError("Every team needs a name");
		const seed = team.seed ?? null;
		if (seed !== null && !Number.isInteger(seed)) throw new AuctionError(`Seed for ${name} must be a whole number`);
		return { name, seed, region: text(team.region) || null, bracket: text(team.bracket) || null };
	});
}
