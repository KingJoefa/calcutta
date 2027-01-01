import { NextRequest } from "next/server";
import { sellLot } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ lotId: string }> }) {
	return respondWith("Sell lot", async () => {
		const { lotId } = await params;
		const { saleId, nextLotId } = await sellLot(lotId, readHostToken(req));
		return { lotId, saleId, nextLotId };
	});
}
