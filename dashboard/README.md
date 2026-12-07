# Living-room dashboard

Public TV page for the kitchen site: [https://hofsnake.github.io/kitchen/dashboard/](https://hofsnake.github.io/kitchen/dashboard/)

Open it in Safari on the iPhone or iPad, turn the device sideways, and AirPlay or screen-mirror it to the Apple TV. It is built for a 16:9 screen across the room: dark background, large type, no buttons. It refreshes data every few minutes and reloads itself about once an hour.

The page is public. It shows ticker prices only. It does not show share counts, cost basis, or how much a position is worth.

## What Rick can edit

`symbols.json` is the ticker list, left to right. SPCX and ANT are first, then the market context names. The scheduled update reads this file. Do not put share counts in it.

`countdowns.json` is the countdown row.

- `{"label": "Mom's 90th", "date": "2027-04-24"}` is a one-time date.
- `{"label": "Christmas", "month": 12, "day": 25}` repeats every year.

`../tv.json` (one folder up) is the same file the kitchen "On TV" box uses. This page shows today's listings from it. That file is refreshed on its own weekly rhythm.

## Adding photos

The right-hand frame rotates images listed in `photos/manifest.json`. Three drawn placeholders are included so the frame is never empty.

1. Copy JPEG, PNG, or WebP files into `dashboard/photos/`.
2. Add each one to `photos/manifest.json`:

```json
{"src": "thanksgiving.jpg", "caption": "Thanksgiving"}
```

`src` is the file name only, not a web address. `intervalSeconds` is how long each picture stays up.

3. Commit and push to `main`. GitHub Pages will publish the files. The dashboard picks up a new manifest within a few minutes.

Landscape pictures at least 1280 pixels wide look best. The frame crops them to fill the panel. Remove the placeholder lines from the manifest when real photos are in. Only add pictures you are comfortable publishing. This site is public.

## Where the numbers come from

No keys are stored in the page.

| Panel | Source |
| --- | --- |
| Quotes | The page asks CNBC's public quote feed directly every few minutes (no key). `stocks.json`, written by the GitHub Action from that same feed, is the backup if the live request fails. |
| Mavs and Cowboys | The same Action reads ESPN's public schedule and scoreboard JSON and writes `sports.json`. |
| Headlines | The same Action reads the Google News top-stories RSS (paywalled publishers are skipped when a free source is available) and fills from NPR if needed. It writes `headlines.json`. |
| Weather | The page calls Open-Meteo directly from the browser (San Angelo, 31.4638, -100.4370, Fahrenheit, mph). |
| Tonight's TV | The page reads `../tv.json`. |
| Clock and countdowns | Computed in the browser in America/Chicago. |

The Action is `.github/workflows/dashboard-data.yml`. It runs every 15 minutes from 11:00–23:59 UTC and again from 00:00–05:59 UTC, which covers the US trading day (both EST and EDT) and evening games in San Angelo. It also has a manual "Run workflow" button. It commits only when prices, scores, or headlines actually change, and at least every few hours so the "as of" time does not go quiet. Those commits are made as `github-actions[bot]`.

Each quote, score, and headline file includes `fetchedAt`. If that time is more than about five hours old, or the file is missing, the panel keeps the last good numbers and marks them stale instead of going blank.

## If the ticker is not moving

While the page is open it reloads prices from CNBC every few minutes, so a late GitHub Action does not leave Friday's close up on a Monday afternoon. The Action still refreshes `stocks.json` as a backup. GitHub's own scheduler often skips the 15-minute slot, which is why the file alone was not enough.

If a ruleset blocks the Actions bot from pushing to `main`, the JSON files stop updating. The page will keep showing the last committed numbers and, after a few hours, label them stale. Allow `github-actions[bot]` to push, or run the workflow by hand once and merge the result.

You can refresh immediately from the Actions tab: Dashboard data → Run workflow.
