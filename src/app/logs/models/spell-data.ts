import { SpellId } from 'src/app/logs/models/spell-id.enum';
import { PriestLadderKey, PriestSpellData } from 'src/app/logs/models/priest-spell-data.generated';
import { IGeneratedRank } from 'src/app/logs/models/priest-spell-data.types';

/** Priest global cooldown in seconds (GCDMs 1500 in the WoWSims Forever data; haste doesn't shorten it on Forever). */
export const GCD_SECONDS = 1.5;

export enum DamageType {
  NONE,
  DIRECT,
  DOT,
  /** Channeled spell: damage ticks while the priest channels (Mind Flay, Starshards) */
  CHANNEL,
  AOE
}

export const SPELL_DEFAULTS: Partial<ISpellData> = {
  name: '',
  rankIds: {},
  damageIds: [],
  maxDamageInstances: 0,
  maxDuration: 0,
  maxTicks: 0,
  baseTickTime: 0,
  cooldown: 0,
  gcd: true,
  mana: 0,
  multiTarget: false,
};

function data(params: Partial<ISpellData> = {}): ISpellData {
  return Object.assign({}, SPELL_DEFAULTS, params) as ISpellData;
}

/**
 * Ranks in the WoWSims ladders that players can't learn on WoW Forever (Classic book ranks). Empty until the owner
 * answers open question 6 in docs/SCOPE.md; until then no cast is called downranked (DOWNRANK_CHECK).
 */
export const NOT_ON_FOREVER = new Set<number>([]);

/** Downranked casts are only reported once the learnable ranks are confirmed (docs/SCOPE.md, open question 6). */
export const DOWNRANK_CHECK = false;

/**
 * Spell data for a Priest spell, read from the WoWSims Forever ladder of the same name: every rank id, the max rank's
 * mana cost, cooldown, GCD, duration and tick period. DoTs and channels get their ticks from the duration and tick
 * period. `params` adds what the game files don't say (how the damage arrives) and can override the rest.
 */
function fromSim(key: PriestLadderKey, params: Partial<ISpellData> = {}): ISpellData {
  const ranks: IGeneratedRank[] = PriestSpellData[key].ranks;
  const max = ranks[ranks.length - 1];

  const rankIds: {[id: number]: number} = {};
  ranks.slice(0, -1).forEach((r, i) => rankIds[r.id] = i + 1);

  const duration = max.durationMs > 0 ? max.durationMs / 1000 : 0;
  const ticks = max.tickMs > 0 && duration > 0 ? Math.round(max.durationMs / max.tickMs) : 0;

  return data(Object.assign({
    name: max.name,
    simLadder: key,
    rankIds,
    // Highest rank a player can have on Forever; a lower rank counts as downranked.
    maxRank: ranks.length > 1 ? ranks.filter((r) => !NOT_ON_FOREVER.has(r.id)).length : undefined,
    cooldown: Math.max(max.cooldownMs, max.categoryCooldownMs) / 1000,
    gcd: max.gcdMs > 0,
    mana: max.mana,
    maxDuration: duration,
    maxTicks: ticks,
    maxDamageInstances: ticks,
    baseTickTime: max.tickMs / 1000,
  }, params));
}

export class Spell {
  public static baseData(id: number) {
    return Spell.dataBySpellId[id];
  }

  public static get(id: number): ISpellData {
    return Spell.dataBySpellId[id];
  }

  public static rank(id: number, data: ISpellData) {
    if (id === data.mainId) {
      // The ladder's top rank, which can be above maxRank when it isn't learnable on Forever.
      return data.maxRank === undefined ? undefined : Object.keys(data.rankIds).length + 1;
    }

    return data.rankIds[id];
  }

  /**
   * A cast of a spell the Priest table doesn't know: listed in the cast list as "unresolved", never judged.
   * Registered once per id, off the GCD, with no damage attached.
   */
  public static registerUnresolved(id: number, name: string): ISpellData {
    if (!Spell.dataBySpellId[id]) {
      const entry = data({ name, damageType: DamageType.NONE, gcd: false, unresolved: true });
      entry.mainId = id;
      Spell.data[id] = entry;
      Spell.dataBySpellId[id] = entry;
    }
    return Spell.dataBySpellId[id];
  }

  public static fromDamageId(id: number): ISpellData|undefined {
    if (this.dataBySpellId.hasOwnProperty(id)) {
      return this.dataBySpellId[id];
    }

    return Object.values(this.data).find((spell) => spell.damageIds.includes(id));
  }

  /** Channeled spells: their clipping and the delay after them are the analyzer's first two checks. */
  public static isChannel(id: number) {
    return Spell.get(id)?.damageType === DamageType.CHANNEL;
  }

