import { describe, expect, it } from "vitest";
import { TOURNAMENTS, customKnockoutRounds, readRounds, requireRounds, totalBasisPoints } from "../src/lib/tournaments";
import { getPresetTeams } from "../src/lib/teamPresets";

describe("tournament payouts", () => {
	it.each(Object.entries(TOURNAMENTS))("%s pays out exactly the whole pot", (_key, { rounds }) => {
		expect(totalBasisPoints(rounds)).toBe(10_000);
	});

	it("keeps the football playoff percentages used so far", () => {
		expect(TOURNAMENTS.football_playoffs.rounds.map((r) => [r.key, r.basisPoints])).toEqual([
			["wildcard", 400], ["divisional", 600], ["conference", 1200], ["superbowl", 2800],
		]);
	});

	it("has a format for every team preset that pays any teams", () => {
		for (const key of Object.keys(TOURNAMENTS)) expect(getPresetTeams(key).length).toBeGreaterThan(0);
	});

	it.each([2, 4, 5, 12, 16, 33, 64, 256])("a custom knockout of %i teams pays out the whole pot", (teams) => {
		const rounds = customKnockoutRounds(teams);
		expect(totalBasisPoints(rounds)).toBe(10_000);
		expect(rounds.reduce((sum, r) => sum + r.winners!, 0)).toBe(teams - 1); // every game eliminates one team
		expect(rounds.at(-1)).toMatchObject({ label: "Final", winners: 1 });
	});
});

describe("payout rounds from a request", () => {
	const rounds = customKnockoutRounds(4);

	it("accepts a list that adds up to 100%", () => {
		expect(requireRounds(rounds)).toEqual(rounds);
	});

	it.each([
		["under 100%", [{ ...rounds[0], basisPoints: 1 }, rounds[1]]],
		["over 100%", [{ ...rounds[0], basisPoints: 9000 }, rounds[1]]],
		["a negative share", [{ ...rounds[0], basisPoints: -100 }, rounds[1]]],
		["a repeated round", [rounds[1], rounds[1]]],
		["no rounds", []],
		["text", "junk"],
	])("rejects %s", (_name, input) => {
		expect(() => requireRounds(input)).toThrow();
	});

	it("reads the older name-to-fraction format in playing order", () => {
		const stored = { superbowl: 0.28, wildcard: 0.04, conference: 0.12, divisional: 0.06 };
		expect(readRounds(stored)).toEqual(TOURNAMENTS.football_playoffs.rounds);
		expect(readRounds({ a: 0.1 })).toEqual([{ key: "a", label: "a", winners: null, basisPoints: 1000 }]);
	});
});
