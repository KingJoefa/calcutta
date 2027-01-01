import { EventNotFound } from "@/components/MessagePage";
import { prisma } from "../../../../lib/prisma";
import { HostKeyKeeper } from "../../../../components/HostKeyKeeper";
import { ResultsDashboard } from "../../../../components/ResultsDashboard";
import { buildOwnerBreakdown, buildResultsSummary, buildTopSales } from "../../../../lib/results";
import { audienceHref, presenterHref, resultsHref, type Invite } from "../../../../lib/auctionLinks";
import { readHostKey } from "../../../../lib/hostAccess";
import { settleEvent } from "../../../../lib/settlement";
import { validatePlayerToken } from "../../../../lib/playerToken";

export const metadata = { title: "Results" };
export const dynamic = "force-dynamic";

async function getResultsData(eventId: string) {
	const [event, players, lots, sales, ledger, teamResults] = await prisma.$transaction([
		prisma.event.findUnique({
			where: { id: eventId },
			include: { ruleSet: true },
		}),
		prisma.player.findMany({ where: { eventId } }),
		prisma.lot.findMany({
			where: { eventId },
			include: { team: true },
			orderBy: { orderIndex: "asc" },
		}),
		prisma.sale.findMany({
			where: { eventId },
			include: { player: true, lot: { include: { team: true } } },
			orderBy: { finalizedAt: "desc" },
		}),
		prisma.ledgerEntry.findMany({ where: { eventId } }),
		prisma.teamResult.findMany({ where: { eventId } }),
	]);

	if (!event) return null;

	const summary = buildResultsSummary({
		lots,
		sales,
		ledger,
		ruleSet: event.ruleSet,
	});

	const owners = buildOwnerBreakdown({
		players,
		sales,
	});

	const topSales = buildTopSales({ sales });

	const allTeams = lots.map((lot) => {
		const sale = sales.find((s) => s.lotId === lot.id);
		const owner = sale ? players.find((p) => p.id === sale.playerId) : null;
		return {
			teamName: lot.team.name,
			ownerName: owner?.name ?? null,
			priceCents: sale?.amountCents ?? null,
		};
	});

	return {
		event,
		settlement: settleEvent({ ruleSet: event.ruleSet, sales, ledger, teamResults }),
		playerNames: Object.fromEntries(players.map((p) => [p.id, p.name])),
		teams: lots.map((lot) => ({ id: lot.team.id, name: lot.team.name })),
		summary,
		owners,
		topSales,
		allTeams,
	};
}

export default async function ResultsPage({
	params,
	searchParams,
}: {
	params: Promise<{ eventId: string }>;
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const { eventId } = await params;
	const data = await getResultsData(eventId);
	if (!data) {
		return <EventNotFound />;
	}

	// Link back to the screen this viewer came from: host dashboard, own invite, or view-only.
	const { hostKey, player, token } = await searchParams;
	const hostToken = readHostKey(eventId, hostKey);
	const invite: Invite | null =
		typeof player === "string" && typeof token === "string" && validatePlayerToken({ eventId, playerId: player, token })
			? { playerId: player, token }
			: null;

	const { settlement } = data;
	const ownHref = resultsHref(eventId, hostToken ? { hostToken } : invite);
	return (
		<>
		<HostKeyKeeper eventId={eventId} hostToken={hostToken} />
		<ResultsDashboard
			auctionHref={hostToken ? presenterHref(eventId, hostToken) : audienceHref(eventId, invite)}
			resultsHref={ownHref}
			hostToken={hostToken}
			settlement={settlement}
			payoutBasis={data.event.ruleSet?.payoutBasis ?? "total_pot"}
			playerNames={data.playerNames}
			teams={data.teams}
			eventId={eventId}
			eventName={data.event.name}
			summary={data.summary}
			owners={data.owners}
			topSales={data.topSales}
			allTeams={data.allTeams}
		/>
		</>
	);
}
