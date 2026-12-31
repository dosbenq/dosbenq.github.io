# What was decided before the runs

Written 31 December 2026, after a three-player pilot (one Haiku, one Sonnet, one Opus, wholesaler seat) and before any other run.
The pilot is not counted in any result, because its instructions were delivered differently.

**Players.** Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6, run as Claude Code subagents. Each seat is a separate agent with
no memory of other games. Each gets `brief.txt` and sees only its own desk.

**Whole teams.** Four copies of one model run the four seats for 36 weeks with the 1989 demand (4 a week, then 8 from week 5).
- Plain desk: 6 teams per model. The desk shows the trucks on their way and the last 8 weeks, as the 1989 board did.
- Tally desk: 6 teams per model. One extra line gives the total ordered but not yet received.

**Single seats.** One AI takes one seat. Rules fitted to a 1989 team run the other three. 24 weeks, 3 seasons x 4 seats x 3 models x 2 runs.

**Main measures**
1. Team cost over 36 weeks, against $2,028 for the 1989 teams.
2. Beta, the share of unreceived orders a player takes into account, fitted to each seat's orders with Sterman's rule. 1989 mean: 0.34.
3. Whether the tally line lowers team cost, for each model.
4. The factory's largest weekly order.

**Expected.** Haiku will under-count unreceived orders and the tally will help it most. Opus and Sonnet will gain little.

**Rules.** Every finished game is reported. A game is dropped only if a player scripted its orders or read files, and the drop is listed.
