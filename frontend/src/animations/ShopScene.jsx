import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion'
import { Cone, Customer } from './Customer'
import { DEMAND_PROFILE, RAIN_LEVEL, SKY_BOTTOM, SKY_TOP, makeCustomer, mix, ramp, seeded } from './sceneUtils'
import './ShopScene.css'

const W = 1200
const H = 640
const FRONT_X = 676
const SPACING = 64
const GROUND = 556
const EXIT_X = 1300
const FLAVORS = ['#ff3ea5', '#f7e7b6', '#b9d8a0', '#7a4a33', '#f6b94a', '#f7a1c4', '#c7b9ef']

/* ───────────────────────── queue simulation ───────────────────────── */
function useQueue({ profile, temperature, active, reduced, seed }) {
  const rand = useMemo(() => seeded(seed), [seed])
  const [list, setList] = useState(() => {
    const n = reduced ? profile.target : Math.min(profile.target, 3)
    return Array.from({ length: n }, (_, i) => {
      const slotX = FRONT_X - i * SPACING
      return makeCustomer(rand, temperature, reduced ? slotX : slotX - 260 - i * 50)
    })
  })
  const [serveTick, setServeTick] = useState(0)
  const listRef = useRef(list)
  listRef.current = list
  const serving = useRef(new Set())
  const timers = useRef([])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  useEffect(() => {
    if (!active || reduced) return undefined
    const t = setInterval(() => {
      setList((l) => (l.filter((c) => c.status === 'queue').length < profile.target
        ? [...l, makeCustomer(rand, temperature, -70 - rand() * 80)]
        : l))
    }, profile.spawnEvery)
    return () => clearInterval(t)
  }, [active, reduced, profile, rand, temperature])

  const serve = useCallback((id) => {
    setList((l) => l.map((c) => (c.id === id ? { ...c, status: 'leaving', scoop: FLAVORS[Math.floor(rand() * FLAVORS.length)] } : c)))
    setServeTick((t) => t + 1)
  }, [rand])

  const onArrive = useCallback((id) => {
    if (!active || reduced) return
    const front = listRef.current.find((c) => c.status === 'queue')
    if (front?.id === id && !serving.current.has(id)) {
      serving.current.add(id)
      timers.current.push(setTimeout(() => serve(id), profile.serveDelay))
    }
  }, [active, reduced, profile.serveDelay, serve])

  const onExit = useCallback((id) => {
    serving.current.delete(id)
    setList((l) => l.filter((c) => c.id !== id))
  }, [])

  // Kick off serving when the scene becomes active with someone already at the front.
  useEffect(() => {
    if (!active || reduced) return
    const front = listRef.current.find((c) => c.status === 'queue')
    if (front && front.spawnX === FRONT_X) onArrive(front.id)
  }, [active, reduced, onArrive])

  let slot = 0
  const placed = list.map((c) => {
    if (c.status === 'leaving') return { c, x: EXIT_X }
    const x = FRONT_X - slot * SPACING
    slot += 1
    return { c, x }
  })
  placed.sort((a, b) => (a.c.status === 'leaving') - (b.c.status === 'leaving'))
  return { placed, serveTick, onArrive, onExit }
}

