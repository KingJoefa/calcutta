import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { db } = await vi.hoisted(async () => {
	const { createAuctionDb } = await import("./helpers/auctionDb");
	return { db: createAuctionDb() };
});
vi.mock("@/lib/prisma", () => ({ prisma: db.prisma }));
vi.mock("@/server/wsServer", () => ({ getWsServer: () => ({ broadcast: vi.fn() }) }));

import { POST as openRoute } from "../src/app/api/lots/[lotId]/open/route";
import { POST as acceptRoute } from "../src/app/api/lots/[lotId]/accept/route";
import { POST as randomizeRoute } from "../src/app/api/events/[eventId]/randomize/route";
import { POST as importRoute } from "../src/app/api/events/[eventId]/import-teams/route";
import { generateHostToken } from "../src/lib/playerToken";

const request = (body?: unknown, eventId = "e1") =>
	new NextRequest("http://localhost/api", {
		method: "POST",
		headers: { "x-host-token": generateHostToken(eventId) },
		body: JSON.stringify(body ?? {}),
	});
const read = async (res: Response) => ({ status: res.status, body: await res.json() });
const eventParams = (eventId: string) => ({ params: Promise.resolve({ eventId }) });
const lotParams = (lotId: string) => ({ params: Promise.resolve({ lotId }) });

const randomize = async (eventId = "e1") => read(await randomizeRoute(request({}, eventId), eventParams(eventId)));
const importTeams = async (teams: unknown, eventId = "e1") =>
	read(await importRoute(request({ teams }, eventId), eventParams(eventId)));
const open = async (lotId: string) =>
	read(await openRoute(request({ playerId: "ann", openingBidCents: 500 }), lotParams(lotId)));
const accept = async (lotId: string) => read(await acceptRoute(request(), lotParams(lotId)));

const teamName = (id: string) => db.data.team.find((t) => t.id === id)!.name;
const order = () =>
	db.data.lot
		.filter((l) => l.eventId === "e1")
		.sort((a, b) => a.orderIndex - b.orderIndex)
		.map((l) => ({ id: l.id, name: teamName(l.teamId), index: l.orderIndex, status: l.status }));
const names = () => order().map((l) => l.name);

/** Creates teams T1..T4 with lots l0..l3 in that order. */
async function setOrder() {
	for (const n of [0, 1, 2, 3]) {
		await db.prisma.team.create({ data: { id: `t${n}`, eventId: "e1", name: `T${n + 1}`, seed: null, region: null, bracket: null } });
		await db.prisma.lot.create({ data: { id: `l${n}`, eventId: "e1", teamId: `t${n}`, orderIndex: n } });
	}
}

beforeEach(async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	db.reset();
	for (const id of ["e1", "e2"]) await db.prisma.event.create({ data: { id, name: id, rngSeed: "seed" } });
	await db.prisma.ruleSet.create({
		data: { eventId: "e1", minIncrementCents: 500, auctionTimerSeconds: 45, antiSnipeExtensionSeconds: 17 },
	});
	await db.prisma.player.create({ data: { id: "ann", eventId: "e1", name: "Ann" } });
});
afterEach(() => vi.restoreAllMocks());

describe("randomize", () => {
	beforeEach(setOrder);

	it("gives every team a new lot while no team has been opened", async () => {
		expect(await randomize()).toEqual({ status: 200, body: { ok: true, count: 4 } });
		expect(names().sort()).toEqual(["T1", "T2", "T3", "T4"]);
		expect(order().map((l) => l.index)).toEqual([0, 1, 2, 3]);
	});

	it("refuses while a team is open and keeps its bid", async () => {
		await open("l0");
		const before = order();
		expect((await randomize()).status).toBe(400);
		expect(order()).toEqual(before);
		expect(db.data.bid).toHaveLength(1);
	});

	it("refuses after a sale and keeps it", async () => {
		await open("l0");
		await accept("l0");
		expect((await randomize()).status).toBe(400);
		expect(db.data.sale).toHaveLength(1);
	});

	it("never discards a team that is being opened at the same moment", async () => {
		const [opened, shuffled] = await Promise.all([open("l0"), randomize()]);
		expect([opened.status, shuffled.status].filter((s) => s === 200)).toHaveLength(1);
		const wasOpened = opened.status === 200 ? 1 : 0;
		expect(order().filter((l) => l.status === "open")).toHaveLength(wasOpened);
		expect(db.data.bid).toHaveLength(wasOpened);
		expect(order()).toHaveLength(4);
	});

	it("survives being pressed twice together", async () => {
		const results = await Promise.all([randomize(), randomize()]);
		expect(results.map((r) => r.status)).toEqual([200, 200]);
		expect(names().sort()).toEqual(["T1", "T2", "T3", "T4"]);
	});

	it("reports an unknown event and an event with no teams", async () => {
		expect((await randomize("nope")).status).toBe(404);
		expect((await randomize("e2")).status).toBe(400);
	});
});

