"use client";

import { useEffect, useState } from "react";
import { audienceHref } from "../lib/auctionLinks";
import { HOST_TOKEN_HEADER } from "../lib/hostHeader";
import styles from "./PresenterDashboard.module.css";

type Link = { playerId: string; name: string; token: string };

/** Host only: copy each player's private link, the watch-only link, or the host's own. */
export function PlayerLinks({
	eventId,
	hostToken,
	startOpen,
	hostHref,
	watchHref,
}: {
	eventId: string;
	hostToken: string;
	startOpen: boolean;
	hostHref: string;
	watchHref: string;
}) {
	const [open, setOpen] = useState(startOpen);
	const [links, setLinks] = useState<Link[] | null>(null);
	const [failed, setFailed] = useState(false);
	const [copied, setCopied] = useState<string | null>(null);
	const [blocked, setBlocked] = useState(false);
	/** Shown for copying by hand when the browser blocks the clipboard. */
	const [manual, setManual] = useState<string | null>(null);

	useEffect(() => {
		if (!open || links) return;
		let stale = false;
		fetch(`/api/events/${eventId}/player-links`, { headers: { [HOST_TOKEN_HEADER]: hostToken } })
			.then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
			.then((data) => !stale && setLinks(data.players ?? []))
			.catch(() => !stale && setFailed(true));
		return () => {
			stale = true;
		};
	}, [open, links, eventId, hostToken]);

	const copy = async (id: string, href: string) => {
		const url = `${window.location.origin}${href}`;
		try {
			await navigator.clipboard.writeText(url);
			setManual(null);
			setCopied(id);
			setTimeout(() => setCopied((now) => (now === id ? null : now)), 1800);
		} catch {
			// Host screens get projected, so the host's own link is never put on screen.
			if (id === "host") setBlocked(true);
			else setManual(url);
		}
	};

	const row = (id: string, name: string, hint: string, href: string) => (
		<li key={id}>
			<span><strong>{name}</strong>{hint && <span className="hint">{hint}</span>}</span>
			<button type="button" className="chip" aria-label={`Copy link for ${name}`} onClick={() => void copy(id, href)}>
				{copied === id ? "Copied" : "Copy"}
			</button>
		</li>
	);

	return (
		<section>
			<h2>
				<span>Player links</span>
				<button type="button" className={styles.link} aria-expanded={open} onClick={() => { setFailed(false); setManual(null); setBlocked(false); setOpen(!open); }}>{open ? "Hide" : "Show"}</button>
			</h2>
			{open && (
				<>
					<p className="hint">Text each player their own link. Anyone who has it can bid as them.</p>
					<ul className={styles.links}>
						{links?.map((p) => row(p.playerId, p.name, "", audienceHref(eventId, p)))}
						{row("watch", "Anyone watching", "Can’t bid", watchHref)}
						{row("host", "You, the host", "Keep this one private", hostHref)}
					</ul>
					{failed && <p role="alert" className="bad">Player links didn’t load. Hide and show this list to try again.</p>}
					{blocked && <p role="alert" className="bad">Your browser blocked copying. Allow clipboard access for this site, then try again.</p>}
					{manual && (
						<div className="field">
							<label htmlFor="manual-link">Your browser blocked copying. Copy it from here:</label>
							<input id="manual-link" className="input" readOnly value={manual} onFocus={(e) => e.target.select()} />
						</div>
					)}
					<p role="status" className="sr">{copied ? "Link copied" : ""}</p>
				</>
			)}
		</section>
	);
}
