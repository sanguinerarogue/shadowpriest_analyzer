/**
 * Auras tracked on the Priest and on enemies. Priest ids come from the WoWSims Forever spell data
 * (priest-spell-data.generated.ts). Ranked auras list every rank in buff-data.ts.
 */
export enum AuraId {
  // --- Buffs on the Priest ---
  SHADOWFORM = 15473,
  INNER_FOCUS = 14751,
  POWER_INFUSION = 10060,
  DARK_INSPIRATION = 1326168, // Dark Inspiration talent: only from a fully channeled Mind Flay or Mind Blast
  SPIRIT_TAP = 15271,
  INNER_FIRE = 10952,
  ELUNES_GRACE = 2651,

  // Racials
  BERSERKING = 26297,

  // --- Debuffs the Priest puts on enemies ---
  MIND_FLAY = 18807,          // the channel itself: its removal is when the flay ended
  STARSHARDS = 19305,
  SHADOW_WORD_PAIN = 10894,
  DEVOURING_PLAGUE = 19280,
  SHADOW_WEAVING = 15258,     // shared by every Shadow Priest on the target
  VAMPIRIC_EMBRACE = 15286,
}
