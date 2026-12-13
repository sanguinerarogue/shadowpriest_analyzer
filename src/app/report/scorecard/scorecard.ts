import * as wcl from 'src/app/logs/interfaces';
import { auraUptimes, IFightData } from 'src/app/logs/models/fight-data';
import { AuraId } from 'src/app/logs/models/aura-id.enum';
import { Buff } from 'src/app/logs/models/buff-data';
import { Spell } from 'src/app/logs/models/spell-data';
import { SpellId } from 'src/app/logs/models/spell-id.enum';
import { CastDetails } from 'src/app/report/models/cast-details';
import { CHANNEL_RULES, mean, median, summarizeChannels } from 'src/app/report/analysis/channel-analysis';
import { CAST_FLAG_RULES } from 'src/app/report/analysis/cast-flags';

/**
 * Fight scorecard: headline numbers for one Shadow Priest in one fight, in the order of the request (Mind Flay
 * clipping, delay after flays, DoT uptime), each graded good / okay / poor. The thresholds live in SCORECARD_RULES and
 * are listed for the owner in docs/RULES.md; change both together.
 */

export enum Grade {
  GOOD = 'good',
  OKAY = 'okay',
  POOR = 'poor',
  /** Shown, not graded */
  INFO = 'info',
  /** The log doesn't have what this needs */
  CANT_JUDGE = 'cant-judge',
}

export interface IScoreItem {
  key: string;
  label: string;
  value: string;
  detail?: string;
  grade: Grade;
}

export interface IScorecard {
  /** Headline numbers */
  items: IScoreItem[];
  /** The enemy the boss-only numbers are measured on */
  primaryTargetId?: number;
  /** Seconds the scorecard covers (pull to boss death or fight end) */
  durationSeconds: number;
}

/** Higher is better unless `lowerIsBetter`. Values are fractions (0.9 = 90%) unless noted. */
interface IThreshold { good: number; okay: number; lowerIsBetter?: boolean }

export const SCORECARD_RULES = {
  /** Share of flays clipped by another cast: any clip is a mistake */
  flaysClipped: { good: 0, okay: 0.05, lowerIsBetter: true },
  /** Average delay (ms) from a full flay's end to the next cast; gaps over CHANNEL_RULES.idleMs are left out */
  delayAfterFlay: { good: CAST_FLAG_RULES.delayGoodMs, okay: CAST_FLAG_RULES.delayOkayMs, lowerIsBetter: true },
  shadowWordPainUptime: { good: 0.95, okay: 0.85 },
  devouringPlagueUptime: { good: 0.95, okay: 0.85 },
} as const satisfies Record<string, IThreshold | number>;

