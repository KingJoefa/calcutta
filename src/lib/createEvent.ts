import { appendLots } from "./auction";
import { parseEventInput } from "./eventInput";
import { prisma } from "./prisma";

/** Saves the event with its rules, players, buy-ins, teams and auction order, or nothing at all. */
export async function createEvent(input: unknown): Promise<{ id: string }> {
	const { name, players, teams, ruleSet, ...rest } = parseEventInput(input);
	const rngSeed = rest.rngSeed ?? `${name}-${Date.now()}-${Math.random().toString(36).substring(7)}`;

	return prisma.$transaction(async (tx) => {
		const event = await tx.event.create({
			data: {
				name,
				rngSeed,
				ruleSet: { create: ruleSet },
				players: { create: players },
				teams: { create: teams },
			},
			include: { players: true, teams: true },
		});
		await tx.ledgerEntry.createMany({
			data: event.players.map((player) => ({
				eventId: event.id,
				playerId: player.id,
				type: "ante" as const,
				amountCents: ruleSet.anteCents,
				note: "Ante",
			})),
		});
		await appendLots(tx, event.id, event.teams, rngSeed, 0);
		return { id: event.id };
	});
}
