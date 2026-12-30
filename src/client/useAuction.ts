import { useEffect, useEffectEvent, useRef, useState } from "react";
import { connectAuction, type AuctionMessage, type ConnectionStatus, type FeedState } from "./auctionFeed";

/**
 * Live auction state for a screen. After a sale the sold team stays on screen for the break
 * (`secondsUntilNext` counts it down) unless the next team opens or the sale is undone first.
 */
export function useAuction(eventId: string, initialState: FeedState, onMessage?: (message: AuctionMessage) => void) {
	const [live, setLive] = useState(initialState);
	const [status, setStatus] = useState<ConnectionStatus>("connecting");
	const [soldLotId, setSoldLotId] = useState<string | null>(null);
	const [secondsUntilNext, setSecondsUntilNext] = useState<number | null>(null);
	const countdown = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
	const firstState = useRef(initialState);

	const endBreak = () => {
		clearInterval(countdown.current);
		setSoldLotId(null);
		setSecondsUntilNext(null);
	};
	const startBreak = (lotId: string, seconds: number) => {
		endBreak();
		const endsAt = Date.now() + seconds * 1000;
		setSoldLotId(lotId);
		setSecondsUntilNext(seconds);
		countdown.current = setInterval(() => {
			const left = Math.ceil((endsAt - Date.now()) / 1000);
			if (left > 0) setSecondsUntilNext(left);
			else endBreak();
		}, 250);
	};

	const handleMessage = useEffectEvent((message: AuctionMessage, state: FeedState) => {
		if (message.type === "lot_opened" || message.type === "undo_last") endBreak();
		if (message.type === "lot_sold" && state.currentLot?.status === "pending") {
			startBreak(message.lotId, state.ruleSet?.intermissionSeconds ?? 30);
		}
		onMessage?.(message);
	});

	useEffect(() => {
		const disconnect = connectAuction({
			eventId,
			initialState: firstState.current,
			onState: setLive,
			onMessage: (message, state) => handleMessage(message, state),
			onStatusChange: setStatus,
		});
		return () => {
			disconnect();
			clearInterval(countdown.current);
		};
	}, [eventId]);

	const soldLot = soldLotId ? live.lots.find((lot) => lot.id === soldLotId) : undefined;
	return {
		state: soldLot ? { ...live, currentLot: soldLot } : live,
		status,
		secondsUntilNext,
		skipBreak: endBreak,
	};
}
