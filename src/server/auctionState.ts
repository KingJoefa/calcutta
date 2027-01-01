import type { Lot, Team } from "@/generated/prisma";
import { prisma } from "@/lib/prisma";

const lotView = (lot: Lot & { team: Team }) => ({
	id: lot.id,
	orderIndex: lot.orderIndex,
	status: lot.status,
	currentBidCents: lot.currentBidCents,
	highBidderId: lot.highBidderId,
	acceptedBidderId: lot.acceptedBidderId,
	openedAt: lot.openedAt?.toISOString() ?? null,
	closesAt: lot.closesAt?.toISOString() ?? null,
	pausedAt: lot.pausedAt?.toISOString() ?? null,
	pauseDurationSeconds: lot.pauseDurationSeconds,
	team: {
		id: lot.team.id,
		name: lot.team.name,
		seed: lot.team.seed,
		region: lot.team.region,
		bracket: lot.team.bracket,
	},
});

/** Everything the auction screens show. */
export type AuctionState = NonNullable<Awaited<ReturnType<typeof readState>>>;

/** The latest load per event. After a change every viewer asks for the same version at once. */
const shared = new Map<string, { version: number; load: ReturnType<typeof readState> }>();
const MAX_SHARED = 50;

/**
 * Loads an event for its screens: null when it does not exist, "unchanged" when it is still at
 * `knownVersion`. The version is read before everything else, so a change that lands while the
 * rest loads leaves the label too old, never too new, and the next poll picks the change up.
 */
export async function loadAuctionState(eventId: string, knownVersion?: string | null) {
	const current = await prisma.event.findUnique({ where: { id: eventId }, select: { version: true } });
	if (!current) return null;
	const { version } = current;
	if (String(version) === knownVersion) return "unchanged";

	const latest = shared.get(eventId);
	if (latest?.version === version) return latest.load;

	const load = readState(eventId, version);
	shared.delete(eventId);
	shared.set(eventId, { version, load });
	if (shared.size > MAX_SHARED) shared.delete(shared.keys().next().value!); // the longest unchanged
	load.catch(() => {
		if (shared.get(eventId)?.load === load) shared.delete(eventId);
	});
	return load;
}

async function readState(eventId: string, version: number) {
	const [event, players, lots, bids] = await Promise.all([
		prisma.event.findUnique({ where: { id: eventId }, include: { ruleSet: true } }),
		prisma.player.findMany({ where: { eventId } }),
		prisma.lot.findMany({ where: { eventId }, include: { team: true, sale: true }, orderBy: { orderIndex: "asc" } }),
		prisma.bid.findMany({ where: { eventId }, orderBy: { createdAt: "desc" }, take: 50 }),
	]);
	if (!event) return null;

	const playerNames = new Map(players.map((p) => [p.id, p.name]));
	const nameOf = (playerId: string) => playerNames.get(playerId) ?? "Unknown";
	const currentLot = lots.find((l) => l.status === "open") ?? lots.find((l) => l.status === "pending");
	const openLot = currentLot?.status === "open" ? currentLot : null;

	return {
		version,
		event: { id: event.id, name: event.name, status: event.status },
		ruleSet: event.ruleSet && {
			minIncrementCents: event.ruleSet.minIncrementCents,
			auctionTimerSeconds: event.ruleSet.auctionTimerSeconds,
			antiSnipeExtensionSeconds: event.ruleSet.antiSnipeExtensionSeconds,
			intermissionSeconds: event.ruleSet.intermissionSeconds,
		},
		players: players.map(({ id, name, handle }) => ({ id, name, handle })),
		lots: lots.map(lotView),
		currentLot: currentLot ? lotView(currentLot) : null,
		// Only the open team's bids
		recentBids: bids.flatMap((b) =>
			b.lotId === openLot?.id
				? [{
						id: b.id,
						lotId: b.lotId,
						playerId: b.playerId,
						playerName: nameOf(b.playerId),
						amountCents: b.amountCents,
						createdAt: b.createdAt.toISOString(),
						teamName: openLot.team.name,
					}]
				: [],
		),
		// Newest first. The sale holds the exact winning bid.
		soldLots: lots
			.flatMap((l) => (l.status === "sold" && l.sale ? [{ ...l.sale, teamName: l.team.name }] : []))
			.sort((a, b) => b.finalizedAt.getTime() - a.finalizedAt.getTime())
			.map((s) => ({
				lotId: s.lotId,
				teamName: s.teamName,
				playerId: s.playerId,
				playerName: nameOf(s.playerId),
				amountCents: s.amountCents,
				soldAt: s.finalizedAt.toISOString(),
			})),
	};
}
