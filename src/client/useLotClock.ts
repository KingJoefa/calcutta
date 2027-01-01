import { useEffect, useEffectEvent, useRef, useState } from "react";
import { initAudio, playBuzzer, playWarningBeep } from "../lib/audioEffects";

type ClockLot = { id: string; status: string; closesAt: string | null; pausedAt: string | null };

/** Whole seconds left on a team, frozen while paused. Null when no clock is running. */
export function secondsLeft(lot: ClockLot | null, now: number): number | null {
	if (!lot?.closesAt || lot.status !== "open") return null;
	const from = lot.pausedAt ? new Date(lot.pausedAt).getTime() : now;
	return Math.max(0, Math.floor((new Date(lot.closesAt).getTime() - from) / 1000));
}

/** Ticks the clock for the team up for bid, with a beep at ten seconds and a buzzer at zero. */
export function useLotClock(lot: ClockLot | null): number | null {
	const [seconds, setSeconds] = useState<number | null>(null);
	const played = useRef({ lotId: "", warning: false, buzzer: false });

	// Browsers only allow sound after the first tap.
	useEffect(() => {
		document.addEventListener("click", initAudio, { once: true });
		return () => document.removeEventListener("click", initAudio);
	}, []);

	const tick = useEffectEvent(() => {
		const lotId = lot?.id ?? "";
		if (played.current.lotId !== lotId) played.current = { lotId, warning: false, buzzer: false };
		const left = secondsLeft(lot, Date.now());
		setSeconds(left);
		if (!lot || left === null || lot.pausedAt) return;
		if (left === 10 && !played.current.warning) {
			played.current.warning = true;
			playWarningBeep();
		}
		if (left === 0 && !played.current.buzzer) {
			played.current.buzzer = true;
			playBuzzer();
		}
	});

	useEffect(() => {
		tick();
		const interval = setInterval(tick, 100);
		return () => clearInterval(interval);
	}, [lot?.id, lot?.status, lot?.closesAt, lot?.pausedAt]);

	return seconds;
}
