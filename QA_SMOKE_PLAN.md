# Smoke test

Run this on a preview deployment with its own database before an auction night. Use two devices: one as host, one as a player.

1. **Create an event.** Payout percentages match the chosen tournament and total 100%.
2. **Host link.** The address bar shows `as=host`, not the key. Reloading keeps host access. "Copy host link" opens the auction on another device.
3. **Invites.** A player's link locks their name and lets them bid. The plain audience link only watches. A changed token shows an invalid invite.
4. **Open a team.** The player's screen shows it, with the timer, within about a second.
5. **Bid.** Both screens show the new high bid. A bid under the minimum is refused. A late bid extends the timer. At 0 only the host can bid.
6. **Pause and resume.** The time left is unchanged.
7. **Sell.** Both screens count down the break. "Skip Break" shows the next team to the host.
8. **Undo.** The latest bid is removed, or the latest sale reopens its team.
9. **Lose the network** on the player's device. "Reconnecting..." appears, and the screen catches up afterwards.
10. **Results.** The host enters winners and balances update. Once every round is entered and every winning team was sold, balances add up to zero, give or take a few cents of rounding.
11. **Recap CSV** downloads and matches the results page.
