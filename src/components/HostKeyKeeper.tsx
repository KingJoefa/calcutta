"use client";

import { useEffect } from "react";

/**
 * Host screens get projected, so the host key must not stay in the address bar. This moves it into
 * this browser's storage and leaves `as=host` behind; a reload then puts the key back for a moment.
 */
export function HostKeyKeeper({ eventId, hostToken }: { eventId: string; hostToken: string | null }) {
	useEffect(() => {
		const storageKey = `host-key:${eventId}`;
		const url = new URL(window.location.href);
		try {
			if (hostToken) {
				localStorage.setItem(storageKey, hostToken);
				url.searchParams.delete("hostKey");
				url.searchParams.set("as", "host");
				window.history.replaceState(window.history.state, "", url);
				return;
			}
			const saved = localStorage.getItem(storageKey);
			if (url.searchParams.has("hostKey")) {
				// The server just refused this key, so trying it again would loop.
				if (saved === url.searchParams.get("hostKey")) localStorage.removeItem(storageKey);
			} else if (saved && url.searchParams.get("as") === "host") {
				url.searchParams.set("hostKey", saved);
				window.location.replace(url);
			}
		} catch {
			// Storage is blocked: the key stays in the address and everything still works.
		}
	}, [eventId, hostToken]);
	return null;
}
