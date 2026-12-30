/** A request the auction rules turn down. The message is safe to show to users. */
export class AuctionError extends Error {
	constructor(
		message: string,
		readonly status: 400 | 403 | 404 = 400,
	) {
		super(message);
		this.name = "AuctionError";
	}
}
