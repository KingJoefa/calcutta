import { EventNotFound } from "@/components/MessagePage";
import { PresenterDashboard } from "@/components/PresenterDashboard";
import { HostAccessRequired } from "@/components/HostAccessRequired";
import { HostKeyKeeper } from "@/components/HostKeyKeeper";
import { readHostKey } from "@/lib/hostAccess";
import { loadAuctionState } from "@/server/auctionState";

export const dynamic = "force-dynamic";

export default async function PresenterPage({
	params,
	searchParams,
}: {
	params: Promise<{ eventId: string }>;
	searchParams: Promise<{ hostKey?: string | string[] }>;
}) {
	const { eventId } = await params;
	const hostToken = readHostKey(eventId, (await searchParams).hostKey);
	if (!hostToken) {
		return (
			<>
				<HostKeyKeeper eventId={eventId} hostToken={null} />
				<HostAccessRequired eventId={eventId} />
			</>
		);
	}
	const state = await loadAuctionState(eventId);
	if (!state || state === "unchanged") return <EventNotFound />;

	return (
		<>
			<HostKeyKeeper eventId={eventId} hostToken={hostToken} />
			<PresenterDashboard eventId={eventId} hostToken={hostToken} initialState={state} />
		</>
	);
}
