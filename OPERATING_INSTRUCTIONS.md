# Football Calcutta Style Auction - Operating Instructions

## Overview
This guide explains how to run a Football Calcutta Style auction using the web application. The app provides two views: **Presenter Dashboard** (host/admin control center) and **Audience View** (public bidding).

---

## Setup & Preparation

### 1. Create a New Auction Event

**Location**: Home page (`/`)

1. **Enter Event Name**: e.g., "Super Bowl 2024 Calcutta"
2. **Configure Settings**:
   - **Ante**: Entry fee per player (default: $10.00)
   - **Minimum Increment**: Minimum bid increase (default: $1.00)
   - **Auction Timer**: Countdown duration in seconds (default: 30)
   - **Anti-Snipe Extension**: Additional time when bid placed near end (default: 10 seconds)
3. **Add Players**:
   - Enter one player per line in the textarea
   - Optional: Add @handle (e.g., "John @johnny")
   - If left blank, defaults to 4 demo players
4. **Click "Create Event"**
   - You'll be redirected to the Presenter Dashboard
   - **Click "Copy host link" and save it.** It is your private key to the auction; anyone who has it can run it. It is kept out of the address bar so the screen is safe to project. The same browser remembers it, but another device needs the link
   - Ante is automatically charged to all players

### 2. Import Football Teams

**Location**: Presenter Dashboard (`/presenter/[eventId]`)

1. **If no teams exist, you'll see the "Import Teams" section automatically**
   - The section is hidden once teams are in the auction order
2. **Enter team names** (one per line):
   ```
   Kansas City Chiefs
   Buffalo Bills
   Baltimore Ravens
   ...
   ```
   - Supports 14 teams (standard Football playoff bracket)
   - Can include seed/region info: `Kansas City Chiefs (AFC #1)`
3. **Click "Import Football Teams"**
   - Teams are automatically randomized into auction lots
   - Importing a team that is already in the event skips it
   - Teams imported later go to the end of the order, even after bidding starts. The dashboard has no button for this yet, so it needs a request to `/api/events/[eventId]/import-teams` with the `x-host-token` header
   - The order can be reshuffled only until the first team is opened
   - The order is deterministic based on the event's RNG seed

### 2b. Update NFL Playoff Preset Weekly

To keep the home-page preset current during the season:

1. Run `npm run update:nfl-playoff-preset`
2. The script pulls the latest ESPN standings for the 2025 season
3. It auto-loads seeds 1–9 through Week 17, then drops to the final 7 seeds after Week 18

Optional overrides:
- `npm run update:nfl-playoff-preset -- --max-seed 9`
- `npm run update:nfl-playoff-preset -- --final`

---

## Running the Auction

### 3. Use Presenter Dashboard

