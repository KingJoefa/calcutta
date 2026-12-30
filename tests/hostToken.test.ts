import { afterEach, describe, expect, test, vi } from "vitest";
import { generateHostToken, generatePlayerToken, validateHostToken, validatePlayerToken } from "../src/lib/playerToken";

afterEach(() => vi.unstubAllEnvs());

describe("host token", () => {
	test("is valid only for its own event", () => {
		const token = generateHostToken("ev");
		expect(validateHostToken({ eventId: "ev", token })).toBe(true);
		expect(validateHostToken({ eventId: "other", token })).toBe(false);
	});

	test("player tokens are not host tokens", () => {
		expect(validateHostToken({ eventId: "ev", token: generatePlayerToken("ev", "p1") })).toBe(false);
	});

	test("malformed tokens are rejected without throwing", () => {
		for (const token of [undefined, null, "", "short", "é".repeat(24)]) {
			expect(validateHostToken({ eventId: "ev", token })).toBe(false);
			expect(validatePlayerToken({ eventId: "ev", playerId: "p1", token })).toBe(false);
		}
	});
});

describe("signing secret", () => {
	const unset = (value: string) => {
		for (const name of ["PLAYER_TOKEN_SECRET", "NEXTAUTH_SECRET", "JWT_SECRET"]) vi.stubEnv(name, value);
	};

	test.each(["", "  ", "..."])("production refuses to sign with an unset secret (%j)", (value) => {
		vi.stubEnv("NODE_ENV", "production");
		unset(value);
		expect(() => generateHostToken("ev")).toThrow(/PLAYER_TOKEN_SECRET/);
	});

	test("changing the secret changes the token", () => {
		vi.stubEnv("PLAYER_TOKEN_SECRET", "one");
		const token = generateHostToken("ev");
		vi.stubEnv("PLAYER_TOKEN_SECRET", "two");
		expect(validateHostToken({ eventId: "ev", token })).toBe(false);
	});
});
