import { BIKE, isHeavy } from './bodies'
import { clamp, sideOf } from './math'
import type { Race } from './race'
import type { Attack, Rider } from './rider'
import type { Rival } from './rival'

export interface Mine {
  id: number
  s: number
  x: number
  age: number
}

/** Rolled off the back of a truck. Swing at it in time, and it goes back where it came from. */
export interface Barrel {
  id: number
  owner: number
  s: number
  x: number
  v: number
  vx: number
  age: number
  batted: boolean
}

const MINE_DAMAGE = 22
const BARREL_DAMAGE = 26
/** What a mine or a barrel takes off a car or a truck. A bike does not survive one. */
const BLAST_DAMAGE = 85
const BARREL_RADIUS = 0.6
/** Barrels roll slower than anyone rides, so they come towards the player. */
const BARREL_LAG = 19
const BATTED_SPEED = 46
/** Two barrels side by side are this far apart: too close for a bike to slip through, and near enough for one swing to reach both. */
const PAIR_GAP = 2
/** How far a swing reaches to send a barrel back. */
const BAT = { ahead: 7.5, behind: 1, across: 2.5 }

/** Everything on the road that goes off when somebody touches it. */
export class Hazards {
  readonly mines: Mine[] = []
  readonly barrels: Barrel[] = []
  private nextId = 1

  dropMine(rival: Rival): void {
    this.mines.push({ id: this.takeId(), s: rival.s - 1.6, x: rival.x, age: 0 })
  }

  /** Rolls one barrel off the back of a truck, or two side by side. */
  rollBarrels(rival: Rival, playerX: number, count: 1 | 2): void {
    // Aimed a little at the player, so standing still is never the answer.
    const vx = clamp((playerX - rival.x) * 0.7, -2.4, 2.4)
    for (let i = 0; i < count; i += 1) {
      const x = clamp(rival.x + (i - (count - 1) / 2) * PAIR_GAP, -BIKE.edge, BIKE.edge)
      this.barrels.push({
        id: this.takeId(), owner: rival.id, s: rival.s - rival.body.halfLength - 0.8, x, v: rival.v - BARREL_LAG, vx, age: 0, batted: false,
      })
    }
  }

  step(race: Race, dt: number): void {
    this.stepMines(race, dt)
    this.stepBarrels(race, dt)
  }

  /** Sends back every barrel a swing can reach. True when there was one. */
  bat(race: Race, attack: Attack): boolean {
    const { player } = race
    const near = this.barrels.filter(({ s, x, batted }) =>
      !batted && s - player.s < BAT.ahead && s - player.s > -BAT.behind && Math.abs(x - player.x) < BAT.across)
    for (const barrel of near) {
      barrel.batted = true
      barrel.age = 0
      barrel.v = player.v + BATTED_SPEED
      race.emit({ type: 'batted', barrel: barrel.id, side: attack.side })
    }
    return near.length > 0
  }

  private takeId(): number {
    this.nextId += 1
    return this.nextId - 1
  }

  private stepMines(race: Race, dt: number): void {
    const { player } = race
    for (let i = this.mines.length - 1; i >= 0; i -= 1) {
      const mine = this.mines[i]
      mine.age += dt
      const touches = ({ state, body, ...rider }: Rider) =>
        state !== 'down' && rider.h < 1 &&
        Math.abs(rider.s - mine.s) < 1.5 + body.halfLength - BIKE.halfLength &&
        Math.abs(rider.x - mine.x) < 1.25 + body.halfWidth - BIKE.halfWidth
      // Bikes ride round mines unless they are knocked into one. Anything bigger just drives over them.
      const victim = mine.age > 0.5
        ? race.rivals.find((rival) => (rival.state === 'stagger' || isHeavy(rival.body)) && touches(rival))
        : undefined
      const hitPlayer = player.safe <= 0 && touches(player)
      if (hitPlayer || victim) {
        this.mines.splice(i, 1)
        race.emit({ type: 'blast', s: mine.s, x: mine.x, hitPlayer })
        if (victim) this.blow(race, victim, 'mine', mine.x)
        if (hitPlayer) race.blowPlayer(MINE_DAMAGE, 'mine', mine.x)
      } else if (mine.s < player.s - 30) {
        this.mines.splice(i, 1)
      }
    }
  }

  private stepBarrels(race: Race, dt: number): void {
    const { player, rivals, track } = race
    for (let i = this.barrels.length - 1; i >= 0; i -= 1) {
      const barrel = this.barrels[i]
      this.roll(barrel, race, dt)
      const touches = ({ state, body, ...rider }: Rider) =>
        state !== 'down' && rider.h < 1.4 &&
        Math.abs(rider.s - barrel.s) < body.halfLength + BARREL_RADIUS &&
        Math.abs(rider.x - barrel.x) < body.halfWidth + BARREL_RADIUS
      // A barrel is only a danger to the gang once it has been sent back, or has rolled past the player.
      const loose = barrel.batted || barrel.s < player.s - 2
      const victim = loose ? rivals.find(touches) : undefined
      const hitPlayer = !barrel.batted && player.safe <= 0 && touches(player)
      const hitTraffic = race.traffic.clearAhead(barrel.s, barrel.x, BARREL_RADIUS) <= 0
      if (victim || hitPlayer || hitTraffic) {
        this.barrels.splice(i, 1)
        race.emit({ type: 'blast', s: barrel.s, x: barrel.x, hitPlayer })
        if (victim) this.blow(race, victim, 'barrel', barrel.x)
        if (hitPlayer) race.blowPlayer(BARREL_DAMAGE, 'barrel', barrel.x)
      } else if (barrel.s < player.s - 40 || barrel.s > player.s + 220 || track.overGap(barrel.s)) {
        this.barrels.splice(i, 1)
      }
    }
  }

  private roll(barrel: Barrel, race: Race, dt: number): void {
    barrel.age += dt
    barrel.s += barrel.v * dt
    if (barrel.batted) {
      // Flies straight back at the truck it came from, if that is still there.
      const owner = race.rivals[barrel.owner - 1]
      const target = owner.state !== 'down' && owner.s > barrel.s ? owner.x : barrel.x
      barrel.vx = clamp((target - barrel.x) * 6, -14, 14)
    }
    barrel.x += barrel.vx * dt
    if (Math.abs(barrel.x) <= BIKE.edge) return
    barrel.x = sideOf(barrel.x) * BIKE.edge
    barrel.vx *= -0.5
  }

  private blow(race: Race, rival: Rival, cause: 'mine' | 'barrel', x: number): void {
    race.hurtRival(rival, isHeavy(rival.body) ? BLAST_DAMAGE : Infinity, cause, sideOf(rival.x - x))
  }
}
