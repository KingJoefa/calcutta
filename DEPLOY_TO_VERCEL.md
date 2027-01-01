# Deploy to Vercel

Pushing to `main` deploys production. Pushing any other branch makes a preview.

## Environment variables

Set these in Vercel under Project → Settings → Environment Variables:

| Name | Value |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** string: port `6543`, ending `?pgbouncer=true&connection_limit=5` |
| `PLAYER_TOKEN_SECRET` | A long random value, e.g. from `openssl rand -hex 32` |

`PLAYER_TOKEN_SECRET` signs host and invite links. Without it, production refuses to create events or accept host actions and bids. Changing it invalidates every link already sent.

Give previews their own database. A preview that shares production's `DATABASE_URL` writes to real auctions.

## Region

`vercel.json` runs the app in Oregon (`pdx1`), next to the database in `us-west-2`. Each bid needs about a dozen database round trips, so a distant region makes bidding take seconds. If the database moves, change the region with it.

## Database changes

Apply migrations **before** deploying code that needs them. Use the port `5432` connection string, because migrations do not work through the transaction pooler:

```bash
DATABASE_URL='<port 5432 string>' npx prisma migrate deploy
```

### Once, for a database created before migrations existed

Tables made with `prisma db push` have no migration history, so `migrate deploy` stops with error P3005. First check that the database matches the starting point:

```bash
DATABASE_URL='<port 5432 string>' npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script
```

The only difference should be adding `Event.version`. Then mark the starting point as done and apply the rest:

```bash
DATABASE_URL='<port 5432 string>' npx prisma migrate resolve --applied 0_init
```

```bash
DATABASE_URL='<port 5432 string>' npx prisma migrate deploy
```

## After deploying

Follow [QA_SMOKE_PLAN.md](./QA_SMOKE_PLAN.md).
