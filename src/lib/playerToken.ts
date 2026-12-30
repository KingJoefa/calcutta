import crypto from "crypto";

const TOKEN_LENGTH = 24; // short but still strong enough for links

const getSecret = () => {
	for (const raw of [process.env.PLAYER_TOKEN_SECRET, process.env.NEXTAUTH_SECRET, process.env.JWT_SECRET]) {
		const secret = raw?.trim();
		if (secret && secret !== "...") return secret;
	}
	// The fallback is public, so anyone could forge host and invite links with it.
	if (process.env.NODE_ENV === "production") {
		throw new Error("PLAYER_TOKEN_SECRET is not set. Set it to a long random value to run auctions.");
	}
	return "dev-player-token-secret";
};

const sign = (message: string) =>
	crypto.createHmac("sha256", getSecret()).update(message).digest("hex").slice(0, TOKEN_LENGTH);

function matches(expected: string, token: unknown): boolean {
	if (typeof token !== "string") return false;
	const a = Buffer.from(expected);
	const b = Buffer.from(token);
	// timingSafeEqual throws when the byte lengths differ
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function generatePlayerToken(eventId: string, playerId: string) {
	return sign(`${eventId}:${playerId}`);
}

export function validatePlayerToken(args: { eventId: string; playerId: string; token?: string | null }) {
	const { eventId, playerId, token } = args;
	return Boolean(token) && matches(generatePlayerToken(eventId, playerId), token);
}

/** Proves the holder may run this event. Same secret as player tokens, but never interchangeable. */
export function generateHostToken(eventId: string) {
	return sign(`host-access:${eventId}`);
}

export function validateHostToken(args: { eventId: string; token?: string | null }) {
	return Boolean(args.token) && matches(generateHostToken(args.eventId), args.token);
}
