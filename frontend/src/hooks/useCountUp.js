import { useEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'framer-motion'

/** Animate a number from its previous value to `value`. */
export function useCountUp(value, { duration = 1.6, delay = 0, start = true } = {}) {
  const reduce = useReducedMotion()
  const [display, setDisplay] = useState(reduce || !start ? value ?? 0 : 0)
  const from = useRef(0)
  useEffect(() => {
    if (value == null || !start) return undefined
    if (reduce) { setDisplay(value); from.current = value; return undefined }
    const controls = animate(from.current, value, {
      duration, delay, ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(v),
      onComplete: () => { from.current = value },
    })
    return () => controls.stop()
  }, [value, duration, delay, start, reduce])
  return display
}
