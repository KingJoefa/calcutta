import { NextRequest, NextResponse } from "next/server";
import { AuctionError } from "@/lib/auction";
import { getWsServer } from "@/server/wsServer";

/** Runs an auction action and turns rule violations into `{ error }` responses. */
export async function respondWith(label: string, action: () => Promise<Record<string, unknown>>) {
	try {
		return NextResponse.json({ ok: true, ...(await action()) });
	} catch (err) {
		if (err instanceof AuctionError) {
			return NextResponse.json({ error: err.message }, { status: err.status });
		}
		console.error(`${label} failed:`, err);
		return NextResponse.json({ error: "Internal error" }, { status: 500 });
	}
}

export async function readJsonObject(req: NextRequest): Promise<Record<string, unknown>> {
	const body: unknown = await req.json().catch(() => null);
	if (!body || typeof body !== "object") throw new AuctionError("Invalid payload");
	return body as Record<string, unknown>;
}

/** The action is already committed, so a realtime failure must not fail the request. */
export function notify(eventId: string, type: string, payload: unknown) {
	try {
		getWsServer().broadcast(eventId, type, payload);
	} catch (err) {
		console.error("Realtime broadcast failed:", err);
	}
}
