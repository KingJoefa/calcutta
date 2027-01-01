/** Reads the lists people paste into the setup form. */

/** One entry per line or comma, trimmed, with repeats removed. */
export function parseList(raw: string): string[] {
	const seen = new Set<string>();
	return raw.split(/[\n,]/).map((line) => line.trim()).filter((line) => {
		const key = line.toLowerCase();
		if (!line || seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/** "Bob @bob" */
export function parsePlayer(line: string): { name: string; handle?: string } {
	const match = line.match(/^(.+?)\s+@(\S.*)$/);
	return match ? { name: match[1].trim(), handle: `@${match[2].trim()}` } : { name: line };
}

/** "Buffalo Bills (AFC #2)" */
export function parseTeam(line: string): { name: string; region?: string; seed?: number } {
	const match = line.match(/^(.+?)\s*\(([A-Za-z\s]+?)\s*#(\d+)\)$/);
	return match ? { name: match[1].trim(), region: match[2].trim(), seed: parseInt(match[3], 10) } : { name: line };
}
