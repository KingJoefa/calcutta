import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
	_req: NextRequest,
	{ params }: { params: Promise<{ eventId: string }> },
) {
	try {
		const { eventId } = await params;
		const [event, players, lots, bids] = await Promise.all([
			prisma.event.findUnique({
				where: { id: eventId },
				include: { ruleSet: true },
			}),
			prisma.player.findMany({ where: { eventId } }),
			prisma.lot.findMany({
				where: { eventId },
				include: { team: true, sale: true },
				orderBy: { orderIndex: "asc" },
			}),
			prisma.bid.findMany({
				where: { eventId },
				orderBy: { createdAt: "desc" },
				take: 50, // Last 50 bids
			}),
		]);

		if (!event) {
			return NextResponse.json({ error: "Event not found" }, { status: 404 });
		}

		const currentLot =
			lots.find((l) => l.status === "open") ??
			lots.find((l) => l.status === "pending");

		// Every open screen polls this route, so names come from the rows above, not from more queries.
		const playerNames = new Map(players.map((p) => [p.id, p.name]));
		const nameOf = (playerId: string) => playerNames.get(playerId) ?? "Unknown";

		// The sale holds the exact winning bid
		const soldLots = lots
			.flatMap((l) => (l.status === "sold" && l.acceptedBidderId && l.sale ? [{ ...l.sale, teamName: l.team.name }] : []))
			.sort((a, b) => b.finalizedAt.getTime() - a.finalizedAt.getTime());

		// Filter bids: only show bids for current lot (if open), or empty if no current lot
		const openLot = currentLot?.status === "open" ? currentLot : null;
		const filteredBids = openLot ? bids.filter((b) => b.lotId === openLot.id) : [];

		return NextResponse.json({
			event: {
				id: event.id,
				name: event.name,
				status: event.status,
			},
			ruleSet: event.ruleSet,
			players: players.map((p) => ({
				id: p.id,
				name: p.name,
				handle: p.handle,
			})),
			lots: lots.map((l) => ({
				id: l.id,
				orderIndex: l.orderIndex,
				status: l.status,
				currentBidCents: l.currentBidCents,
				highBidderId: l.highBidderId,
				acceptedBidderId: l.acceptedBidderId,
				openedAt: l.openedAt?.toISOString(),
				closesAt: l.closesAt?.toISOString(),
				pausedAt: l.pausedAt?.toISOString() ?? null,
				pauseDurationSeconds: l.pauseDurationSeconds,
				team: {
					id: l.team.id,
					name: l.team.name,
					seed: l.team.seed,
					region: l.team.region,
					bracket: l.team.bracket,
				},
			})),
			currentLot: currentLot
				? {
						id: currentLot.id,
						orderIndex: currentLot.orderIndex,
						status: currentLot.status,
						currentBidCents: currentLot.currentBidCents,
						highBidderId: currentLot.highBidderId,
						acceptedBidderId: currentLot.acceptedBidderId,
						openedAt: currentLot.openedAt?.toISOString(),
						closesAt: currentLot.closesAt?.toISOString(),
						pausedAt: currentLot.pausedAt?.toISOString() ?? null,
						pauseDurationSeconds: currentLot.pauseDurationSeconds,
						team: {
							id: currentLot.team.id,
							name: currentLot.team.name,
							seed: currentLot.team.seed,
							region: currentLot.team.region,
							bracket: currentLot.team.bracket,
						},
					}
				: null,
			recentBids: filteredBids.map((b) => ({
				id: b.id,
				lotId: b.lotId,
				playerId: b.playerId,
				playerName: nameOf(b.playerId),
				amountCents: b.amountCents,
				createdAt: b.createdAt.toISOString(),
				teamName: openLot?.team.name,
			})),
			soldLots: soldLots.map((s) => ({
				lotId: s.lotId,
				teamName: s.teamName,
				playerId: s.playerId,
				playerName: nameOf(s.playerId),
				amountCents: s.amountCents,
				soldAt: s.finalizedAt.toISOString(),
			})),
		});
	} catch (err) {
		console.error(err);
		return NextResponse.json({ error: "Internal error" }, { status: 500 });
	}
}

