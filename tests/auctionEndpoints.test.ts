import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { db } = await vi.hoisted(async () => {
	const { createAuctionDb } = await import("./helpers/auctionDb");
	return { db: createAuctionDb() };
});
vi.mock("@/lib/prisma", () => ({ prisma: db.prisma }));

import { POST as openRoute } from "../src/app/api/lots/[lotId]/open/route";
import { POST as bidRoute } from "../src/app/api/lots/[lotId]/bid/route";
import { POST as pauseRoute } from "../src/app/api/lots/[lotId]/pause/route";
import { POST as acceptRoute } from "../src/app/api/lots/[lotId]/accept/route";
import { POST as sellRoute } from "../src/app/api/lots/[lotId]/sell/route";
import { POST as undoRoute } from "../src/app/api/events/[eventId]/undo/route";
import { generateHostToken, generatePlayerToken } from "../src/lib/playerToken";

const START = new Date("2026-01-10T20:00:00.000Z").getTime();
const TIMER = 45;
const EXTENSION = 17;

const request = (body?: unknown, headers: Record<string, string> = { "x-host-token": generateHostToken("e1") }) =>
	new NextRequest("http://localhost/api", {
		method: "POST",
		headers,
		body: body === undefined ? undefined : JSON.stringify(body),
	});
const read = async (res: Response) => ({ status: res.status, body: await res.json() });
const lotParams = (lotId: string) => ({ params: Promise.resolve({ lotId }) });

const open = async (lotId: string, playerId: string, openingBidCents: number) =>
	read(await openRoute(request({ playerId, openingBidCents }), lotParams(lotId)));
/** Bids through the player's own invite; see `hostBid` for bids the host enters. */
const bid = async (lotId: string, playerId: string, amountCents: unknown, extra = {}) => {
	const token = generatePlayerToken("e1", playerId.trim());
	return read(await bidRoute(request({ playerId, amountCents, token, ...extra }, {}), lotParams(lotId)));
};
const hostBid = async (lotId: string, playerId: string, amountCents: unknown) =>
	read(await bidRoute(request({ playerId, amountCents }), lotParams(lotId)));
const pause = async (lotId: string) => read(await pauseRoute(request(), lotParams(lotId)));
const accept = async (lotId: string) => read(await acceptRoute(request(), lotParams(lotId)));
const sell = async (lotId: string) => read(await sellRoute(request(), lotParams(lotId)));
const undo = async (eventId = "e1") =>
	read(await undoRoute(request(), { params: Promise.resolve({ eventId }) }));

