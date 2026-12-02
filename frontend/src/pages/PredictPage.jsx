import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, PencilLine } from 'lucide-react'
import { useData } from '../hooks/DataContext'
import { api } from '../services/api'
import { StatusGate } from '../components/StatusGate'
import { PredictionForm } from '../sections/predict/PredictionForm'
import { CinematicStage } from '../sections/predict/CinematicStage'
import { PredictionResult } from '../sections/predict/PredictionResult'
import { DataWarningModal, shouldSkipDataWarning } from '../sections/predict/DataWarningModal'
import { ShopScene } from '../animations/ShopScene'
import { useDebounced } from '../hooks/useDebounced'
import '../sections/predict/predict.css'

const DEFAULTS = { temperature: 31, humidity: 55, is_weekend: true, rainfall_intensity: 'None' }

function payload(v) {
  return { temperature: v.temperature, humidity: v.humidity, is_weekend: v.is_weekend, rainfall_intensity: v.rainfall_intensity }
}

export function PredictPage() {
  const { dataset, comparison } = useData()
  const [values, setValues] = useState(DEFAULTS)
  const [run, setRun] = useState(null) // { id, inputs }
  const [result, setResult] = useState(null)
  const [revealed, setRevealed] = useState(false)
  const [error, setError] = useState(null)
  const [warnOpen, setWarnOpen] = useState(false)
  const stageRef = useRef(null)
  const resultRef = useRef(null)
  const preview = useDebounced(values, 120)

  const start = useCallback(async (inputs = values) => {
    const id = (run?.id || 0) + 1
    setRun({ id, inputs: payload(inputs) })
    setResult(null)
    setRevealed(false)
    setError(null)
    requestAnimationFrame(() => stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    try {
      const res = await api.predict(payload(inputs))
      setResult(res)
    } catch (e) {
      setError(e.message)
      setRun(null)
    }
  }, [values, run])

  const onRevealed = useCallback(() => setRevealed(true), [])

  // Every Predict click first explains the synthetic dataset; OK continues to the prediction.
  const requestPredict = useCallback(() => {
    if (shouldSkipDataWarning()) start()
    else setWarnOpen(true)
  }, [start])
  const confirmWarning = useCallback(() => { setWarnOpen(false); start() }, [start])
  const cancelWarning = useCallback(() => setWarnOpen(false), [])

  useEffect(() => {
    if (revealed) {
      const t = setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 500)
      return () => clearTimeout(t)
    }
    return undefined
  }, [revealed])

  return (
    <div className="page">
      <StatusGate>
        <div className="container">
          <section className="page-hero">
            <span className="eyebrow">AI prediction</span>
            <div className="page-hero-row">
              <h1 className="display h1">Set the weather. <em>Watch</em> the demand.</h1>
              <p className="lede" style={{ maxWidth: 440 }}>
                Choose conditions for a day. All four trained models predict sales, and the shop on the right reacts to your inputs before you even press predict.
              </p>
            </div>
          </section>

          <div className="predict-layout">
            <PredictionForm dataset={dataset} values={values} onChange={setValues} onSubmit={requestPredict} busy={!!run && !result && !error} />
            <div className="preview card dark">
              <div className="preview-scene">
                <ShopScene temperature={preview.temperature} rainfall={preview.rainfall_intensity} weekend={preview.is_weekend} demand="IDLE" active seed={3} camera={false} />
              </div>
              <div className="preview-caption">
                <span className="eyebrow plain">Live preview</span>
                <span className="muted">The sky, rain, clothing and weekend lights follow your inputs. Customer numbers are set by the model's prediction after you press predict.</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="callout warn" style={{ marginTop: 20 }} role="alert"><AlertTriangle size={16} /> {error}</div>
          )}

          <AnimatePresence>
            {run && (
              <motion.section ref={stageRef} className="stage-wrap" key="stage"
                initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
                <CinematicStage key={run.id} runId={run.id} inputs={run.inputs} result={result} onRevealed={onRevealed}
                  onReplay={() => start(run.inputs)} />
              </motion.section>
            )}
          </AnimatePresence>

          {revealed && result && (
            <section ref={resultRef} className="section result-section" aria-label="Prediction result">
              <PredictionResult result={result} />
              <div className="row" style={{ justifyContent: 'center', marginTop: 40 }}>
                <button className="btn ghost" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><PencilLine size={16} /> Try other conditions</button>
              </div>
            </section>
          )}
        </div>
      </StatusGate>
      <DataWarningModal open={warnOpen} dataset={dataset} comparison={comparison} temperature={values.temperature}
        onConfirm={confirmWarning} onCancel={cancelWarning} />
    </div>
  )
}
