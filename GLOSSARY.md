# Definitions

The scorecard's checks and thresholds are in [docs/RULES.md](docs/RULES.md). These describe the terms used in the cast
list.

### Clipped flay

A Mind Flay that ended before its last tick because the priest started another cast within 0.1 s of its end. The
lost ticks and how early the flay was cut ("0.35 s before tick 3") are shown on the cast.

### Delay after a flay

The time from a full Mind Flay's end (its debuff falling off the target) to the start of the next cast on the global
cooldown. Gaps over 1 s are "idle" and left out of the average.

### Avg DoT Downtime

If the player casts the same DoT on a target more than once per encounter, the downtime for each cast is the delta
between the current cast and the last tick of the previous cast:

```
current.dotDowntime = current.castEnd - previous.lastDamageTimestamp
```

The average is the mean over all included casts. Casts with downtime greater than 10s are ignored as outliers likely to
represent movement, phase transitions, etc.

### Avg Off Cooldown

For spells with cooldowns (Mind Blast, Shadow Word: Death, Devouring Plague, ...), the time off cooldown for a cast is
the delta between the end of the previous cast and the start of the current one, minus the spell's cooldown:

```
cast.timeOffCooldown = current.castStart - previous.castEnd - spell.cooldown
```

Gaps over 10s are ignored as outliers. Cooldowns come from the WoWSims Forever spell data.

### Clipped DoTs

If a DoT is re-cast on the same target before the final tick of the previous one, the new cast clipped the previous:

```
current.clippedPreviousCast = current.castStart < previous.expectedLastDamageTimestamp AND previous.ticks < expected
```

Shadow Word: Pain's length (18 s, or 24 s with Improved Shadow Word: Pain) is read from the log.

### GCD Usage

GCDs used by casts divided by the fight length in GCDs (a Priest's GCD is 1.5 seconds).

### Truncated

If a DoT or channel is cut off early because the target died, the cast is marked as truncated and isn't counted as a
clip.
