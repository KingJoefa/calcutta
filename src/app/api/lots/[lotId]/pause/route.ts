import { NextRequest } from "next/server";
import { togglePause } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ lotId: string }> }) {
	return respondWith("Pause/resume", async () => {
		const { lotId } = await params;
		const { action, pausedAt, closesAt, pauseDurationSeconds } = await togglePause(lotId, readHostToken(req));
		return {
			action,
			lotId,
			pausedAt: pausedAt?.toISOString() ?? null,
			closesAt: closesAt?.toISOString() ?? null,
			pauseDurationSeconds,
		};
	});
}