  public static data: {[spellId: number]: ISpellData} = {
    // --- Shadow damage ---
    // 3 s channel, 3 ticks 1 s apart (WoWSims: DurationMs 3000, PeriodMs 1000)
    [SpellId.MIND_FLAY]: fromSim('MindFlay', { damageType: DamageType.CHANNEL }),
    [SpellId.MIND_BLAST]: fromSim('MindBlast', { damageType: DamageType.DIRECT, maxDamageInstances: 1 }),
    [SpellId.SHADOW_WORD_DEATH]: fromSim('ShadowWordDeath', { damageType: DamageType.DIRECT, maxDamageInstances: 1 }),
    // 18 s, a tick every 3 s; Improved Shadow Word: Pain adds 3 s per point (the analysis reads the length from the log)
    [SpellId.SHADOW_WORD_PAIN]: fromSim('ShadowWordPain', { damageType: DamageType.DOT }),
    // 24 s, a tick every 3 s, 24 s cooldown
    [SpellId.DEVOURING_PLAGUE]: fromSim('DevouringPlague', { damageType: DamageType.DOT }),
    // Night Elf: 6 s channel, 6 ticks
    [SpellId.STARSHARDS]: fromSim('Starshards', { damageType: DamageType.CHANNEL }),
    [SpellId.MANA_BURN]: fromSim('ManaBurn', { damageType: DamageType.NONE }),

    // --- Holy damage ---
    [SpellId.SMITE]: fromSim('Smite', { damageType: DamageType.DIRECT, maxDamageInstances: 1 }),
    [SpellId.HOLY_FIRE]: fromSim('HolyFire', {
      // a direct hit, then a DoT; only the hit is tracked
      damageType: DamageType.DIRECT, maxDamageInstances: 1, maxDuration: 0, maxTicks: 0
    }),

    // --- Cooldowns and buffs ---
    [SpellId.INNER_FOCUS]: fromSim('InnerFocus', { damageType: DamageType.NONE, maxDuration: 0 }),
    [SpellId.POWER_INFUSION]: fromSim('PowerInfusion', { damageType: DamageType.NONE }),
    [SpellId.SHADOWFORM]: fromSim('Shadowform', { damageType: DamageType.NONE, maxDuration: 0 }),
    [SpellId.VAMPIRIC_EMBRACE]: fromSim('VampiricEmbrace', { damageType: DamageType.NONE }),
    [SpellId.DARK_SACRIFICE]: fromSim('DarkSacrifice', { damageType: DamageType.NONE }),
    [SpellId.ELUNES_GRACE]: fromSim('ElunesGrace', { damageType: DamageType.NONE }),
    [SpellId.FEEDBACK]: fromSim('Feedback', { damageType: DamageType.NONE }),
    [SpellId.INNER_FIRE]: fromSim('InnerFire', { damageType: DamageType.NONE }),
    [SpellId.SHADOWGUARD]: fromSim('Shadowguard', { damageType: DamageType.NONE }),
    [SpellId.TOUCH_OF_WEAKNESS]: fromSim('TouchOfWeakness', { damageType: DamageType.NONE }),
    [SpellId.HEX_OF_WEAKNESS]: fromSim('HexOfWeakness', { damageType: DamageType.NONE }),
    [SpellId.POWER_WORD_FORTITUDE]: fromSim('PowerWordFortitude', { damageType: DamageType.NONE }),

    // --- Utility and defensives ---
    [SpellId.SILENCE]: fromSim('Silence', { damageType: DamageType.NONE }),
    [SpellId.FADE]: fromSim('Fade', { damageType: DamageType.NONE }),
    [SpellId.POWER_WORD_SHIELD]: fromSim('PowerWordShield', { damageType: DamageType.NONE }),
    [SpellId.PSYCHIC_SCREAM]: fromSim('PsychicScream', { damageType: DamageType.NONE }),
    [SpellId.DESPERATE_PRAYER]: fromSim('DesperatePrayer', { damageType: DamageType.NONE }),
    [SpellId.DISPEL_MAGIC]: fromSim('DispelMagic', { damageType: DamageType.NONE }),

    // --- Healing ---
    [SpellId.FLASH_HEAL]: fromSim('FlashHeal', { damageType: DamageType.NONE }),
    [SpellId.RENEW]: fromSim('Renew', { damageType: DamageType.NONE }),

    // --- Racials (not in the sim's priest spell data) ---
    [SpellId.BERSERKING]: data({
      name: 'Berserking',
      rankIds: { [20554]: 1, [26296]: 2 },
      damageType: DamageType.NONE,
      cooldown: 180,
      gcd: false
    }),
  }

  public static dataBySpellId: {[spellId: number]: ISpellData} =
    Object.keys(Spell.data).reduce((lookup, next) => {
      const spellId = parseInt(next),
        data: ISpellData = Spell.data[spellId];

      data.mainId = spellId;
      lookup[spellId] = data;

      for (let rankId of Object.keys(data.rankIds)) {
        lookup[parseInt(rankId)] = data;
      }

      return lookup;
    }, {} as {[spellId: number]: ISpellData});
}

export interface ISpellData {
  mainId: number;
  name: string;
  /** Key of the WoWSims Forever ladder this came from, if any. */
  simLadder?: PriestLadderKey;
  damageType: DamageType;
  rankIds: {[id: number]: number };
  maxRank: number|undefined;
  damageIds: number[];
  maxDamageInstances: number;
  /** Seconds the DoT or channel lasts at max rank (0 = no duration) */
  maxDuration: number;
  /** Seconds between ticks */
  baseTickTime: number;
  maxTicks: number;
  /** Seconds, the longer of the spell and category cooldown. */
  cooldown: number;
  gcd: boolean;
  /** Mana cost of the max rank. */
  mana: number;
  multiTarget: boolean;
  maxInstancesPerDamageId?: {[id: number]: number};
  /** Not in the Priest table: shown in the cast list only (see Spell.registerUnresolved) */
  unresolved?: boolean;
}
