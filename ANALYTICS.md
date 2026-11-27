# Analytics

Anonymous, cookie-free visit stats via [GoatCounter](https://www.goatcounter.com) (free for personal sites).
Everything lives in `analytics.js`. It does nothing until a site code is set.

## Turn it on (2 minutes)

1. Sign up at https://www.goatcounter.com/signup and choose a site code (e.g. `aditya` gives `aditya.goatcounter.com`).
2. In `analytics.js`, set `const GOATCOUNTER_CODE = 'aditya';`, commit and push.
3. Visit the site once and open `https://YOUR-CODE.goatcounter.com`. The visit shows up within a minute.

Switches (add to the site URL):

| URL | Effect |
| --- | --- |
| `/?debug=1` | Shows every event as it fires in a corner panel and sends nothing. |
| `/?notrack=1` | Stops counting your own visits in this browser. `/?notrack=0` undoes it. |

Do Not Track is respected, and localhost is never counted.

## Tag the links you share

Add `?ref=` so you can tell which channel brought each visit (shows under Referrers):

- LinkedIn profile / posts: `https://dosbenq.github.io/?ref=linkedin`
- Resume and email signature: `?ref=resume`, `?ref=email`
- Job applications: `?ref=app-<company>`

## What is recorded

Every event is sent at most once per visit. In GoatCounter they appear in the Pages list; type the prefix in the filter box.

| Event | Meaning |
| --- | --- |
| `stop/00-hero` … `stop/09-destination` | The stop crossed the middle of the screen. Counts fall off stop by stop: that is your drop-off curve. |
| `depth/25`, `50`, `75`, `100` | Share of the page scrolled. |
| `time/15s` … `time/300s` | Engaged time (tab visible, recent scroll/mouse/touch, or film playing). |
| `film/open/<hero-card, hero-button, express, destination>` | Where the film was started from. |
| `film/25`, `50`, `75`, `complete` | Share of the film actually watched (scrubbing ahead does not count). |
| `film/audio/on` or `muted` | Whether the sound was on. |
| `express/open/<hud, hero>`, `express/scenic` | Chose the skim view; chose the long way after it. |
| `click/resume/<where>`, `click/linkedin/<where>`, `click/github/<where>`, `click/email-copy/<where>`, `click/strategy-pdf`, `click/blog/<post>` | The things you want recruiters to do. `<where>` is `express`, `destination`, … |
| `click/jump/<section>` | In-page jump links (e.g. "Start the drive"). |
| `demo/tsi-camera`, `demo/tsi-feature` | Played with the traffic-sign demo. |
| `error/js/…`, `error/asset/…`, `error/film` | Something broke in a visitor's browser. Fix these first. |
| `perf/lcp-good`, `ok`, `slow` | Load speed bucket (under 2.5 s, under 4 s, slower). |
| `pref/reduced-motion` | Visitor asked their device for less animation. |

## Questions to ask each week

- **Who is coming?** Visits by referrer and country. Is LinkedIn or the resume link doing the work?
- **How much do they see?** Compare `stop/00` to `stop/09`. The biggest step down is the stop to fix. Compare `film/open/*` to `film/complete`.
- **Do they convert?** `click/resume/*` + `click/email-copy/*` + `click/linkedin/*` divided by visits.
- **Do skimmers or scrollers convert better?** `express/open/*` against `stop/09-destination`.
- **Is anything broken or slow?** Any `error/*`, and the `perf/lcp-slow` share.
- **Phone vs desktop?** Use the dashboard's Sizes panel on each of the above.
