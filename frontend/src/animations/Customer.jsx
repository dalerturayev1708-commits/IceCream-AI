import { memo, useRef, useState } from 'react'
import { motion } from 'framer-motion'

const shade = (hex, f = 0.82) => {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f))
  return `rgb(${c.join(',')})`
}

function Hair({ style, color, hat, scarfColor }) {
  if (hat) {
    return (
      <g>
        <path d="M-14,-3 Q-14,-17 0,-17 Q14,-17 14,-3 Z" fill={scarfColor} />
        <rect x="-15" y="-5" width="30" height="5" rx="2.5" fill={shade(scarfColor, 0.8)} />
      </g>
    )
  }
  switch (style) {
    case 0: return <path d="M-13,2 Q-15,-15 0,-15 Q12,-15 13,-6 L5,-8 Q-2,-4 -6,4 Z" fill={color} />
    case 1: return (
      <g fill={color}>
        <path d="M-13,6 Q-16,-15 0,-15 Q13,-15 13,-4 L4,-9 Q-4,-3 -7,10 Q-12,16 -13,6 Z" />
        <circle cx="-10" cy="-10" r="6" />
      </g>
    )
    case 2: return <path d="M-13,20 Q-18,-16 0,-15 Q14,-15 13,-3 L3,-8 Q-6,-2 -6,20 Z" fill={color} />
    default: return <path d="M-12,-2 Q-13,-14 0,-14 Q11,-14 12,-7 Q2,-10 -12,-2 Z" fill={color} />
  }
}

export function Cone({ scoop = '#ff3ea5', scale = 1 }) {
  return (
    <g transform={`scale(${scale})`}>
      <path d="M-6,0 L6,0 L0,15 Z" fill="#d9a35e" />
      <path d="M-4,3 L4,3 M-2.5,7 L2.5,7" stroke="#b07a3c" strokeWidth="1" />
      <circle cx="0" cy="-3" r="7" fill={scoop} />
      <circle cx="2.5" cy="-5.5" r="2" fill="#fff" opacity=".55" />
    </g>
  )
}

/** A side-view figure facing right. Feet at y = 0. */
export const Figure = memo(function Figure({ look, holding, cold, scoop }) {
  return (
    <g>
      <ellipse cx="2" cy="1" rx="22" ry="4.5" fill="#13271e" opacity=".16" />
      <g className="leg leg-b">
        <rect x="-6" y="-64" width="12" height="60" rx="6" fill={shade(look.pants, 0.78)} />
        <path d="M-6,-6 h14 a5,5 0 0 1 0,6 h-14 z" fill={look.shoes} />
      </g>
      <g className="arm arm-b">
        <rect x="-5" y="-110" width="10" height="46" rx="5" fill={shade(look.coat, 0.8)} />
      </g>
      <g className="leg leg-a">
        <rect x="-6" y="-64" width="12" height="60" rx="6" fill={look.pants} />
        <path d="M-6,-6 h15 a5,5 0 0 1 0,6 h-15 z" fill={look.shoes} />
      </g>
      <path d="M-17,-58 L-15,-106 Q-14,-118 -3,-118 L5,-118 Q16,-118 17,-106 L19,-58 Q19,-52 13,-52 L-11,-52 Q-17,-52 -17,-58 Z" fill={look.coat} />
      <path d="M8,-116 L16,-104 L17,-60" stroke={shade(look.coat, 0.88)} strokeWidth="2" fill="none" opacity=".6" />
      {look.bag && <rect x="-20" y="-84" width="12" height="18" rx="3" fill={shade(look.coat, 0.6)} />}
      {cold && <rect x="-11" y="-123" width="25" height="9" rx="4.5" fill={look.scarf} />}
      <g transform="translate(2,-134)">
        <rect x="-4" y="8" width="9" height="8" fill={shade(look.skin, 0.9)} />
        <circle r="13" fill={look.skin} />
        <circle cx="12" cy="1" r="3" fill={look.skin} />
        <Hair style={look.hairStyle} color={look.hair} hat={look.hat} scarfColor={look.scarf} />
        {look.shades && <rect x="3" y="-4" width="10" height="4.5" rx="2" fill="#16201b" />}
      </g>
      {holding ? (
        <g transform="rotate(-62 0 -108)">
          <rect x="-5" y="-110" width="10" height="46" rx="5" fill={look.coat} />
          <circle cx="0" cy="-63" r="5.5" fill={look.skin} />
          <g transform="translate(0,-74) rotate(62)"><Cone scoop={scoop} /></g>
        </g>
      ) : (
        <g className="arm arm-a">
          <rect x="-5" y="-110" width="10" height="46" rx="5" fill={look.coat} />
          <circle cx="0" cy="-63" r="5.5" fill={look.skin} />
        </g>
      )}
    </g>
  )
})

/** Moves a figure along the sidewalk; walking animation runs only while it moves. */
export function Customer({ c, x, groundY, speed, reduced, cold, onArrive, onExit }) {
  const [walking, setWalking] = useState(false)
  const last = useRef(c.spawnX)
  const leaving = c.status === 'leaving'
  const distance = Math.abs(x - last.current)
  return (
    <motion.g
      initial={{ x: c.spawnX, y: 0 }}
      animate={{ x, y: leaving ? 16 : 0 }}
      transition={{ x: { duration: reduced ? 0 : Math.max(0.2, distance / speed), ease: 'linear' }, y: { duration: reduced ? 0 : 0.6 } }}
      onAnimationStart={() => !reduced && setWalking(true)}
      onAnimationComplete={() => {
        last.current = x
        setWalking(false)
        if (leaving) onExit(c.id)
        else onArrive(c.id)
      }}
    >
      <g transform={`translate(0 ${groundY}) scale(${leaving ? c.scale * 1.03 : c.scale})`}>
        <g className={`cust ${walking ? 'walking' : ''}`} style={{ '--gait': `${c.gait}s` }}>
          <Figure look={c.look} holding={leaving} cold={cold} scoop={c.scoop} />
        </g>
      </g>
    </motion.g>
  )
}
