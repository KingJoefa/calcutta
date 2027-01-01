"use client";

import { useState } from "react";
import { HOST_TOKEN_HEADER } from "../lib/hostHeader";
import { customKnockoutRounds, roundsFitTeams, totalBasisPoints, type PayoutRound } from "../lib/tournaments";

const button = { padding: "10px 16px", borderRadius: "10px", border: "none", fontWeight: 700 } as const;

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
		<div>
			{!roundsFitTeams(draft, teamCount) && (
				<p role="alert" style={{ color: "#fbbf24", marginBottom: "12px" }}>
					These rounds do not match the {teamCount} teams in this event, so some results could not be entered.
					Agree new payouts with your players before saving.
				</p>
			)}
			<div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
				{draft.map((round) => (
					<label key={round.key} style={{ display: "grid", gap: "4px", fontSize: "14px" }}>
						{round.label}
						{round.winners !== null && ` (${round.winners} ${round.winners === 1 ? "winner" : "winners"})`} %
						<input
							type="number"
							step="0.01"
							min="0"
							max="100"
							value={shareOf(round)}
							onChange={(e) => {
								const { value } = e.currentTarget;
								setShares((prev) => ({ ...prev, [round.key]: value }));
							}}
							style={{ padding: "8px", borderRadius: "8px", border: "1px solid #374151", background: "#111827", color: "#e5e7eb" }}
						/>
					</label>
				))}
			</div>
			<div role="status" style={{ margin: "12px 0", color: error || total !== 100 ? "#fbbf24" : "#9ca3af" }}>
				{error ?? `Total paid out: ${total}% of the pot${total === 100 ? "" : " (must be 100%)"}`}
			</div>
			<div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
				<button
					type="button"
					onClick={save}
					disabled={!canSave}
					style={{ ...button, color: "#041308", background: canSave ? "#22c55e" : "#6b7280", cursor: canSave ? "pointer" : "not-allowed" }}
				>
					{saving ? "Saving..." : "Save payouts"}
				</button>
				<button
					type="button"
					onClick={() => {
						setDraft(customKnockoutRounds(teamCount));
						setShares({});
					}}
					style={{ ...button, color: "#e5e7eb", background: "#1f2937", cursor: "pointer" }}
				>
					Use knockout rounds for {teamCount} teams
				</button>
			</div>
		</div>
	);
}
