# Football Calcutta Style Auction

A real-time Football Calcutta Style auction web application built with Next.js 16, PostgreSQL, and WebSockets.

## Quick Start

1. **Setup environment**:
   ```bash
   bash setup-env.sh  # Creates .env file (update DATABASE_URL)
   ```

2. **Setup database**:
   ```bash
   npm run prisma:generate  # Generate Prisma client
   npx prisma db push        # Create database tables
   ```

3. **Run development server**:
   ```bash
   npm run dev
   ```

4. **Open**: [http://localhost:3000](http://localhost:3000)

## Project Status

📋 **See [PROJECT_STATUS.md](./PROJECT_STATUS.md) for detailed status, features, and updates.**

## Key Features

- ✅ Real-time auction management with WebSocket updates
- ✅ Two-view architecture: Presenter Dashboard (host/admin) and Audience View (public bidding)
- ✅ Dark command center dashboard with unified host controls
- ✅ Clean, mobile-responsive audience view
- ✅ Team import and deterministic randomization
- ✅ Anti-snipe timer extensions
- ✅ Complete financial ledger and recap export

## Views

- **Home** (`/`) - Create new auction events
- **Presenter Dashboard** (`/presenter/[eventId]?hostKey=...`) - Unified host/admin control center (team import, auction management, timer controls). Opens only with the event's private host link
- **Audience View** (`/audience/[eventId]`) - View-only for anyone; players bid through their personal invite link

Host and invite links are signed with `PLAYER_TOKEN_SECRET`, which is required in production. To get the host link for an existing event, run `npm run host-link -- <eventId> <site address>` with the same secret the site uses.

## Tech Stack

- Next.js 16.0.1 (App Router)
- PostgreSQL + Prisma ORM
- WebSocket (real-time updates)
- TypeScript

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [Prisma Documentation](https://www.prisma.io/docs)