/* ───────────────────────── static scenery ───────────────────────── */
const Defs = memo(function Defs({ skyTop, skyBottom, glow }) {
  return (
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={skyTop} />
        <stop offset="1" stopColor={skyBottom} />
      </linearGradient>
      <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#24473a" />
        <stop offset="1" stopColor="#1b362a" />
      </linearGradient>
      <linearGradient id="interior" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={mix('#f3dcae', '#fff3d9', glow)} />
        <stop offset="1" stopColor={mix('#d9b57e', '#f3d39b', glow)} />
      </linearGradient>
      <linearGradient id="interior2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={mix('#efd6a6', '#fff0d2', glow)} />
        <stop offset="1" stopColor={mix('#cfa66d', '#eec98b', glow)} />
      </linearGradient>
      <pattern id="stripes" width="54" height="60" patternUnits="userSpaceOnUse" x="410">
        <rect width="27" height="60" fill="#ff3ea5" />
        <rect x="27" width="27" height="60" fill="#f6eddb" />
      </pattern>
      <linearGradient id="awningShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#000" stopOpacity=".18" />
        <stop offset=".5" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity=".08" />
      </linearGradient>
      <linearGradient id="underAwning" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#0c1a13" stopOpacity=".45" />
        <stop offset="1" stopColor="#0c1a13" stopOpacity="0" />
      </linearGradient>
      <radialGradient id="lampGlow">
        <stop offset="0" stopColor="#fff4cf" stopOpacity=".95" />
        <stop offset=".4" stopColor="#ffe3a0" stopOpacity=".35" />
        <stop offset="1" stopColor="#ffe3a0" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="spill" cx=".5" cy=".5" r=".5">
        <stop offset="0" stopColor="#ffe6a8" stopOpacity=".55" />
        <stop offset="1" stopColor="#ffe6a8" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="vignette" cx=".5" cy=".46" r=".75">
        <stop offset=".55" stopColor="#13271e" stopOpacity="0" />
        <stop offset="1" stopColor="#13271e" stopOpacity=".42" />
      </radialGradient>
      <radialGradient id="sunGlow">
        <stop offset="0" stopColor="#fff6d6" stopOpacity=".9" />
        <stop offset=".35" stopColor="#ffe2a0" stopOpacity=".35" />
        <stop offset="1" stopColor="#ffe2a0" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity=".5" />
        <stop offset=".5" stopColor="#fff" stopOpacity=".12" />
        <stop offset="1" stopColor="#fff" stopOpacity=".3" />
      </linearGradient>
      <radialGradient id="frost" cx="0" cy="0" r="1">
        <stop offset="0" stopColor="#fff" stopOpacity=".85" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
      <filter id="neon" x="-20%" y="-50%" width="140%" height="200%">
        <feGaussianBlur stdDeviation="3.5" result="b" />
        <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <filter id="soft"><feGaussianBlur stdDeviation="2.4" /></filter>
      <clipPath id="hatchClip"><rect x="708" y="334" width="342" height="118" rx="4" /></clipPath>
      <clipPath id="windowClip"><rect x="426" y="338" width="253" height="146" rx="4" /></clipPath>
    </defs>
  )
})

const Skyline = memo(function Skyline() {
  const blocks = [
    [0, 150, 70], [60, 110, 90], [140, 175, 60], [195, 90, 80], [265, 140, 70], [330, 70, 110],
    [430, 120, 60], [480, 60, 90], [560, 100, 70], [620, 40, 60], [670, 85, 100], [760, 55, 70],
    [820, 110, 90], [900, 30, 60], [950, 95, 80], [1020, 60, 70], [1080, 130, 80], [1150, 80, 70],
  ]
  return (
    <g fill="#1e3b2f" opacity=".1">
      {blocks.map(([x, top, w]) => <rect key={x} x={x} y={top + 40} width={w} height={500} rx="3" />)}
      <rect x="633" y="20" width="4" height="60" />
    </g>
  )
})

const Neighbors = memo(function Neighbors({ dim }) {
  return (
    <g>
      {/* left building */}
      <rect x="-20" y="188" width="408" height="336" fill={mix('#dccaa5', '#b9b4a2', dim)} />
      <rect x="-28" y="176" width="424" height="18" rx="4" fill={mix('#cdb88f', '#a7a291', dim)} />
      {[40, 170].map((x) => [232, 352].map((y) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="96" height="84" rx="4" fill="#efe2c6" />
          <rect x={x + 6} y={y + 6} width="84" height="72" rx="2" fill={mix('#9fb3a4', '#7d8b84', dim)} opacity=".55" />
          <path d={`M${x + 48},${y + 6} v72 M${x + 6},${y + 42} h84`} stroke="#efe2c6" strokeWidth="4" />
          <rect x={x - 4} y={y + 84} width="104" height="6" rx="2" fill="#cdb88f" />
        </g>
      )))}
      {/* right building */}
      <rect x="1082" y="232" width="140" height="292" fill={mix('#cdbb96', '#a9a493', dim)} />
      <rect x="1076" y="220" width="150" height="16" rx="4" fill={mix('#bfa97f', '#9b9686', dim)} />
      <rect x="1104" y="276" width="70" height="96" rx="4" fill="#e9dcc0" />
      <rect x="1110" y="282" width="58" height="84" rx="2" fill={mix('#9fb3a4', '#7d8b84', dim)} opacity=".55" />
    </g>
  )
})

