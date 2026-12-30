import { NextRequest } from "next/server";
import { importTeams } from "@/lib/auction";
import { readHostToken } from "@/lib/hostAccess";
import { readJsonObject, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
	return respondWith("Import teams", async () => {
		const { teams } = await readJsonObject(req);
		return importTeams((await params).eventId, readHostToken(req), teams);
	});
}
