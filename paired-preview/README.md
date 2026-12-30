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

Not a live installation. The existing landscape rotation URL and portrait assignment must be connected to this shared feed without breaking existing scenes; validate local gateway routing and HTTPS/mixed-content constraints, controller lock, rotation handoff, and physical-device performance. The approved 28-page deep-dive remains available. Current NHL lineups must be validated against a live feed; missing or incomplete data is explicitly labeled, never treated as confirmed personnel. MLB/WNBA live states and CFB live personnel beyond the initial verified-contributor smoke test need current-season validation. Final visual comparison against locked mockups and all sport-specific states is required before publishing.

## Local routing and controller handoff (second staging step)

The existing landscape route path `/rotation-preview/index.html` and portrait paths `/tv32-portrait-map.html` and `/staging/tv3.html` are supported on the dedicated local service. The route **origin** changes to the LAN service: the previous HTTPS GitHub Pages and Cloudflare URLs cannot reliably embed an unencrypted LAN data feed due to mixed-content/private-network restrictions. They remain intact for rollback. Do not silently redirect public routes. A one-time controlled launch to the two correct TVs is needed; subsequent normal refreshes use the local URLs. The main TV and unrelated boards remain untouched.

The portrait router subscribes read-only to the existing `screens/third` assignment using the established client module, copied verbatim from the user's controller repository. The new command is `{type:"board",board:"player-central",updatedAt:<timestamp>}`. The separately staged controller branch adds that choice; `type:"rotation"` still means the original 28-board Deep Dive. Other assignments, including GTA map, wrestling, upcoming/live boards and Broncos Legends, are delegated to the existing HTTPS TV3 receiver. The portrait iframe is replaced only when switching paired/legacy modes; connection loss holds the last receiver. On return, the paired feed immediately resumes the current landscape game. Nothing writes Firebase from the new service. Deployed rules and local-origin anonymous authentication are not yet verified; no rules change is included.

The producer starts only when a paired receiver connects or polls and suspends after 90 seconds without demand. Its data path does not call Cloudflare; the existing legacy boards remain available only when selected. This avoids adding continuous Worker requests.

### Install preparation (explicit release approval required)

The isolated installer expects the checked-out release, original public Firebase client module, and a private LAN host. Check-only mode is nonmutating. It validates required files, executes portable tests, refuses any existing dedicated service or occupied port, copies only runtime files and existing venue/branding artwork, and installs a separate Termux runit service `man-cave-player-central` on port 8795. It leaves the existing gateway, Harmony, credentials, controller rules, and TV routing untouched. It prints the two local receiver URLs only after the new service health check succeeds. On startup failure it stops/removes only its own link and retains the failed isolated files for diagnosis. A real Termux installation and device routing still require verification.

```sh
node paired-preview/install-local.cjs --source . --firebase-module /path/to/public/firebase.js --host <LAN-IPv4> --check
```

Without `--check` the installer creates the dedicated service. Do not run that until approved. When releasing, use a single pinned archive and the pinned public Firebase module, then install and confirm health before routing either TV.

Tests: 24 model/transport/routing/installer checks passed locally (including the seven archived leagues). A real Chromium test using captured CBB game snapshots and **mocked controller/legacy external receiver** verified both local aliases, 90-degree portrait rotation, GTA handoff, original Deep Dive route, disconnected hold, return to the same live snapshot, final state, and refresh resynchronization. The five controller command cases passed separately; no real Firebase writes, local network TV launch, existing legacy service availability, or user hardware tests were performed.

Live producer smoke test, Dec 30 2026: automatic rotation selected actual Penn State–Kentucky (CFB ESPN 401874428), 7–7 with reported clock 0:46. One selected summary, no per-screen upstream calls; the offense/defense contributor selector returned five and six actual players respectively and explicitly did not claim confirmed on-field personnel. This is a live source check, not proof of physical TV routing.

## TV corrections v2

Physical TV feedback: oversized/partly clipped portrait and landscape, missing portrait headshots, static ticker, inaccurate chart color and out-of-sync rotation. Restored the original rotation player's visible-viewport measurement and elapsed-time 30fps ticker behavior, with a small portrait/landscape overscan-safe margin. Team performance fills, dials and lines use the provider primary colors, not lightened accent colors; thin contrast outlines preserve visibility. The local service serves only verified current/recent image URLs through a bounded memory-only cache with deduplicated downloads. Receivers retain the existing headshot node across stat updates, retry failed images and do not invent missing artwork. Both screens release the same sequenced snapshot against a sampled local server clock and a 2.5-second common deadline; backpressure keeps the newest pending SSE snapshot rather than dropping the client, and local polling backs up a disconnected stream without additional ESPN polling.

