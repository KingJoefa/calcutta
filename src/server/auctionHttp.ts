import { NextRequest, NextResponse } from "next/server";
import { AuctionError } from "@/lib/auctionError";

/** Runs an auction action and turns rule violations into `{ error }` responses. */
export async function respondWith(label: string, action: () => Promise<Record<string, unknown>>) {
	try {
		return NextResponse.json({ ok: true, ...(await action()) });
	} catch (err) {
		if (err instanceof AuctionError) {
			return NextResponse.json({ error: err.message }, { status: err.status });
		}
		console.error(`${label} failed:`, err);
		return NextResponse.json({ error: "Something went wrong on our side. Refresh the page, then try again." }, { status: 500 });
	}
}

export async function readJsonObject(req: NextRequest): Promise<Record<string, unknown>> {
	const body: unknown = await req.json().catch(() => null);
	if (!body || typeof body !== "object") throw new AuctionError("Invalid payload");
	return body as Record<string, unknown>;
}
