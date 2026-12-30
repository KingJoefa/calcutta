import { describe, expect, test } from "vitest";
import { audienceHref, hostAudienceHref, presenterHref, resolveBidderId, resultsHref } from "../src/lib/auctionLinks";

describe("auction links", () => {
	test("host links carry the host key", () => {
		expect(presenterHref("ev", "k")).toBe("/presenter/ev?hostKey=k");
		expect(hostAudienceHref("ev", "k")).toBe("/audience/ev?hostKey=k");
		expect(resultsHref("ev", { hostToken: "k" })).toBe("/host/ev/results?hostKey=k");
	});

	test("bidder links keep the bidder's identity and never point at the host dashboard", () => {
		const bidder = { playerId: "p", token: "t" };
		expect(audienceHref("ev", bidder)).toBe("/audience/ev?player=p&token=t");
		expect(resultsHref("ev", bidder)).toBe("/host/ev/results?player=p&token=t");
		expect(audienceHref("ev")).toBe("/audience/ev");
		expect(resultsHref("ev")).toBe("/host/ev/results");
	});
});

describe("resolveBidderId", () => {
	test("an invited bidder keeps their identity when the name selection resets after a sale", () => {
		expect(resolveBidderId("bob", "")).toBe("bob");
	});

	test("the host's selected name is used when no invite is locked in", () => {
		expect(resolveBidderId(null, "carol")).toBe("carol");
		expect(resolveBidderId(null, "")).toBe("");
	});
});
