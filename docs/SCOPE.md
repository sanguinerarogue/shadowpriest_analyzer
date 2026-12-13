# Scope: WoW Forever Shadow Priest Log Analyzer

Status: **draft for the owner's review** (2026-12-13). Work on M0 to M4 has started in this repository (a copy of the
Rogue app, so open question 1 is settled as a separate repository). Until the owner answers the other open questions,
the code follows the recommendation given with each one; they are marked "(default in use)" below.

## Goal

Load a Warcraft Logs report from WoW Forever, pick a Shadow Priest and a boss fight, and show the player
**what to fix**, in this order of importance (from the request):

1. **Mind Flay clipping**: any flay cut short by casting another spell. Movement doesn't count.
2. **Delays**: the gap between a flay ending and the next cast.
3. **DoT uptime**: Shadow Word: Pain and Devouring Plague.

Mind Blast and Shadow Word: Death use is **not graded**: a good priest delays both to finish flays, so
"cast on cooldown" would punish correct play.

## Who it's for

Shadow Priests in WoW Forever who want feedback on one fight, on a phone or a computer.

## Inputs

- A Warcraft Logs link from `forever.warcraftlogs.com`
- A Priest in that report, and a boss fight

Shadow is read from the talents in the log (most points in Shadow, or Mind Flay talented), like the Rogue
app. No manual override.

## What Forever's priest is (checked in WoWSims Forever, `sim/priest`)

Forever's priest is a **level 60, Classic-era priest with Forever's own additions**, not TBC or Wrath. That
changes what the old analyzer measured:

| Spell | Highest rank on Forever | Facts that matter here |
|---|---|---|
| Mind Flay | Rank 6 (18807) | 3 s channel, **3 ticks**, 1 s apart. Talent, not baseline |
| Mind Blast | Rank 9 (10947) | 1.5 s cast, 8 s cooldown (less with Improved Mind Blast) |
| Shadow Word: Death | Rank 4 (1309636) | **Forever addition.** Instant, 18 s cooldown, costs health. Early Demise talent: more crit below 20% |
| Shadow Word: Pain | Rank 8 (10894) | 18 s, tick every 3 s (+6 s with Improved Shadow Word: Pain) |
| Devouring Plague | Rank 6 (19280) | 24 s, tick every 3 s, **24 s cooldown** (so full uptime is possible). Devouring Contagion talent changes it |
| Starshards | Rank 7 (19305) | Night Elf: 6 s channel, 6 ticks, 30 s cooldown. The same clipping rules apply |
| Vampiric Touch, Shadowfiend | — | **Don't exist** on Forever |

Talents that make clipping worse than in Wrath: **Improved Mind Flay** (each tick deals more than the one
before, so the 3rd tick is the biggest) and **Dark Inspiration** (Spirit buff only from a *fully* channeled
Mind Flay or Mind Blast). Other Forever talents in the Shadow tree: Shadow Weaving, Darkness, Shadowform,
Vampiric Embrace, Silence.

Like the Rogue (Eviscerate 9, Backstab 9 …), some book ranks may not be learnable on Forever. To check
before any downrank flag is written (open question 6).

## What a Forever log contains (checked on a real report)

Checked on the top-ranked Shadow Priest on Elder Tangleclaw (`WvKyMwDjHPNLngm8`, fight 53), via the v1 API:

| Data | Available |
|---|---|
| Mind Flay start | Yes: a `cast` event |
| Mind Flay end, including when it was cut short | **Yes: `removedebuff` "Mind Flay" on the target**, to the millisecond (full flays end at 3.00 s ± 15 ms) |
| Mind Flay ticks | Yes: `damage` events with `tick`, 1.0 s apart |
| Resisted flay | Yes: a non-tick `damage` event with a miss result and no debuff (not a clip) |
| Cast-time spells start | Yes: `begincast` (Mind Blast) |
| Instants, items, potions, racials | Yes: `cast` (Shadow Word: Death, Pain, Plague, Demonic Rune, Berserking, trinkets) |
| DoTs on the boss | Yes: apply / refresh / remove debuff events and ticks |
| Shadow Weaving stacks, Inner Focus, buffs | Yes |
| Mana | Yes: `resourcechange` events (levels to confirm in M1) |

