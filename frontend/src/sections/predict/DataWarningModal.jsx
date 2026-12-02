import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, FlaskConical, Snowflake, Sun, ThermometerSun, X } from 'lucide-react'

const SKIP_KEY = 'icecream-ai:skip-data-warning'
const fmt = (v) => Math.round(v).toLocaleString('en-US')

export const shouldSkipDataWarning = () => {
  try { return sessionStorage.getItem(SKIP_KEY) === '1' } catch { return false }
}

/** Mean sales per temperature band, taken from the dataset the models were trained on. */
function useCurve(dataset) {
  return useMemo(() => {
    const t = dataset?.feature_schema?.find((f) => f.role === 'temperature')
    const bins = (dataset?.binned_target?.[t?.name] || []).filter((b) => b.count >= 20 && Number.isFinite(b.mean))
    if (bins.length < 3) return null
    const low = bins.reduce((a, b) => (b.mean < a.mean ? b : a))
    return { bins, low, cold: bins[0], hot: bins[bins.length - 1] }
  }, [dataset])
}

function meanAt(bins, x) {
  if (x <= bins[0].x) return bins[0].mean
  for (let i = 1; i < bins.length; i++) {
    if (x <= bins[i].x) {
      const a = bins[i - 1], b = bins[i]
      return a.mean + ((x - a.x) / (b.x - a.x)) * (b.mean - a.mean)
    }
  }
  return bins[bins.length - 1].mean
}

function UCurve({ curve, temperature }) {
  const W = 480, H = 150, P = { l: 8, r: 8, t: 22, b: 26 }
  const { bins, low } = curve
  const x0 = bins[0].x, x1 = bins[bins.length - 1].x
  const ys = bins.map((b) => b.mean)
  const y0 = Math.min(...ys), y1 = Math.max(...ys)
  const sx = (x) => P.l + ((x - x0) / (x1 - x0)) * (W - P.l - P.r)
  const sy = (y) => P.t + (1 - (y - y0) / (y1 - y0)) * (H - P.t - P.b)
  const pts = bins.map((b) => [sx(b.x), sy(b.mean)])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')
  const area = `${line}L${pts[pts.length - 1][0].toFixed(1)},${H - P.b}L${pts[0][0].toFixed(1)},${H - P.b}Z`
  const tx = Math.min(Math.max(temperature, x0), x1)
  const me = { x: sx(tx), y: sy(meanAt(bins, tx)) }
  const gid = useId().replace(/:/g, '')

  return (
    <svg className="dw-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Average sales by temperature in the dataset: highest at ${bins[0].x.toFixed(0)}°C, lowest around ${low.x.toFixed(0)}°C, rising again in the heat.`}>
      <defs>
        <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--pink)" stopOpacity="0.38" />
          <stop offset="1" stopColor="var(--pink)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} className="dw-axis" />
      <path d={area} fill={`url(#g${gid})`} />
      <path d={line} className="dw-line" />
      <line x1={sx(low.x)} x2={sx(low.x)} y1={sy(low.mean)} y2={H - P.b} className="dw-guide" />
      <circle cx={sx(low.x)} cy={sy(low.mean)} r="4" className="dw-dot-low" />
      <line x1={me.x} x2={me.x} y1={P.t - 10} y2={H - P.b} className="dw-you-line" />
      <circle cx={me.x} cy={me.y} r="6.5" className="dw-you" />
      <text x={Math.min(Math.max(me.x, 40), W - 40)} y={P.t - 12} className="dw-you-label" textAnchor="middle">you · {temperature}°C</text>
      <text x={P.l} y={H - 8} className="dw-tick">{bins[0].x.toFixed(0)}°C</text>
      <text x={sx(low.x)} y={H - 8} className="dw-tick" textAnchor="middle">lowest ≈ {low.x.toFixed(0)}°C</text>
      <text x={W - P.r} y={H - 8} className="dw-tick" textAnchor="end">{x1.toFixed(0)}°C</text>
    </svg>
  )
}

/**
 * Shown before a prediction runs: explains that the training data is synthetic and
 * that its U-shaped temperature effect (high sales on freezing days) is not realistic.
 */
export function DataWarningModal({ open, dataset, comparison, temperature, onConfirm, onCancel }) {
  const curve = useCurve(dataset)
  const reduce = useReducedMotion()
  const [skip, setSkip] = useState(false)
  const dialogRef = useRef(null)
  const okRef = useRef(null)
  const titleId = useId()
  const descId = useId()
  const best = comparison?.models?.find((m) => m.key === comparison.best_model)

  useEffect(() => {
    if (!open) return undefined
    const prevFocus = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t = setTimeout(() => okRef.current?.focus({ preventScroll: true }), 60)
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onCancel() }
      if (e.key === 'Tab' && dialogRef.current) {
        const els = dialogRef.current.querySelectorAll('button, input, [href], [tabindex]:not([tabindex="-1"])')
        const first = els[0], last = els[els.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      prevFocus?.focus?.({ preventScroll: true })
    }
  }, [open, onCancel])

  const confirm = () => {
    if (skip) { try { sessionStorage.setItem(SKIP_KEY, '1') } catch { /* private mode */ } }
    onConfirm()
  }

  const ease = [0.16, 1, 0.3, 1]
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="dw-backdrop" key="dw" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel() }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.25 }}>
          <motion.div ref={dialogRef} className="dw-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId}
            initial={reduce ? false : { opacity: 0, y: 28, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }} transition={{ duration: reduce ? 0 : 0.45, ease }}>

            <div className="dw-top">
              <button type="button" className="dw-close" onClick={onCancel} aria-label="Close and go back"><X size={18} /></button>
              <span className="dw-badge"><FlaskConical size={14} /> Synthetic dataset</span>
              <h2 id={titleId} className="display dw-title">Cold days sell <em>more</em> ice cream here.</h2>
              {curve && <UCurve curve={curve} temperature={temperature} />}
            </div>

            <div className="dw-body">
              <p id={descId} className="dw-lede">
                The Kaggle data these models learned from was generated, not recorded in a real shop. In it, sales follow a
                <b> U-shape</b>: they are lowest on mild days and highest when it is freezing.
              </p>

              {curve && (
                <div className="dw-stats">
                  <div className="dw-stat"><Snowflake size={16} /><span>Freezing ({curve.cold.x.toFixed(0)}°C)</span><b>{fmt(curve.cold.mean)}</b></div>
                  <div className="dw-stat low"><ThermometerSun size={16} /><span>Mild ({curve.low.x.toFixed(0)}°C)</span><b>{fmt(curve.low.mean)}</b></div>
                  <div className="dw-stat"><Sun size={16} /><span>Hot ({curve.hot.x.toFixed(0)}°C)</span><b>{fmt(curve.hot.mean)}</b></div>
                </div>
              )}

              <ul className="dw-points">
                <li><span className="dw-mark real" aria-hidden="true" /><span>In real life, ice cream sales <b>rise with heat</b> and drop in the cold.</span></li>
                <li><span className="dw-mark model" aria-hidden="true" />
                  <span>The models learned this data accurately{best ? ` (R² ${best.test.r2.toFixed(2)})` : ''}, so a cold day will get a
                  high forecast. That reflects the dataset, not real customer behaviour.</span>
                </li>
              </ul>

              <label className="dw-skip">
                <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
                <span>Don't show this again during this visit</span>
              </label>

              <div className="dw-actions">
                <button type="button" className="btn ghost" onClick={onCancel}>Go back</button>
                <button type="button" ref={okRef} className="btn pink" onClick={confirm}>
                  OK, continue <ArrowRight size={17} className="icon slide" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
