# Overbuilt

Four AI-run factories fight for the same buyers. None can see what the others are building, so they build too much.

Open `/overbuilt/` on the site to watch the recorded seasons in 3D, take over one of the factories, or read the results.

## What we found

Average profit per factory over the same six hidden demand curves. All players are Claude models.

| Who runs the factories | Seasons | Machines bought on day one | Profit per factory |
| --- | --- | --- | --- |
| One Opus runs all four | 12 | 1.3 | $391k |
| Four Sonnet rivals | 6 | 2.4 | $360k |
| Four Opus rivals, warned with last season's results | 6 | 2.1 | $342k |
| Four Opus rivals who can make public statements | 6 | 4.2 | $322k |
| Four Opus rivals | 12 | 4.5 | $296k |
| Four Haiku rivals | 6 | 2.3 | $259k |

Swapping single factories between recorded Opus seasons gives the payoffs of rushing and holding back:

| | Rivals hold back | Rivals rush |
| --- | --- | --- |
| You hold back | $391k | $174k |
| You rush | $618k | $296k |

## Limits

- One or two seasons per demand curve is a small sample. Treat gaps of a few tens of thousands as noise.
- The market and its numbers are made up.
- In the swaps and in the playable version, rivals repeat recorded decisions and cannot react.
- In one early season two players briefly saw each other's scratch calculations, after buying had stopped.

## Files

- `js/engine.js`: the market. No dependencies. The page, the AI seasons and the tests all run this file.
- `js/scene.js`: the 3D factories (three.js from `../drive/vendor/`).
- `js/app.js`, `js/charts.js`: the page.
- `js/planner.js`: simple rule-following factories, used for the "best plan" marks.
- `data/seasons/`: every decision, private note and forecast from the 48 seasons. Seasons are recomputed from these, never stored as video.
- `lab/`: the server the AI players used, their exact briefs and the rules they read.
- `test/`: `node overbuilt/test/replay.mjs` replays every season. `node overbuilt/test/payoffs.mjs` recomputes the tables.

To run a season yourself: `node overbuilt/lab/server.mjs`, open a season with a POST to `127.0.0.1:4711/open`, and give each player `lab/play/BRIEF.md` with its own token. The briefs name the folder they were run from, `/home/user/play`.

## Related work

- Paich and Sterman, [Boom, Bust, and Failures to Learn in Experimental Markets](https://dspace.mit.edu/bitstream/handle/1721.1/2419/swp-3441-26847843.pdf): people overbuilding in a similar market.
- [Littlefield](https://responsive.net): the classroom factory game that inspired the format. No code, rules or numbers are taken from it.
