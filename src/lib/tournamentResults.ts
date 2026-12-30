import { lockEvent, requireHost } from "./auction";
import { AuctionError } from "./auctionError";
import { findResultProblem, type Wins } from "./payout";
import { prisma } from "./prisma";
import { readRounds, requireRounds } from "./tournaments";

function requireWins(input: unknown): Wins {
	const valid =
		typeof input === "object" && input !== null && !Array.isArray(input) &&
		Object.values(input).every((rounds) => Array.isArray(rounds) && rounds.every((key) => typeof key === "string"));
	if (!valid) throw new AuctionError("Results are not valid");
	return input as Wins;
}

/** Replaces the event's tournament results. Payouts are always worked out from these, never stored. */
export async function saveResults(eventId: string, hostToken: string | null, input: unknown) {
	requireHost(eventId, hostToken);
	const wins = requireWins(input);

	return prisma.$transaction(async (tx) => {
		if (!(await lockEvent(tx, eventId))) throw new AuctionError("Event not found", 404);
		const ruleSet = await tx.ruleSet.findUnique({ where: { eventId } });
		const teams = await tx.team.findMany({ where: { eventId } });
		const names = Object.fromEntries(teams.map((team) => [team.id, team.name]));
		if (Object.keys(wins).some((teamId) => !Object.hasOwn(names, teamId))) {
			throw new AuctionError("That team is not in this event");
		}
		const problem = findResultProblem(readRounds(ruleSet?.roundAllocations), wins, names);
		if (problem) throw new AuctionError(problem);

		await tx.teamResult.deleteMany({ where: { eventId } });
		await tx.teamResult.createMany({
			data: Object.entries(wins)
				.filter(([, rounds]) => rounds.length)
				.map(([teamId, rounds]) => ({
					eventId,
					teamId,
					roundResults: Object.fromEntries(rounds.map((key) => [key, "W"])),
				})),
		});
		return { teams: Object.keys(wins).length };
	});
}

/** Replaces the payout rounds, for example after late teams join. Refused once results count on them. */
export async function savePayoutRounds(eventId: string, hostToken: string | null, input: unknown) {
	requireHost(eventId, hostToken);
	const rounds = requireRounds(input);

	return prisma.$transaction(async (tx) => {
		if (!(await lockEvent(tx, eventId))) throw new AuctionError("Event not found", 404);
		if (await tx.teamResult.findFirst({ where: { eventId } })) {
			throw new AuctionError("Payouts cannot change once results are saved. Clear the results first.");
		}
		await tx.ruleSet.update({ where: { eventId }, data: { roundAllocations: rounds } });
		return { rounds };
	});
}
