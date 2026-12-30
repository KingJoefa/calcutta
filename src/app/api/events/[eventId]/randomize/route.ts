import { NextRequest } from "next/server";
import { randomizeOrder } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
	return respondWith("Randomize", async () => randomizeOrder((await params).eventId, readHostToken(req)));
}
