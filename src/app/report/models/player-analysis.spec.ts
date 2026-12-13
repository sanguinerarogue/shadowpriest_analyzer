import { LogSummary } from 'src/app/logs/models/log-summary';
import { CombatantInfo } from 'src/app/logs/models/combatant-info';
import { PlayerAnalysis } from 'src/app/report/models/player-analysis';
import { LogsService } from 'src/app/logs/logs.service';
import { IFightData } from 'src/app/logs/models/fight-data';
import { HitType } from 'src/app/logs/models/hit-type.enum';
import { SpellId } from 'src/app/logs/models/spell-id.enum';
import { AuraId } from 'src/app/logs/models/aura-id.enum';
import { FlagKind } from 'src/app/report/analysis/cast-flags';
import { summarizeChannels } from 'src/app/report/analysis/channel-analysis';
import { Grade } from 'src/app/report/scorecard/scorecard';

const PLAYER = 2, BOSS = 50, START = 0, END = 60000;

function makeLog(id: string) {
  return new LogSummary(id, {
    title: 't', owner: 'o', friendlyPets: [], enemyPets: [],
    enemies: [{ id: BOSS, name: 'Elder Tangleclaw', type: 'Boss', icon: 'Boss', fights: [{ id: 53 }] }],
    fights: [{ id: 53, name: 'Elder Tangleclaw', start_time: START, end_time: END, durationSeconds: 60, boss: 1, originalBoss: 0 }],
    friendlies: [{ id: PLAYER, name: 'Shadowy', type: 'Priest', icon: 'Priest-Shadow', fights: [{ id: 53 }] }],
  } as any);
}

const ability = (guid: number, name: string) => ({ guid, name, abilityIcon: `${guid}.jpg` });
const FLAY = [SpellId.MIND_FLAY, 'Mind Flay'] as const;

function cast(timestamp: number, guid: number, name: string, type = 'cast') {
  return { type, timestamp, sourceID: PLAYER, targetID: BOSS, targetInstance: 0, ability: ability(guid, name),
    classResources: [{ type: 0, amount: 6000, max: 8000, cost: 205 }] } as any;
}

function damage(timestamp: number, guid: number, name: string, amount: number, hitType = HitType.HIT, tick = true) {
  return { type: 'damage', timestamp, sourceID: PLAYER, targetID: BOSS, targetInstance: 0,
    ability: ability(guid, name), amount, hitType, tick } as any;
}

function debuff(type: string, timestamp: number, guid: number, name: string) {
  return { type, timestamp, sourceID: PLAYER, targetID: BOSS, targetInstance: 0, ability: ability(guid, name) } as any;
}

/** A flay at `t` with ticks at the given offsets and its debuff removed at `t + endAfter` */
function flay(t: number, ticks: number[], endAfter: number) {
  return {
    casts: [cast(t, ...FLAY)],
    damage: ticks.map((dt) => damage(t + dt, ...FLAY, 300)),
    debuffs: [debuff('applydebuff', t, ...FLAY), debuff('removedebuff', t + endAfter, ...FLAY)],
  };
}

function fightData(log: LogSummary, parts: { casts?: any[]; damage?: any[]; debuffs?: any[] }[], extra: Partial<IFightData> = {}): IFightData {
  return {
    logId: log.id, encounterId: 53, playerId: PLAYER, start: START, end: END,
    casts: parts.flatMap((p) => p.casts ?? []).sort((a, b) => a.timestamp - b.timestamp),
    damage: parts.flatMap((p) => p.damage ?? []).sort((a, b) => a.timestamp - b.timestamp),
    buffs: [],
    enemyDebuffs: parts.flatMap((p) => p.debuffs ?? []).sort((a, b) => a.timestamp - b.timestamp),
    energize: [], deaths: {}, truncated: false,
    ...extra,
  };
}

function analyze(id: string, data: IFightData) {
  const log = makeLog(id);
  data.logId = log.id;
  return new PlayerAnalysis(log, 53, 'Shadowy', new CombatantInfo(), LogsService.encounterEvents(data), data);
}

