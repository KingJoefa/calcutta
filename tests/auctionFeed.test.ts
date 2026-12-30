import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { monitoredFetch } = vi.hoisted(() => ({ monitoredFetch: vi.fn() }));
vi.mock("../src/lib/monitoring", () => ({ monitoredFetch }));

import { connectAuction, POLL_INTERVAL_MS, type AuctionMessage, type FeedState } from "../src/client/auctionFeed";

const lot = (over = {}) => ({
	id: "l1", status: "open", currentBidCents: 1000, highBidderId: "ann", acceptedBidderId: null,
	closesAt: "2026-01-10T20:00:45.000Z", pausedAt: null, pauseDurationSeconds: 0, ...over,
});
const bid = (id: string, amountCents = 1000) => ({ id, lotId: "l1", playerId: "ann", playerName: "Ann", amountCents, createdAt: "", teamName: "T" });
const state = (version: number, current: ReturnType<typeof lot>, bids: string[], soldLots: string[] = []) =>
	({
		version, currentLot: current, lots: [current], recentBids: bids.map((id) => bid(id)),
		soldLots: soldLots.map((lotId) => ({ lotId })),
	}) as unknown as FeedState;
const respond = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const unchanged = { ok: true, status: 204, json: async () => { throw new Error("no body"); } };

let messages: AuctionMessage[];
let statuses: string[];
const connect = (initialState: FeedState) =>
	connectAuction({ eventId: "e1", initialState, onMessage: (m) => messages.push(m), onStatusChange: (s) => statuses.push(s) });
async function typesEmitted(before: FeedState, after: FeedState) {
	monitoredFetch.mockResolvedValue(respond(after));
	const close = connect(before);
	await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3);
	close();
	return messages.map((m) => m.type);
}

beforeEach(() => {
	vi.useFakeTimers();
	monitoredFetch.mockReset();
	messages = [];
	statuses = [];
});
afterEach(() => vi.useRealTimers());

describe("auction feed changes", () => {
	it("reports what changed between the page load and the first poll", async () => {
		expect(await typesEmitted(state(1, lot(), ["b1"]), state(2, lot(), ["b2", "b1"]))).toEqual(["bid_placed"]);
	});

	it("reports new bids oldest first", async () => {
		await typesEmitted(state(1, lot(), ["b1"]), state(3, lot(), ["b3", "b2", "b1"]));
		expect(messages.map((m) => m.type)).toEqual(["bid_placed", "bid_placed"]);
	});

	it("reports a lot opening, then its opening bid", async () => {
		const pending = lot({ status: "pending", currentBidCents: 0, highBidderId: null, closesAt: null });
		expect(await typesEmitted(state(1, pending, []), state(2, lot(), ["b1"]))).toEqual(["lot_opened", "bid_placed"]);
	});

	it("reports pause and resume", async () => {
		const paused = lot({ pausedAt: "2026-01-10T20:00:10.000Z" });
		expect(await typesEmitted(state(1, lot(), ["b1"]), state(2, paused, ["b1"]))).toEqual(["timer_paused"]);
		messages = [];
		expect(await typesEmitted(state(2, paused, ["b1"]), state(3, lot(), ["b1"]))).toEqual(["timer_resumed"]);
	});

	it("reports a sale, and does not mistake it for an undo", async () => {
		const next = lot({ id: "l2", status: "pending" });
		const after = { ...state(2, next, [], ["l1"]), lots: [lot({ status: "sold" }), next] } as unknown as FeedState;
		expect(await typesEmitted(state(1, lot(), ["b1"]), after)).toEqual(["lot_sold"]);
	});

	it("reports an undone bid, an undone opening and an undone sale", async () => {
		expect(await typesEmitted(state(1, lot(), ["b2", "b1"]), state(2, lot(), ["b1"]))).toEqual(["undo_last"]);
		messages = [];
		const pending = lot({ status: "pending", currentBidCents: 0, highBidderId: null, closesAt: null });
		expect(await typesEmitted(state(1, lot(), ["b1"]), state(2, pending, []))).toEqual(["undo_last"]);
		messages = [];
		const next = lot({ id: "l2", status: "pending" });
		expect(await typesEmitted(state(1, next, [], ["l1"]), state(2, lot(), ["b1"]))).toContain("undo_last");
	});
});

describe("auction feed polling", () => {
	it("asks only for changes since the version it has", async () => {
		monitoredFetch.mockResolvedValueOnce(respond(state(5, lot(), ["b1"]))).mockResolvedValue(unchanged);
		const close = connect(state(4, lot(), ["b1"]));
		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 1.5);
		close();
		expect(monitoredFetch.mock.calls.map((c) => c[0])).toEqual(["/api/events/e1/state?v=4", "/api/events/e1/state?v=5"]);
		expect(messages).toEqual([]);
	});

	it("ignores an older state that arrives late", async () => {
		expect(await typesEmitted(state(5, lot(), ["b2", "b1"]), state(4, lot(), ["b1"]))).toEqual([]);
	});

	it("never has two requests in flight", async () => {
		monitoredFetch.mockReturnValue(new Promise(() => {}));
		const close = connect(state(1, lot(), []));
		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 10);
		close();
		expect(monitoredFetch).toHaveBeenCalledTimes(1);
	});

	it("reports a lost connection and recovers", async () => {
		monitoredFetch.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(unchanged);
		const close = connect(state(1, lot(), []));
		await vi.advanceTimersByTimeAsync(10_000);
		expect(statuses).toEqual(["connecting", "reconnecting", "connected"]);
		close();
	});

	it("stops polling once closed, even mid-request", async () => {
		monitoredFetch.mockResolvedValue(respond(state(2, lot(), ["b1"])));
		connect(state(1, lot(), []))();
		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 5);
		expect(monitoredFetch).toHaveBeenCalledTimes(1);
		expect(messages).toEqual([]);
	});
});
