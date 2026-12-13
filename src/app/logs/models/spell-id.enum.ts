export const PSEUDO_SPELL_BASE = 10000000;

/**
 * Spells tracked as casts, keyed by their highest rank. Every rank, cost and timer comes from the
 * WoWSims Forever spell data (priest-spell-data.generated.ts); see spell-data.ts for the table.
 */
export enum SpellId {
  NONE = 0,

  // Shadow damage
  MIND_FLAY = 18807,
  MIND_BLAST = 10947,
  SHADOW_WORD_DEATH = 1309636, // Forever addition
  SHADOW_WORD_PAIN = 10894,
  DEVOURING_PLAGUE = 19280,
  STARSHARDS = 19305, // Night Elf
  MANA_BURN = 10876,

  // Holy damage
  SMITE = 10934,
  HOLY_FIRE = 15261,

  // Cooldowns and buffs
  INNER_FOCUS = 14751,
  POWER_INFUSION = 10060,
  SHADOWFORM = 15473,
  VAMPIRIC_EMBRACE = 15286,
  DARK_SACRIFICE = 1277328,
  ELUNES_GRACE = 2651,
  FEEDBACK = 19275,
  INNER_FIRE = 10952,
  SHADOWGUARD = 19312,
  TOUCH_OF_WEAKNESS = 19266,
  HEX_OF_WEAKNESS = 19285,
  POWER_WORD_FORTITUDE = 10938,

  // Utility and defensives
  SILENCE = 15487,
  FADE = 10942,
  POWER_WORD_SHIELD = 10901,
  PSYCHIC_SCREAM = 10890,
  DESPERATE_PRAYER = 19243,
  DISPEL_MAGIC = 988,

  // Healing
  FLASH_HEAL = 10917,
  RENEW = 25315,

  // Racials (not in the sim's priest spell data)
  BERSERKING = 26297, // Troll; 20554 and 26296 are the other versions
}

// Map WCL ability IDS (ability.guid) to a local spell ID. Negative ids are WCL pseudo abilities.
export function mapSpellId(guid: number) {
  if (guid > 0) {
    return guid;
  }

  return PSEUDO_SPELL_BASE + Math.abs(guid);
}
