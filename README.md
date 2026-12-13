# WoW Forever Shadow Priest Analyzer

A Warcraft Logs analyzer for Shadow Priests on WoW Forever: Mind Flay clipping, the delay after flays, and DoT uptime
for one boss fight. Scope and milestones: [docs/SCOPE.md](docs/SCOPE.md); every check and threshold:
[docs/RULES.md](docs/RULES.md).

It started as a copy of the Forever Rogue analyzer, which began as thewellnamed's Wrath Shadow Priest analyzer.

### Yarn Commands

> `yarn install` - download and install node dependencies
>
> `yarn serve`   - run locally at http://localhost:4200
>
> `yarn build`   - build distributable (dist/shadow)
>
> `yarn test`    - unit tests

### Live Site

https://sanguinerarogue.github.io/shadowpriest_analyzer/

Each pull request is previewed at `https://sanguinerarogue.github.io/shadowpriest_analyzer/pr-preview/pr-<number>/`.

### Priest spell data

`src/app/logs/models/priest-spell-data.generated.ts` holds every Priest spell rank (mana, cooldown, GCD, duration, tick
period) from the WoWSims Forever sim. Regenerate it after a WoWSims update:

```
git clone --depth 1 --filter=blob:none --sparse https://github.com/wowsims/forever wf
git -C wf sparse-checkout set sim/priest sim/core/spelldata ui/specs/priest
node tools/gen-priest-spell-data.mjs wf
cp wf/ui/specs/priest/dps/defaults.siml notes/wowsims/priest-defaults.siml
```

### Glossary

See [GLOSSARY.md](GLOSSARY.md).
