/** How long one-tap bids are refused after the price moves, so a tap meant for the old price never lands on the new one. */
const PRICE_MOVED_MS = 450;
export const PRICE_MOVED = "The price just moved. Check it and tap again.";

/** Both times are on the `performance.now()` clock, which is also an event's `timeStamp`. */
export const priceJustMoved = (movedAt: number, tappedAt: number) => tappedAt - movedAt < PRICE_MOVED_MS;

/** One-tap amounts: the lowest allowed bid, then two bigger jumps. */
export function quickBids(currentCents: number, incrementCents: number): number[] {
	const lowest = currentCents + incrementCents;
	return [lowest, lowest + incrementCents, lowest + 4 * incrementCents];
}
