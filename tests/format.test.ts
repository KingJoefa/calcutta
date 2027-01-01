import { describe, expect, it } from "vitest";
import { clockTime, money, parseDollars, plural, teamDetail } from "../src/lib/format";

describe("format", () => {
	it("shows cents only when there are some", () => {
		expect([24000, 24050, 191000, 0, -1250].map(money)).toEqual(["$240", "$240.50", "$1,910", "$0", "-$12.50"]);
	});

	it("formats the clock", () => {
		expect([null, 0, 9, 75].map(clockTime)).toEqual(["-:--", "0:00", "0:09", "1:15"]);
	});

	it("describes a team from whatever is known", () => {
		expect(teamDetail({ region: "NFC", seed: 7 })).toBe("NFC 7 seed");
		expect(teamDetail({ region: "Seed", seed: 4 })).toBe("4 seed");
		expect(teamDetail({ region: "Group A", seed: 1 })).toBe("Group A");
		expect(teamDetail({ region: null, seed: null })).toBe("");
	});

	it("reads typed dollars", () => {
		expect(["245", "$1,250", " 12.5 ", ".50"].map(parseDollars)).toEqual([24500, 125000, 1250, 50]);
		expect(["", "abc", "12.345", "-5", "1e3", "."].map(parseDollars)).toEqual(Array(6).fill(null));
	});

	it("pluralizes", () => {
		expect([plural(1, "team"), plural(0, "team")]).toEqual(["1 team", "0 teams"]);
	});
});
