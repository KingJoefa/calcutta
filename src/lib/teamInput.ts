import { AuctionError } from "./auctionError";

export type TeamInput = { name: string; seed: number | null; region: string | null; bracket: string | null };

export const teamKey = ({ name, seed, region, bracket }: TeamInput) =>
	JSON.stringify([name, seed, region, bracket]).toLowerCase();

export function requireTeams(input: unknown): TeamInput[] {
	if (!Array.isArray(input) || input.length === 0) throw new AuctionError("No teams");
	const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
	return input.map((team) => {
		const name = text(team?.name);
		if (!name) throw new AuctionError("Every team needs a name");
		const seed = team.seed ?? null;
		if (seed !== null && !Number.isInteger(seed)) throw new AuctionError(`Seed for ${name} must be a whole number`);
		return { name, seed, region: text(team.region) || null, bracket: text(team.bracket) || null };
	});
}
