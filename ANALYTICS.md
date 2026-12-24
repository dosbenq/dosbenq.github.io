# Analytics

Anonymous, cookie-free visit stats via [GoatCounter](https://www.goatcounter.com) (free for personal sites).
Everything lives in `analytics.js`.

**Dashboard: https://dosbenq.goatcounter.com** (private; log in with the account email).
To switch tracking off, set `GOATCOUNTER_CODE` in `analytics.js` to `''`.

Switches (add to the site URL):

| URL | Effect |
| --- | --- |
| `/?debug=1` | Shows every event as it fires in a corner panel and sends nothing. |
| `/?notrack=1` | Stops counting your own visits in this browser. `/?notrack=0` undoes it. |

Do Not Track is respected, and localhost is never counted.

## Tag the links you share

Add `?campaign=` so you can tell which channel brought each visit (shows in the Campaigns panel):

- LinkedIn profile / posts: `https://dosbenq.github.io/?campaign=linkedin`
- Resume and email signature: `?campaign=resume`, `?campaign=email`
- Job applications: `?campaign=app-<company>`, e.g. `?campaign=app-stripe`

## What is recorded

Every event is sent at most once per visit. In GoatCounter they appear in the Pages list; type the prefix in the filter box.

| Event | Meaning |
| --- | --- |
| `stop/00-hero` … `stop/14-destination` | The stop crossed the middle of the screen. Counts fall off stop by stop: that is your drop-off curve. In order: `hero`, `origin`, `harman`, `crashes`, `product-engineer`, `recalculating`, `flight`, `duke`, `people`, `factory`, `returns`, `projects` (Lowbridge), `gapfinder`, `pointsmax`, `destination`. The December 2026 rebuild changed the numbers, so compare with older rows by name. |
| `depth/25`, `50`, `75`, `100` | Share of the page scrolled. |
| `time/15s` … `time/300s` | Engaged time (tab visible, recent scroll/mouse/touch, or film playing). |
| `film/open/<hero-card, hero-button, express, destination>` | Where the film was started from. |
| `film/25`, `50`, `75`, `complete` | Share of the film actually watched (scrubbing ahead does not count). |
| `film/audio/on` or `muted` | Whether the sound was on. |
| `express/open/hud`, `express/scenic` | Chose the skim view (the "30-second version" button); chose the long way after it. |
| `click/resume/<where>`, `click/linkedin/<where>`, `click/github/<where>`, `click/email-copy/<where>`, `click/strategy-pdf` | The things you want recruiters to do. `<where>` is `hero`, `express`, `destination`, … (`click/resume/hero` is the Resume button in the first screen). |
| `click/jump/<section>` | In-page jump links, named by the section they point to: the trip bar at the bottom, the menu on phones, and the four results on the first screen (`crashes`, `product-engineer`). `click/jump/origin` is also the "Skip to content" link. |
| `demo/tsi-camera`, `demo/tsi-feature` | Played with the traffic-sign demo. |
| `demo/drive-for-me` | Let the car drive the page by itself. |
| `scene/moving` or `scene/stills` | Ten seconds in: the visitor has the moving 3D road, or the still pictures shown on browsers that can't run it. |
| `error/js/…`, `error/asset/…`, `error/film` | Something broke in a visitor's browser. Fix these first. |
| `perf/lcp-good`, `ok`, `slow` | Load speed bucket (under 2.5 s, under 4 s, slower). |
| `pref/reduced-motion` | Visitor asked their device for less animation. |

## Questions to ask each week

- **Who is coming?** Visits by referrer and country. Is LinkedIn or the resume link doing the work?
- **How much do they see?** Compare `stop/00` to `stop/14`. The biggest step down is the stop to fix. Compare `film/open/*` to `film/complete`.
- **Do they convert?** `click/resume/*` + `click/email-copy/*` + `click/linkedin/*` divided by visits.
- **Do skimmers or scrollers convert better?** `express/open/*` against `stop/14-destination`.
- **Is anything broken or slow?** Any `error/*`, and the `perf/lcp-slow` share.
- **Phone vs desktop?** Use the dashboard's Sizes panel on each of the above.
