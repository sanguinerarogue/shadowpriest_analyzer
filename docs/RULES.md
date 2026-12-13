# Rules for judging play

What the analyzer measures and how it grades it, for the owner to check. Scope and priorities are in
[SCOPE.md](SCOPE.md). Change a threshold here and in the code in the same PR: `CHANNEL_RULES`
(`src/app/report/analysis/channel-analysis.ts`), `CAST_FLAG_RULES` (`src/app/report/analysis/cast-flags.ts`) and
`SCORECARD_RULES` (`src/app/report/scorecard/scorecard.ts`).

Thresholds marked *(default)* are the recommendations in the scope's open questions, in use until the owner decides.

## Who is analysed

Every Priest in the report is listed. Shadow is read from the fight: Mind Flay is a Shadow talent, so a priest who
cast it has it. A priest with no Mind Flay gets a notice and the flay checks show "can't judge". (Priest talent entries
in Forever logs aren't mapped yet; the Rogue app's `talent-ids.ts` pattern can be reused when a check needs them.)

Only the priest's own casts count: the casts view also returns other players' casts on the priest (Rejuvenation,
Swiftmend), which are dropped by source.

## Mind Flay clipping (priority 1)

| Rule | Detail |
|---|---|
| When a flay ended | The removal of its Mind Flay debuff from the target (a full flay ends 3.00 s ± 15 ms after the cast), or the next application of Mind Flay on the same target if that comes first |
| Clipped | The flay ended before its last tick **and** the priest started another cast (`begincast` or `cast`) within 0.1 s of that end. The flag names the spell: "Clipped by Mind Blast, 1 tick lost", and its details say how early ("0.35 s before tick 3") |
| Any clip counts | However close to the next tick |
| Flay into flay | Re-casting Mind Flay over a running flay counts as a clip *(default)* |
| Not counted | A resisted flay (a non-tick miss, no debuff); a flay that ended with no cast right after it (movement, interrupts, stuns: "Ended early"); a flay cut short by its target dying or the fight ending (within 0.25 s: "Cut by the kill") |
| Expected ticks | 3 (WoWSims Forever: 3 s channel, a tick every 1 s). How early a clip was uses the spacing of the ticks that landed, or 1 s if none did, so haste is never guessed |
| Starshards | The same rules (6 ticks over 6 s); its own tile, shown only when cast |

Scorecard tile **Mind Flays clipped**: clipped / flays cast (resisted flays left out), with the ticks lost.

| Good | Okay | Poor |
|---|---|---|
| 0 clips | ≤ 5% of flays *(default)* | more |

## Delay after flays (priority 2)

| Rule | Detail |
|---|---|
| Delay | Start of the next cast on the global cooldown (`begincast` for Mind Blast, `cast` for instants) minus the end of a **full** flay. Off-GCD casts (Inner Focus, trinkets, potions, runes) are skipped |
| Idle | Gaps over 1 s are left out of the average (movement or mechanics) and listed as "Idle N s" |
| Cast list | Every full flay shows its delay ("Delay 190 ms"); a delay over the okay threshold colours the cast |

Scorecard tile **Delay after a full flay**: the average, with the median and the number of idle gaps.

| Good | Okay | Poor |
|---|---|---|
| ≤ 200 ms *(default)* | ≤ 350 ms *(default)* | more |

## DoT uptime (priority 3)

| Rule | Detail |
|---|---|
| Uptime | Shadow Word: Pain and Devouring Plague on the boss the priest hit hardest, from the pull until it died (or the fight ended) |
| Shown | Shadow Word: Pain always; Devouring Plague when cast at least once |
| Length | From the WoWSims Forever data (Pain 18 s, Plague 24 s, a tick every 3 s), or longer when the log shows it (Improved Shadow Word: Pain: 24 s), read from the longest uninterrupted application |
| DoT clipped | Refreshed on the same target before its last tick; flagged on the cast, counted in the tile's detail |

| Tile | Good | Okay | Poor |
|---|---|---|---|
| Shadow Word: Pain uptime | ≥ 95% | ≥ 85% | below |
| Devouring Plague uptime | ≥ 95% | ≥ 85% | below |

## Mind Blast and Shadow Word: Death: shown, not graded

A good priest delays both to finish a flay, so "cast on cooldown" would punish correct play. The scorecard shows
casts / possible at the game-file cooldown (Mind Blast 8 s, Death 18 s; talents can shorten them) as information only,
and how many flays each one clipped. Death is shown only when cast.

## Cast list flags

| Flag | Colour | Rule |
|---|---|---|
| Clipped by X, N ticks lost | warning | Mind Flay clipping, above |
| Delay N ms | info, notice over 350 ms | Delay after a full flay, above |
| Idle N s | info | More than 1 s from a full flay to the next cast |
| Ended early | info | A flay that stopped with no cast right after it: not counted |
| Cut by the kill | info | The target died or the fight ended during the channel: not counted |
| DoT clipped | warning | A DoT refreshed on the same target before its last tick |
| N/M ticks | notice | A DoT that dealt fewer ticks than expected, and wasn't clipped or cut short by the target dying |
| Resist / Miss / Immune | notice | The cast did no damage (a resisted flay isn't a clip) |
| Interrupted X / No interrupt | info | Silence: whether an interrupt event by the priest follows within 0.5 s |
| Unresolved | info | A spell the Priest table doesn't know (potions, runes, other items): listed, not analysed |

Mana when cast is shown on every cast (from the cast event).

## Can't judge

When the log doesn't have what a check needs (no Mind Flay, no boss), the tile says "can't judge" instead of grading.

## The owner's extra checks

None yet. Add them here as they come up, with the rule, where it comes from, and the milestone that implements it.