On that fight: 39 flays, 34 full; 2 clipped for another spell (Shadow Word: Pain 0.35 s before the last
tick, Mind Blast 0.13 s before it), 2 resisted, 1 cut by the boss dying. Gaps from a full flay's end to the next
cast ranged 26 to 573 ms, median about 190 ms. So all three priorities can be measured straight from the log,
with no guessing about haste.

**Filter by source.** The v1 events call with `sourceid` also returns other players' casts on the priest
(Rejuvenation, Swiftmend). Keep only events whose `sourceID` is the priest.

## Version 1

1. **Mind Flay clipping** (priority 1)
   - A flay is **clipped** when its debuff ends before its last expected tick **and** the priest starts another
     cast (`begincast` or `cast`) within 0.1 s of that end. The flag names the spell that clipped it
     ("Clipped by Mind Blast, 1 tick lost").
   - **Not counted**: a flay that ended with no cast right after it (movement, interrupts, stuns: ignored as asked),
     a resisted flay, and a flay cut short by the target dying or the fight ending. Re-casting Mind Flay over a
     running flay counts as a clip unless the owner decides otherwise (open question 3).
   - Any clip counts, however close to the next tick. The cast list also shows how early it was (e.g. "0.35 s
     before tick 3").
   - Expected ticks come from the observed tick spacing (or 1 s if no tick landed), so haste never needs
     guessing. Same for Starshards.
   - Scorecard tile: **flays clipped / flays cast**, plus ticks lost.
2. **Delay after flays** (priority 2)
   - Gap = start of the next cast (`begincast` for Mind Blast, `cast` for instants) minus the flay's end.
   - Gaps over 1 s are left out of the average as movement or mechanics (as the old analyzer did), and listed as
     "idle" so long idle stretches are still visible.
   - Scorecard tile: **average delay after a full flay** (and median). Thresholds are Claude's first pick, to
     agree: good ≤ 200 ms, okay ≤ 350 ms (the WoWSims rotation assumes 100–250 ms between channels).
   (default in use)
   - Each flay in the cast list shows its delay.
3. **DoT uptime** (priority 3)
   - Shadow Word: Pain and Devouring Plague uptime on the boss. Thresholds to agree: good ≥ 95%, okay ≥ 85%
     (Plague's cooldown equals its duration, so near-full uptime is possible; Pain only when cast).
   - DoT **clipped**: refreshed before its last tick (same rule as the Rogue's Rupture flag).
4. **Mind Blast and Shadow Word: Death: shown, not graded.** Casts / possible on the scorecard as info only (no
   colour). A Mind Blast or Death that clipped a flay already counts under item 1.
5. **Cast list**: every cast in order with flags (clip, delay, DoT clip, resisted), carried over from the Rogue app.
6. **Works on a phone, readable on a computer** (the Rogue app's CSS and colour tokens, WCAG AA).

**Version 1 is done when** items 1–6 work on the Elder Tangleclaw log above and on one more Forever boss log.

## Later (not version 1)

- **Sim comparison at every GCD.** WoWSims Forever's priest rotation lives in `ui/specs/priest/dps/defaults.siml`
  (SIML, not the APL JSON the Rogue app reads). It uses things the log can't tell or the evaluator doesn't
  support: `channeled_ticks`, `expected_dpet`, `strict_sequence`, mana thresholds, racial variables. Its rows
  are consistent with the request, though: it channels Mind Flay to 3 ticks and only then casts Mind Blast or
  Death, so it's a good later reference.
- **Grading Mind Blast and Death use**: e.g. "ready for more than one full flay and still not cast", which allows
  waiting for the current flay to finish.
- **Damage lost from clips** (a lost tick's damage, with the Improved Mind Flay ramp). Kept out of v1 for the
  same reason Biggest losses was tabled for the Rogue: costing needs a method the owner agrees with.
- Delay after every cast, not just flays (the GCD gap after Death, Pain, Plague): see open question 2.
- Shadow Weaving at 5 stacks uptime (shared with other priests, so not the player's fault alone).
- Cooldowns used vs. possible (Inner Focus, trinkets, racials, Demonic Rune and potions); the Rogue tile can be
  reused cheaply.
- Mana: time out of mana, Dark Sacrifice use.
- Boss-specific rules (rule layers, as in the Rogue app).
- Whole-raid view; comparison with a top-ranked priest; export to WoWSims.

## Out of scope

- Healing, Discipline and Holy priests; other classes
- Accounts or stored data; everything runs in the browser
- Live, in-game feedback

## What can be reused

From the Rogue app (`sanguinerarogue/rogue_analyzer`):

- Warcraft Logs v1 access with no proxy, hash routing, GitHub Pages deploy and PR previews
- `LogsService.getFightData` and the data check page (add `begincast` and mana to it)
- Talents from the log (`talent-ids.ts` pattern; priest talent entries need mapping)
- Scorecard framework and colour grading, cast list, rule layers (`fight-rules.ts`), phone and contrast CSS
- Spell table generator pattern (`tools/gen-rogue-spell-data.mjs`), pointed at `sim/priest` instead

From the original Wrath Shadow Priest analyzer (this repo's history, last at commit `dfc56e2`, before M2
removed it): Mind Flay channel handling, "Avg MF delay", "Early MF clips", DoT downtime and clipped DoT stats
(`summary/fields/channel.fields.ts`, `dot.fields.ts`, `cast-stats.ts`, `GLOSSARY.md`). Wrath-only parts are
dropped: Vampiric Touch, Shadowfiend, the level-80 haste formula and haste inference, and the "only clips near
the next tick" rule (the request wants every clip).

Not reusable: the Rogue sim evaluator (Rogue rotation values only) and the Rogue spell, buff and scorecard rules.

## Milestones (proposed)

| # | Milestone | Done when |
|---|---|---|
| M0 | Setup | Repository (open question 1), CLAUDE.md, this scope as `docs/SCOPE.md`, key, Pages and previews |
| M1 | Read priest logs | Loads a Forever report, lists Priests and fights, reads casts, begincasts, Mind Flay debuffs and ticks, DoTs, mana, talents, by source |
| M2 | Priest spell tables | Generated from WoWSims Forever `sim/priest`; Shadow detected from talents |
| M3 | Clipping and delay | V1 items 1 and 2, in the cast list and scorecard, checked against the test log (expect 2 clips, median gap ≈ 190 ms) |
| M4 | DoTs and the rest | V1 items 3 and 4 |
| M5 | Phone and contrast | V1 item 6 checked |

## Test logs

| Report | Fight | Player | Notes |
|---|---|---|---|
| `WvKyMwDjHPNLngm8` | Elder Tangleclaw (fight 53), 3:29 kill | Top-ranked Shadow Priest (source 2) | 39 flays: 2 clipped, 2 resisted, 1 cut by the kill; Troll (Berserking) |

## Open questions for the owner

1. **Separate repository or a mode of the Rogue app?** Recommendation: a **separate repository** started from
   the Rogue app's current `main` (the Rogue scope already lists "Shadow Priest version (separate app)"). Every
   Rogue table, tile and rule is Rogue-only, so a mode means pulling class logic out of most files first and
   risks breaking the Rogue app. A shared library can come later if both grow. Also: which name, and should it
   reuse the `rogue_analyzer` Warcraft Logs client and key or get its own? (The repository is
   `shadowpriest_analyzer`; default in use: the `rogue_analyzer` key.)
2. **"Delays between flays and other abilities"**: only the gap after a flay (as scoped), or also the gap after
   every other cast (after Death, Pain, Plague, Mind Blast)? (default in use: only after a flay)
3. **Flay into flay**: re-casting Mind Flay before the old one finished. Counts as a clip (recommended), or not?
   (default in use: counts as a clip)
4. **Delay thresholds**: good ≤ 200 ms, okay ≤ 350 ms on the average after a full flay? Does Forever have a
   spell queue window, so a well-played gap should be near zero? (default in use: 200 / 350 ms)
5. **Clip grading**: any clip is a mistake, but what's "okay": 0 clips good, ≤ 5% of flays okay? (default in use)
6. **Downranking**: are all the listed top ranks learnable on Forever (as with the Rogue's book ranks)? And do
   priests ever downrank Mind Flay on purpose for mana? (default in use: no cast is called downranked yet)
7. **Mind Blast and Death**: show as ungraded info (as scoped), or leave them off the scorecard entirely?
   (default in use: ungraded info)
8. **Who reviews**: the request came from a priest player. Should their answers to these questions count as the
   owner's, or go through you?
