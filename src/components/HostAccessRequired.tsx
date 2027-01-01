import { audienceHref } from "../lib/auctionLinks";
import { MessagePage } from "./MessagePage";

/** Shown when a host page is opened without a valid host link. */
export function HostAccessRequired({ eventId }: { eventId: string }) {
	return (
		<MessagePage title="You need the host link" action={{ label: "Watch instead", href: audienceHref(eventId) }}>
			Only the host can run this auction. Open the full link you copied from the host screen, or use the browser you
			created the auction in.
		</MessagePage>
	);
}
