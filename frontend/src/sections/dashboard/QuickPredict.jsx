import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { api } from '../../services/api'
import { useDebounced } from '../../hooks/useDebounced'
import { useCountUp } from '../../hooks/useCountUp'
import { Segmented } from '../../components/Segmented'
import { useFeatureSchema } from '../predict/PredictionForm'
import { MODEL_ORDER, modelHex } from '../../utils/models'
import { fmt0 } from '../../utils/format'

/** Live panel: every change calls POST /api/predict (debounced) and shows all four answers. */
export function QuickPredict({ dataset }) {
  const schema = useFeatureSchema(dataset)
  const [v, setV] = useState({ temperature: 24, humidity: 62, is_weekend: false, rainfall_intensity: 'None' })
  const q = useDebounced(v, 280)
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    api.predict(q)
      .then((r) => { if (alive) { setRes(r); setError(null) } })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [q])

  const best = useCountUp(res?.best_model?.prediction ?? 0, { duration: 0.8 })
  const max = res ? Math.max(...res.predictions.map((p) => p.prediction)) * 1.15 : 1
  const t = schema.temperature
  const h = schema.humidity

  return (
    <div className="card quick">
      <div className="quick-controls">
        <div className="quick-field">
          <label htmlFor="q-t">Temperature <b>{v.temperature}°C</b></label>
          <input id="q-t" type="range" min={Math.floor(t?.min ?? -5)} max={Math.ceil(t?.max ?? 43)} step={1} value={v.temperature}
            onChange={(e) => setV({ ...v, temperature: Number(e.target.value) })} />
        </div>
        <div className="quick-field">
          <label htmlFor="q-h">Humidity <b>{v.humidity}%</b></label>
          <input id="q-h" type="range" min={Math.floor(h?.min ?? 20)} max={Math.ceil(h?.max ?? 100)} step={1} value={v.humidity}
            onChange={(e) => setV({ ...v, humidity: Number(e.target.value) })} />
        </div>
        <div className="quick-field">
          <span className="ql">Rainfall</span>
          <select value={v.rainfall_intensity} onChange={(e) => setV({ ...v, rainfall_intensity: e.target.value })} aria-label="Rainfall intensity">
            {(schema.rainfall?.options || ['None']).map((o) => <option key={o} value={o}>{o === 'None' ? 'No rain' : o}</option>)}
          </select>
        </div>
        <div className="quick-field">
          <span className="ql">Day</span>
          <Segmented label="Day type" value={v.is_weekend} onChange={(x) => setV({ ...v, is_weekend: x })} options={[{ value: false, label: 'Weekday' }, { value: true, label: 'Weekend' }]} />
        </div>
      </div>
      <div className="quick-out">
        <div className="quick-best">
          <span className="subtle">{res?.best_model?.name ?? 'Best model'} {loading && <LoaderCircle size={13} className="spin" style={{ display: 'inline', verticalAlign: '-2px' }} />}</span>
          <b>{res ? fmt0(best) : '—'}</b>
          {res && <span className={`demand-pill d-${res.demand.level}`}>{res.demand.level}</span>}
        </div>
        <div className="quick-bars">
          {res && MODEL_ORDER.map((k) => {
            const p = res.predictions.find((x) => x.key === k)
            return (
              <div key={k} className="qb">
                <span>{p.name}</span>
                <span className="qb-track"><motion.span style={{ background: modelHex(k) }} animate={{ width: `${(p.prediction / max) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} /></span>
                <b className="num">{fmt0(p.prediction)}</b>
              </div>
            )
          })}
          {error && <span className="subtle">{error}</span>}
        </div>
        <a href="#/predict" className="btn sm ghost">Full cinematic prediction <ArrowRight size={15} className="icon slide" /></a>
      </div>
    </div>
  )
}