const lot = (id: string) => db.data.lot.find((l) => l.id === id)!;
const secondsLeft = (id: string) => (lot(id).closesAt.getTime() - Date.now()) / 1000;
const advance = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);
const openLots = () => db.data.lot.filter((l) => l.status === "open").map((l) => l.id);

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ["Date"], now: START });
	vi.spyOn(console, "error").mockImplementation(() => {});
	db.reset();
	await db.prisma.event.create({ data: { id: "e1", name: "Night", status: "draft" } });
	await db.prisma.event.create({ data: { id: "e2", name: "Other", status: "draft" } });
	await db.prisma.ruleSet.create({
		data: {
			eventId: "e1", minIncrementCents: 500, auctionTimerSeconds: TIMER,
			antiSnipeExtensionSeconds: EXTENSION,
		},
	});
	for (const [id, eventId] of [["ann", "e1"], ["ben", "e1"], ["stranger", "e2"]]) {
		await db.prisma.player.create({ data: { id, eventId, name: id } });
	}
	for (const n of [1, 2, 3]) {
		await db.prisma.team.create({ data: { id: `t${n}`, eventId: "e1", name: `Team ${n}` } });
		await db.prisma.lot.create({ data: { id: `l${n}`, eventId: "e1", teamId: `t${n}`, orderIndex: n } });
	}
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("open", () => {
	it("opens a pending lot with the opening bid and a full clock", async () => {
		const res = await open("l1", "ann", 1000);
		expect(res).toMatchObject({ status: 200, body: { ok: true, lotId: "l1" } });
		expect(lot("l1")).toMatchObject({ status: "open", currentBidCents: 1000, highBidderId: "ann" });
		expect(secondsLeft("l1")).toBe(TIMER);
	});

	it("rejects opening a second lot while one is open", async () => {
		await open("l1", "ann", 1000);
		expect((await open("l2", "ann", 1000)).status).toBe(400);
		expect(openLots()).toEqual(["l1"]);
	});

	it("opens only one lot when two are opened at once", async () => {
		const results = await Promise.all([open("l1", "ann", 1000), open("l2", "ben", 1000)]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
		expect(openLots()).toHaveLength(1);
	});
});

describe("bid", () => {
	beforeEach(async () => void (await open("l1", "ann", 1000)));

	it("never lets a lower simultaneous bid replace a higher one", async () => {
		const [high, low] = await Promise.all([bid("l1", "ann", 10000), bid("l1", "ben", 1500)]);
		expect(high.status).toBe(200);
		expect(low.status).toBe(400);
		expect(lot("l1")).toMatchObject({ currentBidCents: 10000, highBidderId: "ann" });
	});

	it("accepts only one of two identical simultaneous bids", async () => {
		const results = await Promise.all([bid("l1", "ann", 1500), bid("l1", "ben", 1500)]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
	});

	it("rejects a bid below the minimum increment", async () => {
		const res = await bid("l1", "ben", 1499);
		expect(res.status).toBe(400);
		expect(res.body.error).toContain("Bid must be at least $15.00");
	});

	it("rejects a player's bid after the clock runs out", async () => {
		advance(TIMER + 60);
		expect((await bid("l1", "ben", 1500)).status).toBe(400);
		expect(lot("l1").currentBidCents).toBe(1000);
	});

	it("lets the host bid after the clock runs out and restarts the clock from now", async () => {
		advance(TIMER + 60);
		expect((await hostBid("l1", "ben", 1500)).status).toBe(200);
		expect(secondsLeft("l1")).toBe(EXTENSION);
	});

	it("does not let an invited player claim to be the host", async () => {
		advance(TIMER + 60);
		expect((await bid("l1", "ben", 1500, { asHost: true })).status).toBe(400);
	});

	it("rejects bids while the clock is paused", async () => {
		await pause("l1");
		const res = await bid("l1", "ben", 1500);
		expect(res.status).toBe(400);
		expect(res.body.error).toMatch(/paused/i);
	});

	it("extends the clock only for a bid inside the anti-snipe window", async () => {
		await bid("l1", "ben", 1500);
		expect(secondsLeft("l1")).toBe(TIMER);
		advance(TIMER - 5);
		await bid("l1", "ann", 2000);
		expect(secondsLeft("l1")).toBe(5 + EXTENSION);
	});

	it("rejects a player from another event", async () => {
		expect((await hostBid("l1", "stranger", 1500)).status).toBe(400);
	});

	it("rejects a bad invite token", async () => {
		expect((await bid("l1", "ben", 1500, { token: "0".repeat(24) })).status).toBe(403);
	});

	it.each([
		["blank player", "  ", 1500],
		["fractional cents", "ben", 1500.5],
		["amount too large to store", "ben", 3_000_000_000],
	])("rejects %s", async (_name, playerId, amount) => {
		expect((await bid("l1", playerId, amount)).status).toBe(400);
	});

	it("rejects a body that is not JSON", async () => {
		const bad = new NextRequest("http://localhost/api", { method: "POST", body: "nope" });
		expect((await bidRoute(bad, lotParams("l1"))).status).toBe(400);
	});
});

describe("pause", () => {
	beforeEach(async () => void (await open("l1", "ann", 1000)));

	it("keeps the remaining time through a pause longer than the clock", async () => {
		advance(17);
		expect((await pause("l1")).body.action).toBe("paused");
		advance(300);
		expect((await pause("l1")).body).toMatchObject({ action: "resumed", pauseDurationSeconds: 300 });
		expect(secondsLeft("l1")).toBe(TIMER - 17);
	});

	it("gives an expired clock the anti-snipe time once resumed", async () => {
		advance(TIMER + 60);
		await pause("l1");
		advance(300);
		await pause("l1");
		expect(secondsLeft("l1")).toBe(EXTENSION);
	});

	it("applies two simultaneous toggles one after the other", async () => {
		const results = await Promise.all([pause("l1"), pause("l1")]);
		expect(results.map((r) => r.body.action).sort()).toEqual(["paused", "resumed"]);
	});
});

describe.each([["accept", accept], ["sell", sell]])("%s", (_name, finalize) => {
	it("sells to the high bidder and records it once in the ledger", async () => {
		await open("l1", "ann", 1000);
		const res = await finalize("l1");
		expect(res).toMatchObject({ status: 200, body: { ok: true, lotId: "l1", nextLotId: "l2" } });
		expect(lot("l1")).toMatchObject({ status: "sold", acceptedBidderId: "ann" });
		expect(db.data.sale).toMatchObject([{ lotId: "l1", playerId: "ann", amountCents: 1000 }]);
		expect(db.data.ledgerEntry).toMatchObject([{ type: "sale", amountCents: 1000, refId: db.data.sale[0].id }]);
	});

	it("never confirms a bid that the sale ignores", async () => {
		await open("l1", "ann", 1000);
		const [placed] = await Promise.all([bid("l1", "ben", 5000), finalize("l1")]);
		const confirmed = placed.status === 200 ? 5000 : 1000;
		expect(db.data.sale[0].amountCents).toBe(confirmed);
	});

	it("rejects the second of two simultaneous sales cleanly", async () => {
		await open("l1", "ann", 1000);
		const results = await Promise.all([finalize("l1"), finalize("l1")]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
		expect(db.data.sale).toHaveLength(1);
	});
});

describe("undo", () => {
	it("removes the latest bid on the open lot, not the previous sale", async () => {
		await open("l1", "ann", 1000);
		await accept("l1");
		await open("l2", "ben", 1000);
		await bid("l2", "ann", 9900);
		expect((await undo()).body).toMatchObject({ ok: true, type: "bid" });
		expect(lot("l2")).toMatchObject({ status: "open", currentBidCents: 1000, highBidderId: "ben" });
		expect(lot("l1").status).toBe("sold");
	});

	it("returns the lot to pending when its opening bid is undone", async () => {
		await open("l1", "ann", 1000);
		await undo();
		expect(lot("l1")).toMatchObject({
			status: "pending", currentBidCents: 0, highBidderId: null, openedAt: null, closesAt: null,
		});
		expect(db.data.bid).toHaveLength(0);
	});

	it("reopens an undone sale with time to bid and reverses the ledger", async () => {
		await open("l1", "ann", 1000);
		await accept("l1");
		advance(600);
		expect((await undo()).body).toMatchObject({ ok: true, type: "sale" });
		expect(lot("l1")).toMatchObject({ status: "open", currentBidCents: 1000, highBidderId: "ann", acceptedBidderId: null });
		expect(secondsLeft("l1")).toBe(EXTENSION);
		expect(db.data.sale).toHaveLength(0);
		expect(db.data.ledgerEntry.reduce((sum, e) => sum + e.amountCents, 0)).toBe(0);
	});

	it("steps all the way back through two sales, with at most one lot open", async () => {
		for (const id of ["l1", "l2"]) {
			await open(id, "ann", 1000);
			await accept(id);
		}
		const types = [];
		for (let i = 0; i < 4; i++) {
			types.push((await undo()).body.type);
			expect(openLots().length).toBeLessThanOrEqual(1);
		}
		expect(types).toEqual(["sale", "bid", "sale", "bid"]);
		expect((await undo()).body.error).toBe("Nothing to undo");
	});

	it("undoes two different steps when pressed twice at once", async () => {
		await open("l1", "ann", 1000);
		await bid("l1", "ben", 1500);
		await bid("l1", "ann", 2000);
		const results = await Promise.all([undo(), undo()]);
		expect(results.map((r) => r.status)).toEqual([200, 200]);
		expect(lot("l1")).toMatchObject({ currentBidCents: 1000, highBidderId: "ann" });
	});
});

describe("event version", () => {
	it("goes up with every action, so polling screens see it", async () => {
		const version = () => db.data.event.find((e) => e.id === "e1")!.version ?? 0;
		const actions = [
			() => open("l1", "ann", 1000), () => bid("l1", "ben", 1500), () => pause("l1"), () => pause("l1"),
			() => accept("l1"), () => undo(),
		];
		for (const act of actions) {
			const before = version();
			expect((await act()).status).toBe(200);
			expect(version()).toBeGreaterThan(before);
		}
	});
});
