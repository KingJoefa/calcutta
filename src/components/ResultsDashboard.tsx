import type { CSSProperties } from "react";
import type { PayoutBasis } from "../lib/payout";
import type { OwnerBreakdown, ResultsSummary, TopSale } from "../lib/results";
import type { settleEvent } from "../lib/settlement";
import { money, plural } from "../lib/format";
import { roundsFitTeams } from "../lib/tournaments";
import { PayoutEditor } from "./PayoutEditor";
import { ResultsEntry, SettlementTable } from "./Settlement";
import { SiteHeader } from "./SiteHeader";
import { teamStyle } from "./Stage";
import { TeamRow } from "./TeamRow";
import styles from "./ResultsDashboard.module.css";

export function ResultsDashboard({
	auctionHref,
	resultsHref,
	eventId,
	eventName,
	summary,
	owners,
	topSales,
	hostToken,
	settlement,
	payoutBasis,
	playerNames,
	teams,
	allTeams,
}: {
	auctionHref: string;
	resultsHref: string;
	eventId: string;
	eventName: string;
	summary: ResultsSummary;
	owners: OwnerBreakdown[];
	topSales: TopSale[];
	hostToken: string | null;
	settlement: ReturnType<typeof settleEvent>;
	payoutBasis: PayoutBasis;
	playerNames: Record<string, string>;
	teams: Array<{ id: string; name: string }>;
	allTeams: Array<{ teamName: string; ownerName: string | null; priceCents: number | null }>;
}) {
	const { rounds, wins } = settlement;
	const unsold = allTeams.filter((team) => team.ownerName === null);
	const biggestShare = Math.max(1, ...rounds.map((round) => round.basisPoints));
	const buyIns = summary.potCents - summary.totalSalesCents;
	const hasWins = Object.values(wins).some((won) => won.length > 0);

	return (
		<>
			<SiteHeader
				links={[
					{ label: hostToken ? "Host" : "Auction", href: auctionHref },
					{ label: "Results", href: resultsHref, current: true },
				]}
			/>
			<main>
				<section className={styles.pot} style={topSales[0] && teamStyle(topSales[0].teamName)}>
					<div>
						<h1>{eventName}</h1>
						<p className={`display ${styles.total}`}>{money(summary.potCents)}</p>
						<p>
							in the pot{buyIns > 0 && `, including ${money(buyIns)} in buy-ins`}.{" "}
							{summary.allSold
								? `All ${summary.totalTeams} teams are sold.`
								: `${summary.soldCount} of ${plural(summary.totalTeams, "team")} sold so far.`}
						</p>
					</div>
					{topSales.length > 0 && (
						<div>
							<h2>Biggest buys</h2>
							<ol className={styles.top}>
								{topSales.map((sale) => (
									<li key={sale.teamName}>
										<span className="display">{money(sale.amountCents)}</span>
										<span><strong>{sale.teamName}</strong>{sale.playerName}</span>
									</li>
								))}
							</ol>
						</div>
					)}
				</section>

				<div className={styles.body}>
					<section aria-labelledby="standings">
						<h2 id="standings" className="display">Standings</h2>
						<p className={styles.intro}>
							{hasWins
								? "Balance is what each player has won minus what they spent, buy-in included. Settle up with each other directly."
								: "No results yet, so each balance is what that player has spent, buy-in included. It goes up when their teams win."}
						</p>
						<SettlementTable players={settlement.players} names={playerNames} paidCents={settlement.paidCents} remainingCents={settlement.remainingCents} />
						<a href={`/api/events/${eventId}/recap`} className={`btn ${styles.download}`}>Download spreadsheet</a>
					</section>

					{hostToken && rounds.length > 0 && (
						<section aria-labelledby="enter-results">
							<h2 id="enter-results" className="display">Enter results</h2>
							{!roundsFitTeams(rounds, teams.length) && (
								<p role="alert" className="notice">The payout rounds don’t match the number of teams, so some results can’t be entered. <a href="#payouts">Change the payouts</a> first.</p>
							)}
							<p className={styles.intro}>Tick each round a team has won, then save. Everyone’s balance updates.</p>
							<ResultsEntry eventId={eventId} hostToken={hostToken} teams={teams} rounds={rounds} savedWins={wins} reloadHref={resultsHref} />
						</section>
					)}

					<section aria-labelledby="owners">
						<h2 id="owners" className="display">Who owns who</h2>
						<div className={styles.owners}>
							{owners.map((owner) => (
								<div key={owner.playerId}>
									<h3><span>{owner.name}</span> <span className="num">{owner.teamCount > 0 ? `${money(owner.totalSpendCents)} on ${plural(owner.teamCount, "team")}` : ""}</span></h3>
									{owner.teams.length ? (
										<ul>{owner.teams.map((team) => <TeamRow key={team.teamId} name={team.teamName} value={money(team.amountCents)} />)}</ul>
									) : <p className="hint">No teams yet.</p>}
								</div>
							))}
							{unsold.length > 0 && (
								<div>
									<h3><span>Not sold yet</span> <span className="num">{unsold.length}</span></h3>
									<ul>{unsold.map((team, i) => <TeamRow key={`${team.teamName}-${i}`} name={team.teamName} />)}</ul>
								</div>
							)}
						</div>
					</section>

					<section aria-labelledby="payouts">
						<h2 id="payouts" className="display">What a win pays</h2>
						{rounds.length === 0 ? <p className="hint">This auction has no payouts set.</p> : (
							<>
								<p className={styles.intro}>
									{payoutBasis === "total_pot"
										? summary.allSold ? "Each winning team earns its owner this much." : "Based on the pot so far. It grows with every sale."
										: "Each winning team earns its owner this share of the price they paid."}
								</p>
								<dl className={styles.rounds}>
									{rounds.map((round) => (
										<div key={round.key} style={{ "--share": `${(round.basisPoints / biggestShare) * 100}%` } as CSSProperties}>
											<dt>
												<strong>{round.label}</strong>
												{round.winners !== null && <span>{plural(round.winners, "winner")}, {round.basisPoints / 100}%{round.winners > 1 ? " each" : ""}</span>}
											</dt>
											<dd className="display">
												{payoutBasis === "total_pot" ? money(Math.floor((summary.potCents * round.basisPoints) / 10_000)) : `${round.basisPoints / 100}%`}
											</dd>
										</div>
									))}
								</dl>
							</>
						)}
						{hostToken && Object.keys(wins).length === 0 && (
							<details className={styles.edit} open={!roundsFitTeams(rounds, teams.length)}>
								<summary>Change the payouts</summary>
								<p className={styles.intro}>Tell your players first. Payouts lock once you save results.</p>
								<PayoutEditor eventId={eventId} hostToken={hostToken} teamCount={teams.length} savedRounds={rounds} reloadHref={resultsHref} />
							</details>
						)}
					</section>
				</div>
			</main>
		</>
	);
}
