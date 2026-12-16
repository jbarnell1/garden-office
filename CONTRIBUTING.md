# Contributing

Use Node 20 or later and Git. The browser edition has zero package dependencies. Run `node --test` and `node server.mjs` before submitting a change. Include an example scenario, the relevant test and any known platform limitations.

For interface changes, check the example on a 1280 × 720 laptop and at 390 px wide. Try keyboard focus, Escape, reduced motion, both floors, a long character name and all three light settings. Include screenshots using fictional data only.

For observer changes, add a synthetic test for the host event and the unsupported case. Preserve silent background execution and the field allowlist. Do not include personal transcripts, project paths, real hook configurations or access tokens in issues, logs or fixtures.

## Optional browser checks

The [studio check](scripts/check-studio.mjs) builds a fresh Pages demo and opens it in a headless browser at laptop and phone sizes. It checks hover, touch, reduced motion, related windows, approval interruptions, the seven-step tour and public demo isolation. It uses only fictional sessions. Playwright is a development tool. These commands leave the app's runtime dependencies unchanged.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/check-studio.mjs
```

For an installed Edge browser, skip the Chromium download and pass `--channel msedge`. To check the live GitHub Pages deployment after publishing, add `--published`. The check accepts only the built-in public site or the local static preview. A WebGL 2 capable browser is required.

For a change to input, motion or sound, run the same walkthrough in two more engines. The check exercises the quiet fallback on engines without Web Audio. A Playwright WebKit run does not cover Safari’s native controls, permissions or GPU drivers on a Mac.

```sh
npx playwright install firefox webkit
node scripts/check-studio.mjs --engine firefox
node scripts/check-studio.mjs --engine webkit
```

Use `node scripts/check-shift.mjs --quick` to exercise a disconnect, recovery and a stale request in one reduced-motion window. The test creates a temporary checkout and delivers synthetic events without starting any hosts. Drop `--quick` to observe the full five-minute timeout on the real clock. Add `--cycles 3` for one cycle each of Codex, Claude Code and Copilot CLI. The full check also supports longer sessions of up to 84 cycles.

Run `node scripts/check-review.mjs` for the return standup after a pull request changes. It uses a disposable Git project and real local observer with a simulated GitHub response and browser visibility changes. The fast run advances the clock. Add `--realtime` for a five-minute absence, an interruption and the end of the 30-minute watch on the system clock. No GitHub credentials are needed. Both review and shift checks accept `--channel msedge`.

Contributions to the project are under the MIT license. Include source and redistribution terms for third-party materials.
