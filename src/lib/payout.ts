import type { PayoutRound } from "./tournaments";

export type PayoutBasis = "team_price" | "total_pot";
/** The rounds each team won, by team id. */
export type Wins = Record<string, string[]>;

export type TeamPayout = { teamId: string; playerId: string; centsByRound: Record<string, number>; totalCents: number };
export type PlayerSettlement = {
	playerId: string;
	spentCents: number;
	anteCents: number;
	winningsCents: number;
	/** Positive: the pot owes the player. Negative: the player owes the pot. */
	netCents: number;
};

export function computePayouts(args: {
	rounds: PayoutRound[];
	payoutBasis: PayoutBasis;
	includeAnteInPot: boolean;
	sales: Array<{ teamId: string; playerId: string; amountCents: number }>;
	antes: Array<{ playerId: string; amountCents: number }>;
	wins: Wins;
}) {
	const { rounds, sales, antes, wins } = args;
	const total = (rows: Array<{ amountCents: number }>) => rows.reduce((sum, row) => sum + row.amountCents, 0);
	const potCents = total(sales) + (args.includeAnteInPot ? total(antes) : 0);

	const teams = sales.flatMap(({ teamId, playerId, amountCents }): TeamPayout[] => {
		const won = rounds.filter((round) => wins[teamId]?.includes(round.key));
		if (!won.length) return [];
		const base = args.payoutBasis === "total_pot" ? potCents : amountCents;
		// Whole-number math: 29% of $1.00 must be 29 cents, not 28.
		const paid = won.map((round) => [round.key, Math.floor((base * round.basisPoints) / 10_000)] as const);
		const totalCents = paid.reduce((sum, [, cents]) => sum + cents, 0);
		return [{ teamId, playerId, centsByRound: Object.fromEntries(paid), totalCents }];
	});

	const settlements = new Map<string, PlayerSettlement>();
	const settle = (playerId: string, field: "spentCents" | "anteCents" | "winningsCents", cents: number) => {
		const row = settlements.get(playerId) ?? { playerId, spentCents: 0, anteCents: 0, winningsCents: 0, netCents: 0 };
		row[field] += cents;
		row.netCents = row.winningsCents - row.spentCents - row.anteCents;
		settlements.set(playerId, row);
	};
	for (const sale of sales) settle(sale.playerId, "spentCents", sale.amountCents);
	for (const ante of antes) settle(ante.playerId, "anteCents", ante.amountCents);
	for (const team of teams) settle(team.playerId, "winningsCents", team.totalCents);

	const paidCents = teams.reduce((sum, team) => sum + team.totalCents, 0);
	return { potCents, paidCents, remainingCents: potCents - paidCents, teams, players: [...settlements.values()] };
}

/** Explains why the entered winners cannot be right, or returns null. */
export function findResultProblem(rounds: PayoutRound[], wins: Wins, teamNames: Record<string, string>): string | null {
	const known = new Set(rounds.map((round) => round.key));
	const teamIds = Object.keys(wins);
	for (const id of teamIds) {
		if (wins[id].some((key) => !known.has(key))) return `${teamNames[id]} has a result for an unknown round`;
	}
	for (const { key, label, winners } of rounds) {
		if (winners !== null && teamIds.filter((id) => wins[id].includes(key)).length > winners) {
			return `${label} can have only ${winners} winner${winners === 1 ? "" : "s"}`;
		}
	}
	if (rounds.some((round) => round.winners === null)) return null; // older events: playing order is unknown

	for (let i = 1; i < rounds.length; i++) {
		const [previous, round] = [rounds[i - 1], rounds[i]];
		const skipped = teamIds.filter((id) => wins[id].includes(round.key) && !wins[id].includes(previous.key));
		// Only the first round can have byes: places in round two that round one does not fill.
		const byes = i === 1 ? Math.max(0, round.winners! * 2 - previous.winners!) : 0;
		if (skipped.length > byes) {
			const names = skipped.map((id) => teamNames[id]).join(", ");
			return byes
				? `Only ${byes} teams can skip ${previous.label}, but ${names} have no win there`
				: `${names} cannot win ${round.label} without winning ${previous.label}`;
		}
	}
	return null;
}
