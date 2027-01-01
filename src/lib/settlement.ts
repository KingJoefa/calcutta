import { computePayouts, type PayoutBasis, type Wins } from "./payout";
import { readRounds } from "./tournaments";

/** The rounds each team won, from its saved results. */
export const readWins = (results: Array<{ teamId: string; roundResults: unknown }>): Wins =>
	Object.fromEntries(
		results.map(({ teamId, roundResults }) => [
			teamId,
			Object.entries(roundResults ?? {}).filter(([, outcome]) => outcome === "W").map(([key]) => key),
		]),
	);

/** Works out who is owed what from an event's saved rows. */
export function settleEvent(args: {
	ruleSet: { roundAllocations: unknown; payoutBasis: PayoutBasis; includeAnteInPot: boolean } | null;
	sales: Array<{ playerId: string; amountCents: number; lot: { team: { id: string } } }>;
	ledger: Array<{ type: string; playerId: string | null; amountCents: number }>;
	teamResults: Array<{ teamId: string; roundResults: unknown }>;
}) {
	const { ruleSet, sales, ledger, teamResults } = args;
	const rounds = readRounds(ruleSet?.roundAllocations);
	const wins = readWins(teamResults);
	const payouts = computePayouts({
		rounds,
		wins,
		payoutBasis: ruleSet?.payoutBasis ?? "total_pot",
		includeAnteInPot: ruleSet?.includeAnteInPot ?? true,
		sales: sales.map(({ playerId, amountCents, lot }) => ({ playerId, amountCents, teamId: lot.team.id })),
		antes: ledger.flatMap(({ type, playerId, amountCents }) =>
			type === "ante" && playerId ? [{ playerId, amountCents }] : [],
		),
	});
	return { rounds, wins, ...payouts };
}
