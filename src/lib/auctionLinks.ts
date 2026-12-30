/** Links between the auction screens. Host pages need the host key; bidder pages carry the invite. */

export type Invite = { playerId: string; token: string };

const withQuery = (path: string, params: Record<string, string>) => {
	const query = new URLSearchParams(params).toString();
	return query ? `${path}?${query}` : path;
};
const inviteParams = (invite?: Invite | null) =>
	invite ? { player: invite.playerId, token: invite.token } : ({} as Record<string, string>);

export const presenterHref = (eventId: string, hostToken: string) =>
	withQuery(`/presenter/${eventId}`, { hostKey: hostToken });

/** The bidder screen in host mode, where the host enters bids for any player. */
export const hostAudienceHref = (eventId: string, hostToken: string) =>
	withQuery(`/audience/${eventId}`, { hostKey: hostToken });

/** Without an invite this is the view-only screen. */
export const audienceHref = (eventId: string, invite?: Invite | null) =>
	withQuery(`/audience/${eventId}`, inviteParams(invite));

export const resultsHref = (eventId: string, viewer: { hostToken: string } | Invite | null = null) =>
	withQuery(
		`/host/${eventId}/results`,
		viewer && "hostToken" in viewer ? { hostKey: viewer.hostToken } : inviteParams(viewer),
	);

/** An invited bidder is always themselves; only the host picks a name. */
export const resolveBidderId = (lockedPlayerId: string | null, selectedPlayerId: string) =>
	lockedPlayerId ?? selectedPlayerId;
