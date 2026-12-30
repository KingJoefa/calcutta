import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { db } = await vi.hoisted(async () => ({ db: (await import("./helpers/auctionDb")).createAuctionDb() }));
vi.mock("@/lib/prisma", () => ({ prisma: db.prisma }));

import { POST } from "../src/app/api/events/[eventId]/results/route";
import { generateHostToken } from "../src/lib/playerToken";
import { customKnockoutRounds } from "../src/lib/tournaments";

const save = async (body: unknown, token: string | null = generateHostToken("e1")) => {
	const req = new NextRequest("http://localhost/api", {
		method: "POST", body: JSON.stringify(body), headers: token ? { "x-host-token": token } : {},
	});
	const res = await POST(req, { params: Promise.resolve({ eventId: "e1" }) });
	return { status: res.status, body: await res.json() };
};
const saved = () => Object.fromEntries(db.data.teamResult.map((r) => [r.teamId, r.roundResults]));

beforeEach(() => {
	db.reset();
	db.data.event.push({ id: "e1", version: 0 }, { id: "e2", version: 0 });
	db.data.ruleSet.push({ id: "r1", eventId: "e1", roundAllocations: customKnockoutRounds(4) });
	for (const n of [1, 2, 3, 4]) db.data.team.push({ id: `t${n}`, eventId: "e1", name: `Team ${n}` });
	db.data.team.push({ id: "other", eventId: "e2", name: "Elsewhere" });
	db.data.teamResult.push({ id: "x", eventId: "e2", teamId: "other", roundResults: { r1: "W" } });
});

describe("saving tournament results", () => {
	it("replaces the event's results and leaves other events alone", async () => {
		expect((await save({ wins: { t1: ["r1"], t2: ["r1", "r2"] } })).status).toBe(200);
		expect((await save({ wins: { t1: ["r1"], t3: [] } })).status).toBe(200);
		expect(saved()).toEqual({ t1: { r1: "W" }, other: { r1: "W" } });
	});

	it("needs the host key", async () => {
		expect((await save({ wins: { t1: ["r1"] } }, null)).status).toBe(403);
		expect((await save({ wins: { t1: ["r1"] } }, generateHostToken("e2"))).status).toBe(403);
		expect(saved()).toEqual({ other: { r1: "W" } });
	});

	it.each([
		["a team from another event", { wins: { other: ["r1"] } }],
		["an unknown round", { wins: { t1: ["r9"] } }],
		["too many winners", { wins: { t1: ["r1"], t2: ["r1"], t3: ["r1"] } }],
		["junk", { wins: "junk" }],
		["junk rounds", { wins: { t1: "r1" } }],
		["nothing", {}],
	])("rejects %s and changes nothing", async (_name, body) => {
		const res = await save(body);
		expect(res.status).toBe(400);
		expect(res.body.error).toEqual(expect.any(String));
		expect(saved()).toEqual({ other: { r1: "W" } });
	});
});
