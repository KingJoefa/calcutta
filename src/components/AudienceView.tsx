"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuction } from "../client/useAuction";
import { useLotClock } from "../client/useLotClock";
import type { AuctionState } from "../server/auctionState";
import { audienceHref, hostAudienceHref, presenterHref, resolveBidderId, resultsHref } from "../lib/auctionLinks";
import { money, parseDollars, plural } from "../lib/format";
import { HOST_TOKEN_HEADER } from "../lib/hostHeader";
import { PRICE_MOVED, priceJustMoved, quickBids } from "../lib/quickBids";
import { SiteHeader } from "./SiteHeader";
import { Clock, PriceSlab, TeamPanel, teamStyle } from "./Stage";
import { TeamRow } from "./TeamRow";
import styles from "./AudienceView.module.css";

export function AudienceView({
	eventId,
	hostToken,
	initialState,
}: {
	eventId: string;
	hostToken: string | null;
	initialState: AuctionState;
}) {
	const searchParams = useSearchParams();
	const player = searchParams.get("player");
	const token = searchParams.get("token");
	const inviteKey = player && token ? `${player}/${token}` : null;
	const [checked, setChecked] = useState<{ key: string; valid: boolean } | null>(null);
	const inviteStatus = !inviteKey ? null : checked?.key !== inviteKey ? "checking" : checked.valid ? "valid" : "invalid";
	const invite = inviteStatus === "valid" ? { playerId: player!, token: token! } : null;

	const [selectedPlayerId, setSelectedPlayerId] = useState("");
	const [chosenCents, setChosenCents] = useState<number | null>(null);
	const [otherAmount, setOtherAmount] = useState<string | null>(null);
	/** Our last accepted bid, so it cannot be sent twice before the new price arrives. */
	const [acceptedCents, setAcceptedCents] = useState(0);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const priceMovedAt = useRef(-Infinity);

	const clearBid = () => {
		setChosenCents(null);
		setOtherAmount(null);
	};
	const { state, status, secondsUntilNext } = useAuction(eventId, initialState, (message) => {
		if (message.type === "bid_placed" || message.type === "undo_last") priceMovedAt.current = performance.now();
		if (message.type !== "bid_placed") setAcceptedCents(0);
		if (message.type === "lot_opened" || message.type === "lot_sold") {
			clearBid();
			setError(null);
			setSelectedPlayerId("");
		}
	});

	useEffect(() => {
		if (!inviteKey) return;
		let stale = false;
		const query = new URLSearchParams({ playerId: player!, token: token! });
		fetch(`/api/events/${eventId}/player-validate?${query}`)
			.then((res) => res.ok, () => false)
			.then((valid) => {
				if (!stale) setChecked({ key: inviteKey, valid });
			});
		return () => {
			stale = true;
		};
	}, [eventId, inviteKey, player, token]);

	const lot = state.currentLot;
	const seconds = useLotClock(lot);
	const isHost = hostToken !== null;
	const canBid = isHost || invite !== null;
	const bidderId = resolveBidderId(invite?.playerId ?? null, selectedPlayerId);
	const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.name;

	const incrementCents = state.ruleSet?.minIncrementCents ?? 100;
	const options = quickBids(lot?.currentBidCents ?? 0, incrementCents);
	const lowest = options[0];
	const typedCents = otherAmount === null ? null : parseDollars(otherAmount);
	// A choice that has been outbid falls back to the lowest allowed bid.
	const pickedCents = chosenCents !== null && chosenCents >= lowest ? chosenCents : null;
	const amountCents = otherAmount === null ? pickedCents ?? lowest : typedCents;
	const amountOk = amountCents !== null && amountCents >= lowest;

	const leading = invite !== null && lot?.status === "open" && lot.highBidderId === invite.playerId;
	const outbid = invite !== null && !leading && lot?.status === "open" && state.recentBids.some((b) => b.playerId === invite.playerId);
	const closed = lot?.status === "open" && seconds === 0;
	const paused = lot?.status === "open" && lot.pausedAt !== null;
	const sent = acceptedCents >= lowest;
	const winning = leading && pickedCents === null && otherAmount === null;

	const send = async (url: string, body: unknown, fallback: string) => {
		setSubmitting(true);
		setError(null);
		try {
			const res = await fetch(url, {
				method: "POST",
				headers: { "content-type": "application/json", ...(hostToken ? { [HOST_TOKEN_HEADER]: hostToken } : {}) },
				body: JSON.stringify(body),
			});
			if (res.ok) return true;
			setError((await res.json().catch(() => ({}))).error || fallback);
		} catch {
			setError("We lost the connection, so we can’t tell if that went through. Check the screen before you try again.");
		} finally {
			setSubmitting(false);
		}
		return false;
	};

	/** `tappedAt` is the event's own timestamp, on the same clock as `performance.now()`. */
	const bid = async (tappedAt: number) => {
		if (!lot || !bidderId || !amountOk || submitting) return;
		if (otherAmount === null && priceJustMoved(priceMovedAt.current, tappedAt)) {
			setError(PRICE_MOVED);
			return;
		}
		const body = { playerId: bidderId, amountCents, token: invite?.token };
		if (await send(`/api/lots/${lot.id}/bid`, body, "That bid didn’t go through. Try again.")) {
			setAcceptedCents(amountCents);
			clearBid();
		}
	};

	const sell = () => lot && send(`/api/lots/${lot.id}/accept`, {}, "The team wasn’t sold.");

	const sold = state.soldLots;
	const mine = invite ? sold.filter((s) => s.playerId === invite.playerId) : [];
	const mineCents = mine.reduce((sum, s) => sum + s.amountCents, 0);
	const sale = lot?.status === "sold" ? sold.find((s) => s.lotId === lot.id) : undefined;
	const wonIt = sale !== undefined && sale.playerId === invite?.playerId;
	const finished = !lot && state.lots.length > 0;
	// Alphabetical, so the order of sale stays a surprise.
	const toCome = state.lots
		.filter((l) => l.status === "pending" && (l.id !== lot?.id || sold.length === 0))
		.map((l) => l.team)
		.sort((a, b) => a.name.localeCompare(b.name));
	const announcement =
		lot?.status === "sold"
			? `${lot.team.name} sold to ${sale?.playerName ?? "the high bidder"} for ${money(lot.currentBidCents)}`
			: lot?.status === "open"
				? `${lot.team.name}. ${leading ? "You lead" : lot.highBidderId ? `${nameOf(lot.highBidderId)} leads` : "No bids yet"} at ${money(lot.currentBidCents)}`
				: "";
	const results = resultsHref(eventId, hostToken ? { hostToken } : invite);

	return (
		<>
			<SiteHeader
				links={[
					...(hostToken ? [{ label: "Host", href: presenterHref(eventId, hostToken) }] : []),
					{ label: "Auction", href: hostToken ? hostAudienceHref(eventId, hostToken) : audienceHref(eventId, invite), current: true },
					{ label: "Results", href: results },
				]}
			/>
			{status === "reconnecting" && <p role="status" className="notice">Lost the connection. Reconnecting, so prices may be out of date.</p>}
			{inviteStatus === "invalid" && (
				<p role="alert" className="notice">We couldn’t check your link, so you can watch but not bid. Refresh the page. If that doesn’t fix it, ask the host to send your link again.</p>
			)}
			<main className={styles.layout}>
				<div className={styles.stage} data-you={wonIt ? "won" : leading ? "leading" : undefined} style={lot ? teamStyle(lot.team.name) : undefined}>
					{lot?.status === "sold" ? (
						<>
							<TeamPanel team={lot.team} top={`Team ${lot.orderIndex + 1} of ${state.lots.length}`}>
								<p className={`display ${styles.sold}`}>{wonIt ? "Yours" : "Sold"}</p>
							</TeamPanel>
							<PriceSlab name={wonIt ? "You got them" : `To ${sale?.playerName ?? nameOf(lot.highBidderId) ?? "the high bidder"}`} price={money(sale?.amountCents ?? lot.currentBidCents)} />
							<div className={styles.next}><Clock calm label="Break ends in" seconds={secondsUntilNext} /></div>
						</>
					) : lot?.status === "open" ? (
						<>
							<TeamPanel team={lot.team} top={`Team ${lot.orderIndex + 1} of ${state.lots.length}`} />
							<Clock seconds={seconds} calm={paused} label={paused ? "Paused by the host" : closed ? "Time’s up" : "Time left"} />
							<PriceSlab name={leading ? "You lead" : outbid ? `${nameOf(lot.highBidderId)} outbid you` : lot.highBidderId ? `${nameOf(lot.highBidderId)} leads` : "No bids yet"} price={money(lot.currentBidCents)} />
							<div className={styles.bidBox}>
								{error && (
									<p role="alert" className="notice">
										{error} <button type="button" onClick={() => setError(null)}>Dismiss</button>
									</p>
								)}
								{!canBid ? (
									inviteStatus === "checking" ? <p>Checking your link…</p>
									: inviteStatus === null && <p>You’re watching. To bid, open the link your host sent you.</p>
								) : closed && !isHost ? (
									<p>{leading ? "You have the high bid. Waiting for the host to call it." : "Bidding is closed. Waiting for the host to call it."}</p>
								) : paused ? (
									<p>Bidding picks up when the host restarts the clock.</p>
								) : (
									<>
										{isHost && !invite && (
											<div className="field">
												<label htmlFor="bidder">Bid for</label>
												<select id="bidder" className="input" value={selectedPlayerId} onChange={(e) => setSelectedPlayerId(e.target.value)}>
													<option value="">Choose a player</option>
													{state.players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
												</select>
											</div>
										)}
										<div className={styles.amounts} role="group" aria-label="Bid amount">
											{options.map((cents) => (
												<button key={cents} type="button" className="chip num" aria-pressed={otherAmount === null && (pickedCents ?? (winning ? null : lowest)) === cents} onClick={() => { setOtherAmount(null); setChosenCents(cents); }}>
													{money(cents)}
												</button>
											))}
											<button type="button" className="chip" aria-pressed={otherAmount !== null} onClick={() => { setChosenCents(null); setOtherAmount(otherAmount === null ? "" : null); }}>
												Other
											</button>
										</div>
										{otherAmount !== null && (
											<div className="field">
												<label htmlFor="other">Your bid in dollars, {money(lowest)} or more</label>
												<input id="other" className="input" inputMode="decimal" autoComplete="off" autoFocus value={otherAmount} onChange={(e) => setOtherAmount(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void bid(e.timeStamp)} />
											</div>
										)}
										<button type="button" className={`btn btn-hot ${styles.bid} ${winning ? styles.winning : ""}`} disabled={submitting || sent || winning || !bidderId || !amountOk} onClick={(e) => void bid(e.timeStamp)}>
											{submitting ? "Sending…" : sent ? "Bid is in" : winning ? "You have the high bid" : !amountOk ? `${money(lowest)} or more` : `${leading ? "Raise your own bid to" : "Bid"} ${money(amountCents!)}`}
										</button>
									</>
								)}
								{isHost && closed && lot.highBidderId && (
									<button type="button" className={`btn ${styles.bid}`} disabled={submitting} onClick={() => void sell()}>
										Sell to {nameOf(lot.highBidderId)} for {money(lot.currentBidCents)}
									</button>
								)}
							</div>
						</>
					) : lot ? (
						sold.length ? (
							<>
								<TeamPanel team={lot.team} top={`Team ${lot.orderIndex + 1} of ${state.lots.length}`} />
								<div className={styles.wait}><p className="display">Up next</p><p>Bidding opens when the host starts the clock.</p></div>
							</>
						) : (
							<div className={styles.lobby}>
								<h1 className="display">{state.event.name}</h1>
								<p>{invite ? `You’re in, ${nameOf(invite.playerId) ?? "player"}. ` : ""}{plural(state.lots.length, "team")}, {plural(state.players.length, "player")}. Keep this page open. It starts when the host opens the first team.</p>
							</div>
						)
					) : (
						<div className={styles.lobby}>
							<h1 className="display">{finished ? "That’s a wrap" : state.event.name}</h1>
							<p>{finished ? "Every team has an owner." : "The host is still adding teams. Keep this page open."}</p>
							{finished && <a href={results} className="btn btn-hot">See the results</a>}
						</div>
					)}
					{invite && lot && <p className={styles.bidder}>Bidding as <strong>{nameOf(invite.playerId)}</strong></p>}
				</div>

				<p role="status" className="sr">{announcement}</p>
				<div className={styles.boards}>
					{invite && (
						<section>
							<h2><span>Your teams</span> <span className="num">{mine.length ? `${money(mineCents)} spent` : ""}</span></h2>
							{mine.length ? (
								<ul>{mine.map((s) => <TeamRow key={s.lotId} name={s.teamName} value={money(s.amountCents)} />)}</ul>
							) : (
								<p className="hint">None yet. Go get one.</p>
							)}
						</section>
					)}
					{state.recentBids.length > 0 && lot?.status === "open" && (
						<section>
							<h2>Bids on this team</h2>
							<ol className={styles.bids}>
								{state.recentBids.slice(0, 5).map((b) => <li key={b.id}><span>{b.playerName}</span><span className="num">{money(b.amountCents)}</span></li>)}
							</ol>
						</section>
					)}
					{sold.length > 0 && (
						<section>
							<h2><span>Sold</span> <span className="num">{money(sold.reduce((sum, s) => sum + s.amountCents, 0))} in sales</span></h2>
							<ul>{sold.map((s) => <TeamRow key={s.lotId} name={s.teamName} detail={s.playerName} value={money(s.amountCents)} />)}</ul>
						</section>
					)}
					{toCome.length > 0 && (
						<section>
							<h2><span>Still to come</span> <span className="num">{toCome.length}</span></h2>
							<ul>{toCome.map((team) => <TeamRow key={team.id} name={team.name} />)}</ul>
						</section>
					)}
				</div>
			</main>
		</>
	);
}
