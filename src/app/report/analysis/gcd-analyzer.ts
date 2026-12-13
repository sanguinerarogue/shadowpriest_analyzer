import { GCD_SECONDS } from 'src/app/logs/models/spell-data';
import { PlayerAnalysis } from 'src/app/report/models/player-analysis';

/**
 * Total GCDs available in the encounter. A Priest's GCD is 1.5 seconds (haste doesn't shorten it on Forever),
 * so this is the fight length in GCDs.
 */
export class GcdAnalyzer {
  constructor(private analysis: PlayerAnalysis) {}

  public get totalGcds(): number {
    return Math.floor((this.analysis.encounter.end - this.analysis.encounter.start) / 1000 / GCD_SECONDS);
  }
}
