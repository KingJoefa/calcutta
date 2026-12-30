# Football Calcutta Style Auction

A real-time Football Calcutta Style auction web application built with Next.js 16 and PostgreSQL.

## Quick Start

1. **Setup environment**:
   ```bash
   bash setup-env.sh  # Creates .env file (update DATABASE_URL)
   ```

2. **Setup database**:
   ```bash
   npm run prisma:generate  # Generate Prisma client
   npx prisma migrate deploy # Create database tables
   ```

3. **Run development server**:
   ```bash
   npm run dev
   ```

4. **Open**: [http://localhost:3000](http://localhost:3000)

## Guides

- [Running an auction](./OPERATING_INSTRUCTIONS.md)
- [Deploying, and upgrading an existing database](./DEPLOY_TO_VERCEL.md)

## How it works

- `src/lib/auction.ts` holds every rule for a live auction. Each action updates the event's row first, which locks it and raises its `version`, so actions happen strictly one after another.
- Screens poll `/api/events/[eventId]/state?v=N` and get an empty 204 unless something changed (`src/client/auctionFeed.ts`). This works on serverless hosting, so there is no WebSocket server.
- Payouts are worked out from the sales, the payout percentages and the results the host enters. They are never stored (`src/lib/settlement.ts`).
- Schema changes need a migration: `npx prisma migrate dev --name <change>`.

Before pushing, run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. CI runs the same checks.

## Key Features

- ✅ Live auction updates on every screen
- ✅ Payout percentages per tournament, results entry and final balances
- ✅ Two-view architecture: Presenter Dashboard (host/admin) and Audience View (public bidding)
- ✅ Dark command center dashboard with unified host controls
- ✅ Clean, mobile-responsive audience view
- ✅ Team import and deterministic randomization
- ✅ Anti-snipe timer extensions
- ✅ Complete financial ledger and recap export

## Views

- **Home** (`/`) - Create new auction events
- **Presenter Dashboard** (`/presenter/[eventId]?hostKey=...`) - Unified host/admin control center (team import, auction management, timer controls). Opens only with the event's private host link
- **Results** (`/host/[eventId]/results`) - Sales, payouts and balances. The host also enters tournament results and can change payouts here
- **Audience View** (`/audience/[eventId]`) - View-only for anyone; players bid through their personal invite link

Host and invite links are signed with `PLAYER_TOKEN_SECRET`, which is required in production. To get the host link for an existing event, run `npm run host-link -- <eventId> <site address>` with the same secret the site uses.

## Tech Stack

- Next.js 16 (App Router)
- PostgreSQL + Prisma ORM
- TypeScript

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [Prisma Documentation](https://www.prisma.io/docs)
