import { monitoredFetch } from "../lib/monitoring";
import type { AuctionState } from "../server/auctionState";

export type FeedState = AuctionState;
export type ConnectionStatus = "connecting" | "connected" | "reconnecting";

export type AuctionMessage =
	| { type: "bid_placed"; lotId: string; playerName: string; amountCents: number }
	| { type: "lot_sold"; lotId: string }
	| { type: "lot_opened" | "timer_paused" | "timer_resumed" | "undo_last" };

export const POLL_INTERVAL_MS = 750;
const MAX_RETRY_MS = 5_000;
const REQUEST_TIMEOUT_MS = 10_000;

/** What happened between two states, for sounds, animations and the break between teams. */
function changesBetween(before: FeedState, after: FeedState): AuctionMessage[] {
	const messages: AuctionMessage[] = [];
	const [was, now] = [before.currentLot, after.currentLot];
	const sameLot = was?.id === now?.id;

	if (now?.status === "open" && (!sameLot || was?.status !== "open")) messages.push({ type: "lot_opened" });
	if (sameLot && was && now && was.pausedAt !== now.pausedAt) {
		messages.push({ type: now.pausedAt ? "timer_paused" : "timer_resumed" });
	}

	const seen = new Set(before.recentBids.map((bid) => bid.id));
	for (const { id, lotId, playerName, amountCents } of [...after.recentBids].reverse()) {
		if (!seen.has(id)) messages.push({ type: "bid_placed", lotId, playerName, amountCents });
	}

	if (was?.status === "open" && after.lots.find((lot) => lot.id === was.id)?.status === "sold") {
		messages.push({ type: "lot_sold", lotId: was.id });
	}

	// An undo removes a bid or sale we had already seen.
	const newest = before.recentBids[0]?.id;
	const bidGone = sameLot && newest !== undefined && !after.recentBids.some((bid) => bid.id === newest);
	const saleGone = before.soldLots.some((sale) => !after.soldLots.some((s) => s.lotId === sale.lotId));
	if (bidGone || saleGone) messages.push({ type: "undo_last" });
	return messages;
}

/**
 * Keeps a screen up to date by polling, which works on serverless hosting. Each poll sends the
 * version it has, so the usual answer is an empty 204. The next poll starts only after the last
 * one ends, so a slow server is never asked faster than it answers. Returns a function that stops it.
 */
export function connectAuction(options: {
	eventId: string;
	initialState: FeedState;
	onState?: (state: FeedState) => void;
	onMessage?: (message: AuctionMessage, state: FeedState) => void;
	onStatusChange?: (status: ConnectionStatus) => void;
}): () => void {
	const { eventId, onState, onMessage, onStatusChange } = options;
	let state = options.initialState;
	let status: ConnectionStatus | null = null;
	let failures = 0;
	let closed = false;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const setStatus = (next: ConnectionStatus) => {
		if (next === status) return;
		status = next;
		onStatusChange?.(next);
	};

	const fetchChanges = async (): Promise<FeedState | null> => {
		const res = await monitoredFetch(`/api/events/${eventId}/state?v=${state.version}`, {
			cache: "no-store",
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		});
		if (!res.ok) throw new Error(`State request failed: ${res.status}`);
		return res.status === 204 ? null : ((await res.json()) as FeedState);
	};

	const poll = async () => {
		let next: FeedState | null = null;
		try {
			next = await fetchChanges();
			failures = 0;
		} catch {
			failures += 1;
		}
		if (closed) return;
		timer = setTimeout(poll, Math.min(POLL_INTERVAL_MS * 2 ** failures, MAX_RETRY_MS));
		setStatus(failures ? "reconnecting" : "connected");
		if (!next || next.version <= state.version) return;

		const messages = changesBetween(state, next);
		state = next;
		onState?.(next);
		for (const message of messages) onMessage?.(message, next);
	};

	setStatus("connecting");
	void poll();
	return () => {
		closed = true;
		clearTimeout(timer);
	};
}
