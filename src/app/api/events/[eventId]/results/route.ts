import { NextRequest } from "next/server";
import { readHostToken } from "@/lib/hostAccess";
import { saveResults } from "@/lib/tournamentResults";
import { readJsonObject, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
	return respondWith("Save results", async () => {
		const { eventId } = await params;
		const { wins } = await readJsonObject(req);
		return saveResults(eventId, readHostToken(req), wins);
	});
}
