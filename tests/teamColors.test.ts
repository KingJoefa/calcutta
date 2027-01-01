import { describe, expect, it } from "vitest";
import { hasOwnColors, teamColors } from "../src/lib/teamColors";
import { TEAM_PRESETS } from "../src/lib/teamPresets";

const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const whiteOn = (hex: string) => 1.05 / (luminance(hex) + 0.05);
const presetNames = Object.values(TEAM_PRESETS).flatMap((p) => p.teams.map((t) => t.replace(/\s*\([^)]*\)$/, "")));

describe("teamColors", () => {
	it("knows every preset team", () => {
		expect(presetNames.filter((name) => !hasOwnColors(name))).toEqual([]);
	});

	it("keeps white text readable on every team", () => {
		const names = [...presetNames, ...Array.from({ length: 60 }, (_, i) => `Custom team ${i}`)];
		expect(names.filter((name) => whiteOn(teamColors(name).main) < 4.5)).toEqual([]);
	});

	it("gives an unknown team the same colors every time, whatever the case or spacing", () => {
		expect(teamColors("  Dave's Dogs ")).toEqual(teamColors("dave’s dogs"));
	});
});