const Tree = memo(function Tree() {
  return (
    <g className="tree">
      <path d="M118,524 C116,480 124,450 114,410" stroke="#4a3a2a" strokeWidth="10" fill="none" strokeLinecap="round" />
      <path d="M116,452 C100,440 92,430 86,418" stroke="#4a3a2a" strokeWidth="5" fill="none" strokeLinecap="round" />
      <g className="crown">
        <circle cx="114" cy="372" r="58" fill="#2a5040" />
        <circle cx="70" cy="398" r="40" fill="#30594a" />
        <circle cx="160" cy="392" r="44" fill="#284b3c" />
        <circle cx="122" cy="330" r="40" fill="#34604f" />
        <circle cx="96" cy="350" r="22" fill="#3d6b58" opacity=".7" />
      </g>
    </g>
  )
})

function Shop({ glow, weekend, cold, reduced }) {
  const scallops = Array.from({ length: 24 }, (_, i) => 410 + 13.5 + i * 27)
  return (
    <g>
      {/* body */}
      <rect x="388" y="142" width="694" height="22" rx="6" fill="#142a20" />
      <rect x="400" y="160" width="670" height="364" fill="url(#wall)" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${467 + i * 67},164 V524`} stroke="#fff" strokeOpacity=".03" strokeWidth="2" />)}
      {/* sign */}
      <rect x="500" y="178" width="470" height="76" rx="12" fill="#13271e" stroke="#f4ead5" strokeOpacity=".16" />
      <text x="735" y="225" textAnchor="middle" className="sign-text">ICECREAM<tspan className="sign-ai" dx="10" filter="url(#neon)">AI</tspan></text>
      <text x="735" y="244" textAnchor="middle" className="sign-sub">GELATO · SORBET · CONES</text>
      {/* string lights (weekend) */}
      {weekend && (
        <g>
          <path d="M404,262 Q568,292 735,262 Q902,292 1066,262" stroke="#13271e" strokeWidth="1.5" fill="none" />
          {Array.from({ length: 21 }, (_, i) => {
            const x = 404 + i * 33.1
            const start = x < 735 ? 404 : 735
            const u = (x - start) / 331
            const y = 262 + 60 * u * (1 - u) * 0.5 + 4
            return <circle key={i} cx={x} cy={y} r="4" className={`bulb ${reduced ? '' : 'twinkle'}`} style={{ animationDelay: `${((i * 0.37) % 2).toFixed(2)}s` }} />
          })}
        </g>
      )}
      {/* awning */}
      <path d="M396,266 L1074,266 L1060,312 L410,312 Z" fill="url(#stripes)" />
      {scallops.map((cx) => <circle key={cx} cx={cx} cy="312" r="13.5" fill="url(#stripes)" />)}
      <path d="M396,266 L1074,266 L1060,312 L410,312 Z" fill="url(#awningShade)" />
      <rect x="392" y="262" width="686" height="7" rx="3.5" fill="#13271e" />
      <rect x="410" y="324" width="650" height="34" fill="url(#underAwning)" />

      {/* display window */}
      <rect x="418" y="330" width="269" height="162" rx="8" fill="#e9dcc0" />
      <rect x="426" y="338" width="253" height="146" rx="4" fill="url(#interior)" />
      <g clipPath="url(#windowClip)">
        <circle cx="500" cy="350" r={70 * (0.6 + glow * 0.5)} fill="url(#lampGlow)" className={reduced ? '' : 'lamp-glow'} />
        <circle cx="610" cy="350" r={70 * (0.6 + glow * 0.5)} fill="url(#lampGlow)" className={reduced ? '' : 'lamp-glow'} style={{ animationDelay: '.8s' }} />
        <path d="M500,338 v12 M610,338 v12" stroke="#13271e" strokeWidth="1.5" />
        <path d="M488,358 a12,9 0 0 1 24,0 z M598,358 a12,9 0 0 1 24,0 z" fill="#1e3b2f" />
        <rect x="436" y="420" width="233" height="5" rx="2" fill="#b8935f" />
        <rect x="436" y="466" width="233" height="5" rx="2" fill="#b8935f" />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} transform={`translate(${452 + i * 38},420)`}>
            <rect x="-11" y="-30" width="22" height="30" rx="5" fill="#fff" opacity=".55" />
            <rect x="-9" y="-22" width="18" height="20" rx="4" fill={FLAVORS[i]} opacity=".9" />
            <rect x="-12" y="-34" width="24" height="6" rx="2" fill="#1e3b2f" opacity=".85" />
          </g>
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} transform={`translate(${470 + i * 44},452)`}><Cone scoop={FLAVORS[(i + 2) % FLAVORS.length]} scale={1.05} /></g>
        ))}
        <text x="646" y="408" textAnchor="middle" className={`neon-open ${reduced ? '' : 'flicker'}`} filter="url(#neon)">open</text>
        <path d="M426,338 L520,338 L440,484 L426,484 Z" fill="#fff" opacity=".1" />
        <path d="M560,338 L590,338 L510,484 L480,484 Z" fill="#fff" opacity=".08" />
        {cold && <><circle cx="426" cy="484" r="80" fill="url(#frost)" opacity=".7" /><circle cx="679" cy="338" r="60" fill="url(#frost)" opacity=".55" /></>}
      </g>
      <rect x="412" y="490" width="281" height="9" rx="3" fill="#e9dcc0" />
      <rect x="418" y="499" width="269" height="25" fill="#17311f" opacity=".5" />

      {/* serving hatch */}
      <rect x="700" y="326" width="358" height="130" rx="8" fill="#e9dcc0" />
      <rect x="708" y="334" width="342" height="118" rx="4" fill="url(#interior2)" />
      <g clipPath="url(#hatchClip)">
        <circle cx="790" cy="346" r={80 * (0.6 + glow * 0.5)} fill="url(#lampGlow)" className={reduced ? '' : 'lamp-glow'} style={{ animationDelay: '.4s' }} />
        <circle cx="960" cy="346" r={80 * (0.6 + glow * 0.5)} fill="url(#lampGlow)" className={reduced ? '' : 'lamp-glow'} style={{ animationDelay: '1.2s' }} />
        <path d="M790,334 v10 M960,334 v10" stroke="#13271e" strokeWidth="1.5" />
        <path d="M777,352 a13,9 0 0 1 26,0 z M947,352 a13,9 0 0 1 26,0 z" fill="#1e3b2f" />
        <rect x="878" y="352" width="156" height="50" rx="6" fill="#1b2f26" />
        <text x="890" y="368" className="menu-h">FLAVOURS</text>
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <circle cx="893" cy={379 + i * 9} r="2.6" fill={FLAVORS[i * 2]} />
            <rect x="900" y={377 + i * 9} width={70 - i * 12} height="3.5" rx="1.75" fill="#f4ead5" opacity=".55" />
            <rect x="1008" y={377 + i * 9} width="16" height="3.5" rx="1.75" fill="#ff3ea5" opacity=".8" />
          </g>
        ))}
        <rect x="716" y="396" width="110" height="4" rx="2" fill="#b8935f" />
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M${724 + i * 26},396 l12,0 l-6,-20 z`} fill="#d9a35e" />
        ))}
      </g>
    </g>
  )
}