export function grade(value: number, t: IThreshold): Grade {
  if (t.lowerIsBetter) {
    return value <= t.good ? Grade.GOOD : value <= t.okay ? Grade.OKAY : Grade.POOR;
  }
  return value >= t.good ? Grade.GOOD : value >= t.okay ? Grade.OKAY : Grade.POOR;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Every rank id of a tracked aura */
export function auraIds(id: AuraId): number[] {
  const data = Buff.lookup(id);
  return data ? [data.mainId, ...data.rankIds] : [id];
}

/** Every rank id of a tracked spell */
export function spellIds(id: SpellId): number[] {
  const data = Spell.get(id);
  return data ? [id, ...Object.keys(data.rankIds).map((r) => parseInt(r, 10))] : [id];
}

interface IContext {
  data: IFightData;
  start: number;
  end: number;
  duration: number;
  primaryTargetId?: number;
  /** The player's completed casts in the scorecard's window */
  casts: wcl.ICastData[];
  /** The analyzed cast list (clips, delays, DoT clips) */
  analyzed: CastDetails[];
}

/**
 * Build the scorecard.
 * @param data everything read for the fight (LogsService.getFightData)
 * @param bossIds enemy actors of type "Boss" in the fight; the one the player hit hardest is the primary target
 * @param analyzed the cast list after the channel analysis (CastsAnalyzer)
 */
export function buildScorecard(data: IFightData, bossIds: number[], analyzed: CastDetails[]): IScorecard {
  const primaryTargetId = primaryTarget(data, bossIds);
  const start = data.start;
  const end = bossDeath(data, primaryTargetId) ?? data.end;
  const ctx: IContext = {
    data,
    start,
    end,
    duration: Math.max(1, end - start),
    primaryTargetId,
    casts: data.casts.filter((c) => c.type === 'cast' && c.sourceID === data.playerId && c.timestamp >= start && c.timestamp <= end),
    analyzed,
  };

  const items = [
    flaysClipped(ctx),
    delayAfterFlays(ctx),
    dotUptime(ctx, SpellId.SHADOW_WORD_PAIN, AuraId.SHADOW_WORD_PAIN, 'pain', SCORECARD_RULES.shadowWordPainUptime, true),
    dotUptime(ctx, SpellId.DEVOURING_PLAGUE, AuraId.DEVOURING_PLAGUE, 'plague', SCORECARD_RULES.devouringPlagueUptime, false),
    castsOnCooldown(ctx, SpellId.MIND_BLAST, 'mindblast'),
    castsOnCooldown(ctx, SpellId.SHADOW_WORD_DEATH, 'death'),
    starshards(ctx),
  ].filter((i): i is IScoreItem => i !== undefined);

  return {
    items,
    primaryTargetId,
    durationSeconds: Math.round(ctx.duration / 1000),
  };
}

/** The boss the player did the most damage to; any enemy if no boss was hit. */
export function primaryTarget(data: IFightData, bossIds: number[]): number | undefined {
  const byTarget = new Map<number, number>();
  for (const d of data.damage) {
    if (d.sourceID === data.playerId) {
      byTarget.set(d.targetID, (byTarget.get(d.targetID) ?? 0) + (d.amount || 0));
    }
  }
  const rank = (ids: number[]) => ids.sort((a, b) => (byTarget.get(b) ?? 0) - (byTarget.get(a) ?? 0))[0];
  const bosses = bossIds.filter((id) => byTarget.has(id));
  return bosses.length ? rank(bosses) : (byTarget.size ? rank([...byTarget.keys()]) : bossIds[0]);
}

function bossDeath(data: IFightData, targetId?: number): number | undefined {
  if (targetId === undefined) {
    return undefined;
  }
  const times = Object.entries(data.deaths)
    .filter(([key]) => key.split(':')[0] === String(targetId))
    .map(([, t]) => t)
    .filter((t) => t > data.start && t < data.end);
  return times.length ? Math.max(...times) : undefined;
}

// --- Mind Flay clipping (priority 1) ------------------------------------------------------------

function flaysClipped(ctx: IContext): IScoreItem {
  const s = summarizeChannels(ctx.analyzed, SpellId.MIND_FLAY);
  if (s.cast === 0) {
    return { key: 'clips', label: 'Mind Flays clipped', value: '–', detail: 'no Mind Flay in this fight', grade: Grade.CANT_JUDGE };
  }
  const notes = [
    `${plural(s.ticksLost, 'tick')} lost`,
    s.resisted ? `${s.resisted} resisted` : '',
    s.cutByKill ? `${s.cutByKill} cut by the kill` : '',
    s.endedEarly ? `${s.endedEarly} stopped early with no cast after (not counted)` : '',
  ].filter(Boolean);
  return {
    key: 'clips', label: 'Mind Flays clipped', value: `${s.clipped} / ${s.cast}`,
    detail: notes.join('; '),
    grade: grade(s.clipped / s.cast, SCORECARD_RULES.flaysClipped),
  };
}

// --- Delay after flays (priority 2) -------------------------------------------------------------

function delayAfterFlays(ctx: IContext): IScoreItem {
  const s = summarizeChannels(ctx.analyzed, SpellId.MIND_FLAY);
  const avg = mean(s.delays);
  if (avg === undefined) {
    return { key: 'delay', label: 'Delay after a full flay', value: '–', detail: 'no full Mind Flay followed by a cast',
      grade: Grade.CANT_JUDGE };
  }
  const notes = [
    `median ${Math.round(median(s.delays)!)} ms over ${plural(s.delays.length, 'flay')}`,
    s.idle.length ? `${s.idle.length} idle gap${s.idle.length === 1 ? '' : 's'} over ${CHANNEL_RULES.idleMs / 1000} s left out` : '',
  ].filter(Boolean);
  return {
    key: 'delay', label: 'Delay after a full flay', value: `${Math.round(avg)} ms`, detail: notes.join('; '),
    grade: grade(avg, SCORECARD_RULES.delayAfterFlay),
  };
}

// --- DoT uptime (priority 3) --------------------------------------------------------------------

function debuffUptime(ctx: IContext, ids: number[]) {
  if (ctx.primaryTargetId === undefined) return undefined;
  const events = ctx.data.enemyDebuffs.filter((e) => ids.includes(e.ability.guid) && e.targetID === ctx.primaryTargetId);
  const up = auraUptimes(events, ctx.start, ctx.end)[0];
  return up ? up.uptime / ctx.duration : 0;
}

/** Uptime on the boss, with the clipped refreshes. `always`: shown even when never cast. */
function dotUptime(ctx: IContext, spellId: SpellId, auraId: AuraId, key: string, t: IThreshold,
                   always: boolean): IScoreItem | undefined {
  const name = Spell.get(spellId).name;
  const casts = ctx.casts.filter((c) => spellIds(spellId).includes(c.ability.guid)).length;
  if (casts === 0 && !always) {
    return undefined;
  }
  const uptime = debuffUptime(ctx, auraIds(auraId));
  if (uptime === undefined) {
    return { key, label: `${name} uptime`, value: '–', detail: 'no boss in this fight', grade: Grade.CANT_JUDGE };
  }
  const clipped = ctx.analyzed.filter((c) => c.spellId === spellId && c.clippedPreviousCast).length;
  return {
    key, label: `${name} uptime`, value: pct(uptime),
    detail: `on the boss; ${plural(casts, 'cast')}` + (clipped ? `, ${clipped} clipped` : ''),
    grade: grade(uptime, t),
  };
}

// --- Mind Blast and Shadow Word: Death: shown, not graded -----------------------------------------

/** Uses that fit in the fight if pressed on cooldown from the pull */
export function possibleUses(durationMs: number, cooldownMs: number) {
  return cooldownMs > 0 ? Math.floor(durationMs / cooldownMs) + 1 : 1;
}

/**
 * Casts / possible at the game-file cooldown, as information only: a good priest delays both to finish a flay. A cast
 * that clipped a flay is already counted under Mind Flay clipping.
 */
function castsOnCooldown(ctx: IContext, spellId: SpellId, key: string): IScoreItem | undefined {
  const spell = Spell.get(spellId);
  const casts = ctx.casts.filter((c) => spellIds(spellId).includes(c.ability.guid)).length;
  if (casts === 0 && spellId !== SpellId.MIND_BLAST) {
    return undefined;
  }
  const possible = Math.max(casts, possibleUses(ctx.duration, spell.cooldown * 1000));
  const clips = ctx.analyzed.filter((c) => c.channelClip?.bySpellId === spellId).length;
  return {
    key, label: `${spell.name} casts`, value: `${casts} / ${possible}`,
    detail: `possible at its ${spell.cooldown} s cooldown (talents can shorten it); not graded` +
      (clips ? `; clipped ${plural(clips, 'flay')}` : ''),
    grade: Grade.INFO,
  };
}

/** Night Elf: the same clipping rule as Mind Flay, shown only when cast */
function starshards(ctx: IContext): IScoreItem | undefined {
  const s = summarizeChannels(ctx.analyzed, SpellId.STARSHARDS);
  if (s.cast === 0) {
    return undefined;
  }
  return {
    key: 'starshards', label: 'Starshards clipped', value: `${s.clipped} / ${s.cast}`,
    detail: `${plural(s.ticksLost, 'tick')} lost`,
    grade: grade(s.clipped / s.cast, SCORECARD_RULES.flaysClipped),
  };
}