describe('PlayerAnalysis: Mind Flay clipping and delay', () => {
  const log = makeLog('flays');
  const data = fightData(log, [
    // A: full flay, Mind Blast started 190 ms after it ended
    flay(2000, [1000, 2000, 3000], 3000),
    { casts: [cast(5190, SpellId.MIND_BLAST, 'Mind Blast', 'begincast'), cast(6690, SpellId.MIND_BLAST, 'Mind Blast')],
      damage: [damage(6690, SpellId.MIND_BLAST, 'Mind Blast', 900, HitType.HIT, false)] },
    // B: clipped by Shadow Word: Pain 0.35 s before tick 3
    flay(6700, [1000, 2000], 2650),
    { casts: [cast(9360, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain')],
      damage: [12360, 15360, 18360, 21360, 24360, 27360].map((t) => damage(t, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain', 200)),
      debuffs: [debuff('applydebuff', 9360, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain'),
        debuff('removedebuff', 27360, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain')] },
    // C: resisted (a non-tick miss, no debuff)
    { casts: [cast(10900, ...FLAY)], damage: [damage(10900, ...FLAY, 0, HitType.RESIST, false)] },
    // D: stopped after one tick with no cast right after (movement): not counted
    flay(12400, [1000], 1500),
    // E: flay into flay: re-cast 1.5 s in, which counts as a clip
    flay(16000, [1000], 1500),
    flay(17500, [1000, 2000, 3000], 3000),
    // F: cut by the boss dying
    flay(22000, [1000], 1400),
  ], { deaths: { [`${BOSS}:0`]: 23400 } });

  const analysis = analyze('flays', data);
  const casts = analysis.report.casts;
  const at = (t: number) => casts.find((c) => c.castEnd === t)!;

  it('reads when each flay ended from its debuff', () => {
    expect(at(2000).channelEnd).toBe(5000);
    expect(at(2000).instances.length).toBe(3);
    expect(at(2000).fullChannel).toBe(true);
    expect(at(6700).instances.length).toBe(2);
  });

  it('measures the delay after a full flay to the next cast start (begincast)', () => {
    expect(at(2000).delayAfterChannel).toBe(190);
    expect(at(2000).flags.map((f) => f.label)).toContain('Delay 190 ms');
  });

  it('flags a flay cut short by another cast, naming the spell and how early', () => {
    const clip = at(6700).channelClip!;
    expect(clip.byName).toBe('Shadow Word: Pain');
    expect(clip.ticksLost).toBe(1);
    expect(clip.nextTick).toBe(3);
    expect(clip.earlyMs).toBe(350);
    expect(at(6700).flags[0].label).toBe('Clipped by Shadow Word: Pain, 1 tick lost');
    expect(at(6700).flags[0].detail).toContain('0.35 s before tick 3');
  });

  it('counts re-casting Mind Flay over a running flay as a clip', () => {
    expect(at(16000).channelClip?.byName).toBe('Mind Flay');
    expect(at(16000).channelClip?.ticksLost).toBe(2);
    expect(at(17500).channelEnd).toBe(20500);
    expect(at(17500).fullChannel).toBe(true);
  });

  it('ends a flay at the next flay when the log refreshes the debuff instead of removing it', () => {
    const data = fightData(makeLog('refresh'), [
      { casts: [cast(1000, ...FLAY), cast(2500, ...FLAY)],
        damage: [damage(2000, ...FLAY, 300), damage(3500, ...FLAY, 300), damage(4500, ...FLAY, 300), damage(5500, ...FLAY, 300)],
        debuffs: [debuff('applydebuff', 1000, ...FLAY), debuff('refreshdebuff', 2500, ...FLAY), debuff('removedebuff', 5500, ...FLAY)] },
      { casts: [cast(5700, SpellId.MIND_BLAST, 'Mind Blast', 'begincast')] },
    ]);
    const [first, second] = analyze('refresh', data).report.casts;
    expect(first.channelEnd).toBe(2500);
    expect(first.channelClip?.byName).toBe('Mind Flay');
    expect(second.channelEnd).toBe(5500);
    expect(second.delayAfterChannel).toBe(200);
  });

  it('does not count resisted flays, flays stopped by movement, or flays cut by the kill', () => {
    expect(at(10900).failed).toBe(true);
    expect(at(10900).channelClip).toBeUndefined();
    expect(at(12400).channelClip).toBeUndefined();
    expect(at(12400).channelEndedEarly).toBe(true);
    expect(at(22000).channelClip).toBeUndefined();
    expect(at(22000).flags.map((f) => f.kind)).toContain(FlagKind.CUT_BY_KILL);
  });

  it('sums flays for the scorecard', () => {
    const s = summarizeChannels(casts, SpellId.MIND_FLAY);
    expect(s).toEqual(expect.objectContaining({
      cast: 6, clipped: 2, ticksLost: 3, resisted: 1, cutByKill: 1, endedEarly: 1,
    }));
    expect(s.delays).toEqual([190]);
  });

  it('grades the scorecard in the order of the request', () => {
    const items = analysis.scorecard!.items;
    expect(items.map((i) => i.key).slice(0, 3)).toEqual(['clips', 'delay', 'pain']);
    expect(items[0].value).toBe('2 / 6');
    expect(items[0].grade).toBe(Grade.POOR);
    expect(items[1].value).toBe('190 ms');
    expect(items[1].grade).toBe(Grade.GOOD);
    const blast = items.find((i) => i.key === 'mindblast')!;
    expect(blast.grade).toBe(Grade.INFO);
    expect(blast.value).toBe('1 / 3'); // 23.4 s fight, 8 s cooldown
  });

  it('reads mana from the cast event and knows the priest is Shadow', () => {
    expect(at(2000).mana).toBe(6000);
    expect(at(2000).manaMax).toBe(8000);
    expect(analysis.isShadow).toBe(true);
    expect(at(2000).gcd).toBe(1.5);
  });
});

describe('PlayerAnalysis: DoTs', () => {
  it('reads a longer Shadow Word: Pain from the log (Improved Shadow Word: Pain) and flags a clipped refresh', () => {
    const log = makeLog('dots');
    const pain = [SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain'] as const;
    const ticks = (from: number, n: number) => Array.from({ length: n }, (_, i) => damage(from + 3000 * (i + 1), ...pain, 200));
    const data = fightData(log, [
      // first Pain runs its full 24 s (8 ticks)
      { casts: [cast(1000, ...pain)], damage: ticks(1000, 8),
        debuffs: [debuff('applydebuff', 1000, ...pain), debuff('removedebuff', 25000, ...pain)] },
      // second Pain refreshed after 4 ticks: a clip
      { casts: [cast(26000, ...pain), cast(38500, ...pain)], damage: [...ticks(26000, 4), ...ticks(38500, 2)],
        debuffs: [debuff('applydebuff', 26000, ...pain), debuff('refreshdebuff', 38500, ...pain)] },
    ]);
    const analysis = analyze('dots', data);
    const casts = analysis.report.casts;

    expect(casts[0].maxInstances).toBe(8);
    expect(casts[0].maxDuration).toBe(24);
    expect(casts[0].hits).toBe(8);
    expect(casts[2].clippedPreviousCast).toBe(true);
    expect(casts[2].clippedTicks).toBe(4);
    expect(casts[2].flags.map((f) => f.kind)).toContain(FlagKind.CLIPPED_DOT);

    const tile = analysis.scorecard!.items.find((i) => i.key === 'pain')!;
    expect(tile.detail).toContain('1 clipped');
    expect(analysis.isShadow).toBe(false);
  });

  it('lists casts of spells not in the Priest table as unresolved', () => {
    const log = makeLog('unknown');
    const data = fightData(log, [{ casts: [cast(1000, 27869, 'Demonic Rune')] }]);
    const casts = analyze('unknown', data).report.casts;
    expect(casts[0].flags.map((f) => f.label)).toEqual(['Unresolved']);
    expect(casts[0].buffs).toEqual([]);
    expect(AuraId.SHADOW_WORD_PAIN).toBe(SpellId.SHADOW_WORD_PAIN);
  });
});
