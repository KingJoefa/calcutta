import { NextRequest } from "next/server";
import { readHostToken } from "@/lib/hostAccess";
import { savePayoutRounds } from "@/lib/tournamentResults";
import { readJsonObject, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
	return respondWith("Save payouts", async () => {
		const { eventId } = await params;
		const { rounds } = await readJsonObject(req);
		return savePayoutRounds(eventId, readHostToken(req), rounds);
	});
}
