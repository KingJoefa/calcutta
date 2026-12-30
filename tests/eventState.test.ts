import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { prisma } = vi.hoisted(() => ({
	prisma: {
		event: { findUnique: vi.fn() }, player: { findMany: vi.fn() }, lot: { findMany: vi.fn() },
		bid: { findMany: vi.fn() }, sale: { findMany: vi.fn() },
	},
}));
vi.mock("@/lib/prisma", () => ({ prisma }));

import { GET } from "../src/app/api/events/[eventId]/state/route";

const at = (s: number) => new Date(1_700_000_000_000 + s * 1000);
const lot = (n: number, over = {}) => ({
	id: `l${n}`, eventId: "e", orderIndex: n, status: "pending", currentBidCents: 0, highBidderId: null, acceptedBidderId: null,
	openedAt: null, closesAt: null, pausedAt: null, pauseDurationSeconds: 0, team: { id: `t${n}`, name: `Team ${n}`, seed: n, region: null, bracket: null }, sale: null, ...over,
});
const sold = (n: number, playerId: string, amountCents: number, s: number) =>
	lot(n, { status: "sold", currentBidCents: amountCents, highBidderId: playerId, acceptedBidderId: playerId, sale: { id: `s${n}`, lotId: `l${n}`, playerId, amountCents, finalizedAt: at(s) } });
const bid = (id: string, lotId: string, playerId: string, amountCents: number, s: number) => ({ id, eventId: "e", lotId, playerId, amountCents, createdAt: at(s) });
let eventNumber = 0;
/** A new event id each time, so no answer comes from an earlier test's shared load. */
const get = async (query = "") => {
	const res = await GET(new NextRequest(`http://localhost/api${query}`), { params: Promise.resolve({ eventId: `e${eventNumber++}` }) });
	return { status: res.status, body: res.status === 204 ? null : await res.json() };
};

beforeEach(() => {
	vi.resetAllMocks();
	prisma.event.findUnique.mockResolvedValue({ id: "e", name: "Night", status: "draft", version: 7, ruleSet: { minIncrementCents: 100 } });
	prisma.player.findMany.mockResolvedValue([{ id: "ann", name: "Ann", handle: null }, { id: "ben", name: "Ben", handle: "@ben" }]);
	prisma.lot.findMany.mockResolvedValue([
		sold(0, "ann", 500, 10), sold(1, "ben", 700, 20), lot(2, { status: "open", currentBidCents: 300, highBidderId: "ben", openedAt: at(30), closesAt: at(60) }), lot(3),
	]);
	prisma.bid.findMany.mockResolvedValue([bid("b3", "l2", "ben", 300, 32), bid("b2", "l2", "ann", 200, 31), bid("b1", "l1", "ben", 700, 19)]);
});

describe("event state", () => {
	it("lists sold teams newest first, with their owner and price", async () => {
		expect((await get()).body.soldLots).toEqual([
			{ lotId: "l1", teamName: "Team 1", playerId: "ben", playerName: "Ben", amountCents: 700, soldAt: at(20).toISOString() },
			{ lotId: "l0", teamName: "Team 0", playerId: "ann", playerName: "Ann", amountCents: 500, soldAt: at(10).toISOString() },
		]);
	});

	it("shows only the open team's bids, newest first, with names", async () => {
		const { body } = await get();
		expect(body.currentLot).toMatchObject({ id: "l2", status: "open", currentBidCents: 300 });
		expect(body.recentBids).toEqual([
			{ id: "b3", lotId: "l2", playerId: "ben", playerName: "Ben", amountCents: 300, createdAt: at(32).toISOString(), teamName: "Team 2" },
			{ id: "b2", lotId: "l2", playerId: "ann", playerName: "Ann", amountCents: 200, createdAt: at(31).toISOString(), teamName: "Team 2" },
		]);
	});

	it("shows the next pending team and no bids between sales", async () => {
		prisma.lot.findMany.mockResolvedValue([sold(0, "ann", 500, 10), lot(1)]);
		const { body } = await get();
		expect(body.currentLot).toMatchObject({ id: "l1", status: "pending" });
		expect(body.recentBids).toEqual([]);
	});

	const queries = () =>
		[prisma.event.findUnique, prisma.player.findMany, prisma.lot.findMany, prisma.bid.findMany, prisma.sale.findMany]
			.map((call) => call.mock.calls.length);

	it("answers a poll with one small query when nothing changed", async () => {
		expect(await get("?v=7")).toEqual({ status: 204, body: null });
		expect(queries()).toEqual([1, 0, 0, 0, 0]);
	});

	it.each(["", "?v=6", "?v=8", "?v=", "?v=junk"])("sends the whole state for %j, reading each table once more", async (query) => {
		expect((await get(query)).body.version).toBe(7);
		expect(queries()).toEqual([2, 1, 1, 1, 0]);
	});

	it("labels the state with the version from before it was read, so a change in between is fetched next time", async () => {
		prisma.event.findUnique.mockResolvedValueOnce({ version: 7 });
		prisma.event.findUnique.mockResolvedValue({ id: "e", name: "Night", status: "draft", version: 8, ruleSet: null });
		expect((await get()).body.version).toBe(7);
	});

	it("returns 404 for an unknown event", async () => {
		prisma.event.findUnique.mockResolvedValue(null);
		expect(await get()).toEqual({ status: 404, body: { error: "Event not found" } });
	});
});

describe("many viewers asking at once", () => {
	const ask = (id: string) => GET(new NextRequest("http://localhost/api?v=1"), { params: Promise.resolve({ eventId: id }) });

	it("loads a version once and shares it", async () => {
		const answers = await Promise.all(Array.from({ length: 30 }, () => ask("shared")));
		expect(answers.map((res) => res.status)).toEqual(Array(30).fill(200));
		expect(prisma.lot.findMany).toHaveBeenCalledTimes(1);
	});

	it("loads again after a change", async () => {
		await ask("changing");
		prisma.event.findUnique.mockResolvedValue({ id: "e", name: "Night", status: "draft", version: 8, ruleSet: null });
		expect((await (await ask("changing")).json()).version).toBe(8);
		expect(prisma.lot.findMany).toHaveBeenCalledTimes(2);
	});

	it("does not remember a failed load", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		prisma.lot.findMany.mockRejectedValueOnce(new Error("database down"));
		expect((await ask("flaky")).status).toBe(500);
		expect((await ask("flaky")).status).toBe(200);
		log.mockRestore();
	});
});
