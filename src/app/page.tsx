import type { CSSProperties } from "react";
import Link from "next/link";
import { SiteHeader } from "../components/SiteHeader";
import { Clock, PriceSlab, TeamPanel, teamStyle } from "../components/Stage";
import { parseTeam } from "../lib/eventForm";
import { money, plural } from "../lib/format";
import { teamColors } from "../lib/teamColors";
import { TEAM_PRESETS } from "../lib/teamPresets";
import { TOURNAMENTS } from "../lib/tournaments";
import styles from "./page.module.css";

const EXAMPLE_POT = 300_000;
const EXAMPLE_PRICE = 24_000;
const exampleRounds = TOURNAMENTS.football_playoffs.rounds.map((round) => ({
	label: round.label,
	cents: (EXAMPLE_POT * round.basisPoints) / 10_000,
}));
const biggest = Math.max(...exampleRounds.map((round) => round.cents));

const STEPS = [
	["Pick the tournament", "Load the teams or paste your own. Set the buy-in, the clock and what each round pays."],
	["Text everyone their link", "Each player gets their own link. They tap it and they’re in. No app, no account."],
	["Bid on every team", "Teams come up one at a time, in random order. When the clock runs out, the host sells the team to the highest bidder."],
	["Collect when they win", "Each time a team wins, its owner gets a share of the pot. Auction Squad works out who’s owed what."],
];

const WALLS = [
	["football_playoffs", "NFL playoffs"],
	["college_football", "College Football Playoff"],
	["world_cup", "World Cup"],
];

const HOST_TOOLS = [
	["Late bids add time", "A bid in the closing seconds extends the clock, so nobody steals a team at the buzzer."],
	["Pause and undo", "Stop the clock for a beer run. Take back a wrong bid or a sale with one tap."],
	["Bid for anyone", "Someone’s phone died? The host can place bids for any player."],
	["A clean ledger", "Balances update as you enter results, and the whole night downloads as a spreadsheet."],
];

export default function Home() {
	return (
		<>
			<SiteHeader
				links={[{ label: "How it works", href: "#how" }]}
				action={<Link href="/new" className={`chip ${styles.headerCta}`}>Start an auction</Link>}
			/>
			<main>
				<section className={styles.hero}>
					<div className={styles.pitch}>
						<h1 className="display"><span>Buy the teams.</span> <span>Win the pot.</span></h1>
						<p>
							Auction off every team in the tournament to your friends. What they spend makes the pot, and every time a
							team wins, its owner gets a share.
						</p>
						<Link href="/new" className="btn btn-hot">Start an auction</Link>
						<p className="hint">Free to run. Takes about two minutes to set up.</p>
					</div>
					<figure className={styles.stage}>
						<div style={teamStyle("Atlanta Falcons")}>
							<TeamPanel as="p" team={{ name: "Atlanta Falcons", region: "NFC", seed: 6 }} top="Team 7 of 14" />
							<Clock seconds={17} label="Time left" calm />
							<PriceSlab name="You lead" price="$240" />
							<div className={styles.mockBid} aria-hidden="true">
								<span className="btn">You have the high bid</span>
							</div>
						</div>
						<figcaption className="hint">What your friends see. Sample auction.</figcaption>
					</figure>
				</section>

				<section id="how" className={styles.how}>
					<h2 className="display">How the night goes</h2>
					<ol>
						{STEPS.map(([title, text]) => (
							<li key={title}>
								<h3>{title}</h3>
								<p>{text}</p>
							</li>
						))}
					</ol>
				</section>

				<section className={styles.math}>
					<div>
						<h2 className="display">It’s called a Calcutta</h2>
						<p>
							Nobody gets assigned a team. You bid for the ones you want and pay only for the ones you win. Those
							prices, plus any buy-in the host sets, make one pot. The further your team goes, the more of it you take.
						</p>
						<p>
							Say you buy a 6 seed for {money(EXAMPLE_PRICE)} and the pot reaches {money(EXAMPLE_POT)}. Two wins
							pay you {money(exampleRounds[0].cents + exampleRounds[1].cents)}, and you’re already ahead.
						</p>
					</div>
					<div>
						<h3>What each win pays from a {money(EXAMPLE_POT)} pot</h3>
						<dl>
							{exampleRounds.map((round) => (
								<div key={round.label} style={{ "--share": `${(round.cents / biggest) * 100}%` } as CSSProperties}>
									<dt>{round.label}</dt>
									<dd className="display">{money(round.cents)}</dd>
								</div>
							))}
						</dl>
						<p>These are the standard NFL playoff shares. The host can change them.</p>
					</div>
				</section>

				<section className={styles.walls}>
					<h2 className="display">Start with a ready-made list</h2>
					<div>
						{WALLS.map(([preset, title]) => (
							<div key={preset}>
								<h3>{title}</h3>
								<p>{plural(TEAM_PRESETS[preset].teams.length, "team")}</p>
								<ul aria-hidden="true">
									{TEAM_PRESETS[preset].teams.slice(0, 7).map((line) => {
										const { name } = parseTeam(line);
										const { main, accent } = teamColors(name);
										return (
											<li key={name} style={{ "--team": main, "--accent": accent } as CSSProperties}>{name}</li>
										);
									})}
								</ul>
							</div>
						))}
					</div>
					<p>Fields change every season, so check the teams before you start. Running something else? Paste any list of four or more teams.</p>
				</section>

				<section className={styles.tools}>
					<h2 className="display">The host stays in control</h2>
					<dl>
						{HOST_TOOLS.map(([title, text]) => (
							<div key={title}>
								<dt>{title}</dt>
								<dd>{text}</dd>
							</div>
						))}
					</dl>
				</section>

				<section className={styles.last}>
					<h2 className="display">Who’s buying the favorite?</h2>
					<Link href="/new" className="btn">Start an auction</Link>
				</section>
			</main>
			<footer className={styles.footer}>
				<p>
					Auction Squad keeps the tally. It never holds or moves money, so settle up with each other directly. Check
					your local rules on pools before you play for cash.
				</p>
				<p>Not affiliated with any league, school or team.</p>
			</footer>
		</>
	);
}
