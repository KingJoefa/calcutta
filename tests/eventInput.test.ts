import { describe, expect, it } from "vitest";
import { parseEventInput } from "../src/lib/eventInput";
import { customKnockoutRounds, TOURNAMENTS } from "../src/lib/tournaments";

const rounds = customKnockoutRounds(4);
const ruleSet = {
	anteCents: 1000, minIncrementCents: 500, auctionTimerSeconds: 45, antiSnipeExtensionSeconds: 17,
	intermissionSeconds: 30, roundAllocations: rounds, payoutBasis: "total_pot", includeAnteInPot: true,
};
const valid = {
	name: "  Night  ", ruleSet, players: [{ name: " Ann ", handle: " @ann " }, { name: "Ben" }],
	teams: ["A", "B", "C", "D"].map((name) => ({ name })),
};
const withRules = (over: object) => ({ ...valid, ruleSet: { ...ruleSet, ...over } });

describe("event creation input", () => {
	it("trims names and keeps the rules", () => {
		const event = parseEventInput(valid);
		expect(event.name).toBe("Night");
		expect(event.players).toEqual([{ name: "Ann", handle: "@ann" }, { name: "Ben", handle: null }]);
		expect(event.ruleSet).toMatchObject({ ...ruleSet });
		expect(event.teams).toHaveLength(4);
	});

	it.each([
		["a negative buy-in", withRules({ anteCents: -1 })],
		["fractional cents", withRules({ anteCents: 10.5 })],
		["a zero increment", withRules({ minIncrementCents: 0 })],
		["a zero timer", withRules({ auctionTimerSeconds: 0 })],
		["a text timer", withRules({ auctionTimerSeconds: "soon" })],
		["a negative anti-snipe window", withRules({ antiSnipeExtensionSeconds: -5 })],
		["an unknown payout basis", withRules({ payoutBasis: "vibes" })],
		["junk payouts", withRules({ roundAllocations: "junk" })],
		["negative payouts", withRules({ roundAllocations: { a: -0.5 } })],
		["a blank event name", { ...valid, name: "   " }],
		["a blank player name", { ...valid, players: [{ name: "Ann" }, { name: " " }] }],
		["no players", { ...valid, players: [] }],
		["no rules", { ...valid, ruleSet: undefined }],
		["a blank team name", { ...valid, teams: [{ name: "" }] }],
		["something that is not an object", null],
	])("rejects %s", (_name, input) => {
		expect(() => parseEventInput(input)).toThrow(expect.objectContaining({ name: "AuctionError", status: 400 }));
	});

	it("keeps the break between teams within 3 to 180 seconds", () => {
		expect(parseEventInput(withRules({ intermissionSeconds: 1 })).ruleSet.intermissionSeconds).toBe(3);
		expect(parseEventInput(withRules({ intermissionSeconds: undefined })).ruleSet.intermissionSeconds).toBe(30);
	});

	it("fills in payouts for the number of teams when none are given, and accepts the older format", () => {
		expect(parseEventInput(withRules({ roundAllocations: {} })).ruleSet.roundAllocations).toEqual(rounds);
		const older = { wildcard: 0.04, divisional: 0.06, conference: 0.12, superbowl: 0.28 };
		expect(parseEventInput(withRules({ roundAllocations: older })).ruleSet.roundAllocations).toEqual(
			TOURNAMENTS.football_playoffs.rounds,
		);
	});
});
