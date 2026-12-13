/**
 * CSS background-image value for a WCL ability icon (the event's ability.abilityIcon, e.g.
 * "spell_shadow_siphonmana.jpg"). Icons are served by Warcraft Logs' asset host.
 */
export function abilityIconUrl(icon?: string) {
  return icon ? `url("https://assets.rpglogs.com/img/warcraft/abilities/${icon}")` : null;
}
