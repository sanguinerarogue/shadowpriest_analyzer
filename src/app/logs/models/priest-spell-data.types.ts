// Shape of src/app/logs/models/priest-spell-data.generated.ts (written by tools/gen-priest-spell-data.mjs).

/** One rank of a Priest spell as the WoWSims Forever game-file data states it. */
export interface IGeneratedRank {
  id: number;
  name: string;
  /** "Rank 4", "Racial", "Passive" or empty. */
  rank: string;
  /** Mana cost (0 when none or when the cost is a share of base mana). */
  mana: number;
  /** Mana cost as a percentage of base mana (Shadowform), else 0. */
  manaPct: number;
  /** Tick period of a DoT or channel (0 when it has none). */
  tickMs: number;
  castTimeMs: number;
  /** Aura, DoT or channel duration; -1 is permanent. */
  durationMs: number;
  cooldownMs: number;
  categoryCooldownMs: number;
  /** 0 when the spell is off the global cooldown. */
  gcdMs: number;
  /** Highest stack count (0 = one application). */
  maxStacks: number;
}

/** A ladder of ranks, lowest first. Talents are one spell whose ranks live in a curve. */
export interface IGeneratedLadder {
  talent: boolean;
  talentRanks?: number;
  ranks: IGeneratedRank[];
}
