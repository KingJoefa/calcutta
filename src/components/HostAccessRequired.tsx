import { audienceHref } from "../lib/auctionLinks";

/** Shown when a host page is opened without a valid host link. */
export function HostAccessRequired({ eventId }: { eventId: string }) {
	return (
		<main style={{ maxWidth: "480px", margin: "0 auto", padding: "64px 24px" }}>
			<h1 style={{ fontSize: "24px", marginBottom: "12px" }}>Host link required</h1>
			<p style={{ marginBottom: "16px" }}>
				Only the host can run this auction. Open the full host link you were sent to when you created the event.
			</p>
			<a href={audienceHref(eventId)} style={{ color: "#93c5fd", textDecoration: "underline" }}>
				Watch the auction instead
			</a>
		</main>
	);
}
