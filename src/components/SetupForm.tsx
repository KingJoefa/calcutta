"use client";

import { useState } from "react";
import { presenterHref } from "../lib/auctionLinks";
import { parseList, parsePlayer, parseTeam } from "../lib/eventForm";
import { money, plural, teamDetail } from "../lib/format";
import { getPresetTeams } from "../lib/teamPresets";
import { TOURNAMENTS, customKnockoutRounds, totalBasisPoints, type PayoutRound } from "../lib/tournaments";
import { teamStyle } from "./Stage";
import styles from "./SetupForm.module.css";

const PRESETS = [
	["football_playoffs", "NFL playoffs"],
	["college_football", "College Football Playoff"],
	["world_cup", "World Cup"],
];
const MIN_TEAMS = 4;
const MIN_PLAYERS = 2;

const RULES = [
	{ key: "anteDollars", label: "Buy-in per player", unit: "$", hint: "Goes into the pot before bidding starts. Use 0 for none.", min: 0, step: "0.01" },
	{ key: "minIncrementDollars", label: "Smallest raise", unit: "$", hint: "Each bid must beat the last by at least this much. It’s also the lowest opening bid.", min: 0.01, step: "0.01" },
	{ key: "auctionTimerSeconds", label: "Clock per team", unit: "seconds", hint: "How long bidding stays open on each team.", min: 1, max: 3600 },
	{ key: "antiSnipeExtensionSeconds", label: "Late-bid extension", unit: "seconds", hint: "At 17, a bid in the last 17 seconds adds 17 more. Use 0 to turn this off.", min: 0, max: 600 },
	{ key: "intermissionSeconds", label: "Break between teams", unit: "seconds", hint: "Time to trash-talk before the next team. 3 to 180.", min: 3, max: 180 },
] as const;
type RuleKey = (typeof RULES)[number]["key"];

