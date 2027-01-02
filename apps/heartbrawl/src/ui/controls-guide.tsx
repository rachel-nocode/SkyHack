import type { Device } from '../play/controls'

export type Action = 'steer' | 'strike' | 'kick' | 'nitro' | 'brake' | 'overdrive' | 'pause'

/** What each button is called on whatever the player is holding. */
const BUTTONS: Record<Exclude<Device, 'touch'>, Record<Action, readonly string[]>> = {
  keys: { steer: ['A', 'D'], strike: ['Space'], kick: ['K'], nitro: ['W'], brake: ['S'], overdrive: ['Q'], pause: ['Esc'] },
  pad: { steer: ['Stick'], strike: ['X'], kick: ['A'], nitro: ['RT'], brake: ['LT'], overdrive: ['LB'], pause: ['Start'] },
}

export function Keys({ device, action }: { device: Device; action: Action }) {
  if (device === 'touch') return null
  return (
    <span className="keys">
      {BUTTONS[device][action].map((key) => <kbd key={key}>{key}</kbd>)}
    </span>
  )
}

const LEGEND: ReadonlyArray<readonly [Action, string]> = [['steer', 'Steer'], ['strike', 'Strike'], ['kick', 'Kick'], ['nitro', 'Nitro'], ['overdrive', 'Overdrive']]

/** The whole game in one line, on the start and pause screens. */
export function ControlsGuide({ device }: { device: Device }) {
  if (device === 'touch') return <p className="guide-touch">Left thumb steers. Right thumb fights.</p>
  return (
    <ul className="guide">
      {LEGEND.map(([action, label]) => (
        <li key={action}>
          <Keys device={device} action={action} />
          {label}
        </li>
      ))}
    </ul>
  )
}
