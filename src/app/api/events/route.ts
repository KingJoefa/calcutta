import { NextRequest } from "next/server";
import { audienceHref, hostAudienceHref, presenterHref } from "@/lib/auctionLinks";
import { createEvent } from "@/lib/createEvent";
import { generateHostToken } from "@/lib/playerToken";
import { readJsonObject, respondWith } from "@/server/auctionHttp";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
	return respondWith("Create event", async () => {
		// Fails before anything is saved when this server cannot sign links
		generateHostToken("startup-check");

		const { id } = await createEvent(await readJsonObject(req));
		const { origin } = new URL(req.url);
		const hostToken = generateHostToken(id);
		return {
			host: `${origin}${hostAudienceHref(id, hostToken)}`,
			presenter: `${origin}${presenterHref(id, hostToken)}`,
			audience: `${origin}${audienceHref(id)}`,
			eventId: id,
			hostToken,
		};
	});
}