function Seller({ serveTick, busy, reduced }) {
  return (
    <g transform="translate(806 452)">
      <g className={reduced ? '' : busy ? 'seller-sway fast' : 'seller-sway'}>
        <path d="M-28,0 L-28,-48 Q-28,-66 -12,-68 L12,-68 Q28,-66 28,-48 L28,0 Z" fill="#f7f0e1" />
        <path d="M-15,0 L-15,-44 Q-15,-48 -11,-48 L11,-48 Q15,-48 15,-44 L15,0 Z" fill="#2c5242" />
        <path d="M-11,-48 L-6,-68 M11,-48 L6,-68" stroke="#ff3ea5" strokeWidth="2.5" />
        <rect x="-5" y="-76" width="10" height="10" fill="#d9a27c" />
        <circle cx="0" cy="-88" r="15" fill="#e3ae86" />
        <path d="M-15,-90 Q-15,-104 0,-104 Q15,-104 15,-90 Q8,-97 -15,-90 Z" fill="#2b1d14" />
        <path d="M-15,-98 L-11,-114 L11,-114 L15,-98 Z" fill="#fff" />
        <rect x="-13.5" y="-104" width="27" height="4" fill="#ff3ea5" />
        {/* scooping arm (toward the display) */}
        <g className={reduced ? '' : 'scoop-arm'}>
          <rect x="22" y="-64" width="11" height="44" rx="5.5" fill="#f7f0e1" transform="rotate(-38 27 -64)" />
        </g>
        {/* serving arm: reaches toward the queue on every serve */}
        <motion.g
          key={serveTick}
          style={{ originX: 0.5, originY: 0 }}
          initial={{ rotate: 0 }}
          animate={reduced || serveTick === 0 ? { rotate: 0 } : { rotate: [0, 62, 62, 0] }}
          transition={{ duration: 1.1, times: [0, 0.35, 0.7, 1], ease: 'easeInOut' }}
        >
          <rect x="-33" y="-64" width="11" height="48" rx="5.5" fill="#f7f0e1" />
          <circle cx="-27.5" cy="-18" r="5.5" fill="#e3ae86" />
          {serveTick > 0 && !reduced && (
            <motion.g initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0] }} transition={{ duration: 0.8, times: [0, 0.7, 1] }} transform="translate(-27.5,-26)">
              <Cone scoop="#ff3ea5" />
            </motion.g>
          )}
        </motion.g>
      </g>
    </g>
  )
}

