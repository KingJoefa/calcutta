# Draft Night redesign

**Goal:** make auctionsquad.fun look and read like a commercial product, without changing how auctions work.

**Direction:** Draft Night, chosen by the owner on 2026-12-31. See `docs/design/kits.md`.

**Who it is for:** friends bidding from their own phones, plus one host running the auction.

## Done means

- A bidder can see the team, price, leader, clock and bid button on a 375 x 667 phone without scrolling.
- A bid at the minimum takes one tap. A price change cannot raise the amount under someone's thumb.
- Every screen passes WCAG AA contrast, works by keyboard, and has no sideways scroll at 360 px.
- No browser `alert` or `confirm` pop-ups during an auction.
- No API, database or auction-rule changes.

## Updates, in shipping order

1. Kit, header, icon, share image, and the home page. Event setup moves to `/new`.
2. Phone bidding screen.
3. Host dashboard.
4. Results and payouts.

Depends on PR #2, which rewrote these screens' data layer.

## Not now

- The Clubhouse kit for golf majors, and other sports.
- Choosing a kit per event.
