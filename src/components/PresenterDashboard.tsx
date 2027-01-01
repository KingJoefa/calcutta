"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuction } from "../client/useAuction";
import { useLotClock } from "../client/useLotClock";
import type { AuctionState } from "../server/auctionState";
import { audienceHref, presenterHref, resultsHref } from "../lib/auctionLinks";
import { parseList, parseTeam } from "../lib/eventForm";
import { money, parseDollars, plural } from "../lib/format";
import { HOST_TOKEN_HEADER } from "../lib/hostHeader";
import { PRICE_MOVED, priceJustMoved } from "../lib/quickBids";
import { monitoredFetch } from "../lib/monitoring";
import { MonitoringDashboard } from "./MonitoringDashboard";
import { PlayerLinks } from "./PlayerLinks";
import { SiteHeader } from "./SiteHeader";
import { Clock, PriceSlab, TeamPanel, teamStyle } from "./Stage";
import { TeamRow } from "./TeamRow";
import styles from "./PresenterDashboard.module.css";

const STEPS = [100, 500, 1000, 2500];

export function PresenterDashboard({
	eventId,
	hostToken,
	initialState,
}: {
	eventId: string;
	hostToken: string;
	initialState: AuctionState;
}) {
	/** What the host typed; null follows the lowest allowed bid as the price moves. */
	const [typed, setTyped] = useState<string | null>(null);
	const [openerId, setOpenerId] = useState<string | null>(null);
	const priceMovedAt = useRef(-Infinity);
	const { state, status, secondsUntilNext, skipBreak } = useAuction(eventId, initialState, (message) => {
		if (message.type === "bid_placed" || message.type === "undo_last") priceMovedAt.current = performance.now();
		if (message.type === "lot_opened" || message.type === "lot_sold" || message.type === "undo_last") {
			setTyped(null);
			setOpenerId(null);
		}
	});
	const lot = state.currentLot;
	const seconds = useLotClock(lot);
	const debug = useSearchParams().has("debug");
	const [teamList, setTeamList] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const isOpen = lot?.status === "open";
	const onBreak = secondsUntilNext !== null;
	const paused = isOpen && lot.pausedAt !== null;
	const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.name ?? "Unknown";
	const lowest = (isOpen ? lot.currentBidCents : 0) + (state.ruleSet?.minIncrementCents ?? 100);
	const amountCents = typed === null ? lowest : parseDollars(typed);
	const amountOk = amountCents !== null && amountCents >= lowest;
	const sold = state.soldLots;
	const biggest = sold.reduce<(typeof sold)[number] | null>((top, s) => (top && top.amountCents >= s.amountCents ? top : s), null);
	const unsold = state.lots.filter((l) => l.status !== "sold").length;

	const call = async (url: string, body: unknown, fallback: string) => {
		if (busy) return false;
		setBusy(true);
		setError(null);
		try {
			const res = await monitoredFetch(url, {
				method: "POST",
				headers: { "content-type": "application/json", [HOST_TOKEN_HEADER]: hostToken },
				body: JSON.stringify(body),
			});
			if (res.ok) return true;
			setError((await res.json().catch(() => ({}))).error || fallback);
		} catch {
			setError("We lost the connection, so we can’t tell if that went through. Check the screen before you try again.");
		} finally {
			setBusy(false);
		}
		return false;
	};

	const placeBid = async (playerId: string, tappedAt: number) => {
		if (!lot || !amountOk) return;
		if (typed === null && priceJustMoved(priceMovedAt.current, tappedAt)) {
			setError(PRICE_MOVED);
			return;
		}
		if (await call(`/api/lots/${lot.id}/bid`, { playerId, amountCents }, "That bid didn’t go through. Try again.")) setTyped(null);
	};
	const openTeam = async () => {
		if (!lot || !openerId || !amountOk) return;
		const opened = await call(`/api/lots/${lot.id}/open`, { playerId: openerId, openingBidCents: amountCents }, "The team didn’t open. Try again.");
		if (opened) setOpenerId(null);
	};
	const importTeams = async () => {
		const teams = parseList(teamList).map(parseTeam);
		if (await call(`/api/events/${eventId}/import-teams`, { teams }, "The teams weren’t added.")) window.location.reload();
	};

	const amountField = (
		<div className="field">
			<label htmlFor="amount">{isOpen ? "Bid amount" : "Opening bid"}</label>
			<div className={styles.amount}>
				<span aria-hidden="true">$</span>
				<input
					id="amount"
					className="input num"
					inputMode="decimal"
					autoComplete="off"
					value={typed ?? String(lowest / 100)}
					onChange={(e) => setTyped(e.target.value)}
					aria-describedby="amount-hint"
				/>
				<button type="button" className="chip" onClick={() => setTyped(null)}>Lowest</button>
			</div>
			<div className={styles.steps}>
				{STEPS.map((step) => (
					<button key={step} type="button" className="chip" aria-label={`Add ${money(step)}`} onClick={() => setTyped(String(((amountCents ?? lowest) + step) / 100))}>
						+{money(step)}
					</button>
				))}
			</div>
			<p id="amount-hint" className={amountOk ? "hint" : "bad"}>{money(lowest)} or more</p>
		</div>
	);

	return (
		<>
			<SiteHeader
				links={[
					{ label: "Host", href: presenterHref(eventId, hostToken), current: true },
					{ label: "Results", href: resultsHref(eventId, { hostToken }) },
				]}
			/>
			{status === "reconnecting" && <p role="status" className="notice">Lost the connection. Reconnecting, so prices may be out of date.</p>}
			<main className={styles.layout}>
				<div className={styles.left}>
					<div className={styles.title}>
						<h1>{state.event.name}</h1>
						<p className="hint">
							{sold.length} of {plural(state.lots.length, "team")} sold, {money(sold.reduce((sum, s) => sum + s.amountCents, 0))} in sales
						</p>
					</div>
					{lot && (
						<div className={styles.stage}>
							<TeamPanel as="h2" team={lot.team} top={`Team ${lot.orderIndex + 1} of ${state.lots.length}`} />
							{isOpen ? (
								<>
									<Clock seconds={seconds} calm={paused} label={paused ? "Paused" : seconds === 0 ? "Time’s up" : "Time left"} />
									<PriceSlab name={lot.highBidderId ? `${nameOf(lot.highBidderId)} leads` : "No bids yet"} price={money(lot.currentBidCents)} />
								</>
							) : lot.status === "sold" ? (
								<>
									<PriceSlab name={`Sold to ${nameOf(lot.highBidderId)}`} price={money(lot.currentBidCents)} />
									<Clock calm label="Break ends in" seconds={secondsUntilNext} />
								</>
							) : (
								<p className={styles.ready}>Up next. Open the bidding when everyone’s ready.</p>
							)}
						</div>
					)}
					{!lot && biggest && (
						<div className={styles.finale} style={teamStyle(biggest.teamName)}>
							<p>Biggest buy of the night</p>
							<p className="display">{biggest.teamName}</p>
							<p><strong>{biggest.playerName}</strong> paid <strong className="num">{money(biggest.amountCents)}</strong></p>
						</div>
					)}
				</div>

				<div className={styles.controls}>
					{error && (
						<p role="alert" className="notice">
							{error} <button type="button" onClick={() => setError(null)}>Dismiss</button>
						</p>
					)}

					{state.lots.length === 0 ? (
						<section>
							<h2 className="display">Add the teams</h2>
							<div className="field">
								<label htmlFor="team-list">One team per line</label>
								<textarea id="team-list" className="input" rows={8} value={teamList} onChange={(e) => setTeamList(e.target.value)} placeholder={"Buffalo Bills (AFC #2)\nChicago Bears (NFC #2)"} />
								<p className="hint">They’ll come up for bid in random order.</p>
							</div>
							<button type="button" className="btn btn-hot" disabled={busy || !teamList.trim()} onClick={() => void importTeams()}>Add teams</button>
						</section>
					) : isOpen ? (
						<section>
							<button type="button" className={seconds === 0 ? "btn btn-hot" : "btn"} disabled={busy || !lot.highBidderId} onClick={() => void call(`/api/lots/${lot.id}/accept`, {}, "The team wasn’t sold.")}>
								{!lot.highBidderId ? "No bids yet" : `${seconds === 0 ? "Sell" : "Sell now"} to ${nameOf(lot.highBidderId)} for ${money(lot.currentBidCents)}`}
							</button>
							<div className={styles.pair}>
								<button type="button" className="btn" disabled={busy} onClick={() => void call(`/api/lots/${lot.id}/pause`, {}, "The clock didn’t change.")}>
									{paused ? "Restart clock" : "Pause clock"}
								</button>
								<button type="button" className="btn" disabled={busy} onClick={() => void call(`/api/events/${eventId}/undo`, {}, "Nothing was undone.")}>
									Undo last bid
								</button>
							</div>
							<div className={styles.group}>
								<h2>Bid for someone</h2>
								{paused ? <p className="hint">Restart the clock to take bids.</p> : (
									<>
										{amountField}
										<div role="group" aria-label="Place this bid for" className={styles.players}>
											{state.players.map((p) => (
												<button key={p.id} type="button" className="chip" disabled={busy || !amountOk} onClick={(e) => void placeBid(p.id, e.timeStamp)}>
													{p.name}
												</button>
											))}
										</div>
										<p className="hint">Tap a name to bid {amountOk ? money(amountCents) : "once the amount is high enough"}.</p>
									</>
								)}
							</div>
						</section>
					) : onBreak ? (
						<section>
							<button type="button" className="btn btn-hot" onClick={skipBreak}>Skip the break</button>
							<button type="button" className="btn" disabled={busy} onClick={() => void call(`/api/events/${eventId}/undo`, {}, "Nothing was undone.")}>Undo last sale</button>
						</section>
					) : lot ? (
						<section>
							<h2 className="display">Who makes the first bid?</h2>
							<div role="group" aria-label="First bidder" className={styles.players}>
								{state.players.map((p) => (
									<button key={p.id} type="button" className="chip" aria-pressed={openerId === p.id} onClick={() => setOpenerId(openerId === p.id ? null : p.id)}>
										{p.name}
									</button>
								))}
							</div>
							{amountField}
							<button type="button" className="btn btn-hot" disabled={busy || !openerId || !amountOk} onClick={() => void openTeam()}>
								{!openerId ? "Choose the first bidder" : amountOk ? `Open with ${nameOf(openerId)} at ${money(amountCents)}` : `${money(lowest)} or more`}
							</button>
							{sold.length > 0 && (
								<button type="button" className="btn" disabled={busy} onClick={() => void call(`/api/events/${eventId}/undo`, {}, "Nothing was undone.")}>Undo last sale</button>
							)}
						</section>
					) : (
						<section>
							<h2 className="display">Every team is sold</h2>
							<p>Check the payouts now. As games finish, enter the winners on the results page and the balances update.</p>
							<a href={resultsHref(eventId, { hostToken })} className="btn btn-hot">Go to results</a>
							<button type="button" className="btn" disabled={busy} onClick={() => void call(`/api/events/${eventId}/undo`, {}, "Nothing was undone.")}>Undo last sale</button>
						</section>
					)}
				</div>

				<div className={styles.boards}>
					<PlayerLinks
						hostToken={hostToken}
						eventId={eventId}
						startOpen={sold.length === 0 && !isOpen}
						hostHref={presenterHref(eventId, hostToken)}
						watchHref={audienceHref(eventId)}
					/>
					{isOpen && (
						<section>
							<h2>Bids on this team</h2>
							{state.recentBids.length ? (
								<ol className={styles.bids}>
									{state.recentBids.slice(0, 8).map((b) => <li key={b.id}><span>{b.playerName}</span><span className="num">{money(b.amountCents)}</span></li>)}
								</ol>
							) : <p className="hint">None yet.</p>}
						</section>
					)}
					<section>
						<h2><span>Sold</span> <span className="num">{plural(unsold, "team")} left</span></h2>
						{sold.length ? (
							<ul>{sold.map((s) => <TeamRow key={s.lotId} name={s.teamName} detail={s.playerName} value={money(s.amountCents)} />)}</ul>
						) : <p className="hint">Teams land here as they sell.</p>}
					</section>
				</div>
			</main>
			{debug && <MonitoringDashboard />}
		</>
	);
}
