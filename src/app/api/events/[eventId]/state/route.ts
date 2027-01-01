import { NextRequest, NextResponse } from "next/server";
import { loadAuctionState } from "@/server/auctionState";

export const dynamic = "force-dynamic";

/** `?v=N` asks for changes since version N; the answer is 204 when there are none. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
	try {
		const { eventId } = await params;
		const state = await loadAuctionState(eventId, req.nextUrl.searchParams.get("v"));
		if (!state) return NextResponse.json({ error: "Event not found" }, { status: 404 });
		return state === "unchanged" ? new NextResponse(null, { status: 204 }) : NextResponse.json(state);
	} catch (err) {
		console.error("Load state failed:", err);
		return NextResponse.json({ error: "Internal error" }, { status: 500 });
	}
}
