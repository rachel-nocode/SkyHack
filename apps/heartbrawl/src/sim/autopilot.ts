import { isHeavy } from './bodies'
import { clamp, sideOf } from './math'
import { middleOf, WAYS } from './powers'
import { NEUTRAL_INPUT, type Race, type RaceInput } from './race'
import { extraWidth, isWindingUp } from './rider'
import type { Rival } from './rival'
import { Rng } from './rng'
import { LANES } from './track'

/**
 * Plays the game. Used behind the start screen, and by the tests to check that
 * beginners and experts both get a sensible ride.
 */
export class Autopilot {
  private readonly skill: number
  private readonly rng: Rng
  /** Which way it takes through the gate. Any power is as good as the next. */
  private readonly way: number
  private lane: number = LANES[1]
  private thinkIn = 0
  private swingIn = 0

  /** Skill runs from 0 (first go ever) to 1 (has played all day). */
  constructor(skill: number, seed: number) {
    this.skill = clamp(skill, 0, 1)
    this.rng = new Rng(seed)
    this.way = new Rng(seed ^ 0x3c6ef3).pick(WAYS.map((_, i) => i))
  }

  drive(race: Race, dt: number): RaceInput {
    if (race.phase !== 'racing') return NEUTRAL_INPUT
    const { player } = race
    const rival = this.quarry(race)
    this.thinkIn -= dt
    this.swingIn -= dt
    if (this.thinkIn <= 0) {
      this.thinkIn = this.rng.range(0.08, 0.95 - this.skill * 0.8)
      this.lane = this.pickLine(race, rival)
    }
    const { strike, kick } = this.pickAttack(race, rival)
    const clear = race.traffic.clearAhead(player.s, player.x, 0.6) > 90
    // With a ram on the front, nitro is there to hit them with.
    const chasing = rival === null || rival.s - player.s > (race.powers.has('ram') && rival.tanks.length === 0 ? 0 : 9)
    const reserve = 0.9 - this.skill * 0.7
    const escape = this.escapeFrom(race) ?? this.moveAlong(race, rival)
    return {
      steer: clamp((this.lane - player.x) * 0.9, -1, 1),
      nitro: escape ? escape === 'boost' : clear && chasing && race.nitro > (race.boosting ? 0.05 : reserve),
      brake: escape === 'brake',
      strike,
      kick,
      overdrive: this.wantsOverdrive(race),
      cheer: 0,
    }
  }

  /** Beginners press the button whenever they notice it. The better the rider, the more it is saved for a fight. */
  private wantsOverdrive({ overdrive, player, rivals }: Race): boolean {
    if (!overdrive.ready) return false
    const near = rivals.filter(({ state, s }) => state !== 'down' && s > player.s - 4 && s < player.s + 30).length
    const patience = near > 1 ? 0 : near === 1 ? this.skill * 0.3 : Math.sqrt(this.skill)
    return this.rng.chance((0.006 + this.skill * 0.04) * (1 - patience))
  }

  private quarry(race: Race): Rival | null {
    const { player, rivals } = race
    const sight = 40 + this.skill * 110
    const inPlay = rivals.filter((rival) => rival.state !== 'down' && rival.s > player.s - 5 && rival.s < player.s + sight)
    inPlay.sort((a, b) => Math.abs(a.s - player.s) - Math.abs(b.s - player.s))
    return inPlay[0] ?? null
  }

