import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { customKnockoutRounds } from "../src/lib/tournaments";

const { prisma } = vi.hoisted(() => {
	const table = () => ({ findMany: vi.fn(), findUnique: vi.fn() });
	return { prisma: { player: table(), sale: table(), ledgerEntry: table(), bid: table(), ruleSet: table(), teamResult: table() } };
});
vi.mock("@/lib/prisma", () => ({ prisma }));

import { GET } from "../src/app/api/events/[eventId]/recap/route";

it("the recap shows winnings and the final balance for each player", async () => {
	const at = new Date();
	const sale = (n: number, playerId: string, amountCents: number) => ({ id: `s${n}`, lotId: `l${n}`, playerId, amountCents, finalizedAt: at, lot: { team: { id: `t${n}`, name: `Team ${n}` } } });
	prisma.player.findMany.mockResolvedValue([{ id: "ann", name: "Ann", handle: null }, { id: "ben", name: "Ben", handle: "@ben" }]);
	prisma.sale.findMany.mockResolvedValue([sale(1, "ann", 6000), sale(2, "ben", 2000)]);
	prisma.ledgerEntry.findMany.mockResolvedValue([
		{ type: "ante", playerId: "ann", amountCents: 1000 }, { type: "ante", playerId: "ben", amountCents: 1000 },
		{ type: "sale", playerId: "ann", amountCents: 6000 },
	]);
	prisma.bid.findMany.mockResolvedValue([]);
	prisma.ruleSet.findUnique.mockResolvedValue({ roundAllocations: customKnockoutRounds(2), payoutBasis: "total_pot", includeAnteInPot: true });
	prisma.teamResult.findMany.mockResolvedValue([{ teamId: "t2", roundResults: { r1: "W" } }]);

	const res = await GET(new NextRequest("http://localhost/api"), { params: Promise.resolve({ eventId: "e" }) });
	const [header, ann, ben] = (await res.text()).split("\n");
	expect(header).toBe("Player,Handle,Teams Won,Total Spent,Ante Paid,Net Amount Owed,Winnings,Final Balance");
	expect(ann).toBe("Ann,,Team 1,60.00,10.00,70.00,0.00,-70.00");
	expect(ben).toBe("Ben,@ben,Team 2,20.00,10.00,30.00,100.00,70.00");
});
