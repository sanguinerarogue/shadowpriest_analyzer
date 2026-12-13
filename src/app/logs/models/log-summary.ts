import { IEncountersResponse } from 'src/app/logs/interfaces';
import { EncounterSummary } from 'src/app/logs/models/encounter-summary';
import { Actor } from 'src/app/logs/models/actor';

/**
 * Model WCL data for a given log
 */
export class LogSummary {
  title: string;
  owner: string;
  url: string;
  anon = false;
  encounters: EncounterSummary[];
  actors: Actor[];
  priests: Actor[] = [];
  names: {[id: number]: string} = {};

  constructor(public id: string, data: IEncountersResponse) {
    this.title = data.title;
    this.owner = data.owner;
    this.url = `https://forever.warcraftlogs.com/reports/${id}`;

    if (id.startsWith('a:')) {
      this.anon = true;
    }

    this.encounters = data.fights
      .filter((fight) => {
        // only boss fights with a duration
        return (fight.boss > 0 || fight.originalBoss > 0 || fight.name.endsWith('Dummy')) && fight.end_time > (fight.start_time + 5000);
      })
      .map((fight) => new EncounterSummary(fight));

    const allEnemies = data.enemies
      .concat(data.enemyPets)
      .map((enemyData) => {
        const actor = new Actor(enemyData, false);
        this.names[actor.id] = actor.name;
        return actor;
      });

    const allFriendlies = data.friendlies
      .concat(data.friendlyPets)
      .map((friendlyData) => {
        const actor = new Actor(friendlyData, true, this.anon);
        this.names[actor.id] = actor.name;

        if (LogSummary.isPriest(friendlyData) && this.hasEncounters(actor)) {
          this.priests.push(actor);
        }
        return actor;
      });

    this.actors = allEnemies.concat(allFriendlies);
  }

  /**
   * WCL icons are "Priest" or "Priest-<Spec>" (e.g. "Priest-Shadow") for players. Every Priest is listed; whether one
   * played Shadow is read from the fight itself (a Mind Flay cast means the talent, see PlayerAnalysis.isShadow).
   */
  static isPriest(data: { type: string; icon: string; petOwner?: number }) {
    return data.petOwner === undefined && (data.type === 'Priest' || data.icon === 'Priest' || data.icon?.startsWith('Priest-'));
  }

  getEncounter(id: number) {
    return this.encounters.find((e) => e.id === id);
  }

  getActor(id: number, friendly = true) {
    return this.actors.find((a) => a.id === id && a.friendly === friendly);
  }

  getActorByName(name: string, friendly = true) {
    return this.actors.find((a) => a.name === name&& a.friendly == friendly);
  }

  getActorByRouteId(routeId: string) {
    if (routeId.startsWith('player')) {
      return this.getActor(parseInt(routeId.substr(6)));
    }

    return this.getActorByName(routeId);
  }

  getActorEncounters(id: number, friendly = true) {
    const actor = this.getActor(id, friendly);
    if (!actor) {
      return [];
    }

    return this.encounters.filter((e) => actor.encounterIds.includes(e.id))
  }

  getActorName(id: number, instance?: number) {
    let name = this.names[id];

    if (name && instance) {
      name = `${name} #${instance}`;
    }

    return name;
  }

  private hasEncounters(actor: Actor) {
    return actor.encounterIds.some((encounterId) => this.encounters.find((e) => e.id === encounterId));
  }
}
