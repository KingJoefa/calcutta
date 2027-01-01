import { describe, expect, it } from "vitest";
import { secondsLeft } from "../src/client/useLotClock";
import { priceJustMoved, quickBids } from "../src/lib/quickBids";

const at = (seconds: number) => new Date(seconds * 1000).toISOString();
const lot = { id: "a", status: "open", closesAt: at(100), pausedAt: null };

describe("secondsLeft", () => {
	it("counts down and stops at zero", () => {
		expect([82_500, 100_000, 130_000].map((now) => secondsLeft(lot, now))).toEqual([17, 0, 0]);
	});

	it("freezes while paused", () => {
		expect(secondsLeft({ ...lot, pausedAt: at(60) }, 95_000)).toBe(40);
	});

	it("has no time without an open team", () => {
		expect([null, { ...lot, status: "pending" }, { ...lot, closesAt: null }].map((l) => secondsLeft(l, 0))).toEqual([null, null, null]);
	});
});

describe("priceJustMoved", () => {
	it("refuses a tap only right after the price moves", () => {
		expect([1_100, 1_449, 1_450].map((tap) => priceJustMoved(1_000, tap))).toEqual([true, true, false]);
		expect(priceJustMoved(-Infinity, 5)).toBe(false);
	});
});

describe("quickBids", () => {
	it("starts at the lowest allowed bid", () => {
		expect(quickBids(24_000, 500)).toEqual([24_500, 25_000, 26_500]);
	});
});
