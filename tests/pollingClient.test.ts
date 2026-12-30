import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { monitoredFetch } = vi.hoisted(() => ({ monitoredFetch: vi.fn() }));
vi.mock("../src/lib/monitoring", () => ({ monitoredFetch }));

import { connectWs, type Message } from "../src/client/wsClient";

const lot = (over = {}) => ({
	id: "l1", status: "open", currentBidCents: 1000, highBidderId: "ann", acceptedBidderId: null,
	closesAt: "2026-01-10T20:00:45.000Z", pausedAt: null, pauseDurationSeconds: 0, ...over,
});
const bid = (id: string) => ({
	id, lotId: "l1", playerId: "ann", playerName: "Ann", amountCents: 1000, createdAt: "", teamName: "T",
});
const state = (current: ReturnType<typeof lot>, bids: string[], soldLots: string[] = []) => ({
	currentLot: current,
	lots: [current],
	recentBids: bids.map(bid),
	soldLots: soldLots.map((lotId) => ({ lotId })),
});

/** Message types emitted after the poll that moves the auction from `before` to `after`. */
async function typesEmitted(before: unknown, after: unknown): Promise<string[]> {
	const respond = (body: unknown) => ({ ok: true, json: async () => body });
	monitoredFetch.mockResolvedValueOnce(respond(before)).mockResolvedValue(respond(after));
	const messages: Message[] = [];
	const connection = connectWs("e1", (m) => messages.push(m));
	await vi.advanceTimersByTimeAsync(2000);
	connection.close();
	return messages.map((m) => m.type);
}

describe("polling client undo detection", () => {
	beforeEach(() => {
		vi.stubEnv("NEXT_PUBLIC_WS_PORT", "");
		vi.useFakeTimers();
		monitoredFetch.mockReset();
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllEnvs();
	});

	it("reports an undo once when the newest bid disappears", async () => {
		expect(await typesEmitted(state(lot(), ["b2", "b1"]), state(lot(), ["b1"]))).toEqual(["undo_last"]);
	});

	it("reports an undo when an open lot returns to pending", async () => {
		const pending = lot({ status: "pending", currentBidCents: 0, highBidderId: null, closesAt: null });
		expect(await typesEmitted(state(lot(), ["b1"]), state(pending, []))).toEqual(["undo_last"]);
	});

	it("reports an undo when a sale disappears", async () => {
		const next = lot({ id: "l2", status: "pending" });
		expect(await typesEmitted(state(next, [], ["l1"]), state(lot(), ["b1"]))).toContain("undo_last");
	});

	it("does not mistake a sale for an undo", async () => {
		const next = lot({ id: "l2", status: "pending" });
		const after = { ...state(next, [], ["l1"]), lots: [lot({ status: "sold" }), next] };
		expect(await typesEmitted(state(lot(), ["b1"]), after)).toEqual(["lot_sold"]);
	});
});
