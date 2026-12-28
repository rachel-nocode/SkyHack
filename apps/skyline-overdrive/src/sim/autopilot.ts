import { clamp, sideOf } from './math'
import { NEUTRAL_INPUT, type Race, type RaceInput } from './race'
import { isWindingUp } from './rider'
import type { Rival } from './rival-brain'
import { Rng } from './rng'
import { LANES } from './track'

/**
 * Plays the game. Used behind the start screen, and by the tests to check that
 * beginners and experts both get a sensible race.
 */
export class Autopilot {
  private readonly skill: number
  private readonly rng: Rng
  private lane: number = LANES[1]
  private thinkIn = 0
  private swingIn = 0

  /** Skill runs from 0 (first go ever) to 1 (has played all day). */
  constructor(skill: number, seed: number) {
    this.skill = clamp(skill, 0, 1)
    this.rng = new Rng(seed)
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
    const chasing = rival === null || rival.s - player.s > 9
    const reserve = 0.9 - this.skill * 0.7
    return {
      steer: clamp((this.lane - player.x) * 0.9, -1, 1),
      nitro: clear && chasing && race.nitro > (race.boosting ? 0.05 : reserve),
      brake: false,
      strike,
      kick,
    }
  }

  private quarry(race: Race): Rival | null {
    const { player, rivals } = race
    const sight = 40 + this.skill * 110
    const inPlay = rivals.filter((rival) => rival.state !== 'down' && rival.s > player.s - 5 && rival.s < player.s + sight)
    inPlay.sort((a, b) => Math.abs(a.s - player.s) - Math.abs(b.s - player.s))
    return inPlay[0] ?? null
  }

  private pickLine(race: Race, rival: Rival | null): number {
    const { player, traffic, mines } = race
    const alongside = rival !== null && Math.abs(rival.s - player.s) < 7
    const wanted = alongside ? rival.x - sideOf(rival.x - player.x) * 1.7 : rival ? rival.x : player.x
    const look = 24 + this.skill * 62
    const danger = (x: number) => {
      const room = traffic.clearAhead(player.s, x, 0.9)
      const mine = mines.some((item) => item.s > player.s && item.s - player.s < look && Math.abs(item.x - x) < 1.6)
      return (room < look ? 60 - room * 0.5 : 0) + (mine ? 30 : 0)
    }
    const options = [wanted, player.x, ...LANES]
    const cost = (x: number) => danger(x) + Math.abs(x - wanted) * 1.5 + Math.abs(x - player.x)
    const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a))
    return best + this.rng.range(-1, 1) * (1 - this.skill) * 2.6
  }

  private pickAttack(race: Race, rival: Rival | null): { strike: boolean; kick: boolean } {
    const { player } = race
    const none = { strike: false, kick: false }
    if (!rival || this.swingIn > 0) return none
    const dx = rival.x - player.x
    // Beginners swing at thin air a lot.
    const judgement = 2.5 + (1 - this.skill) * 2.5
    if (Math.abs(dx) > judgement || Math.abs(rival.s - player.s) > judgement) return none
    const opening = isWindingUp(rival) && this.rng.chance(this.skill * this.skill * 0.16)
    this.swingIn = opening ? 0.25 : this.rng.range(0.3 + (1 - this.skill) * 0.4, 2.4 - this.skill * 1.95)
    const nearEdge = sideOf(dx) === sideOf(rival.x) && Math.abs(rival.x) > 4
    const kick = (nearEdge || rival.profile.guards) && this.rng.chance(0.15 + this.skill * 0.5)
    return { strike: !kick, kick }
  }
}
