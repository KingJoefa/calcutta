import { NextRequest } from "next/server";
import { openLot } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { readJsonObject, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ lotId: string }> }) {
	return respondWith("Open lot", async () => {
		const { lotId } = await params;
		const { playerId, openingBidCents } = await readJsonObject(req);
		const { bidId } = await openLot(lotId, readHostToken(req), { playerId, openingBidCents });
		return { lotId, bidId };
	});
}
