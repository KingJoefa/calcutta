import { AuctionError } from "./auctionError";
import type { PayoutBasis } from "./payout";
import { requireTeams } from "./teamInput";
import { customKnockoutRounds, readRounds, requireRounds, totalBasisPoints, type PayoutRound } from "./tournaments";

const MAX_CENTS = 100_000_000; // $1,000,000

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function wholeNumber(value: unknown, label: string, min: number, max: number): number {
	if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
		throw new AuctionError(`${label} must be a whole number from ${min} to ${max}`);
	}
	return value;
}

function parseRounds(input: unknown, teamCount: number): PayoutRound[] {
	if (Array.isArray(input)) return requireRounds(input);
	if (input === undefined || input === null) return customKnockoutRounds(teamCount);
	if (!isObject(input)) throw new AuctionError("Payout rounds are not valid");
	const shares = Object.values(input);
	if (!shares.length) return customKnockoutRounds(teamCount);
	if (!shares.every((share) => typeof share === "number" && share >= 0 && share <= 1)) {
		throw new AuctionError("Payout shares must be between 0 and 1");
	}
	const rounds = readRounds(input);
	if (totalBasisPoints(rounds) > 10_000) throw new AuctionError("Payouts cannot add up to more than 100% of the pot");
	return rounds;
}

/** Checks and cleans the request that creates an event. */
export function parseEventInput(input: unknown) {
	if (!isObject(input) || !isObject(input.ruleSet)) throw new AuctionError("Invalid payload");
	const { ruleSet: rules } = input;

	const name = text(input.name);
	if (!name || name.length > 200) throw new AuctionError("Event name is required (up to 200 characters)");

	if (!Array.isArray(input.players) || !input.players.length || input.players.length > 200) {
		throw new AuctionError("Add between 1 and 200 players");
	}
	const players = input.players.map((player: unknown) => {
		const fields = isObject(player) ? player : {};
		const playerName = text(fields.name);
		if (!playerName) throw new AuctionError("Every player needs a name");
		return { name: playerName, handle: text(fields.handle) || null };
	});

	const noTeams = input.teams === undefined || (Array.isArray(input.teams) && !input.teams.length);
	const teams = noTeams ? [] : requireTeams(input.teams);
	if (teams.length > 256) throw new AuctionError("An event can have up to 256 teams");

	const basis = rules.payoutBasis ?? "total_pot";
	if (basis !== "total_pot" && basis !== "team_price") throw new AuctionError("Payout basis is not valid");
	const breakSeconds = Number(rules.intermissionSeconds ?? 30);

	return {
		name,
		rngSeed: text(input.rngSeed) || null,
		players,
		teams,
		ruleSet: {
			anteCents: wholeNumber(rules.anteCents, "Buy-in (in cents)", 0, MAX_CENTS),
			minIncrementCents: wholeNumber(rules.minIncrementCents, "Minimum increment (in cents)", 1, MAX_CENTS),
			auctionTimerSeconds: wholeNumber(rules.auctionTimerSeconds, "Auction timer (seconds)", 1, 3600),
			antiSnipeExtensionSeconds: wholeNumber(rules.antiSnipeExtensionSeconds, "Anti-snipe extension (seconds)", 0, 600),
			intermissionSeconds: Number.isFinite(breakSeconds) ? Math.min(180, Math.max(3, Math.trunc(breakSeconds))) : 30,
			roundAllocations: parseRounds(rules.roundAllocations, teams.length),
			additiveCombos: rules.additiveCombos !== false,
			payoutBasis: basis as PayoutBasis,
			includeAnteInPot: rules.includeAnteInPot !== false,
		},
	};
}
