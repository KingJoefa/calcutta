"use client";

import { useState } from "react";
import { HOST_TOKEN_HEADER } from "../lib/hostHeader";
import { customKnockoutRounds, roundsFitTeams, totalBasisPoints, type PayoutRound } from "../lib/tournaments";
import styles from "./ResultsDashboard.module.css";

/** Host only, until results are saved: change what each round pays. */
export function PayoutEditor({
	eventId,
	hostToken,
	teamCount,
	savedRounds,
	reloadHref,
}: {
	eventId: string;
	hostToken: string;
	teamCount: number;
	savedRounds: PayoutRound[];
	reloadHref: string;
}) {
	const [draft, setDraft] = useState(savedRounds);
	const [shares, setShares] = useState<Record<string, string>>({});
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const shareOf = (round: PayoutRound) => shares[round.key] ?? String(round.basisPoints / 100);
	const rounds = draft.map((round) => ({ ...round, basisPoints: Math.round(Number(shareOf(round)) * 100) }));
	const total = totalBasisPoints(rounds) / 100;
	const canSave = !saving && total === 100 && rounds.every((r) => r.winners !== null && r.basisPoints >= 0);

	const save = async () => {
		setSaving(true);
		setError(null);
		try {
			const res = await fetch(`/api/events/${eventId}/payouts`, {
				method: "PUT",
				headers: { "content-type": "application/json", [HOST_TOKEN_HEADER]: hostToken },
				body: JSON.stringify({ rounds }),
			});
			if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not save payouts");
			window.location.assign(reloadHref);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save payouts");
			setSaving(false);
		}
	};

	return (
		<>
			{!roundsFitTeams(draft, teamCount) && (
				<p role="alert" className="notice">
					These rounds don’t match the {teamCount} teams in this auction, so some results couldn’t be entered. Agree new
					payouts with your players, then save them here.
				</p>
			)}
			<div className={styles.shares}>
				{draft.map((round) => (
					<div key={round.key} className="field">
						<label htmlFor={`payout-${round.key}`}>{round.label}, % {round.winners !== null && round.winners > 1 ? `for each of ${round.winners} winners` : "for the winner"}</label>
						<input
							id={`payout-${round.key}`}
							className="input"
							type="number"
							inputMode="decimal"
							step="0.01"
							min="0"
							max="100"
							value={shareOf(round)}
							onChange={(e) => setShares({ ...shares, [round.key]: e.target.value })}
						/>
					</div>
				))}
			</div>
			<p role="status" className={`${styles.status} ${error || total !== 100 ? "bad" : "good"}`}>
				{error ?? (total === 100 ? "Adds up to 100% of the pot." : `Adds up to ${total}%. It has to be exactly 100%.`)}
			</p>
			<div className={styles.actions}>
				<button type="button" className="btn btn-hot" onClick={save} disabled={!canSave}>{saving ? "Saving…" : "Save payouts"}</button>
				<button type="button" className="btn" onClick={() => { setDraft(customKnockoutRounds(teamCount)); setShares({}); }}>
					Use knockout rounds for {teamCount} teams
				</button>
			</div>
		</>
	);
}
