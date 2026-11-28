import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { MODEL_META, MODEL_ORDER } from '../../utils/models'

/**
 * Phase 1 of the prediction sequence: the four models each add a scoop.
 * The last scoop waits for the real API response.
 */
export function AnalysisLoader({ ready, inputs, onDone, reduced }) {
  const [step, setStep] = useState(reduced ? 4 : 0)

  useEffect(() => {
    if (reduced) return undefined
    if (step < 3 || (step === 3 && ready)) {
      const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 450 : 480)
      return () => clearTimeout(t)
    }
    return undefined
  }, [step, ready, reduced])

  useEffect(() => {
    if (step >= 4 && ready) {
      const t = setTimeout(onDone, reduced ? 50 : 650)
      return () => clearTimeout(t)
    }
    return undefined
  }, [step, ready, onDone, reduced])

  return (
    <motion.div className="analysis" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04, filter: 'blur(6px)' }} transition={{ duration: 0.6 }}>
      <div className="analysis-grid" aria-hidden="true" />
      <div className="analysis-scan" aria-hidden="true" />
      <div className="analysis-inner">
        <svg viewBox="-80 -230 160 300" className="analysis-cone" aria-hidden="true">
          <defs>
            <linearGradient id="waffle" x1="0" x2="1">
              <stop offset="0" stopColor="#d9a35e" /><stop offset="1" stopColor="#b97f3d" />
            </linearGradient>
          </defs>
          <path d="M-38,0 L38,0 L0,66 Z" fill="url(#waffle)" />
          <path d="M-26,0 L8,48 M-8,0 L18,30 M10,0 L26,18 M26,0 L-10,48 M8,0 L-20,30 M-10,0 L-28,14" stroke="#9a6630" strokeWidth="1.5" opacity=".5" />
          {MODEL_ORDER.map((k, i) => step > i && (
            <motion.g key={k} initial={reduced ? false : { y: -260, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 17 }}>
              <circle cx={i % 2 ? 4 : -4} cy={-22 - i * 44} r={i === 3 ? 30 : 36 - i * 2} fill={MODEL_META[k].hex} />
              <circle cx={(i % 2 ? 4 : -4) + 12} cy={-34 - i * 44} r="7" fill="#fff" opacity=".28" />
            </motion.g>
          ))}
        </svg>
        <div className="analysis-copy">
          <span className="eyebrow plain">Prediction in progress</span>
          <h2 className="display h3">Four models are reading the forecast</h2>
          <ul className="analysis-list">
            {MODEL_ORDER.map((k, i) => (
              <li key={k} className={step > i ? 'done' : step === i ? 'active' : ''}>
                <span className="swatch" style={{ background: MODEL_META[k].hex }} />
                {MODEL_META[k].name}
                <span className="status">{step > i ? <Check size={15} /> : step === i ? <span className="mini-spin" /> : null}</span>
              </li>
            ))}
          </ul>
          <div className="analysis-inputs mono">
            {inputs.temperature}°C · {inputs.humidity}% humidity · {inputs.is_weekend ? 'weekend' : 'weekday'} · {inputs.rainfall_intensity === 'None' ? 'no rain' : `${inputs.rainfall_intensity.toLowerCase()} rain`}
          </div>
        </div>
      </div>
    </motion.div>
  )
}
