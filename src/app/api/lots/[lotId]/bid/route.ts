import { NextRequest } from "next/server";
import { placeBid } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { readJsonObject, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ lotId: string }> }) {
	return respondWith("Place bid", async () => {
		const { lotId } = await params;
		const { playerId, amountCents, token } = await readJsonObject(req);
		const { bidId } = await placeBid(lotId, readHostToken(req), {
			playerId,
			amountCents,
			token,
		});
		return { bidId };
	});
}
