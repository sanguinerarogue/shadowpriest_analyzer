import { AuraId } from 'src/app/logs/models/aura-id.enum';
import { IBuffData, IEventData } from 'src/app/logs/interfaces';
import { PriestLadderKey, PriestSpellData } from 'src/app/logs/models/priest-spell-data.generated';

export enum BuffTrigger {
  CAST_END,
  ON_USE,
  EXTERNAL
}

export const BUFF_DEFAULTS: Partial<IBuffDetails> = {
  rankIds: [],
  duration: 0,
  stack: 0,
  maxStack: 0,
  trigger: BuffTrigger.EXTERNAL,
  summaryIcon: false,
  detailsIcon: true,
  debuff: false
};

function buff(params: Partial<IBuffDetails> = {}) {
  return Object.assign({}, BUFF_DEFAULTS, params) as IBuffDetails;
}

/**
 * Aura data from a WoWSims Forever ladder: the lower ranks' ids, duration and max stacks of the
 * highest rank. The highest rank must be the AuraId key.
 */
function fromSim(key: PriestLadderKey, params: Partial<IBuffDetails> = {}) {
  const ranks = PriestSpellData[key].ranks;
  const max = ranks[ranks.length - 1];

  return buff(Object.assign({
    rankIds: ranks.slice(0, -1).map((r) => r.id),
    duration: max.durationMs > 0 ? max.durationMs / 1000 : 0,
    maxStack: max.maxStacks
  }, params));
}

export class Buff {
  public static get(data: IEventData): IBuffDetails {
    const baseData = Buff.lookup(data.ability.guid);

    return Object.assign({}, baseData, {
      id: data.ability.guid,
      name: data.ability.name,
      icon: data.ability.abilityIcon,
      stack: data.stack || (baseData.maxStack > 0 ? 1 : 0)
    });
  }

  /** Data for an aura by any of its rank ids. */
  public static lookup(id: number): IBuffDetails {
    return Buff.dataByAuraId[id];
  }

  public static isTracked(id: number) {
    return Buff.dataByAuraId.hasOwnProperty(id);
  }

  public static isDebuff(id: number) {
    return Buff.dataByAuraId[id]?.debuff;
  }

  public static data: IBuffLookup = {
    // --- Buffs on the Priest ---
    [AuraId.SHADOWFORM]: fromSim('Shadowform', { trigger: BuffTrigger.ON_USE, duration: 0 }),
    [AuraId.INNER_FOCUS]: fromSim('InnerFocus', { trigger: BuffTrigger.ON_USE, summaryIcon: true, duration: 0 }),
    [AuraId.POWER_INFUSION]: fromSim('PowerInfusion', { summaryIcon: true }),
    [AuraId.DARK_INSPIRATION]: fromSim('DarkInspirationTriggered', { trigger: BuffTrigger.CAST_END }),
    [AuraId.SPIRIT_TAP]: fromSim('SpiritTapTriggered'),
    [AuraId.INNER_FIRE]: fromSim('InnerFire', { trigger: BuffTrigger.ON_USE, detailsIcon: false }),
    [AuraId.ELUNES_GRACE]: fromSim('ElunesGrace', { trigger: BuffTrigger.ON_USE }),

    // Racials
    [AuraId.BERSERKING]: buff({ rankIds: [20554, 26296], duration: 10, trigger: BuffTrigger.ON_USE, summaryIcon: true }),

    // --- Debuffs the Priest puts on enemies ---
    [AuraId.MIND_FLAY]: fromSim('MindFlay', { debuff: true }),
    [AuraId.STARSHARDS]: fromSim('Starshards', { debuff: true }),
    [AuraId.SHADOW_WORD_PAIN]: fromSim('ShadowWordPain', { debuff: true, duration: 0 }), // 18 s, or 24 s talented
    [AuraId.DEVOURING_PLAGUE]: fromSim('DevouringPlague', { debuff: true }),
    [AuraId.SHADOW_WEAVING]: fromSim('ShadowWeavingTriggered', { debuff: true }),
    [AuraId.VAMPIRIC_EMBRACE]: fromSim('VampiricEmbrace', { debuff: true }),
  }

  public static dataByAuraId: IBuffLookup =
    Object.keys(Buff.data).reduce((lookup, next) => {
      const auraId = parseInt(next), data = Buff.data[auraId];
      data.mainId = auraId;
      lookup[auraId] = data;

      for (const rankId of data.rankIds) {
        lookup[rankId] = data;
      }

      return lookup;
    }, {} as IBuffLookup);
}

interface IBuffLookup {
  [id: number]: IBuffDetails
}

export interface IBuffDetails {
  /** Id of the aura as it appears in the event (any rank). */
  id: number;
  /** Highest rank id (the AuraId key). */
  mainId: AuraId;
  rankIds: number[];
  name: string;
  icon?: string;
  debuff: boolean;
  /** Seconds at max rank; 0 when it varies (combo points) or is permanent. */
  duration: number;
  trigger: BuffTrigger;
  summaryIcon: boolean;
  detailsIcon: boolean;
  stack: number;
  maxStack: number;
}

export interface IBuffEvent {
  id: number,
  data: IBuffDetails,
  event: IBuffData
}
