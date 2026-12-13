import { CastDetails } from 'src/app/report/models/cast-details';
import { ICastData } from 'src/app/logs/interfaces';
import { Spell } from 'src/app/logs/models/spell-data';

/**
 * Mind Flay clipping and the delay after a flay (docs/RULES.md, "Mind Flay clipping" and "Delay after flays"). The same
 * rules apply to every channel (Starshards). Thresholds live here; change docs/RULES.md in the same PR.
 */
export const CHANNEL_RULES = {
  /** A cast starting this close (ms, either side) to a channel's end is what cut it */
  clipWindowMs: 100,
  /** A channel that ended this close (ms) to its target's death or the fight's end was cut by the kill */
  killWindowMs: 250,
  /** Gaps after a full channel longer than this (ms) are "idle" (movement, mechanics) and left out of the average */
  idleMs: 1000,
};

export interface IChannelContext {
  /** The player's cast and begincast events, in time order */
  events: ICastData[];
  /** Enemy deaths: key `<targetID>:<targetInstance>`, value = timestamp */
  deaths: { [key: string]: number };
  /** Fight end */
  end: number;
}

/**
 * Set channelClip, channelEndedEarly and delayAfterChannel on every channel cast. Casts must be in time order and have
 * their ticks (instances) and channelEnd set (EventAnalyzer).
 *
 * - Clipped: the channel ended before its last tick and the priest started another cast (begincast or cast) within
 *   clipWindowMs of that end. Any clip counts, however close to the next tick; re-casting the same channel counts too.
 * - Not counted: a resisted channel (no debuff), one that ended with no cast right after it (movement, interrupts,
 *   stuns), and one cut short by the target dying or the fight ending.
 * - Delay: from a full channel's end to the start of the next cast on the GCD (begincast for cast-time spells).
 */
export function analyzeChannels(casts: CastDetails[], ctx: IChannelContext) {
  const events = [...ctx.events].sort((a, b) => a.timestamp - b.timestamp);

  for (const cast of casts) {
    if (!cast.isChannel || cast.failed || cast.channelEnd === undefined || cast.maxInstances === 0) {
      continue;
    }
    const end = cast.channelEnd;
    const ticks = cast.instances.length;

    if (ticks >= cast.maxInstances) {
      const next = events.find((e) => e.timestamp > cast.castEnd && e.timestamp >= end - CHANNEL_RULES.clipWindowMs &&
        onGcd(e));
      if (next) {
        cast.delayAfterChannel = Math.max(0, next.timestamp - end);
      }
      continue;
    }

    if (cast.truncated || cutByKill(cast, end, ctx)) {
      cast.truncated = true;
      continue;
    }

    const by = events.find((e) => e.timestamp > cast.castEnd &&
      Math.abs(e.timestamp - end) <= CHANNEL_RULES.clipWindowMs);
    if (!by) {
      cast.channelEndedEarly = true;
      continue;
    }

    const spacing = tickSpacing(cast);
    const nextTick = ticks + 1;
    cast.channelClip = {
      byName: Spell.get(by.ability.guid)?.name ?? by.ability.name,
      bySpellId: Spell.get(by.ability.guid)?.mainId ?? by.ability.guid,
      ticksLost: cast.maxInstances - ticks,
      nextTick,
      earlyMs: Math.max(0, Math.round(cast.castEnd + nextTick * spacing - end)),
    };
  }
}

/** Milliseconds between ticks: observed from the ticks that landed, else the game-file period (haste is never guessed). */
export function tickSpacing(cast: CastDetails): number {
  const n = cast.instances.length;
  if (n > 0) {
    return (cast.instances[n - 1].timestamp - cast.castEnd) / n;
  }
  return (Spell.get(cast.spellId)?.baseTickTime ?? 1) * 1000;
}

function cutByKill(cast: CastDetails, end: number, ctx: IChannelContext) {
  const death = ctx.deaths[`${cast.targetId}:${cast.targetInstance ?? 0}`];
  return (death !== undefined && Math.abs(death - end) <= CHANNEL_RULES.killWindowMs) ||
    ctx.end - end <= CHANNEL_RULES.killWindowMs;
}

function onGcd(e: ICastData) {
  return !!Spell.get(e.ability.guid)?.gcd;
}

export interface IChannelSummary {
  /** Channels that applied their debuff (not resisted) */
  cast: number;
  clipped: number;
  ticksLost: number;
  resisted: number;
  /** Cut short by the kill: not counted */
  cutByKill: number;
  /** Ended early with no cast right after: not counted */
  endedEarly: number;
  /** Delays after full channels up to idleMs, in ms */
  delays: number[];
  /** Gaps after full channels longer than idleMs, in ms */
  idle: number[];
}

/** Totals for one channel spell (Mind Flay by default), from casts already run through analyzeChannels */
export function summarizeChannels(casts: CastDetails[], spellId: number): IChannelSummary {
  const mine = casts.filter((c) => c.spellId === spellId);
  const delays = mine.filter((c) => c.delayAfterChannel !== undefined).map((c) => c.delayAfterChannel!);
  return {
    cast: mine.filter((c) => !c.failed).length,
    clipped: mine.filter((c) => c.channelClip).length,
    ticksLost: mine.reduce((sum, c) => sum + (c.channelClip?.ticksLost ?? 0), 0),
    resisted: mine.filter((c) => c.failed).length,
    cutByKill: mine.filter((c) => c.truncated && !c.failed).length,
    endedEarly: mine.filter((c) => c.channelEndedEarly).length,
    delays: delays.filter((d) => d <= CHANNEL_RULES.idleMs),
    idle: delays.filter((d) => d > CHANNEL_RULES.idleMs),
  };
}

export function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function mean(values: number[]): number | undefined {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
}
