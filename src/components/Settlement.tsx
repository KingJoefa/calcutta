"use client";

import { useState } from "react";
import { money } from "../lib/format";
import { HOST_TOKEN_HEADER } from "../lib/hostHeader";
import { findResultProblem, type PlayerSettlement, type Wins } from "../lib/payout";
import type { PayoutRound } from "../lib/tournaments";
import styles from "./ResultsDashboard.module.css";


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
		<>
			<table className={styles.table}>
				<thead>
					<tr>
						<th scope="col">Player</th>
						<th scope="col">Spent</th>
						<th scope="col">Won</th>
						<th scope="col">Balance</th>
					</tr>
				</thead>
				<tbody>
					{[...players].sort((a, b) => b.netCents - a.netCents).map((p) => (
						<tr key={p.playerId}>
							<th scope="row">{names[p.playerId] ?? "Unknown"}</th>
							<td>{money(p.spentCents + p.anteCents)}</td>
							<td>{money(p.winningsCents)}</td>
							<td className={`${styles.balance} ${p.netCents < 0 ? "bad" : "good"}`}>{money(p.netCents)}</td>
						</tr>
					))}
				</tbody>
			</table>
			<p className="hint">Won so far: {money(paidCents)}. Still to be won: {money(remainingCents)}.</p>
		</>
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
		<>
			<div className={styles.scroll}>
				<table className={`${styles.table} ${styles.grid}`}>
					<thead>
						<tr>
							<th scope="col">Team</th>
							{rounds.map((round) => (
								<th key={round.key} scope="col">
									{round.label}
									{round.winners !== null && (
										<small>{Object.values(wins).filter((won) => won.includes(round.key)).length} of {round.winners}</small>
									)}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{teams.map((team) => (
							<tr key={team.id}>
								<th scope="row">{team.name}</th>
								{rounds.map((round) => (
									<td key={round.key}>
										<label>
											<input
												type="checkbox"
												aria-label={`${team.name} won ${round.label}`}
												checked={wins[team.id]?.includes(round.key) ?? false}
												onChange={() => toggle(team.id, round.key)}
											/>
											<span aria-hidden="true" className={styles.roundName}>{round.label}</span>
										</label>
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<p role="status" className={`${styles.status} bad`}>{error ?? problem}</p>
			<div className={styles.actions}>
				<button type="button" className="btn btn-hot" onClick={save} disabled={saving || problem !== null}>
					{saving ? "Saving…" : "Save results"}
				</button>
			</div>
		</>
	);
}