28 local model/transport/route/installer tests passed. Actual Penn State–Kentucky CFB 401874428 data returned twelve authentic image URLs; all twelve loaded in a real Chromium portrait at a 1280×720 sideways viewport. The physical-resolution browser fixture simulated inflated Android viewport dimensions, ±40s clock skew and a 700ms delayed portrait stream. Both CFB and CBB game snapshots released within 10ms; a follow-up stat snapshot within 4ms. Exact provider chart colors were PSU #061440 and UK #0033a0. The ticker moved across game changes without replacing its node. This is staged browser evidence, not a physical TV measurement.

The six-file update uses the dedicated `update-tv-corrections.cjs` helper to validate files, verify the already installed paired service, back up only its changed files, restart only its own runit service, test the new revision and restore on failure. It does not alter any existing controller, Harmony, gateway, Firebase rule or receiver URL.

## TV corrections v3: physical receiver diagnostics and original ticker logos

The installed v2 service reported three streams, including a legacy stream, while photos showed different games and a clipped portrait. V3 explicitly fits the portrait wrapper iframe to its *outer visible viewport*, adds a versioned inner receiver URL and measures headshot heights from actually laid-out tiles in native pixels (avoids older WebView percentage-height/flex-basis discrepancies). The receiver suspends its stream and polls while hidden, reconnects on foreground return, and refreshes against a new compatible server revision. Only minimal local in-memory receipts report the visible receiver's event/sequence, revision, viewport/stage dimensions, render timestamp and successfully loaded headshots. No Firebase changes or device information are submitted. The server health page exposes current receipts so physical synchronization is attributable to actual screens, not only to a shared feed.

The ticker again renders each team's real provider logo next to the abbreviation and score, using the existing memory-only image relay and the unchanged elapsed-time scroll. It does not replace the original ESPN network logo.

The real Lafayette–Navy game (401921248) captured from ESPN matched the reported problem: ten verified on-court player headshots all returned HTTP 200 and loaded through the same-origin relay. The actual CBB scoreboard provided the Lafayette/Navy and American/Lehigh ticker logos. In a browser using the actual local portrait wrapper with simulated oversized inner dimensions and a smaller shifted visible viewport, all ten headshots and 24 ticker logo instances were loaded. The two receipts reported identical event and sequence with an 8ms paint spread for Lafayette–Navy and 15ms on switching to the actual Penn State–Kentucky football snapshot. These remain browser tests until confirmed on the user's TVs.

V3 updates only nine existing/new runtime files in the dedicated paired service. A successful update should be followed by terminating TV Bro's old session on each of the two explicitly identified players and opening the same local URL with a new cache key. Do not clear TV Bro storage or change other apps. Only after two visible V3 receipts match the same event and sequence should physical synchronization be claimed.

## TV corrections v4: rotated Android image compatibility

Physical photos from TV Bro and Zeus showed that the portrait frame now fits but ordinary image elements display only partial slices, including team logos. V4 changes only portrait image rendering: verified images paint into plain CSS background boxes, bypassing the rotated replaced-image compositor and preserving existing player cards. Actual image loads are validated and retried, stable card identities keep their pictures mounted, and local receipts report background load readiness. Portrait stat values are white for readability while existing team accents, branding, geometry, and score positions remain unchanged. Landscape images and ticker remain as in v3.

The actual Seton Hall–DePaul game (401920580) from the user's photo was captured during live play. Browser tests loaded all ten CSS-painted player images and both team logos with the real portrait wrapper and screenshot verified full pictures, white numbers, and correct placement; both local receipts matched the same game, and twelve football pictures loaded after the synchronized change. The 28 portable tests passed. This is not a claim that the physical Android renderer is fixed until the user confirms. The V3 receiver detects the new server revision and automatically reloads the same receiver URL; a manual refresh is only needed if the TV does not react.

## TV corrections v5: unrotated image canvas

Both TV Bro and Zeus physical feedback showed partial or missing headshots and team logos even with the portrait frame fitting. V5 keeps the approved portrait HTML/text/card layout but draws its verified player and team artwork on one separate unrotated, viewport-sized Canvas 2D layer. Image orientation is applied to the canvas drawing context, eliminating CSS-rotated image elements and background compositor layers. The canvas uses measured image rectangles and clipping boundaries from the actual DOM; it does not cover player stats or names. Existing ticker/landscape and synchronized producer behavior are unchanged. Portrait receipts now count images actually drawn, rather than merely loaded.

Captured actual Washington–Islanders (401893030) intermission data rendered eleven provider-reported player headshots, and actual Seton Hall–DePaul (401920580) rendered ten. Real-browser screenshots show complete headshots and both team logos. The canvas itself has no CSS transform, and automated checks verify nonempty painted pixels. The two receiver receipts remained synchronized through transition to actual Penn State–Kentucky (401874428), with twelve portrait images drawn. All 28 portable tests passed. Actual physical TV output still requires confirmation.
