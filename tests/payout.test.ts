import { describe, expect, it } from "vitest";
import { computePayouts, findResultProblem } from "../src/lib/payout";
import { TOURNAMENTS, customKnockoutRounds } from "../src/lib/tournaments";

const rounds = customKnockoutRounds(4); // semifinal: 2 winners at 25%, final: 1 winner at 50%
const sales = [
	{ teamId: "t1", playerId: "ann", amountCents: 6000 },
	{ teamId: "t2", playerId: "ben", amountCents: 1000 },
	{ teamId: "t3", playerId: "ann", amountCents: 500 },
	{ teamId: "t4", playerId: "ben", amountCents: 500 },
];
const antes = [{ playerId: "ann", amountCents: 1000 }, { playerId: "ben", amountCents: 1000 }, { playerId: "cat", amountCents: 1000 }];
const base = { rounds, payoutBasis: "total_pot" as const, includeAnteInPot: true, sales, antes, wins: {} as Record<string, string[]> };

describe("payouts", () => {
	it("owes nothing before any result, and shows what everyone put in", () => {
		const result = computePayouts(base);
		expect(result).toMatchObject({ potCents: 11_000, paidCents: 0, remainingCents: 11_000 });
		expect(result.players).toEqual([
			{ playerId: "ann", spentCents: 6500, anteCents: 1000, winningsCents: 0, netCents: -7500 },
			{ playerId: "ben", spentCents: 1500, anteCents: 1000, winningsCents: 0, netCents: -2500 },
			{ playerId: "cat", spentCents: 0, anteCents: 1000, winningsCents: 0, netCents: -1000 },
		]);
	});

	it("pays each round a team wins and settles to zero when the tournament ends", () => {
		const result = computePayouts({ ...base, wins: { t1: ["r1"], t2: ["r1", "r2"] } });
		expect(result.teams).toEqual([
			{ teamId: "t1", playerId: "ann", centsByRound: { r1: 2750 }, totalCents: 2750 },
			{ teamId: "t2", playerId: "ben", centsByRound: { r1: 2750, r2: 5500 }, totalCents: 8250 },
		]);
		expect(result.remainingCents).toBe(0);
		expect(result.players.reduce((sum, p) => sum + p.netCents, 0)).toBe(0);
	});

	it("rounds down to whole cents without floating point error", () => {
		const oneRound = [{ key: "f", label: "Final", winners: 1, basisPoints: 2900 }];
		const one = [{ teamId: "t", playerId: "ann", amountCents: 100 }];
		expect(computePayouts({ ...base, rounds: oneRound, sales: one, antes: [], wins: { t: ["f"] } }).paidCents).toBe(29);
	});

	it("can leave antes out of the pot, and can pay from each team's own price", () => {
		expect(computePayouts({ ...base, includeAnteInPot: false }).potCents).toBe(8000);
		expect(computePayouts({ ...base, payoutBasis: "team_price", wins: { t1: ["r1"] } }).paidCents).toBe(1500);
	});
});

describe("checking entered results", () => {
	const names = { t1: "One", t2: "Two", t3: "Three", t4: "Four" };

	it("accepts a normal bracket", () => {
		expect(findResultProblem(rounds, { t1: ["r1"], t2: ["r1", "r2"] }, names)).toBeNull();
	});

	it("rejects more winners than a round has", () => {
		expect(findResultProblem(rounds, { t1: ["r1"], t2: ["r1"], t3: ["r1"] }, names)).toMatch(/only 2 winners/i);
	});

	it("rejects a win in a round the team never reached", () => {
		expect(findResultProblem(rounds, { t1: ["r2"] }, names)).toMatch(/One.*Semifinal/);
	});

	it("allows as many first-round byes as the format has", () => {
		const nfl = TOURNAMENTS.football_playoffs.rounds;
		expect(findResultProblem(nfl, { t1: ["divisional"], t2: ["divisional"] }, names)).toBeNull();
		expect(findResultProblem(nfl, { t1: ["divisional"], t2: ["divisional"], t3: ["divisional"] }, names)).toMatch(/Wild Card/);
		expect(findResultProblem(nfl, { t1: ["conference"] }, names)).toMatch(/Divisional/);
	});
});
