import { NextRequest } from "next/server";
import { openLot } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { notify, readJsonObject, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ lotId: string }> }) {
	return respondWith("Open lot", async () => {
		const { lotId } = await params;
		const { playerId, openingBidCents } = await readJsonObject(req);
		const { eventId, bidId, closesAt, ...bid } = await openLot(lotId, readHostToken(req), { playerId, openingBidCents });
		notify(eventId, "lot_opened", { lotId, open: true, closesAt: closesAt.toISOString() });
		notify(eventId, "bid_placed", { ...bid, closesAt: closesAt.toISOString() });
		return { lotId, bidId };
	});
}
