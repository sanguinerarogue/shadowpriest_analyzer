import { CastDetails } from 'src/app/report/models/cast-details';
import { DamageType, Spell } from 'src/app/logs/models/spell-data';
import { SpellId } from 'src/app/logs/models/spell-id.enum';
import { HitType } from 'src/app/logs/models/hit-type.enum';
import { IInterruptData } from 'src/app/logs/interfaces';
import { CHANNEL_RULES } from 'src/app/report/analysis/channel-analysis';

/**
 * Cast list flags: plain facts about a cast that are worth a look. Rules and thresholds are listed in docs/RULES.md
 * ("Cast list flags"); change both together.
 */
export enum FlagSeverity {
  INFO = 0,
  NOTICE = 1,
  WARNING = 2,
}

export enum FlagKind {
  CHANNEL_CLIP = 'channel-clip',
  DELAY = 'delay',
  CHANNEL_ENDED_EARLY = 'ended-early',
  CUT_BY_KILL = 'cut-by-kill',
  CLIPPED_DOT = 'clipped',
  MISSING_TICKS = 'missing-ticks',
  FAILED = 'failed',
  INTERRUPT = 'interrupt',
  UNRESOLVED = 'unresolved',
}

export interface ICastFlag {
  kind: FlagKind;
  severity: FlagSeverity;
  /** Short label for the list */
  label: string;
  /** One sentence for the details */
  detail: string;
}

export const CAST_FLAG_RULES = {
  /** Delay after a full channel (ms): up to `good` is good, up to `okay` is okay, more is flagged */
  delayGoodMs: 200,
  delayOkayMs: 350,
  /** An interrupt event this soon after a Silence belongs to it */
  interruptWindowMs: 500,
};

export interface IFlagContext {
  /** The player's successful interrupts */
  interrupts?: IInterruptData[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

/** Set `flags` on every cast, most severe first. Casts must be in time order and run through analyzeChannels. */
export function flagCasts(casts: CastDetails[], ctx: IFlagContext = {}) {
  casts.forEach((cast, i) => {
    const flags: ICastFlag[] = [];
    const data = Spell.get(cast.spellId);

    if (cast.channelClip) {
      const clip = cast.channelClip;
      flags.push({
        kind: FlagKind.CHANNEL_CLIP, severity: FlagSeverity.WARNING,
        label: `Clipped by ${clip.byName}, ${plural(clip.ticksLost, 'tick')} lost`,
        detail: `${cast.name} was cut ${seconds(clip.earlyMs)} before tick ${clip.nextTick} by casting ${clip.byName}.`,
      });
    }

    if (cast.delayAfterChannel !== undefined) {
      flags.push(delayFlag(cast.delayAfterChannel));
    }

    if (cast.channelEndedEarly) {
      flags.push({
        kind: FlagKind.CHANNEL_ENDED_EARLY, severity: FlagSeverity.INFO, label: 'Ended early',
        detail: `Stopped after ${cast.instances.length} of ${cast.maxInstances} ticks with no cast right after ` +
          `(movement, an interrupt or a stun): not counted as a clip.`,
      });
    }

    if (cast.isChannel && cast.truncated && !cast.failed) {
      flags.push({
        kind: FlagKind.CUT_BY_KILL, severity: FlagSeverity.INFO, label: 'Cut by the kill',
        detail: 'The target died or the fight ended during the channel: not counted as a clip.',
      });
    }

    if (data?.unresolved) {
      flags.push({
        kind: FlagKind.UNRESOLVED, severity: FlagSeverity.INFO, label: 'Unresolved',
        detail: 'Not in the Priest spell table: listed, but not analysed or judged.',
      });
    }

    if (cast.spellId === SpellId.SILENCE && ctx.interrupts) {
      const hit = ctx.interrupts.find((e) => e.timestamp >= cast.castEnd - 50 &&
        e.timestamp <= cast.castEnd + CAST_FLAG_RULES.interruptWindowMs);
      flags.push(hit ? {
        kind: FlagKind.INTERRUPT, severity: FlagSeverity.INFO, label: `Interrupted ${hit.extraAbility?.name ?? 'a cast'}`,
        detail: `Silence interrupted ${hit.extraAbility?.name ?? 'a cast'}.`,
      } : {
        kind: FlagKind.INTERRUPT, severity: FlagSeverity.INFO, label: 'No interrupt',
        detail: 'Silence didn\'t interrupt anything.',
      });
    }

    if (cast.clippedPreviousCast) {
      flags.push({
        kind: FlagKind.CLIPPED_DOT, severity: FlagSeverity.WARNING, label: 'DoT clipped',
        detail: `Refreshed with ${plural(cast.clippedTicks, 'tick')} of the previous ${cast.name} left.`,
      });
    }

    if (data?.damageType === DamageType.DOT && !cast.failed && cast.maxInstances > 0 && cast.hits < cast.maxInstances &&
        !cast.clippedPreviousCast && !cast.truncated && !nextOnTargetClipped(casts, i)) {
      flags.push({
        kind: FlagKind.MISSING_TICKS, severity: FlagSeverity.NOTICE, label: `${cast.hits}/${cast.maxInstances} ticks`,
        detail: `Dealt ${cast.hits} of ${cast.maxInstances} ticks.`,
      });
    }

    if (cast.failed && cast.hitType !== HitType.NONE) {
      flags.push({
        kind: FlagKind.FAILED, severity: FlagSeverity.NOTICE, label: cast.failedLabel ?? 'Failed',
        detail: `${cast.failedLabel}: the cast did no damage` +
          (cast.isChannel ? ' (not counted as a clip).' : '.'),
      });
    }

    cast.flags = flags.sort((a, b) => b.severity - a.severity);
  });
}

/** The delay after a full channel: graded like the scorecard's average, "idle" past CHANNEL_RULES.idleMs */
export function delayFlag(ms: number): ICastFlag {
  if (ms > CHANNEL_RULES.idleMs) {
    return {
      kind: FlagKind.DELAY, severity: FlagSeverity.INFO, label: `Idle ${(ms / 1000).toFixed(1)} s`,
      detail: `${(ms / 1000).toFixed(1)} s before the next cast: left out of the average delay (movement or mechanics?).`,
    };
  }
  const severity = ms <= CAST_FLAG_RULES.delayOkayMs ? FlagSeverity.INFO : FlagSeverity.NOTICE;
  const how = ms <= CAST_FLAG_RULES.delayGoodMs ? 'good' : ms <= CAST_FLAG_RULES.delayOkayMs ? 'okay' : 'slow';
  return {
    kind: FlagKind.DELAY, severity, label: `Delay ${Math.round(ms)} ms`,
    detail: `${Math.round(ms)} ms from the end of the channel to the next cast (${how}: good up to ` +
      `${CAST_FLAG_RULES.delayGoodMs} ms, okay up to ${CAST_FLAG_RULES.delayOkayMs} ms).`,
  };
}

/** The ticks a DoT lost to the next cast clipping it are reported on that cast, not here. */
function nextOnTargetClipped(casts: CastDetails[], index: number) {
  const cast = casts[index];
  const next = casts.slice(index + 1).find((c) => c.spellId === cast.spellId && c.hasSameTarget(cast) && !c.failed);
  return !!next?.clippedPreviousCast;
}