  private pickLine(race: Race, rival: Rival | null): number {
    const { player, traffic, overdrive: { on }, hazards: { mines, barrels } } = race
    const gate = rival ? null : this.wayThrough(race)
    const alongside = rival !== null && Math.abs(rival.s - player.s) < rival.body.halfLength + 6.05
    const look = 24 + this.skill * 62
    // In overdrive, traffic is there to be hit.
    const target = on ? traffic.vehicles.find(({ s }) => s > player.s && s < player.s + look) ?? rival : rival
    const rubs = rival !== null && !isHeavy(rival.body) && (race.powers.has('spikes') || race.powers.smashes(race))
    const beside = alongside && !rubs
    const wanted = beside ? rival.x - sideOf(rival.x - player.x) * (1.7 + extraWidth(rival, player)) : target ? target.x : gate ?? player.x
    const danger = (x: number) => {
      const room = on ? Infinity : traffic.clearAhead(player.s, x, 0.9)
      const mine = [...mines, ...barrels].some((item) => item.s > player.s && item.s - player.s < look && Math.abs(item.x - x) < 1.6)
      return (room < look ? 60 - room * 0.5 : 0) + (mine ? 30 : 0)
    }
    const options = [wanted, player.x, ...LANES]
    const cost = (x: number) => danger(x) + Math.abs(x - wanted) * 1.5 + Math.abs(x - player.x)
    const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a))
    return best + this.rng.range(-1, 1) * (1 - this.skill) * 2.6
  }

  /** Where to go for the power it wants, once the signs in the gate are on. */
  private wayThrough({ goal }: Race): number | null {
    return goal.kind === 'delivery' && goal.offering ? middleOf(this.way) : null
  }

  private pickAttack(race: Race, rival: Rival | null): { strike: boolean; kick: boolean } {
    const { player } = race
    const none = { strike: false, kick: false }
    if (this.swingIn > 0) return none
    if (this.canBat(race)) {
      this.swingIn = 0.3
      return { strike: true, kick: false }
    }
    if (!rival) return none
    const dx = rival.x - player.x
    // Beginners swing at thin air a lot.
    const judgement = 2.5 + (1 - this.skill) * 2.5
    const beside = Math.abs(dx) - extraWidth(rival, player)
    if (beside > judgement || Math.abs(rival.s - player.s) > judgement + rival.body.halfLength - player.body.halfLength) return none
    const opening = isWindingUp(rival) && this.rng.chance(this.skill * this.skill * 0.16)
    this.swingIn = opening ? 0.25 : this.rng.range(0.3 + (1 - this.skill) * 0.4, 2.4 - this.skill * 1.95)
    const nearEdge = sideOf(dx) === sideOf(rival.x) && Math.abs(rival.x) > 4
    const boots = race.powers.has('boots')
    const kick = boots ? this.rng.chance(0.5 + this.skill * 0.4) : (nearEdge || rival.profile.guards) && !isHeavy(rival.body) && this.rng.chance(0.15 + this.skill * 0.5)
    return { strike: !kick, kick }
  }

  /** Sends a barrel back when there is one to hit. How often that works out is down to skill. */
  private canBat({ player, hazards }: Race): boolean {
    const near = hazards.barrels.some(({ s, x, batted }) => !batted && s > player.s && s - player.s < 6 && Math.abs(x - player.x) < 2.2)
    return near && this.rng.chance(0.04 + this.skill * 0.3)
  }

  /** Out of the way of a car that is about to swing. Beginners notice late, or not at all. */
  private escapeFrom(race: Race): 'boost' | 'brake' | null {
    const { player, rivals } = race
    const notice = 0.95 - this.skill * 0.65
    const threat = rivals.find(({ state, attack, body, s }) =>
      state !== 'down' && isHeavy(body) && attack !== null && attack.touched.length === 0 && attack.time > notice &&
      Math.abs(s - player.s) < body.halfLength + 3.5)
    if (!threat) return null
    const ahead = player.s - threat.s
    return race.nitro > 0.2 && ahead > -threat.body.halfLength * 0.5 ? 'boost' : 'brake'
  }

  /** Works along the side of a rig to reach the next tank. */
  private moveAlong({ player }: Race, rival: Rival | null): 'boost' | 'brake' | null {
    if (!rival || rival.tanks.length === 0) return null
    const along = player.s - rival.s
    if (Math.abs(along) > rival.body.halfLength + 2) return null
    const side = sideOf(player.x - rival.x)
    const next = rival.tanks.find((tank) => tank.health > 0 && tank.side === side)
    if (!next) return 'brake'
    if (along < next.s - 1.6) return 'boost'
    return along > next.s + 1.6 ? 'brake' : null
  }
}