describe("import teams", () => {
	it("puts the first import into a random order", async () => {
		const res = await importTeams([{ name: "A" }, { name: "B" }, { name: "C" }]);
		expect(res).toMatchObject({ status: 200, body: { ok: true, randomized: true, added: 3 } });
		expect(names().sort()).toEqual(["A", "B", "C"]);
	});

	it("adds late teams after the existing ones without moving them", async () => {
		await setOrder();
		await open("l0");
		await accept("l0");
		const before = order();
		const res = await importTeams([{ name: "Late 1" }, { name: "Late 2" }]);
		expect(res).toMatchObject({ status: 200, body: { ok: true, randomized: false, added: 2 } });
		expect(order().slice(0, 4)).toEqual(before);
		expect(names().slice(4).sort()).toEqual(["Late 1", "Late 2"]);
		expect(order().slice(4)).toMatchObject([
			{ index: 4, status: "pending" },
			{ index: 5, status: "pending" },
		]);
	});

	it("also schedules teams that an earlier import left out", async () => {
		await setOrder();
		await db.prisma.team.create({ data: { eventId: "e1", name: "Stranded" } });
		await importTeams([{ name: "Late" }]);
		expect(names().slice(4).sort()).toEqual(["Late", "Stranded"]);
	});

	it("does not put a team up for auction twice when it is imported again", async () => {
		await setOrder();
		const res = await importTeams([{ name: " t1 " }, { name: "New" }, { name: "new" }]);
		expect(res.body.added).toBe(1);
		expect(names()).toEqual(["T1", "T2", "T3", "T4", "New"]);
	});

	it("keeps same-named teams apart when their region or seed differs", async () => {
		await importTeams([
			{ name: "Miami", region: "East", seed: 5 },
			{ name: "Miami", region: "West", seed: 10 },
		]);
		expect(names()).toEqual(["Miami", "Miami"]);
	});

	it("schedules every team when two imports arrive together", async () => {
		await setOrder();
		const results = await Promise.all([importTeams([{ name: "X" }]), importTeams([{ name: "Y" }])]);
		expect(results.map((r) => r.status)).toEqual([200, 200]);
		expect(names()).toEqual(["T1", "T2", "T3", "T4", "X", "Y"]);
	});

	it("schedules late teams that arrive while a team is being opened", async () => {
		await setOrder();
		const [opened, imported] = await Promise.all([open("l0"), importTeams([{ name: "X" }])]);
		expect([opened.status, imported.status]).toEqual([200, 200]);
		expect(names()).toEqual(["T1", "T2", "T3", "T4", "X"]);
		expect(order().map((l) => l.status)).toEqual(["open", "pending", "pending", "pending", "pending"]);
		expect(db.data.bid).toHaveLength(1);
	});

	it.each([[[]], ["nope"], [[{ name: "  " }]], [[{ name: "A" }, null]], [[{ name: "A", seed: "one" }]]])(
		"rejects %j without saving anything",
		async (teams) => {
			expect((await importTeams(teams)).status).toBe(400);
			expect(db.data.team).toHaveLength(0);
		},
	);

	it("reports an unknown event", async () => {
		expect((await importTeams([{ name: "A" }], "nope")).status).toBe(404);
	});
});
