import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { db } = await vi.hoisted(async () => ({ db: (await import("./helpers/auctionDb")).createAuctionDb() }));
vi.mock("@/lib/prisma", () => ({ prisma: db.prisma }));

import { POST as importTeams } from "../src/app/api/events/[eventId]/import-teams/route";
import { PUT as savePayouts } from "../src/app/api/events/[eventId]/payouts/route";
import { POST as saveResults } from "../src/app/api/events/[eventId]/results/route";
import { generateHostToken } from "../src/lib/playerToken";
import { TOURNAMENTS, customKnockoutRounds, roundsFitTeams } from "../src/lib/tournaments";

type Route = (req: NextRequest, ctx: { params: Promise<{ eventId: string }> }) => Promise<Response>;
const send = async (route: Route, body: unknown, token: string | null = generateHostToken("e1")) => {
	const req = new NextRequest("http://localhost/api", {
		method: "PUT", body: JSON.stringify(body), headers: token ? { "x-host-token": token } : {},
	});
	const res = await route(req, { params: Promise.resolve({ eventId: "e1" }) });
	return { status: res.status, body: await res.json() };
};
const start = (teamCount: number) => {
	db.data.ruleSet.push({ id: "r1", eventId: "e1", roundAllocations: customKnockoutRounds(teamCount) });
	for (let n = 1; n <= teamCount; n++) {
		db.data.team.push({ id: `t${n}`, eventId: "e1", name: `Team ${n}`, seed: null, region: null, bracket: null });
		db.data.lot.push({ id: `l${n}`, eventId: "e1", teamId: `t${n}`, orderIndex: n, status: "pending" });
	}
};
const addFour = () => send(importTeams, { teams: ["A", "B", "C", "D"].map((name) => ({ name })) });
const firstRoundWins = () =>
	Object.fromEntries(db.data.team.slice(0, db.data.team.length / 2).map((team) => [team.id, ["r1"]]));
const savedRounds = () => db.data.ruleSet[0].roundAllocations;

beforeEach(() => {
	db.reset();
	db.data.event.push({ id: "e1", version: 0, rngSeed: "s" });
});

describe("changing payouts after the event is created", () => {
	it.each([["none", 0], ["four", 4]])("lets results be entered after importing teams into an event with %s", async (_n, count) => {
		start(count);
		expect((await addFour()).status).toBe(200);
		expect((await send(saveResults, { wins: firstRoundWins() })).status).toBe(400);
		const rounds = customKnockoutRounds(count + 4);
		expect((await send(savePayouts, { rounds })).status).toBe(200);
		expect(savedRounds()).toEqual(rounds);
		expect((await send(saveResults, { wins: firstRoundWins() })).status).toBe(200);
	});

	it("does not change agreed payouts by itself when teams are added", async () => {
		start(4);
		await addFour();
		expect(savedRounds()).toEqual(customKnockoutRounds(4));
	});

	it("needs the host key and exactly 100%", async () => {
		start(4);
		expect((await send(savePayouts, { rounds: customKnockoutRounds(8) }, null)).status).toBe(403);
		const [first, final] = customKnockoutRounds(4);
		expect((await send(savePayouts, { rounds: [first, { ...final, basisPoints: 4000 }] })).status).toBe(400);
		expect((await send(savePayouts, {})).status).toBe(400);
		expect(savedRounds()).toEqual(customKnockoutRounds(4));
	});

	it("is refused once results are saved, and allowed again after they are cleared", async () => {
		start(4);
		await send(saveResults, { wins: { t1: ["r1"] } });
		const refused = await send(savePayouts, { rounds: customKnockoutRounds(8) });
		expect(refused).toMatchObject({ status: 400, body: { error: expect.stringMatching(/results/i) } });
		expect(savedRounds()).toEqual(customKnockoutRounds(4));
		await send(saveResults, { wins: {} });
		expect((await send(savePayouts, { rounds: customKnockoutRounds(8) })).status).toBe(200);
	});
});

describe("whether payout rounds fit the number of teams", () => {
	it.each([
		["a matching knockout", customKnockoutRounds(6), 6, true],
		["teams added later", customKnockoutRounds(4), 8, false],
		["no rounds", [], 4, false],
		["football playoffs", TOURNAMENTS.football_playoffs.rounds, 14, true],
		["football playoffs with a late team", TOURNAMENTS.football_playoffs.rounds, 15, false],
		["college football", TOURNAMENTS.college_football.rounds, 12, true],
		["a World Cup with places still open", TOURNAMENTS.world_cup.rounds, 42, true],
		["a full World Cup", TOURNAMENTS.world_cup.rounds, 48, true],
		["a World Cup list that is too short", TOURNAMENTS.world_cup.rounds, 20, false],
		["an older event without winner counts", [{ key: "a", label: "a", winners: null, basisPoints: 1 }], 9, true],
	])("%s", (_name, rounds, teams, fits) => {
		expect(roundsFitTeams(rounds, teams)).toBe(fits);
	});
});
