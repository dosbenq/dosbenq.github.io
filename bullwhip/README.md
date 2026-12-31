# Beat the Bullwhip

The Beer Distribution Game on a 3D road. You run one stop between the brewery and the shop for 24 weeks,
against recorded games by Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6.

Plain ES modules, no build step. The page borrows three.js, two drive modules and the font from the rest of this site.

## What the AI players did

Four copies of one model ran the four stops for 36 weeks, with the demand used in 1989. Six teams per row.

| Team | Mean cost | Range | Share of the crates on order that was counted |
|---|---|---|---|
| Haiku | $8,336 | $5,709 to $13,118 | 43% |
| Haiku, with the line | $1,986 | $1,492 to $2,874 | 84% |
| Sonnet | $1,243 | $1,011 to $1,498 | 84% |
| Sonnet, with the line | $1,492 | $1,341 to $1,602 | 81% |
| Opus | $707 | $558 to $860 | 87% |
| Opus, with the line | $779 | $692 to $823 | 89% |
| 11 student teams, 1989 | $2,028 | | 34% |
| Best fixed rule | $180 | | 100% |

"The line" is one extra line on the desk: *Total you have ordered but not yet received*.

Another 72 games put one AI at one stop, three seasons by four stops by three models, twice each. Those are the recordings you race. You always race run 1; the result page shows both runs.

## How the runs worked

- Every player was its own Claude Code agent. It got `lab/brief.txt`, saw only its own desk, and placed one order at a time with a one-sentence reason. It could not see the length of the game.
- `lab/PROTOCOL.md` was written before the main runs. All 108 games finished and all are in the results. Three pilot games are not.
- `lab/runs/moves.jsonl` holds all 6,912 orders with their reasons and times. No player's pace or notes looked scripted: the fastest gap between two orders was 0.9 seconds and the typical one two to three seconds.

## Checks against the paper

- Fitted rules for all 44 students come from Table 4 of Sterman (1989). Their means match his: theta 0.36, alpha 0.26.
- His best rule costs $180 a team here, and $204, his figure, once the opening week is counted. The split between stops differs from his by up to $4.
- The 11 student teams, simulated from their fitted rules, average $2,160. The real teams averaged $2,028.
- The share counted is beta in his ordering rule, fitted by least squares. Given rules with a known beta, the fit is off by 0.013 at the median.
- 11 of 144 team players are left out of that share, because their orders ignored their stock (alpha under 0.05).

## Limits

- Six teams per row is a small sample.
- Claude has read about this game. Sonnet and Opus named it in the pilot.
- The three stops you don't run follow fitted rules, without the noise of real people.
- Others have put language models in the Beer Game before (for example arXiv 2505.18597 and 2605.17036).

## Run it

From the site's root folder: `python3 -m http.server`, then open `/bullwhip/`.

From this folder:

```
node --test lab/engine.test.js lab/fit.test.js
node lab/analyse.js && node lab/build-data.js      # recordings to page data
```

To record new games, move `lab/runs/` aside, make a fresh plan with `node lab/plan.js chain haiku plain 6`,
start `node lab/server.js lab/runs/plan.json`, and give each agent `lab/brief.txt` and its key.

## Source

J. D. Sterman, "Modeling Managerial Behavior: Misperceptions of Feedback in a Dynamic Decision Making Experiment",
*Management Science* 35 (3), 1989.
