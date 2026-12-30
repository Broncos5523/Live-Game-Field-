# Paired Live Game Center / Player Central (development only)

One producer selects the game and reads ESPN; both receivers consume the same sequenced snapshot via server-sent events. The landscape display presents team/game information and the portrait display presents players. Refresh/reconnect receives the latest shared game and phase. Player images remain mounted when their identities are unchanged.

## Run locally

Node 20+; no dependency installation for the service or unit tests.

```sh
node --test paired-preview/test.cjs
node paired-preview/server.cjs --live --cache /tmp/paired-snapshot.json
```

Open http://127.0.0.1:8795/landscape and http://127.0.0.1:8795/portrait on the review host. Optional `--game NBA:<event-id>` locks a test matchup. Optional `--fixture <JSON>` loads a local normalized snapshot or snapshot input without requesting ESPN. Default binding is loopback; explicitly selecting a private LAN host is for controlled testing only. Do not expose this service publicly. No production URL, Firebase, Harmony, or controller assignment changes are included.

The existing rotation prioritization is reused, with pregame selection as a fallback when no live game is available. Scoreboard discovery every 30 seconds; selected game summary every 10 seconds live, 30 seconds pregame, 60 seconds final; football roster cache one hour. No ESPN score/stat calls made by either receiver. No paid API. Existing venue assets are reused only for matching home venues; neutral or unavailable art has no mislabeled substitute.

## Verified behavior

- 18 local automated tests passed: seven actual completed games (NFL 401873142, NBA 401910207, NHL 401893019, MLB 401908045, WNBA 401856927, CFB 401874426, CBB 401925736), CBB pregame 401921891 and live 401918097, a labeled NFL last-snap replay using the existing six-slot selector, missing NHL lineup and explicit penalty/goalie provider contract, game identity rejection, connection recovery and single-producer fetches.
- Two independent Chromium contexts exercised actual captured pregame/live/final CBB snapshots. Both matched event and sequence, no overflow, stable headshot DOM, reconnect after portrait refresh, and no off-origin data reads (only existing image requests). Raw upstream fixture files and image cache are local test material, not redistributed in this branch.
- `test-real.cjs` uses local ESPN snapshots from `PAIR_FIXTURES` (default test-fixtures). `test-browser.cjs` requires local fixtures, Playwright/Chromium and local image cache. See the test source for environment variables.

## Remaining validation before release

Not a live installation. The existing landscape rotation URL and portrait assignment must be connected to this shared feed without breaking existing scenes; validate local gateway routing and HTTPS/mixed-content constraints, controller lock, rotation handoff, and physical-device performance. The approved 28-page deep-dive remains available. Current NHL lineups must be validated against a live feed; missing or incomplete data is explicitly labeled, never treated as confirmed personnel. MLB/WNBA live states and CFB live personnel need current-season validation. Final visual comparison against locked mockups and all sport-specific states is required before publishing.
