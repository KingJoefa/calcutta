"use client";

import { useState } from "react";
import { HOST_TOKEN_HEADER } from "../lib/hostHeader";
import { findResultProblem, type PlayerSettlement, type Wins } from "../lib/payout";
import type { PayoutRound } from "../lib/tournaments";

const money = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
const cell = { padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.08)" } as const;
const right = { ...cell, textAlign: "right" } as const;

/** Who is owed what, given the results entered so far. */
export function SettlementTable({
	players,
	names,
	paidCents,
	remainingCents,
}: {
	players: PlayerSettlement[];
	names: Record<string, string>;
	paidCents: number;
	remainingCents: number;
}) {
	return (
		<div style={{ overflowX: "auto" }}>
			<table style={{ width: "100%", borderCollapse: "collapse" }}>
				<thead>
					<tr style={{ color: "#9ca3af", fontSize: "13px" }}>
						<th scope="col" style={{ ...cell, textAlign: "left" }}>Player</th>
						{["Teams bought", "Buy-in", "Winnings", "Balance"].map((label) => (
							<th key={label} scope="col" style={right}>{label}</th>
						))}
					</tr>
				</thead>
				<tbody>
					{[...players].sort((a, b) => b.netCents - a.netCents).map((p) => (
						<tr key={p.playerId}>
							<th scope="row" style={{ ...cell, textAlign: "left" }}>{names[p.playerId] ?? "Unknown"}</th>
							<td style={right}>{money(p.spentCents)}</td>
							<td style={right}>{money(p.anteCents)}</td>
							<td style={right}>{money(p.winningsCents)}</td>
							<td style={{ ...right, fontWeight: 700, color: p.netCents < 0 ? "#f87171" : "#22c55e" }}>{money(p.netCents)}</td>
						</tr>
					))}
				</tbody>
			</table>
			<p style={{ color: "#9ca3af", fontSize: "13px", marginTop: "10px" }}>
				Paid out so far: {money(paidCents)}. Still in the pot: {money(remainingCents)}.
			</p>
		</div>
	);
}

/** Host only: tick each round a team won. */
export function ResultsEntry({
	eventId,
	hostToken,
	teams,
	rounds,
	savedWins,
	reloadHref,
}: {
	eventId: string;
	hostToken: string;
	teams: Array<{ id: string; name: string }>;
	rounds: PayoutRound[];
	savedWins: Wins;
	reloadHref: string;
}) {
	const [wins, setWins] = useState<Wins>(savedWins);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const problem = findResultProblem(rounds, wins, Object.fromEntries(teams.map((t) => [t.id, t.name])));

	const toggle = (teamId: string, key: string) =>
		setWins((prev) => {
			const won = prev[teamId] ?? [];
			return { ...prev, [teamId]: won.includes(key) ? won.filter((k) => k !== key) : [...won, key] };
		});

	const save = async () => {
		setSaving(true);
		setError(null);
		try {
			const res = await fetch(`/api/events/${eventId}/results`, {
				method: "POST",
				headers: { "content-type": "application/json", [HOST_TOKEN_HEADER]: hostToken },
				body: JSON.stringify({ wins }),
			});
			if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not save results");
			window.location.assign(reloadHref);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save results");
			setSaving(false);
		}
	};

	return (
		<div>
			<div style={{ overflowX: "auto" }}>
				<table style={{ width: "100%", borderCollapse: "collapse" }}>
					<thead>
						<tr style={{ color: "#9ca3af", fontSize: "13px" }}>
							<th scope="col" style={{ ...cell, textAlign: "left" }}>Team</th>
							{rounds.map((round) => (
								<th key={round.key} scope="col" style={{ ...cell, textAlign: "center" }}>
									{round.label}
									{round.winners !== null && (
										<div style={{ fontWeight: 400 }}>
											{Object.values(wins).filter((won) => won.includes(round.key)).length}/{round.winners}
										</div>
									)}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{teams.map((team) => (
							<tr key={team.id}>
								<th scope="row" style={{ ...cell, textAlign: "left" }}>{team.name}</th>
								{rounds.map((round) => (
									<td key={round.key} style={{ ...cell, textAlign: "center" }}>
										<input
											type="checkbox"
											aria-label={`${team.name} won ${round.label}`}
											checked={wins[team.id]?.includes(round.key) ?? false}
											onChange={() => toggle(team.id, round.key)}
											style={{ width: "20px", height: "20px" }}
										/>
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<div role="status" style={{ minHeight: "24px", margin: "10px 0", color: "#fbbf24" }}>{error ?? problem}</div>
			<button
				type="button"
				onClick={save}
				disabled={saving || problem !== null}
				style={{
					padding: "10px 16px", borderRadius: "10px", border: "none", fontWeight: 700, color: "#041308",
					background: saving || problem ? "#6b7280" : "#22c55e", cursor: saving || problem ? "not-allowed" : "pointer",
				}}
			>
				{saving ? "Saving..." : "Save results"}
			</button>
		</div>
	);
}