export function SetupForm() {
	const [name, setName] = useState("");
	const [tournament, setTournament] = useState("football_playoffs");
	/** Edited team lists by tournament, so switching between them never loses typing. */
	const [lists, setLists] = useState<Record<string, string>>({});
	const [asText, setAsText] = useState(false);
	const [playersInput, setPlayersInput] = useState("");
	const [rules, setRules] = useState<Record<RuleKey, string>>({
		anteDollars: "10",
		minIncrementDollars: "5",
		auctionTimerSeconds: "45",
		antiSnipeExtensionSeconds: "17",
		intermissionSeconds: "30",
	});
	const [shareEdits, setShareEdits] = useState<Record<string, string>>({});
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const teamsInput = lists[tournament] ?? getPresetTeams(tournament).join("\n");
	const setTeamsInput = (value: string) => setLists({ ...lists, [tournament]: value });
	const teams = parseList(teamsInput);
	const players = parseList(playersInput);

	// Correcting a team name keeps the tournament's payouts; changing how many teams play does not.
	const presetSize = getPresetTeams(tournament).length;
	const defaultRounds =
		presetSize > 0 && teams.length === presetSize ? TOURNAMENTS[tournament].rounds : customKnockoutRounds(teams.length);
	const shareKey = (round: PayoutRound) => `${tournament}/${teams.length}/${round.key}`;
	const shareOf = (round: PayoutRound) => shareEdits[shareKey(round)] ?? String(round.basisPoints / 100);
	const payoutRounds = defaultRounds.map((round) => ({ ...round, basisPoints: Math.round(Number(shareOf(round)) * 100) }));
	const payoutTotal = totalBasisPoints(payoutRounds) / 100;
	const payoutsValid = payoutTotal === 100 && payoutRounds.every((round) => round.basisPoints >= 0);

	const buyInsCents = Math.round((Number(rules.anteDollars) || 0) * 100) * players.length;
	const missing = [
		!name.trim() && "Name your auction",
		teams.length < MIN_TEAMS && `Add at least ${MIN_TEAMS} teams`,
		players.length < MIN_PLAYERS && `Add at least ${MIN_PLAYERS} players`,
		teams.length >= MIN_TEAMS && !payoutsValid && `Payouts must add up to 100% (now ${payoutTotal}%)`,
	].filter((item): item is string => Boolean(item));

	const chooseTournament = (key: string) => {
		setTournament(key);
		if (key === "" && !lists[""] && lists[tournament]) setLists({ ...lists, "": lists[tournament] });
		setAsText(key === "");
	};

	const remove = (line: string, button: HTMLElement) => {
		// Keep keyboard users in the list: the next team's button, or the one before it.
		const row = button.closest("li");
		(row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector("button")?.focus();
		setTeamsInput(teams.filter((t) => t !== line).join("\n"));
	};

	const submit = async () => {
		if (submitting || missing.length) return;
		setSubmitting(true);
		setError(null);
		try {
			const res = await fetch("/api/events", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					name: name.trim(),
					ruleSet: {
						anteCents: Math.round(Number(rules.anteDollars) * 100),
						minIncrementCents: Math.round(Number(rules.minIncrementDollars) * 100),
						auctionTimerSeconds: Number(rules.auctionTimerSeconds),
						antiSnipeExtensionSeconds: Number(rules.antiSnipeExtensionSeconds),
						intermissionSeconds: Number(rules.intermissionSeconds),
						roundAllocations: payoutRounds,
						payoutBasis: "total_pot",
						includeAnteInPot: true,
					},
					players: players.map(parsePlayer),
					teams: teams.map(parseTeam),
				}),
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok || !body.eventId || !body.hostToken) throw new Error(body.error);
			window.location.assign(presenterHref(body.eventId, body.hostToken));
		} catch (err) {
			setError((err instanceof Error && err.message) || "We couldn’t create the auction. Check your connection and try again.");
			setSubmitting(false);
		}
	};

	return (
		<form
			className={styles.form}
			onSubmit={(e) => {
				e.preventDefault();
				void submit();
			}}
		>
			<div className={styles.main}>
				<h1 className="display">Set up your auction</h1>

				<div className="field">
					<label htmlFor="name">Auction name</label>
					<input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Playoff Calcutta" maxLength={200} required autoComplete="off" />
				</div>

				<section aria-labelledby="teams-title">
					<h2 id="teams-title" className="display">Teams</h2>
					<fieldset className={styles.presets}>
						<legend className="sr">Tournament</legend>
						{[...PRESETS, ["", "My own list"]].map(([key, label]) => (
							<label key={key} className="chip">
								<input type="radio" name="tournament" className="sr" checked={tournament === key} onChange={() => chooseTournament(key)} />
								{label}
							</label>
						))}
					</fieldset>
					<div className={styles.listHead}>
						<p aria-live="polite"><strong>{plural(teams.length, "team")}</strong></p>
						<button type="button" className={styles.link} onClick={() => setAsText(!asText)} aria-expanded={asText}>
							{asText ? "Done editing" : "Edit or paste teams"}
						</button>
					</div>
					{tournament && !asText && (
						<p className="hint">Fields change every season, so check these are the teams you want.</p>
					)}
					{asText ? (
						<div className="field">
							<label htmlFor="teams">One team per line</label>
							<textarea id="teams" className="input" rows={10} value={teamsInput} onChange={(e) => setTeamsInput(e.target.value)} placeholder={"Buffalo Bills (AFC #2)\nChicago Bears (NFC #2)"} aria-describedby="teams-hint" />
							<p id="teams-hint" className="hint">A conference and seed in brackets are optional.</p>
						</div>
					) : (
						<ul className={styles.teams}>
							{teams.map((line) => {
								const team = parseTeam(line);
								return (
									<li key={line} style={teamStyle(team.name)}>
										<span>{team.name}</span>
										<span>{teamDetail(team)}</span>
										<button type="button" aria-label={`Remove ${team.name}`} onClick={(e) => remove(line, e.currentTarget)}>
											<svg viewBox="0 0 12 12" width="12" aria-hidden="true"><path d="M1 1l10 10M11 1 1 11" stroke="currentColor" strokeWidth="2" /></svg>
										</button>
									</li>
								);
							})}
						</ul>
					)}
				</section>

				<section aria-labelledby="players-title">
					<h2 id="players-title" className="display">Players</h2>
					<div className="field">
						<label htmlFor="players">Who’s bidding? One name per line</label>
						<textarea id="players" className="input" rows={6} value={playersInput} onChange={(e) => setPlayersInput(e.target.value)} placeholder={"Big Dave\nMarcus\nPriya"} aria-describedby="players-hint" />
						<p id="players-hint" className="hint">
							{players.length ? `${plural(players.length, "player")}. ` : ""}Include yourself if you’re bidding. Everyone gets their own link.
						</p>
					</div>
				</section>

				<section aria-labelledby="rules-title">
					<h2 id="rules-title" className="display">Money and clock</h2>
					<div className={styles.grid}>
						{RULES.map((rule) => (
							<div key={rule.key} className="field">
								<label htmlFor={rule.key}>{rule.label}</label>
								<div className={styles.unit}>
									{rule.unit === "$" && <span aria-hidden="true">$</span>}
									<input
										id={rule.key}
										className="input"
										type="number"
										inputMode="decimal"
										required
										min={rule.min}
										max={"max" in rule ? rule.max : undefined}
										step={"step" in rule ? rule.step : 1}
										value={rules[rule.key]}
										onChange={(e) => setRules({ ...rules, [rule.key]: e.target.value })}
										aria-describedby={`${rule.key}-hint`}
									/>
									{rule.unit !== "$" && <span>{rule.unit}</span>}
								</div>
								<p id={`${rule.key}-hint`} className="hint">{rule.hint}</p>
							</div>
						))}
					</div>
				</section>

				<section aria-labelledby="payouts-title">
					<h2 id="payouts-title" className="display">Payouts</h2>
					{teams.length < MIN_TEAMS ? (
						<p className="hint">Add your teams to see what each round pays.</p>
					) : (
						<>
							<p>Each time a team wins, its owner gets this share of the pot.</p>
							<div className={styles.payouts}>
								{payoutRounds.map((round, i) => (
									<div key={round.key}>
										<label htmlFor={`share-${round.key}`}>{round.label}</label>
										<span className="hint">{round.winners === 1 ? "1 winner" : `${round.winners} winners, each gets`}</span>
										<div className={styles.unit}>
											<input
												id={`share-${round.key}`}
												className="input"
												type="number"
												inputMode="decimal"
												step="0.01"
												min="0"
												max="100"
												value={shareOf(defaultRounds[i])}
												onChange={(e) => setShareEdits({ ...shareEdits, [shareKey(round)]: e.target.value })}
											/>
											<span>%</span>
										</div>
									</div>
								))}
							</div>
							<p role="status" className={payoutsValid ? "good" : "bad"}>
								{payoutsValid ? "Adds up to 100% of the pot." : `Adds up to ${payoutTotal}%. It has to be exactly 100%.`}
							</p>
						</>
					)}
				</section>
			</div>

			<aside className={styles.side} aria-label="Summary">
				<dl>
					<div><dt>Teams</dt><dd className="display">{teams.length}</dd></div>
					<div><dt>Players</dt><dd className="display">{players.length}</dd></div>
					<div><dt>Buy-ins</dt><dd className="display">{money(buyInsCents)}</dd></div>
				</dl>
				{missing.length > 0 && (
					<ul className={styles.missing}>
						{missing.map((item) => <li key={item}>{item}</li>)}
					</ul>
				)}
				{error && <p role="alert" className="notice">{error}</p>}
				<button type="submit" className="btn btn-hot" disabled={submitting || missing.length > 0}>
					{submitting ? "Creating…" : "Create auction"}
				</button>
				<p className="hint">Bidding doesn’t start until you say so.</p>
			</aside>
		</form>
	);
}
