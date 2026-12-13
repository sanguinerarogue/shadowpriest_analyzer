# CLAUDE.md

WoW Forever Shadow Priest Log Analyzer: an Angular app that reads a Warcraft Logs report from
`forever.warcraftlogs.com` and shows a Shadow Priest what to fix in a boss fight, in this order: Mind Flay clipping,
the delay after flays, and DoT uptime. It started as a copy of the owner's Rogue analyzer (`sanguinerarogue/rogue_analyzer`),
which itself began as thewellnamed's Wrath Shadow Priest analyzer. The spell and buff tables are the Priest's, generated
from the WoWSims Forever spell data; the Rogue-only code (sim comparison, rule layers, energy and combo points) is gone.

## Read first

- [docs/SCOPE.md](docs/SCOPE.md) is the source of truth for what to build: version 1, Later, out of scope,
  milestones and open questions. Open questions not yet answered use the recommendation marked "(default in use)".
- If a request isn't covered by `docs/SCOPE.md`, say so and suggest whether it belongs in version 1 or "Later" before
  building it. Update `docs/SCOPE.md` in the same PR when the owner agrees to a scope change.
- [docs/RULES.md](docs/RULES.md) lists every check and threshold; keep it in step with the code.

## Workflow

- Never commit straight to `main`. Work on a branch and open a pull request.
- Every PR gets a preview at `https://sanguinerarogue.github.io/shadowpriest_analyzer/pr-preview/pr-<number>/`
  (`.github/workflows/pr-preview.yml`). Check the preview before asking for a merge.
- Merging to `main` deploys the live site at `https://sanguinerarogue.github.io/shadowpriest_analyzer/`
  (`.github/workflows/deploy.yml`, published to the `gh-pages` branch). GitHub Pages must serve the `gh-pages` branch
  (repository Settings > Pages).
- Ask the owner before merging, deleting branches or changing repository settings.
- `yarn install`, `yarn build` and `yarn test` must pass before a PR is ready.
- Name the milestone (M0 to M5) a PR belongs to in its title or description.

## Commands

- `yarn install`: install dependencies (Yarn 1, Node 22)
- `yarn serve`: run locally at http://localhost:4200
- `yarn build`: production build to `dist/shadow/browser`. CI adds `--base-href /shadowpriest_analyzer/`.
- `yarn test`: unit tests (Vitest)

## Architecture notes

- Routing uses hash URLs (`withHashLocation`) so deep links work on GitHub Pages and inside PR
  preview subfolders. Keep `<base href="/">` in `src/index.html`; CI sets the real base href.
- `src/app/logs/logs.service.ts` talks to the Warcraft Logs **v1** API at
  `https://forever.warcraftlogs.com/v1`. There is no proxy server; everything runs in the browser.
- `LogsService.getFightData` reads everything for one Priest in one fight, by player id, unfiltered by spell tables
  (`src/app/logs/models/fight-data.ts` has the helpers). Casts are filtered by source: the casts view also returns
  other players' casts on the priest. The data check page at `#/check/<report>/<player>/<fight>` shows what was read
  (begincasts, Mind Flay debuff removals, mana); use it to verify fetch changes.
- Priest spell data: `src/app/logs/models/priest-spell-data.generated.ts` is generated from WoWSims Forever by
  `tools/gen-priest-spell-data.mjs` (never edit it by hand). `spell-data.ts` (casts) and `buff-data.ts` (auras) build
  on it and add only what the game files don't say (how the damage arrives: `DamageType.CHANNEL` for Mind Flay and
  Starshards). Unknown auras are dropped from the cast analysis (`LogsService.encounterEvents`); casts of unknown
  spells are kept as "unresolved" (`Spell.registerUnresolved`: listed, not analysed or judged).
- Channels: `EventAnalyzer` sets `CastDetails.channelEnd` from the channel's own debuff (removal, or the next
  application of the same channel), and limits the ticks to it. `analyzeChannels`
  (`src/app/report/analysis/channel-analysis.ts`) then sets the clip, "ended early", "cut by the kill" and the delay
  after a full channel. Never guess haste: tick spacing comes from the ticks that landed.
- DoT lengths longer than the game files (Improved Shadow Word: Pain) are read from the log
  (`EventAnalyzer.observedDotLengths`); use `cast.maxInstances` / `cast.maxDuration`, not the spell's max.
- Scorecard: `src/app/report/scorecard/scorecard.ts` builds it from the fight data and the analyzed casts
  (`PlayerAnalysis.scorecard`); thresholds are in `SCORECARD_RULES` and must match `docs/RULES.md`. Cast list flags
  come from `src/app/report/analysis/cast-flags.ts` and must match `docs/RULES.md` too.
- Shadow detection: a Mind Flay cast in the fight (`PlayerAnalysis.isShadow`). Priest talent entries aren't mapped yet.
- The WoWSims Forever priest rotation is kept for reference in `notes/wowsims/priest-defaults.siml` (SIML; a sim
  comparison is in "Later").

## Privacy and keys

- Use only the owner's own Warcraft Logs v1 key (currently the `rogue_analyzer` client, open question 1 in the scope),
  never the original author's. A v1 key is always visible in the built site's code; that is accepted. Don't use it for
  anything outside this app, and don't add any other secrets to the repository.
- No accounts, no stored user data, no analytics. Everything runs in the user's browser.
- Don't commit players' names or report data beyond the test logs listed in `docs/SCOPE.md`.
- No personally identifying information in PR titles, PR bodies, PR or issue comments, commit
  messages or files: no real names, emails or "Requested by <name>" lines. Refer to "the owner".
  A hidden attribution HTML comment with the GitHub login is allowed.

## Testing against real logs

- Test report: `WvKyMwDjHPNLngm8`, Elder Tangleclaw (fight 53), Shadow Priest (source 2). Expect 39 flays: 2 clipped
  (Shadow Word: Pain and Mind Blast), 2 resisted, 1 cut by the kill; median gap after a full flay about 190 ms.
- Warcraft Logs hosts may be blocked from cloud containers. Test with a browser against the PR
  preview or a local `yarn serve` instead.
