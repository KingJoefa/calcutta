import type { CSSProperties } from "react";
import { teamColors } from "../lib/teamColors";
import styles from "./TeamRow.module.css";

/** One team as a bar in its own colors. Use inside a list. */
export function TeamRow({ name, detail, value }: { name: string; detail?: string; value?: string }) {
	const { main, accent } = teamColors(name);
	return (
		<li className={styles.row} style={{ "--team": main, "--accent": accent } as CSSProperties}>
			<span className={styles.name}>{name}</span>
			{detail && <span className={styles.detail}>{detail}</span>}
			{value && <span className={`display ${styles.value}`}>{value}</span>}
		</li>
	);
}