const Counter = memo(function Counter({ reduced }) {
  return (
    <g>
      {/* display case with tubs */}
      <rect x="878" y="440" width="170" height="10" rx="2" fill="#cfc7b8" />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(${897 + i * 32},446)`}>
          <rect x="-13" y="-18" width="26" height="18" rx="3" fill="#ece5d6" />
          <path d="M-12,-18 Q-10,-30 -2,-27 Q4,-34 9,-26 Q14,-24 12,-18 Z" fill={FLAVORS[(i + 1) % FLAVORS.length]} />
        </g>
      ))}
      <path d="M882,448 L882,412 Q882,404 890,404 L1038,404 Q1046,404 1046,412 L1046,448 Z" fill="url(#glass)" stroke="#fff" strokeOpacity=".7" />
      {!reduced && <rect x="882" y="404" width="26" height="44" fill="#fff" opacity=".35" className="glint" />}
      {/* counter */}
      <rect x="694" y="448" width="370" height="13" rx="4" fill="#f7efdf" />
      <path d="M720,452 q40,4 80,0 M900,455 q50,-3 120,1" stroke="#d9cdb4" strokeWidth="1" fill="none" />
      <rect x="702" y="461" width="354" height="63" fill="#efe3c8" />
      {Array.from({ length: 29 }, (_, i) => <path key={i} d={`M${714 + i * 12},466 V516`} stroke="#1e3b2f" strokeOpacity=".08" strokeWidth="2" />)}
      <rect x="702" y="516" width="354" height="8" fill="#d6c6a3" />
    </g>
  )
})

const Street = memo(function Street({ wet, dim }) {
  return (
    <g>
      <rect x="0" y="522" width={W} height="54" fill={mix('#e6d7b8', '#c9c2b1', dim)} />
      {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${i * 92 + 30},522 l-8,54`} stroke="#1e3b2f" strokeOpacity=".07" strokeWidth="1.5" />)}
      <rect x="0" y="574" width={W} height="9" fill={mix('#cdb994', '#a9a28f', dim)} />
      <rect x="0" y="583" width={W} height="57" fill={mix('#3a463f', '#2c3631', dim)} />
      <path d="M0,614 H1200" stroke="#f4ead5" strokeOpacity=".22" strokeWidth="3" strokeDasharray="38 30" />
      {wet > 0 && (
        <g opacity={0.25 + wet * 0.12}>
          <ellipse cx="300" cy="606" rx="90" ry="7" fill="#aeb9b6" />
          <ellipse cx="820" cy="626" rx="140" ry="8" fill="#aeb9b6" />
          <ellipse cx="560" cy="566" rx="70" ry="5" fill="#c8ccc4" />
        </g>
      )}
    </g>
  )
})

const Rain = memo(function Rain({ level, still }) {
  const drops = useMemo(() => {
    const rand = seeded(7 + level)
    const n = [0, 50, 95, 150, 210][level]
    return Array.from({ length: n }, () => ({
      x: rand() * (W + 260), y: still ? rand() * (H - 40) : -40 - rand() * 200, len: 12 + rand() * 14,
      d: (0.55 - level * 0.05 + rand() * 0.35).toFixed(2), dl: (-rand() * 2).toFixed(2),
    }))
  }, [level, still])
  if (!level) return null
  return (
    <g className="rain" stroke="#7d9692" strokeOpacity={0.35 + level * 0.1} strokeWidth={level > 2 ? 1.6 : 1.2} strokeLinecap="round">
      {drops.map((d, i) => (
        <line key={i} x1={d.x} y1={d.y} x2={d.x - d.len * 0.3} y2={d.y + d.len} style={{ '--d': `${d.d}s`, '--dl': `${d.dl}s` }} />
      ))}
    </g>
  )
})

