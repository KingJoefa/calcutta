import { NextRequest } from "next/server";
import { sellLot } from "@/lib/auction";
import { notify, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ lotId: string }> }) {
	return respondWith("Sell lot", async () => {
		const { lotId } = await params;
		const { eventId, ...sold } = await sellLot(lotId);
		notify(eventId, "lot_sold", sold);
		return { lotId, saleId: sold.saleId, nextLotId: sold.nextLotId };
	});
}
