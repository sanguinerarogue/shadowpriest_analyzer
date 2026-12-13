import { IFightData } from 'src/app/logs/models/fight-data';
import { SpellId } from 'src/app/logs/models/spell-id.enum';
import { buildScorecard, Grade, grade, possibleUses, primaryTarget, SCORECARD_RULES } from 'src/app/report/scorecard/scorecard';

const PLAYER = 2, BOSS = 50, ADD = 54, START = 0, END = 100000;

const ability = (guid: number, name: string) => ({ guid, name });

function fight(partial: Partial<IFightData> = {}): IFightData {
  return {
    logId: 'WvKyMwDjHPNLngm8', encounterId: 53, playerId: PLAYER, start: START, end: END,
    casts: [], damage: [], buffs: [], enemyDebuffs: [], energize: [], deaths: {}, truncated: false,
    ...partial,
  };
}

const cast = (timestamp: number, guid: number, name: string, target = BOSS) =>
  ({ type: 'cast', timestamp, sourceID: PLAYER, targetID: target, targetInstance: 0, ability: ability(guid, name) }) as any;
const hit = (timestamp: number, guid: number, name: string, amount: number, target = BOSS) =>
  ({ type: 'damage', timestamp, sourceID: PLAYER, targetID: target, targetInstance: 0, ability: ability(guid, name), amount, hitType: 1 }) as any;
const debuff = (type: string, timestamp: number, guid: number, name: string, target = BOSS) =>
  ({ type, timestamp, sourceID: PLAYER, targetID: target, ability: ability(guid, name) }) as any;

describe('grade', () => {
  it('grades the thresholds in docs/RULES.md', () => {
    expect(grade(0, SCORECARD_RULES.flaysClipped)).toBe(Grade.GOOD);
    expect(grade(0.05, SCORECARD_RULES.flaysClipped)).toBe(Grade.OKAY);
    expect(grade(0.06, SCORECARD_RULES.flaysClipped)).toBe(Grade.POOR);
    expect(grade(200, SCORECARD_RULES.delayAfterFlay)).toBe(Grade.GOOD);
    expect(grade(350, SCORECARD_RULES.delayAfterFlay)).toBe(Grade.OKAY);
    expect(grade(351, SCORECARD_RULES.delayAfterFlay)).toBe(Grade.POOR);
    expect(grade(0.95, SCORECARD_RULES.shadowWordPainUptime)).toBe(Grade.GOOD);
    expect(grade(0.9, SCORECARD_RULES.shadowWordPainUptime)).toBe(Grade.OKAY);
    expect(grade(0.8, SCORECARD_RULES.devouringPlagueUptime)).toBe(Grade.POOR);
  });
});

describe('buildScorecard', () => {
  it('picks the boss the player hit hardest', () => {
    const data = fight({ damage: [hit(1000, 10947, 'Mind Blast', 500, ADD), hit(2000, 10947, 'Mind Blast', 900)] });
    expect(primaryTarget(data, [BOSS])).toBe(BOSS);
    expect(primaryTarget(data, [])).toBe(BOSS);
  });

  it('measures DoT uptime on the boss until it dies', () => {
    const data = fight({
      casts: [cast(0, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain'), cast(0, SpellId.DEVOURING_PLAGUE, 'Devouring Plague')],
      damage: [hit(100, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain', 1)],
      enemyDebuffs: [
        debuff('applydebuff', 0, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain'),
        debuff('removedebuff', 45000, SpellId.SHADOW_WORD_PAIN, 'Shadow Word: Pain'),
        debuff('applydebuff', 0, SpellId.DEVOURING_PLAGUE, 'Devouring Plague'),
        debuff('removedebuff', 24000, SpellId.DEVOURING_PLAGUE, 'Devouring Plague'),
        debuff('applydebuff', 24000, SpellId.DEVOURING_PLAGUE, 'Devouring Plague'),
      ],
      deaths: { [`${BOSS}:0`]: 50000 },
    });
    const card = buildScorecard(data, [BOSS], []);
    expect(card.durationSeconds).toBe(50);
    const pain = card.items.find((i) => i.key === 'pain')!;
    expect(pain.value).toBe('90%');
    expect(pain.grade).toBe(Grade.OKAY);
    const plague = card.items.find((i) => i.key === 'plague')!;
    expect(plague.value).toBe('100%');
    expect(plague.grade).toBe(Grade.GOOD);
  });

  it("can't judge flay checks without Mind Flay, and leaves Devouring Plague out when never cast", () => {
    const card = buildScorecard(fight({ damage: [hit(1000, 10947, 'Mind Blast', 900)] }), [BOSS], []);
    expect(card.items.find((i) => i.key === 'clips')!.grade).toBe(Grade.CANT_JUDGE);
    expect(card.items.find((i) => i.key === 'delay')!.grade).toBe(Grade.CANT_JUDGE);
    expect(card.items.find((i) => i.key === 'plague')).toBeUndefined();
    expect(card.items.find((i) => i.key === 'pain')!.grade).toBe(Grade.POOR);
  });

  it('counts possible uses on cooldown from the pull', () => {
    expect(possibleUses(209000, 8000)).toBe(27);
    expect(possibleUses(10000, 0)).toBe(1);
  });
});