const Clouds = memo(function Clouds({ level, reduced }) {
  const color = mix('#ffffff', '#8f9b98', level / 4)
  const count = 3 + level
  return (
    <g fill={color} opacity={0.75 + level * 0.05}>
      {Array.from({ length: count }, (_, i) => {
        const y = 50 + ((i * 37) % 90)
        const s = 0.7 + ((i * 13) % 7) / 10
        return (
          <g key={i} className={reduced ? '' : 'cloud'} style={{ animationDuration: `${90 + i * 23}s`, animationDelay: `${-i * 31}s` }}>
            <g transform={`translate(${(i * 260) % 1200} ${y}) scale(${s})`}>
              <ellipse cx="0" cy="0" rx="70" ry="22" />
              <circle cx="-22" cy="-14" r="26" />
              <circle cx="20" cy="-20" r="32" />
              <circle cx="50" cy="-6" r="20" />
            </g>
          </g>
        )
      })}
    </g>
  )
})

/* ───────────────────────── scene ───────────────────────── */
export function ShopScene({ temperature = 22, rainfall = 'None', weekend = false, demand = 'IDLE', active = true, seed = 1, camera = true }) {
  const prefersReduced = useReducedMotion()
  const reduced = !!prefersReduced
  const rainLevel = RAIN_LEVEL[rainfall] ?? 0
  const profile = DEMAND_PROFILE[demand] || DEMAND_PROFILE.IDLE
  const glow = { IDLE: 0.6, LOW: 0.45, MODERATE: 0.72, HIGH: 1 }[demand] ?? 0.6
  const cold = temperature < 6
  const hot = temperature > 28
  const dim = Math.min(1, rainLevel * 0.22 + (temperature < 4 ? 0.15 : 0))

  const skyTop = mix(ramp(SKY_TOP, temperature), '#8e9a98', rainLevel * 0.17)
  const skyBottom = mix(ramp(SKY_BOTTOM, temperature), '#c4c8c0', rainLevel * 0.16)
  const sunOpacity = Math.max(0, 1 - rainLevel * 0.3) * (temperature < 6 ? 0.55 : 1)
  const sunColor = ramp([[-5, '#fff7e0'], [15, '#ffe9a8'], [35, '#ffc94f']], temperature)

  const { placed, serveTick, onArrive, onExit } = useQueue({ profile, temperature, active, reduced, seed })

  // pointer parallax
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 60, damping: 18 })
  const sy = useSpring(my, { stiffness: 60, damping: 18 })
  const far = { x: useTransform(sx, (v) => v * -6), y: useTransform(sy, (v) => v * -3) }
  const mid = { x: useTransform(sx, (v) => v * -12), y: useTransform(sy, (v) => v * -5) }
  const near = { x: useTransform(sx, (v) => v * -26), y: useTransform(sy, (v) => v * -8) }
  const onMove = (e) => {
    if (reduced) return
    const r = e.currentTarget.getBoundingClientRect()
    mx.set(((e.clientX - r.left) / r.width - 0.5) * 2)
    my.set(((e.clientY - r.top) / r.height - 0.5) * 2)
  }

  return (
    <motion.div
      className="scene"
      onPointerMove={onMove}
      onPointerLeave={() => { mx.set(0); my.set(0) }}
      initial={camera && !reduced ? { scale: 1.12, filter: 'blur(8px)', opacity: 0 } : false}
      animate={{ scale: 1, filter: 'blur(0px)', opacity: 1 }}
      transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" role="img"
        aria-label={`Illustrated ice cream shop: ${Math.round(temperature)} degrees, ${rainfall === 'None' ? 'no rain' : `${rainfall.toLowerCase()} rain`}, ${weekend ? 'weekend' : 'weekday'}, ${demand.toLowerCase()} demand with ${placed.filter((p) => p.c.status === 'queue').length} customers queuing.`}>
        <Defs skyTop={skyTop} skyBottom={skyBottom} glow={glow} />
        <rect width={W} height={H} fill="url(#sky)" />
        <motion.g style={far}>
          {sunOpacity > 0 && (
            <g opacity={sunOpacity}>
              <circle cx="1010" cy="96" r="120" fill="url(#sunGlow)" />
              {hot && !reduced && (
                <g className="sun-rays" stroke={sunColor} strokeWidth="3" strokeLinecap="round" opacity=".55">
                  {Array.from({ length: 12 }, (_, i) => {
                    const a = (i / 12) * Math.PI * 2
                    return <line key={i} x1={1010 + Math.cos(a) * 58} y1={96 + Math.sin(a) * 58} x2={1010 + Math.cos(a) * 76} y2={96 + Math.sin(a) * 76} />
                  })}
                </g>
              )}
              <circle cx="1010" cy="96" r="42" fill={sunColor} />
            </g>
          )}
          <Clouds level={rainLevel} reduced={reduced} />
          <Skyline />
        </motion.g>
        <motion.g style={mid}>
          <Neighbors dim={dim} />
          <Tree />
          <Shop glow={glow} weekend={weekend} cold={cold} reduced={reduced} />
          <Seller serveTick={serveTick} busy={demand === 'HIGH'} reduced={reduced} />
          <Counter reduced={reduced} />
          <Street wet={rainLevel} dim={dim} />
          <ellipse cx="880" cy="548" rx="330" ry="30" fill="url(#spill)" opacity={glow} />
          {/* chalkboard sign reacting to the inputs */}
          <g transform="translate(214 556)">
            <path d="M-30,0 L-22,-86 L22,-86 L30,0" stroke="#5a4636" strokeWidth="5" fill="none" strokeLinejoin="round" />
            <rect x="-24" y="-82" width="48" height="58" rx="3" fill="#1b2f26" />
            <text x="0" y="-66" textAnchor="middle" className="chalk-s">TODAY</text>
            <text x="0" y="-46" textAnchor="middle" className="chalk-l">{Math.round(temperature)}°</text>
            <text x="0" y="-31" textAnchor="middle" className="chalk-s">{rainfall === 'None' ? 'DRY' : rainfall.toUpperCase()}</text>
          </g>
          {/* lamp post */}
          <g>
            <rect x="1146" y="330" width="6" height="246" fill="#1b2f26" />
            <path d="M1134,334 h30 l-6,-20 h-18 z" fill="#1b2f26" />
            <circle cx="1149" cy="338" r={dim > 0.2 ? 34 : 0} fill="url(#lampGlow)" />
          </g>
        </motion.g>
        <motion.g style={mid}>
          {placed.map(({ c, x }) => (
            <Customer key={c.id} c={c} x={x} groundY={GROUND} speed={profile.speed} reduced={reduced} cold={cold}
              onArrive={onArrive} onExit={onExit} />
          ))}
        </motion.g>
        {hot && !reduced && (
          <g className="shimmer" stroke="#fff" strokeOpacity=".22" strokeWidth="2" fill="none">
            <path d="M80,596 q20,-6 40,0 t40,0 t40,0" />
            <path d="M640,606 q20,-6 40,0 t40,0 t40,0 t40,0" />
            <path d="M980,592 q20,-6 40,0 t40,0" />
          </g>
        )}
        <Rain level={rainLevel} still={reduced} />
        <motion.g style={near} filter="url(#soft)">
          <g transform="translate(40 640)">
            <rect x="-10" y="-56" width="120" height="70" rx="10" fill="#14281d" />
            <circle cx="20" cy="-70" r="30" fill="#1d3a2b" /><circle cx="62" cy="-86" r="36" fill="#22432f" /><circle cx="98" cy="-66" r="26" fill="#1a3527" />
          </g>
          <g transform="translate(1100 640)">
            <rect x="-10" y="-50" width="130" height="70" rx="10" fill="#14281d" />
            <circle cx="16" cy="-64" r="28" fill="#1d3a2b" /><circle cx="58" cy="-82" r="34" fill="#22432f" /><circle cx="100" cy="-60" r="30" fill="#1a3527" />
          </g>
        </motion.g>
        <rect width={W} height={H} fill="url(#vignette)" pointerEvents="none" />
      </svg>
    </motion.div>
  )
}
