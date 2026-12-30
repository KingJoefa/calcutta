import { redirect } from "next/navigation";
import { HostAccessRequired } from "../../../components/HostAccessRequired";
import { hostAudienceHref } from "../../../lib/auctionLinks";
import { readHostKey } from "../../../lib/hostAccess";

export const dynamic = "force-dynamic";

export default async function HostPage({
	params,
	searchParams,
}: {
	params: Promise<{ eventId: string }>;
	searchParams: Promise<{ hostKey?: string | string[] }>;
}) {
	const { eventId } = await params;
	const hostToken = readHostKey(eventId, (await searchParams).hostKey);
	if (!hostToken) {
		return <HostAccessRequired eventId={eventId} />;
	}

	// Canonical host link: use the dropdown/timer view in host mode.
	redirect(hostAudienceHref(eventId, hostToken));
}
