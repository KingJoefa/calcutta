/** "$240", or "$240.50" when there are cents. */
export function money(cents: number): string {
	const digits = cents % 100 === 0 ? 0 : 2;
	const amount = (Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: 2 });
	return `${cents < 0 ? "-" : ""}$${amount}`;
}

export function clockTime(seconds: number | null): string {
	if (seconds === null) return "-:--";
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** "AFC 2 seed", "Group A", "4 seed", or "" when nothing is known. */
export function teamDetail(team: { seed?: number | null; region?: string | null }): string {
	const region = team.region?.trim();
	if (region && /^group\b/i.test(region)) return region;
	const seed = team.seed ? `${team.seed} seed` : "";
	return [region && !/^seed$/i.test(region) ? region : "", seed].filter(Boolean).join(" ");
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Reads typed dollars as cents. Null when it is not an amount. */
export function parseDollars(input: string): number | null {
	const clean = input.trim().replace(/[$,\s]/g, "");
	return /^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}
