import { useRef } from 'react'
import { motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion'
import { ArrowRight, BrainCircuit, Database, Eraser, LayoutDashboard, Rocket, Sparkles } from 'lucide-react'
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../hooks/DataContext'
import { Reveal } from '../components/Reveal'
import { ChartTooltip, axisProps, gridProps } from '../components/ChartTooltip'
import { ShopScene } from '../animations/ShopScene'
import { MODEL_META, MODEL_ORDER, modelHex } from '../utils/models'
import { fmt0, fmt1, fmtR2 } from '../utils/format'
import './home.css'

function HeroVisual() {
  const reduce = useReducedMotion()
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 50, damping: 16 })
  const sy = useSpring(my, { stiffness: 50, damping: 16 })
  const l1 = { x: useTransform(sx, (v) => v * 10), y: useTransform(sy, (v) => v * 10) }
  const l2 = { x: useTransform(sx, (v) => v * -18), y: useTransform(sy, (v) => v * -14) }
  const l3 = { x: useTransform(sx, (v) => v * 28), y: useTransform(sy, (v) => v * 22) }
  const onMove = (e) => {
    if (reduce) return
    const r = e.currentTarget.getBoundingClientRect()
    mx.set((e.clientX - r.left) / r.width - 0.5)
    my.set((e.clientY - r.top) / r.height - 0.5)
  }
  const { comparison } = useData()
  const best = comparison?.models?.find((m) => m.key === comparison.best_model)

  return (
    <div className="hero-visual" onPointerMove={onMove} onPointerLeave={() => { mx.set(0); my.set(0) }} aria-hidden="true">
      <motion.div className="hv-disc" style={l1} />
      <motion.svg viewBox="0 0 520 620" className="hv-cone" style={l2}>
        <defs>
          <linearGradient id="hvWaffle" x1="0" x2="1"><stop offset="0" stopColor="#e2b06b" /><stop offset="1" stopColor="#b9803f" /></linearGradient>
          <radialGradient id="hvPink" cx=".35" cy=".3"><stop offset="0" stopColor="#ff8cc8" /><stop offset="1" stopColor="#ff3ea5" /></radialGradient>
          <radialGradient id="hvCream" cx=".35" cy=".3"><stop offset="0" stopColor="#fffaf0" /><stop offset="1" stopColor="#efdcb6" /></radialGradient>
          <radialGradient id="hvGreen" cx=".35" cy=".3"><stop offset="0" stopColor="#4f8a70" /><stop offset="1" stopColor="#1e3b2f" /></radialGradient>
        </defs>
        <ellipse cx="260" cy="596" rx="120" ry="14" fill="#1e3b2f" opacity=".14" />
        <path d="M168,330 L352,330 L260,580 Z" fill="url(#hvWaffle)" />
        <g stroke="#8d5a26" strokeWidth="3" opacity=".35">
          <path d="M190,330 L290,500 M230,330 L310,450 M270,330 L330,390 M310,330 L230,500 M270,330 L210,450 M230,330 L190,390" />
        </g>
        <motion.g animate={reduce ? {} : { y: [0, -6, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}>
          <circle cx="260" cy="300" r="104" fill="url(#hvGreen)" />
          <circle cx="206" cy="252" r="22" fill="#fff" opacity=".12" />
        </motion.g>
        <motion.g animate={reduce ? {} : { y: [0, -10, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}>
          <circle cx="248" cy="186" r="92" fill="url(#hvCream)" />
          <circle cx="204" cy="146" r="18" fill="#fff" opacity=".6" />
        </motion.g>
        <motion.g animate={reduce ? {} : { y: [0, -14, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}>
          <circle cx="266" cy="88" r="78" fill="url(#hvPink)" />
          <circle cx="232" cy="56" r="15" fill="#fff" opacity=".45" />
          <path d="M300,24 q14,-22 34,-16" stroke="#1e3b2f" strokeWidth="6" fill="none" strokeLinecap="round" />
        </motion.g>
      </motion.svg>
      <motion.div className="hv-orbit" style={l1}>
        {MODEL_ORDER.map((k, i) => (
          <span key={k} className="hv-orbit-dot" style={{ '--c': modelHex(k), '--i': i }} title={MODEL_META[k].name} />
        ))}
      </motion.div>
      <motion.div className="hv-chip c1" style={l3}>
        <span className="mono">R² · {best?.name ?? 'best model'}</span>
        <b>{best ? fmtR2(best.test.r2) : '—'}</b>
      </motion.div>
      <motion.div className="hv-chip c2" style={l2}>
        <span className="mono">Test RMSE</span>
        <b>{best ? fmt1(best.test.rmse) : '—'}</b>
      </motion.div>
      <motion.div className="hv-chip c3 dark" style={l3}>
        <span className="mono">Models compared</span>
        <b>4</b>
      </motion.div>
    </div>
  )
}

function HeroStats() {
  const { comparison, dataset } = useData()
  const best = comparison?.models?.find((m) => m.key === comparison.best_model)
  const items = [
    { label: 'Real days analysed', value: dataset ? fmt0(dataset.shape.clean_rows) : '—' },
    { label: 'Best model', value: best?.name ?? '—' },
    { label: 'Hold-out R²', value: best ? fmtR2(best.test.r2) : '—' },
    { label: 'Avg. error (MAE)', value: best ? `± ${fmt0(best.test.mae)}` : '—' },
  ]
  return (
    <div className="hero-stats">
      {items.map((it) => (
        <div key={it.label}><b>{it.value}</b><span>{it.label}</span></div>
      ))}
    </div>
  )
}

function Marquee() {
  const { comparison } = useData()
  const items = comparison
    ? comparison.models.flatMap((m) => [`${m.name}`, `R² ${fmtR2(m.test.r2)}`, `RMSE ${fmt1(m.test.rmse)}`])
    : ['Linear Regression', 'Decision Tree', 'Random Forest', 'KNN Regressor', '5-fold cross-validation', 'scikit-learn pipelines']
  const row = [...items, ...items]
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {row.map((t, i) => <span key={i}>{t}<i /></span>)}
      </div>
    </div>
  )
}

function Pipeline() {
  const { dataset, comparison } = useData()
  const rep = dataset?.cleaning_report
  const steps = [
    { icon: Database, title: 'Download', text: rep ? `${fmt0(rep.original_rows)} rows fetched with KaggleHub from ${dataset.source.kaggle_id}, cached locally.` : 'The real Kaggle dataset is fetched with KaggleHub and cached.' },
    { icon: Eraser, title: 'Clean', text: rep ? `${rep.duplicates.count} duplicates and ${rep.gross_target_errors.count} impossible sales values removed, ${rep.categorical_harmonisation[0]?.measurements?.converted_rows ?? 0} rainfall labels harmonised.` : 'Duplicates, missing targets and invalid values are handled in code.' },
    { icon: BrainCircuit, title: 'Train', text: comparison ? `4 scikit-learn pipelines tuned with GridSearchCV and scored with ${comparison.split.cv_folds}-fold cross-validation on ${fmt0(comparison.split.train_rows)} training days.` : 'Four pipelines tuned and cross-validated.' },
    { icon: Rocket, title: 'Predict', text: comparison ? `FastAPI serves all four models. ${fmt0(comparison.split.test_rows)} unseen test days confirm the ranking.` : 'FastAPI serves every model for live predictions.' },
  ]
  return (
    <div className="pipeline">
      {steps.map((s, i) => (
        <Reveal key={s.title} delay={i * 0.08} className="card pipe-card hover-lift">
          <div className="pipe-n mono">0{i + 1}</div>
          <s.icon size={22} className="pipe-icon" />
          <h3 className="display h3">{s.title}</h3>
          <p className="muted">{s.text}</p>
        </Reveal>
      ))}
    </div>
  )
}

function UShape() {
  const { dataset } = useData()
  if (!dataset) return null
  const temp = dataset.feature_schema.find((f) => f.role === 'temperature')?.name
  const bins = dataset.binned_target[temp] || []
  const pts = dataset.scatter[temp] || []
  const low = bins.reduce((a, b) => (b.mean < a.mean ? b : a), bins[0] || {})
  return (
    <div className="grid ushape">
      <Reveal className="stack-md">
        <span className="eyebrow">The surprising pattern</span>
        <h2 className="display h2">Sales don't just rise with heat.</h2>
        <p className="lede">
          In this dataset, average sales are lowest around <b>{fmt0(low.x)}°C</b> and climb on both freezing and scorching days. A single correlation coefficient can't describe that, even though temperature is by far the most informative feature. A straight line can't follow this U-shape, but trees, forests and nearest neighbours can.
        </p>
        <a href="#/learn" className="btn ghost"><BrainCircuit size={16} /> See why the models differ <ArrowRight size={16} className="icon slide" /></a>
      </Reveal>
      <Reveal className="card" delay={0.1}>
        <div className="card-head">
          <div className="stack-sm">
            <span className="card-title">Temperature vs sales</span>
            <span className="subtle">900 sampled days (dots) and the average per temperature band (line)</span>
          </div>
        </div>
        <div className="chart-box">
          <ResponsiveContainer>
            <ComposedChart margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => `${Math.round(v)}°`} {...axisProps} allowDuplicatedCategory={false} />
              <YAxis width={48} tickFormatter={fmt0} {...axisProps} axisLine={false} />
              <Tooltip content={<ChartTooltip labelFormatter={() => ''} nameFormatter={(n) => n} valueFormatter={(v, p) => (p.dataKey === 'x' ? `${fmt1(v)}°C` : fmt0(v))} />} />
              <Scatter data={pts} dataKey="y" name="Day" fill="#1e3b2f" fillOpacity={0.16} shape="circle" isAnimationActive={false} />
              <Line data={bins} dataKey="mean" name="Band average" stroke="#ff3ea5" strokeWidth={3} dot={false} type="monotone" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Reveal>
    </div>
  )
}

function SceneTeaser() {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '200px' })
  return (
    <Reveal className="teaser">
      <div ref={ref} className="teaser-scene">
        {inView && <ShopScene temperature={33} rainfall="None" weekend demand="MODERATE" active seed={11} camera={false} />}
      </div>
      <div className="teaser-copy">
        <span className="eyebrow plain">The prediction experience</span>
        <h2 className="display h2">Step inside the shop.</h2>
        <p>Every forecast plays out in a living ice cream shop. The sky, the rain, the crowd and the seller's pace all follow your inputs and the model's prediction.</p>
        <a href="#/predict" className="btn pink lg">Predict ice cream sales <ArrowRight size={18} className="icon slide" /></a>
      </div>
    </Reveal>
  )
}

export function HomePage() {
  const heroRef = useRef(null)
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] })
  const fade = useTransform(scrollYProgress, [0, 1], [1, 0.2])
  const lift = useTransform(scrollYProgress, [0, 1], [0, -80])
  return (
    <div className="home">
      <section ref={heroRef} className="hero container">
        <motion.div className="hero-copy" style={{ opacity: fade, y: lift }}>
          <motion.span className="eyebrow" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            Machine learning · sales forecasting
          </motion.span>
          <h1 className="display h1 hero-title">
            {['Forecast', 'the', 'sweetest'].map((w, i) => (
              <motion.span key={w} className="word" initial={{ opacity: 0, y: '0.6em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>
                {w === 'sweetest' ? <em>{w}</em> : w}&nbsp;
              </motion.span>
            ))}
            <motion.span className="word" initial={{ opacity: 0, y: '0.6em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>days.</motion.span>
          </h1>
          <motion.p className="lede" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, duration: 0.8 }}>
            ICECREAM AI learns from more than nineteen thousand real days of weather and sales. Four machine learning models compete to predict tomorrow's demand, and you can watch the forecast play out.
          </motion.p>
          <motion.div className="row wrap hero-ctas" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, duration: 0.8 }}>
            <a href="#/predict" className="btn pink lg"><Sparkles size={18} /> Predict ice cream sales</a>
            <a href="#/dashboard" className="btn ghost lg"><LayoutDashboard size={18} /> Model dashboard</a>
          </motion.div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
            <HeroStats />
          </motion.div>
        </motion.div>
        <motion.div className="hero-art" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}>
          <HeroVisual />
        </motion.div>
      </section>

      <Marquee />

      <section className="container section">
        <div className="section-head">
          <div className="stack">
            <span className="eyebrow">How it works</span>
            <h2 className="display h2">From raw weather to a forecast.</h2>
          </div>
          <p className="lede" style={{ maxWidth: 420 }}>Every number on this site comes from the trained models and the cleaned dataset. Nothing is simulated.</p>
        </div>
        <Pipeline />
      </section>

      <section className="container section"><UShape /></section>

      <section className="container section"><SceneTeaser /></section>
    </div>
  )
}
