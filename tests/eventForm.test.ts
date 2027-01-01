import { describe, expect, it } from "vitest";
import { parseList, parsePlayer, parseTeam } from "../src/lib/eventForm";

describe("setup form lists", () => {
	it("splits on lines and commas, trims, and drops blanks and repeats", () => {
		expect(parseList(" Ann \n\nBob, ann ,Cy\r\n")).toEqual(["Ann", "Bob", "Cy"]);
	});

	it("reads an optional handle", () => {
		expect(parsePlayer("Big Dave @dave")).toEqual({ name: "Big Dave", handle: "@dave" });
		expect(parsePlayer("Big Dave")).toEqual({ name: "Big Dave" });
	});

	it("reads an optional conference, group or seed", () => {
		expect(parseTeam("Buffalo Bills (AFC #2)")).toEqual({ name: "Buffalo Bills", region: "AFC", seed: 2 });
		expect(parseTeam("Mexico (Group A #1)")).toEqual({ name: "Mexico", region: "Group A", seed: 1 });
		expect(parseTeam("Miami (OH)")).toEqual({ name: "Miami (OH)" });
	});
});
