import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { db } = await vi.hoisted(async () => {
	const { createAuctionDb } = await import("./helpers/auctionDb");
	return { db: createAuctionDb() };
});
vi.mock("@/lib/prisma", () => ({ prisma: db.prisma }));
vi.mock("@/server/wsServer", () => ({ getWsServer: () => ({ broadcast: () => {} }) }));

import { POST as openRoute } from "../src/app/api/lots/[lotId]/open/route";
import { POST as bidRoute } from "../src/app/api/lots/[lotId]/bid/route";
import { POST as pauseRoute } from "../src/app/api/lots/[lotId]/pause/route";
import { POST as acceptRoute } from "../src/app/api/lots/[lotId]/accept/route";
import { POST as sellRoute } from "../src/app/api/lots/[lotId]/sell/route";
import { POST as undoRoute } from "../src/app/api/events/[eventId]/undo/route";
import { POST as randomizeRoute } from "../src/app/api/events/[eventId]/randomize/route";
import { POST as importRoute } from "../src/app/api/events/[eventId]/import-teams/route";
import { GET as playerLinksRoute } from "../src/app/api/events/[eventId]/player-links/route";
import { readHostKey } from "../src/lib/hostAccess";
import { generateHostToken, generatePlayerToken } from "../src/lib/playerToken";

const HOST = generateHostToken("e1");
const request = (body: unknown, hostToken?: string) =>
	new NextRequest("http://localhost/api", {
		method: "POST",
		headers: hostToken ? { "x-host-token": hostToken } : {},
		body: JSON.stringify(body),
	});
const inLot = (lotId: string) => ({ params: Promise.resolve({ lotId }) });
const inEvent = { params: Promise.resolve({ eventId: "e1" }) };
const bid = (body: object, hostToken?: string) =>
	bidRoute(request({ playerId: "ben", amountCents: 1500, ...body }, hostToken), inLot("l1"));

beforeEach(async () => {
	db.reset();
	await db.prisma.event.create({ data: { id: "e1", name: "Night", rngSeed: "s" } });
	await db.prisma.ruleSet.create({
		data: { eventId: "e1", minIncrementCents: 500, auctionTimerSeconds: 45, antiSnipeExtensionSeconds: 17 },
	});
	for (const id of ["ann", "ben"]) await db.prisma.player.create({ data: { id, eventId: "e1", name: id } });
	for (const n of [1, 2]) {
		await db.prisma.team.create({ data: { id: `t${n}`, eventId: "e1", name: `Team ${n}` } });
		await db.prisma.lot.create({ data: { id: `l${n}`, eventId: "e1", teamId: `t${n}`, orderIndex: n } });
	}
	const opened = await openRoute(request({ playerId: "ann", openingBidCents: 1000 }, HOST), inLot("l1"));
	expect(opened.status).toBe(200);
});

describe("host-only endpoints", () => {
	const endpoints: Array<[string, (token?: string) => Promise<Response>]> = [
		["open", (t) => openRoute(request({ playerId: "ann", openingBidCents: 1000 }, t), inLot("l2"))],
		["pause", (t) => pauseRoute(request({}, t), inLot("l1"))],
		["accept", (t) => acceptRoute(request({}, t), inLot("l1"))],
		["sell", (t) => sellRoute(request({}, t), inLot("l1"))],
		["undo", (t) => undoRoute(request({}, t), inEvent)],
		["randomize", (t) => randomizeRoute(request({}, t), inEvent)],
		["import-teams", (t) => importRoute(request({ teams: [{ name: "X" }] }, t), inEvent)],
		["player-links", (t) => playerLinksRoute(request({}, t), inEvent)],
	];

	it.each(endpoints)("%s refuses anyone without this event's host token", async (_name, call) => {
		const before = structuredClone(db.data);
		for (const token of [undefined, "0".repeat(24), generateHostToken("e2"), generatePlayerToken("e1", "ann")]) {
			const res = await call(token);
			expect(res.status).toBe(403);
			expect(await res.json()).toEqual({ error: "Host access required" });
		}
		expect(db.data).toEqual(before);
	});

	it("gives the host every player's invite token", async () => {
		const res = await playerLinksRoute(request({}, HOST), inEvent);
		const { players } = await res.json();
		expect(players.map((p: any) => p.token)).toEqual(["ann", "ben"].map((id) => generatePlayerToken("e1", id)));
	});
});

describe("who can bid", () => {
	it("refuses a bid with no invite token", async () => {
		const res = await bid({});
		expect(res.status).toBe(403);
		expect((await res.json()).error).toMatch(/invite link/i);
	});

	it("refuses a caller who only claims to be the host", async () => {
		expect((await bid({ asHost: true })).status).toBe(403);
		expect((await bid({}, generateHostToken("e2"))).status).toBe(403);
	});

	it("refuses one player's token used for another player", async () => {
		expect((await bid({ token: generatePlayerToken("e1", "ann") })).status).toBe(403);
	});

	it("accepts the player's own token, and the host entering a bid for a player", async () => {
		expect((await bid({ token: generatePlayerToken("e1", "ben") })).status).toBe(200);
		expect((await bid({ amountCents: 2000 }, HOST)).status).toBe(200);
	});
});

describe("host key in a page link", () => {
	it("is accepted only when it belongs to that event", () => {
		expect(readHostKey("e1", HOST)).toBe(HOST);
		expect(readHostKey("e1", ` ${HOST} `)).toBe(HOST);
		for (const bad of [undefined, "", "1", generateHostToken("e2"), generatePlayerToken("e1", "ann"), [HOST, HOST]]) {
			expect(readHostKey("e1", bad)).toBeNull();
		}
	});
});
