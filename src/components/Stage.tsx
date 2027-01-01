import type { CSSProperties, ReactNode } from "react";
import { clockTime, teamDetail } from "../lib/format";
import { teamColors } from "../lib/teamColors";
import styles from "./Stage.module.css";

/** Puts a team's colors on an element, for everything inside it. */
export function teamStyle(name: string): CSSProperties {
	const { main, accent } = teamColors(name);
	return { "--team": main, "--accent": accent } as CSSProperties;
}

/** The team up for bid, filling its panel in its own colors. Remounts for a new team so its entrance plays. */
export function TeamPanel({
	team,
	top,
	children,
	as: Heading = "h1",
}: {
	team: { name: string; seed?: number | null; region?: string | null };
	top?: ReactNode;
	children?: ReactNode;
	as?: "h1" | "h2" | "p";
}) {
	// The longest word sets the type size, so no name is ever cut or broken.
	const longest = Math.max(6, ...team.name.split(/\s+/).map((word) => word.length));
	return (
		<div key={team.name} className={styles.team} style={{ ...teamStyle(team.name), "--longest": longest } as CSSProperties}>
			{team.seed != null && <span aria-hidden="true" className={`display ${styles.seed}`}>{team.seed}</span>}
			<div className={styles.teamTop}>
				<span>{teamDetail(team)}</span>
				<span>{top}</span>
			</div>
			<Heading className={`display ${styles.name}`}>{team.name}</Heading>
			{children}
		</div>
	);
}

/** Digits sit in fixed-width cells so the clock does not wobble. The last ten seconds flood the panel. */
export function Clock({ seconds, label, calm = false }: { seconds: number | null; label: string; calm?: boolean }) {
	const urgent = !calm && seconds !== null && seconds <= 10;
	return (
		<div className={`${styles.clock} ${urgent ? styles.urgent : ""}`}>
			<span className={styles.clockLabel}>{label}</span>
			<span className={`display ${styles.digits}`} role="timer" aria-label={`${label}: ${seconds ?? "unknown"} seconds`}>
				{[...clockTime(seconds)].map((char, i) => (
					<span key={i} aria-hidden="true" className={char === ":" ? styles.colon : undefined}>
						{char}
					</span>
				))}
			</span>
		</div>
	);
}

/** Lower third: who leads, and the price. Remounts on a new price so the change is seen. */
export function PriceSlab({ name, price }: { name: string; price: string }) {
	return (
		<div className={styles.slab}>
			<div key={price} className={styles.slabIn}>
				<span className={styles.leader}>{name}</span>
				<span className={`display ${styles.price}`}>{price}</span>
			</div>
		</div>
	);
}
