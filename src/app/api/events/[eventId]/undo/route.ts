import { NextRequest } from "next/server";
import { undoLast } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { notify, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
	return respondWith("Undo", async () => {
		const { eventId } = await params;
		const undone = await undoLast(eventId, readHostToken(req));
		notify(eventId, "undo_last", undone);
		return undone;
	});
}
