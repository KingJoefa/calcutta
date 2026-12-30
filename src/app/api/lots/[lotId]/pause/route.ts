import { NextRequest } from "next/server";
import { togglePause } from "@/lib/auction";
import { notify, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ lotId: string }> }) {
	return respondWith("Pause/resume", async () => {
		const { lotId } = await params;
		const { eventId, action, ...result } = await togglePause(lotId);
		const timer = {
			...result,
			pausedAt: result.pausedAt?.toISOString() ?? null,
			closesAt: result.closesAt?.toISOString() ?? null,
		};
		notify(eventId, `timer_${action}`, timer);
		return { action, ...timer };
	});
}
