# WoWSims Forever reference files

## priest-defaults.siml

The WoWSims Forever default Shadow Priest setup and rotation, in SIML (not the APL JSON the Rogue app reads). Copied
unchanged from `ui/specs/priest/dps/defaults.siml` at
[wowsims/forever@31e3d70](https://github.com/wowsims/forever/blob/31e3d70469e269f6ae768b8704c2f3ae2f8d212b/ui/specs/priest/dps/defaults.siml)
(2026-12-13), with the spell data in `src/app/logs/models/priest-spell-data.generated.ts` generated from the same commit.

It is a reference only: a sim comparison at every GCD is in "Later" (`docs/SCOPE.md`). The rotation uses things the
log can't tell or that no evaluator here supports yet (`channeled_ticks`, `expected_dpet`, `strict_sequence`, mana
thresholds, racial variables). Its rows agree with the version 1 checks: it channels Mind Flay to 3 ticks and only then
casts Mind Blast or Shadow Word: Death, and its settings assume a 100–250 ms `channel_clip_delay`.

When WoWSims updates it, replace the file (don't hand-edit it) and regenerate the spell data with the same checkout:

```
git clone --depth 1 --filter=blob:none --sparse https://github.com/wowsims/forever wf
git -C wf sparse-checkout set sim/priest sim/core/spelldata ui/specs/priest
cp wf/ui/specs/priest/dps/defaults.siml notes/wowsims/priest-defaults.siml
node tools/gen-priest-spell-data.mjs wf
```
