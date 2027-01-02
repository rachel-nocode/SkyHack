import type { ReactNode } from 'react'

interface Props {
  className?: string
  /** What happened. On a phone this part stays at the top of the screen, and the rider is in the gap below it. */
  head: ReactNode
  children?: ReactNode
  /** The ways on, to tear off. They may turn up later than the rest. */
  ends?: ReactNode
}

/** A slip of paper that all the menus come on. It is fed in over the edge of the screen. */
export function Slip({ className = '', head, children, ends }: Props) {
  return (
    <section className={`slip paper ${className}`}>
      <div className="sheet head">{head}</div>
      {(children || ends) && (
        <div className="rest">
          {children && <div className="sheet">{children}</div>}
          {ends}
        </div>
      )}
    </section>
  )
}
