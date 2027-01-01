import { EventNotFound } from "@/components/MessagePage";
import { AudienceView } from "@/components/AudienceView";
import { HostKeyKeeper } from "@/components/HostKeyKeeper";
import { readHostKey } from "@/lib/hostAccess";
import { loadAuctionState } from "@/server/auctionState";

export const dynamic = "force-dynamic";

export default async function AudiencePage({
	params,
	searchParams,
}: {
	params: Promise<{ eventId: string }>;
	searchParams: Promise<{ hostKey?: string | string[] }>;
}) {
	const { eventId } = await params;
	const state = await loadAuctionState(eventId);
	if (!state || state === "unchanged") return <EventNotFound />;

	const hostToken = readHostKey(eventId, (await searchParams).hostKey);
	return (
		<>
			<HostKeyKeeper eventId={eventId} hostToken={hostToken} />
			<AudienceView eventId={eventId} hostToken={hostToken} initialState={state} />
		</>
	);
}
