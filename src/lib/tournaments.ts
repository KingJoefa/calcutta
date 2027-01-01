import { AuctionError } from "./auctionError";

/**
 * One paid round. Each winning team earns `basisPoints` (hundredths of a percent, so shares add up
 * exactly) of the pot. `winners` is null only for older events saved without it.
 */
export type PayoutRound = { key: string; label: string; winners: number | null; basisPoints: number };

/** Rounds are in playing order, and each format pays out exactly 100% of the pot. */
export const TOURNAMENTS: Record<string, { rounds: PayoutRound[] }> = {
	college_football: {
		rounds: [
			{ key: "first_round", label: "First Round", winners: 4, basisPoints: 400 },
			{ key: "quarterfinal", label: "Quarterfinal", winners: 4, basisPoints: 700 },
			{ key: "semifinal", label: "Semifinal", winners: 2, basisPoints: 1300 },
			{ key: "final", label: "Championship", winners: 1, basisPoints: 3000 },
		],
	},
	world_cup: {
		rounds: [
			{ key: "group", label: "Group Stage", winners: 32, basisPoints: 50 },
			{ key: "round_of_32", label: "Round of 32", winners: 16, basisPoints: 100 },
			{ key: "round_of_16", label: "Round of 16", winners: 8, basisPoints: 200 },
			{ key: "quarterfinal", label: "Quarterfinal", winners: 4, basisPoints: 400 },
			{ key: "semifinal", label: "Semifinal", winners: 2, basisPoints: 800 },
			{ key: "final", label: "Final", winners: 1, basisPoints: 2000 },
		],
	},
	football_playoffs: {
		rounds: [
			{ key: "wildcard", label: "Wild Card", winners: 6, basisPoints: 400 },
			{ key: "divisional", label: "Divisional", winners: 4, basisPoints: 600 },
			{ key: "conference", label: "Conference Championship", winners: 2, basisPoints: 1200 },
			{ key: "superbowl", label: "Super Bowl", winners: 1, basisPoints: 2800 },
		],
	},
};

const WHOLE_POT = 10_000;

export const totalBasisPoints = (rounds: PayoutRound[]) =>
	rounds.reduce((sum, round) => sum + (round.winners ?? 1) * round.basisPoints, 0);

/** A single-elimination bracket where each round is worth twice the one before. */
export function customKnockoutRounds(teamCount: number): PayoutRound[] {
	if (teamCount < 2) return [];
	const count = Math.ceil(Math.log2(teamCount));
	const winnersOf = (i: number) => (i === 0 ? teamCount - 2 ** (count - 1) : 2 ** (count - 1 - i));
	const weight = Array.from({ length: count }, (_, i) => winnersOf(i) * 2 ** i).reduce((a, b) => a + b, 0);
	const base = Math.floor(WHOLE_POT / weight);

	const rounds = Array.from({ length: count }, (_, i): PayoutRound => {
		const winners = winnersOf(i);
		const names = ["Final", "Semifinal", "Quarterfinal"];
		const hasByes = i === 0 && winners < 2 ** (count - 1);
		const label = hasByes ? "First Round" : (names[count - 1 - i] ?? `Round of ${2 ** (count - i)}`);
		return { key: `r${i + 1}`, label, winners, basisPoints: base * 2 ** i };
	});
	rounds[count - 1].basisPoints += WHOLE_POT - totalBasisPoints(rounds); // the final takes the rounding
	return rounds;
}

const isRound = (value: unknown): value is PayoutRound => {
	const round = value as PayoutRound | null;
	return (
		typeof round?.key === "string" && round.key.trim() !== "" &&
		typeof round.label === "string" && round.label.trim() !== "" &&
		Number.isInteger(round.winners) && round.winners! >= 1 && round.winners! <= 256 &&
		Number.isInteger(round.basisPoints) && round.basisPoints >= 0 && round.basisPoints <= WHOLE_POT
	);
};

export function requireRounds(input: unknown): PayoutRound[] {
	if (!Array.isArray(input) || !input.length || input.length > 12 || !input.every(isRound)) {
		throw new AuctionError("Payout rounds are not valid");
	}
	const rounds = input.map(({ key, label, winners, basisPoints }) => ({
		key: key.trim(), label: label.trim(), winners, basisPoints,
	}));
	if (new Set(rounds.map((r) => r.key)).size !== rounds.length) throw new AuctionError("Payout rounds must be different");
	const total = totalBasisPoints(rounds);
	if (total !== WHOLE_POT) throw new AuctionError(`Payouts must add up to 100% of the pot (now ${total / 100}%)`);
	return rounds;
}

/** Reads saved rounds, including the older `{ roundName: fraction }` format. */
export function readRounds(stored: unknown): PayoutRound[] {
	if (Array.isArray(stored)) return stored as PayoutRound[];
	if (!stored || typeof stored !== "object") return [];
	const shares = Object.entries(stored).filter((entry): entry is [string, number] => typeof entry[1] === "number");
	const known = TOURNAMENTS.football_playoffs.rounds;
	const position = (key: string) => known.findIndex((round) => round.key === key);
	return shares
		.sort(([a], [b]) => position(a) - position(b))
		.map(([key, share]) => {
			const basisPoints = Math.round(share * WHOLE_POT);
			const round = known[position(key)];
			return round ? { ...round, basisPoints } : { key, label: key, winners: null, basisPoints };
		});
}

/** Whether a tournament with these rounds can have this many teams. */
export function roundsFitTeams(rounds: PayoutRound[], teamCount: number): boolean {
	if (!rounds.length) return false;
	if (rounds.some((round) => round.winners === null)) return true; // older events: cannot tell
	// A group stage does not knock out one team per game. 48 teams play; some may not be known yet.
	if (rounds[0].key === "group") return teamCount > rounds[0].winners! && teamCount <= 48;
	return rounds.reduce((sum, round) => sum + round.winners!, 0) + 1 === teamCount;
}
