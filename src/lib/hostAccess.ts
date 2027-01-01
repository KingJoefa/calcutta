import { HOST_TOKEN_HEADER } from "@/lib/hostHeader";
import { validateHostToken } from "@/lib/playerToken";

export const HOST_REQUIRED = "Only the host can do that. Open your host link and try again.";

export const readHostToken = (req: Request) => req.headers.get(HOST_TOKEN_HEADER)?.trim() || null;

export const isHostRequest = (req: Request, eventId: string) =>
	validateHostToken({ eventId, token: readHostToken(req) });

/** The host key from a page URL, or null when it is missing or not valid for this event. */
export function readHostKey(eventId: string, value: string | string[] | undefined): string | null {
	const token = typeof value === "string" ? value.trim() : "";
	return validateHostToken({ eventId, token }) ? token : null;
}
