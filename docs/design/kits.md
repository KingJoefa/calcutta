# Design kits

Auction Squad looks like the sport being auctioned. A kit is one visual world: type, color and shape. Screens are built once and take their look from the kit's tokens.

| Kit | For | Status |
|---|---|---|
| Draft Night | Football (NFL playoffs, College Football Playoff). Also the default for every other tournament until it has its own | Built: `src/kits/draft-night.css` |
| Clubhouse | Golf pools on the majors, such as the Masters | Planned. Hand-painted leaderboard: white ruled board on fairway green, slotted number plates, pennant red for anything urgent |

Samples of both: https://claude.ai/artifact/KtT6g7PhR59nSAQnX4fkYk (private to the owner). "Sale Night" on that page, the raffle-ticket look, was rejected. Do not bring it back.

## Rules for every kit

- People bid from their own phones. Design the phone bidding screen first.
- Screens use tokens (`--ground`, `--hot`, `--display` and so on), never raw colors. Team colors come from `src/lib/teamColors.ts`.
- `--hot` means "act now": the main button and the last ten seconds. Nothing else uses it.
- One main button per screen.
- White text on a team color must reach 4.5:1. `tests/teamColors.test.ts` enforces this.
- Use team names and colors only. No logos, no league marks.

## Draft Night

A live sports broadcast. Kanit 800 italic for team names, prices and the clock. Chivo for everything people read. Slanted slabs, flat color, no shadows, gradients or rounded cards. The team up for bid takes over the top of the screen in its own colors. In the last ten seconds the clock panel floods with `--hot`.

Slants are drawn on a `::before` layer, not with `clip-path` on the control, so keyboard focus outlines stay visible.

## Adding a kit

1. Copy `src/kits/draft-night.css` to a new file, change the selector to `[data-kit="<name>"]`, and set every token.
2. Load its fonts in `src/app/layout.tsx`.
3. Choose the kit per event. Today `layout.tsx` sets one kit for the whole site, because every tournament uses Draft Night. Golf will need the event to record its tournament.
