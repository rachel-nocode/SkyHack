import { useEffect, useRef, useState, type RefObject } from 'react'
import { BoothLink } from '../play/booth'
import { listenToCrowd } from '../play/crowd-ear'

/** 'refused' also means that this computer has no microphone. */
export type Ear = 'off' | 'asking' | 'on' | 'refused'

interface Crowd {
  ear: Ear
  /** Switches the microphone on or off. */
  toggle: () => void
  /** Put this on whatever should jump with the noise. It gets the loudness as `--loud`, from 0 to 1. */
  jumper: RefObject<HTMLElement | null>
}

/** The microphone at the crowd's screen. What it hears reaches the game as one number, and is forgotten. */
export function useCrowd(): Crowd {
  const [ear, setEar] = useState<Ear>('off')
  const jumper = useRef<HTMLElement>(null)
  const switchOff = useRef<(() => void) | null>(null)
  useEffect(() => () => switchOff.current?.(), [])

  const switchOn = async () => {
    setEar('asking')
    const link = new BoothLink()
    try {
      const stop = await listenToCrowd((loudness) => {
        link.send({ type: 'cheer', loudness })
        jumper.current?.style.setProperty('--loud', loudness.toFixed(2))
      })
      switchOff.current = () => {
        stop()
        link.close()
        jumper.current?.style.removeProperty('--loud')
      }
      setEar('on')
    } catch {
      link.close()
      setEar('refused')
    }
  }
  const toggle = () => {
    if (ear === 'asking') return
    if (ear !== 'on') {
      void switchOn()
      return
    }
    switchOff.current?.()
    switchOff.current = null
    setEar('off')
  }
  return { ear, toggle, jumper }
}
