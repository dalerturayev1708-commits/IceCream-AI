import { useId } from 'react'
import { motion } from 'framer-motion'

export function Segmented({ options, value, onChange, label, className = '' }) {
  const id = useId()
  return (
    <div className={`segmented ${className}`} role="group" aria-label={label}>
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o
        const text = typeof o === 'object' ? o.label : o
        const active = v === value
        return (
          <button key={String(v)} type="button" aria-pressed={active} onClick={() => onChange(v)}>
            {active && <motion.span layoutId={`seg-${id}`} className="seg-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            {text}
          </button>
        )
      })}
    </div>
  )
}
