# Launch Day

A robotaxi launch in Chicago, played on real ride-hail trips. You choose where to open, how many cars to run, where the depot goes and what spare cars do. Then a real day plays out on a 3D map of the city, and four promises decide whether you launch.

Plain JavaScript modules and three.js. No build step: serve the folder and open `index.html`.

    python3 -m http.server        # from the site's root, then /launch-day/
    node --test launch-day/test.mjs

## What it found

On Thursday 8 October 2026, across nine areas, 140 cars that wait where riders were a week earlier picked up 88.5% of riders. 300 cars that stay where the last trip ended picked up 84.7%. It does not hold when riders are more patient, or on a rainy or parade day, when 140 cars are too few. `notes.html` has the charts, the check against 68,698 recorded trips, the assumptions and the limits.

## Where things are

| Path | What it does |
| --- | --- |
| `js/engine.js` | The simulation. Runs the same in the browser and in Node, and gives the same answer every time. |
| `js/city.js`, `js/traffic.js`, `js/routes.js` | The 3D city, the cars and the streets they follow |
| `js/ui.js` | The game |
| `js/notes.js` | The charts in `notes.html`, drawn from `data/results.json` |
| `contest/` | The two games the AI players played, the brief they were given and every move they made |
| `pipeline/` | How the data files were made |
| `test.mjs` | Checks on the simulation |

## Rebuild the numbers

`node pipeline/facts.mjs` runs every plan again and writes `data/results.json` and `data/board.json`.

## Rebuild the data

Needs Python with numpy, pandas, scipy and shapely. Run from `pipeline/`. First save these City of Chicago datasets as JSON in `pipeline/raw/`: street centre lines `pr57-gg9e` (`streets.json`), building footprints `syp8-uezg` (`bld.json`, and `low*.json` in latitude bands), water `knfe-65pw` (`hydro.json`), parks `ejsh-fztr` (`parks.json`), community areas `igwz-8jzy` (`ca.json`) and the city outline `qqq8-j68g` (`city.json`). Then:

    python3 fetch.py 2026-10-01 2026-10-08 2026-10-15 2026-03-07 2026-03-14    # trips, dataset 6dvr-xwnh
    python3 graph.py && python3 net.py
    python3 day.py 2026-10-01 2026-10-08 2026-10-15 2026-03-07 2026-03-14
    python3 export.py net thu pat && python3 geo.py && python3 houses.py && python3 maps.py

## Credits

Data: City of Chicago Data Portal. three.js, MIT licence, in `vendor/`. Type: Big Shoulders Display and Overpass, both SIL Open Font License.
