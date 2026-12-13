import { DamageType, GCD_SECONDS, Spell } from 'src/app/logs/models/spell-data';
import { SpellId } from 'src/app/logs/models/spell-id.enum';
import { Buff } from 'src/app/logs/models/buff-data';
import { AuraId } from 'src/app/logs/models/aura-id.enum';
import { PriestSpellData } from 'src/app/logs/models/priest-spell-data.generated';

describe('Priest spell data (WoWSims Forever)', () => {
  it('reads Mind Flay as a 3 s channel with 3 ticks 1 s apart', () => {
    const flay = Spell.get(SpellId.MIND_FLAY);
    expect(flay.name).toBe('Mind Flay');
    expect(flay.damageType).toBe(DamageType.CHANNEL);
    expect(flay.maxDuration).toBe(3);
    expect(flay.maxTicks).toBe(3);
    expect(flay.maxDamageInstances).toBe(3);
    expect(flay.baseTickTime).toBe(1);
    expect(flay.mana).toBe(205);
    expect(Spell.isChannel(SpellId.MIND_FLAY)).toBe(true);
  });

  it('maps every rank to the top rank', () => {
    const ranks = PriestSpellData.MindFlay.ranks.map((r) => r.id);
    expect(ranks[0]).toBe(15407);
    for (const id of ranks) {
      expect(Spell.get(id).mainId).toBe(SpellId.MIND_FLAY);
    }
    expect(Spell.rank(15407, Spell.get(15407))).toBe(1);
    expect(Spell.rank(SpellId.MIND_FLAY, Spell.get(SpellId.MIND_FLAY))).toBe(6);
  });

  it('reads the DoTs, cooldowns and channels the scope lists', () => {
    const pain = Spell.get(SpellId.SHADOW_WORD_PAIN);
    expect([pain.damageType, pain.maxDuration, pain.maxTicks, pain.baseTickTime]).toEqual([DamageType.DOT, 18, 6, 3]);

    const plague = Spell.get(SpellId.DEVOURING_PLAGUE);
    expect([plague.damageType, plague.maxDuration, plague.maxTicks, plague.cooldown]).toEqual([DamageType.DOT, 24, 8, 24]);

    expect(Spell.get(SpellId.MIND_BLAST).cooldown).toBe(8);
    expect(Spell.get(SpellId.SHADOW_WORD_DEATH).cooldown).toBe(18);

    const shards = Spell.get(SpellId.STARSHARDS);
    expect([shards.damageType, shards.maxDuration, shards.maxTicks]).toEqual([DamageType.CHANNEL, 6, 6]);

    expect(Spell.get(SpellId.INNER_FOCUS).gcd).toBe(false);
    expect(GCD_SECONDS).toBe(1.5);
  });

  it('tracks the Mind Flay debuff, so a flay\'s end can be read from the log', () => {
    expect(Buff.isDebuff(17314)).toBe(true); // rank 5
    expect(Buff.lookup(17314).mainId).toBe(AuraId.MIND_FLAY);
    expect(Buff.lookup(AuraId.SHADOW_WEAVING).maxStack).toBe(5);
  });

  it('registers unknown spells as unresolved, off the GCD', () => {
    const potion = Spell.registerUnresolved(17531, 'Major Mana Potion');
    expect(potion.unresolved).toBe(true);
    expect(potion.gcd).toBe(false);
    expect(Spell.get(17531)).toBe(potion);
  });
});