**Location**: `/presenter/[eventId]` (you're already here after creating the event)

The Presenter Dashboard provides:
- **Left Panel**: Current team, bid amount, timer, and host controls
- **Right Panel**: Real-time activity feed of all bids

### 4. Open Lot for Bidding

**On Presenter Dashboard**:
1. **Click "Open Lot"** button (left panel)
   - Timer starts automatically (default: 30 seconds)
   - Current team is displayed prominently
   - All connected clients see the team is open for bidding

### 5. Accept Bids

**Players can bid via two methods**:

#### Method A: Audience View (Recommended)
- **Location**: each player's personal invite link, copied from the Presenter Dashboard
- The link identifies the player, so there is no name to pick. `/audience/[eventId]` on its own is view-only
- Enter bid amount (must meet minimum increment)
- Click "Bid" button
- All views update in real-time

#### Method B: Presenter Dashboard
- Host can place bids on behalf of players from the Presenter Dashboard
- Select player from dropdown
- Enter bid amount (in cents) or use +$1, +$5, +$10 buttons
- Click "Bid" button

**Bid Rules**:
- Bid must be ≥ current bid + minimum increment
- Timer extends automatically if bid placed within anti-snipe window
- Once the timer reaches 0, only the host can bid; nobody can bid while it is paused
- Only one team can be open at a time
- Highest bidder is displayed in real-time

### 6. Finalize Sale

**On Presenter Dashboard**:
1. **Verify winning bid** is displayed:
   - Team name
   - High bidder name
   - Bid amount
2. **Click "Accept Bid & Advance"** (red button)
   - Sale is recorded
   - Ledger entry created
   - Next team automatically becomes available
   - All views update to show team is sold

### 7. Repeat Process

**For each remaining team**:
1. Click "Open Lot" on Presenter Dashboard
2. Allow bidding (timer runs automatically)
3. Accept winning bid when timer expires or bidding stops
4. Repeat until all teams are sold

**Undo Last** (if needed):
- Each click reverses one step, newest first
- While a team is open: removes its latest bid. Undoing the opening bid returns the team to "pending"
- When no team is open: reverses the last sale and reopens that team with the anti-snipe time on the clock

---

## Standard Payout Structure

The app uses **additive payout percentages** based on playoff round wins:

| Round | Teams | % of Pot per Team | Total Round % |
|-------|-------|-------------------|---------------|
| **Wild Card (WC)** | 6 teams | 4% | 24% |
| **Divisional (DIV)** | 4 teams | 6% | 24% |
| **Conference (CONF)** | 2 teams | 12% | 24% |
| **Super Bowl (SB)** | 1 team | 28% | 28% |
| **Total** | | | **100%** |

Those are the Football Playoffs defaults. College Football and World Cup have their own, and any other list of teams gets a knockout where each round is worth twice the one before. You can change the percentages when you create the event, as long as they total 100% of the pot. You can also change them on the Results page until results are saved. **If you add teams after creating the event, check them there:** the app warns you when the rounds no longer match the teams, but never changes agreed percentages by itself.

**Note**: Percentages are additive. For example:
- Winning WC game = 4% of pot
- Winning WC + DIV games = 4% + 6% = 10% of pot
- Winning all rounds = 4% + 6% + 12% + 28% = 50% of pot

---

## Determining Payouts (Post-Auction)

### 8. Export Recap Data

**Location**: Presenter Dashboard header

**Method**: Click the **"Download Recap CSV"** button in the Presenter Dashboard header (top left, below the event name). The CSV file will automatically download with a filename like `recap-[eventId]-[date].csv`.

**Alternative Method**: Navigate directly to `/api/events/[eventId]/recap` in your browser to download the CSV.

**CSV Export Contains**:
- Player name and handle
- Football teams won
- Total spent and ante paid
- Net amount owed before winnings
- Winnings and final balance, from the results entered so far

### 9. Enter Playoff Results

**Location**: Results page, opened from the host dashboard

1. Tick every round each team won. A first-round bye needs no tick
2. Click **Save results**. You can save after each round and correct mistakes later

Results that cannot be right, such as too many winners in a round, are refused.

### 10. Calculate Net Payouts

The Results page and the recap CSV show each balance. A positive balance is owed to the player; a negative one is owed to the pot.

**Formula**:
```
Net Payout = (Winnings from teams) - (Total Spent) - (Ante)
```

**Example**:
- Player spent $50 on teams
- Player paid $10 ante
- Player's teams won: WC (4%) + DIV (6%) = 10% of $500 pot = $50
- Net Payout = $50 - $50 - $10 = -$10 (owes $10)

---

## View Descriptions

### Presenter Dashboard (`/presenter/[eventId]`)
- **Purpose**: Unified host/admin control center for running the auction
- **Features**:
  - Dark, low-glare interface
  - Large display of current team and bid
  - Countdown timer with visual warnings
  - Host-only controls (Open, Pause/Resume, Accept & Advance, Undo)
  - Real-time activity feed
  - Team import and randomization (when no teams exist)
  - Player list display
  - Full auction management capabilities
- **Use**: Primary interface for auctioneer/host - handles setup, team import, and live auction control

### Audience View (`/audience/[eventId]`)
- **Purpose**: Public-facing interface for players to bid
- **Features**:
  - Clean, readable layout
  - Large typography for screen sharing
  - Current team and high bid display
  - Countdown timer
  - Simple bid input form
  - Mobile-responsive
- **Use**: Send each player their own invite link to bid; share the plain URL with people who only watch

---

## Tips & Best Practices

1. **Before Starting**:
   - Test both views and check that a bid on one appears on the other
   - Verify all players are listed correctly
   - Confirm ante amount is appropriate
   - Import teams using the Presenter Dashboard

2. **During Auction**:
   - Keep Presenter Dashboard on main screen/projector
   - Share Audience View URL with all participants
   - Monitor activity feed for bid disputes

3. **Timer Management**:
   - Timer starts automatically when lot opens
   - Extends automatically on bids within anti-snipe window
   - Pause/Resume available on Presenter Dashboard; the time left is kept however long the pause
   - Host must manually accept bid when timer expires

4. **Error Handling**:
   - If bid fails, check minimum increment requirement
   - If timer doesn't update, refresh the page
   - Use "Undo Last Sale" if wrong bid accepted

5. **After Auction**:
   - Export recap CSV for record keeping
   - Verify all teams were sold
   - Enter tournament results on the Results page as rounds finish

---

## Troubleshooting

**Issue**: Teams not randomizing
- **Solution**: Ensure you clicked "Import Football Teams" only once

**Issue**: Bids not appearing in real-time
- **Solution**: Look for a "Reconnecting..." banner and check the network, then refresh the page

**Issue**: Timer not counting down
- **Solution**: Verify lot status is "open", refresh page

**Issue**: Can't place bid
- **Solution**: Check bid meets minimum increment (current bid + min increment)

**Issue**: Wrong bid accepted
- **Solution**: Use "Undo Last Sale" button immediately

---

## Quick Reference

| Action | Location | Button/Control |
|--------|----------|---------------|
| Create Event | Home (`/`) | "Create Event" |
| Import Teams | Presenter Dashboard | "Import Football Teams" |
| Open Lot | Presenter Dashboard | "Open Lot" |
| Place Bid | Audience View | "Bid" button |
| Accept Sale | Presenter Dashboard | "Accept Bid & Advance" |
| Undo Sale | Presenter Dashboard | "Undo Last Sale" |
| Export Recap | Presenter Dashboard | "Download Recap CSV" button (header) |

---

**Last Updated**: Current session
**App Version**: Next.js 16.0.1

