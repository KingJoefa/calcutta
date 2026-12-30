/**
 * Prints the private host link for an event, e.g. one created before host links existed.
 * Usage: npm run host-link -- <eventId> [site address]
 * PLAYER_TOKEN_SECRET must be the same value the site uses, or the link will not be accepted.
 */
import "dotenv/config";
import { hostAudienceHref, presenterHref } from "../src/lib/auctionLinks";
import { generateHostToken } from "../src/lib/playerToken";

const [eventId = "", site = "http://localhost:3000"] = process.argv.slice(2).map((arg) => arg.trim());
if (!eventId) {
	console.error("Usage: npm run host-link -- <eventId> [site address]");
	process.exit(1);
}

if (!process.env.PLAYER_TOKEN_SECRET?.trim()) {
	console.warn("PLAYER_TOKEN_SECRET is not set here, so this link only works on a local dev server.\n");
}

const base = site.replace(/\/+$/, "");
const hostToken = generateHostToken(eventId);
console.log(`Host dashboard:  ${base}${presenterHref(eventId, hostToken)}`);
console.log(`Host on a phone: ${base}${hostAudienceHref(eventId, hostToken)}`);
