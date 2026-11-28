import { useMemo } from 'react'
import { CalendarDays, CloudRain, Droplets, Sparkles, Thermometer } from 'lucide-react'
import { Segmented } from '../../components/Segmented'

export const PRESETS = [
  { id: 'heat', label: 'Heatwave Saturday', values: { temperature: 38, humidity: 42, is_weekend: true, rainfall_intensity: 'None' } },
  { id: 'mild', label: 'Mild drizzle', values: { temperature: 21, humidity: 63, is_weekend: false, rainfall_intensity: 'Light' } },
  { id: 'storm', label: 'Stormy weekday', values: { temperature: 17, humidity: 78, is_weekend: false, rainfall_intensity: 'Heavy' } },
  { id: 'frost', label: 'Freezing Sunday', values: { temperature: -2, humidity: 88, is_weekend: true, rainfall_intensity: 'None' } },
]

/** Reads the trained feature schema so the form only offers real model inputs. */
export function useFeatureSchema(dataset) {
  return useMemo(() => {
    const byRole = {}
    for (const f of dataset?.feature_schema || []) if (f.role) byRole[f.role] = f
    return byRole
  }, [dataset])
}

function RangeField({ icon: Icon, label, unit, value, min, max, step, onChange, typical, gradient, column }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div className="field">
      <div className="field-head">
        <label className="field-label" htmlFor={`f-${column}`}><Icon size={16} /> {label}</label>
        <span className="field-value"><b>{Number(value).toFixed(step < 1 ? 1 : 0)}</b>{unit}</span>
      </div>
      <div className="range" style={{ '--pct': `${pct}%`, '--track': gradient }}>
        {typical && (
          <span className="range-typical" style={{ left: `${((typical[0] - min) / (max - min)) * 100}%`, width: `${((typical[1] - typical[0]) / (max - min)) * 100}%` }} />
        )}
        <input id={`f-${column}`} type="range" min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))} aria-valuetext={`${value}${unit}`} />
      </div>
      <div className="range-scale"><span>{min}{unit}</span><span className="mono">{column}</span><span>{max}{unit}</span></div>
    </div>
  )
}

export function PredictionForm({ dataset, values, onChange, onSubmit, busy, compact }) {
  const schema = useFeatureSchema(dataset)
  const t = schema.temperature
  const h = schema.humidity
  const rain = schema.rainfall
  const set = (k) => (v) => onChange({ ...values, [k]: v })

  const pickDate = (e) => {
    if (!e.target.value) return
    const d = new Date(`${e.target.value}T12:00:00`)
    const day = d.getDay()
    onChange({ ...values, is_weekend: day === 0 || day === 6, date: e.target.value })
  }

  return (
    <form className={`card predict-form ${compact ? 'compact' : ''}`} onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
      <div className="row between wrap">
        <span className="eyebrow">Model inputs · {dataset?.features?.length} trained features</span>
      </div>
      <div className="preset-row" role="group" aria-label="Scenario presets">
        {PRESETS.map((p) => (
          <button type="button" key={p.id} className="preset" onClick={() => onChange({ ...p.values })}>
            <Sparkles size={13} /> {p.label}
          </button>
        ))}
      </div>

      {t && (
        <RangeField icon={Thermometer} label="Temperature" unit="°C" column={t.name} value={values.temperature}
          min={Math.floor(t.min)} max={Math.ceil(t.max)} step={0.5} onChange={set('temperature')} typical={[t.p05, t.p95]}
          gradient="linear-gradient(90deg,#9fb8c4,#e9e2cf 45%,#ffb27a 75%,#ff3ea5)" />
      )}
      {h && (
        <RangeField icon={Droplets} label="Humidity" unit="%" column={h.name} value={values.humidity}
          min={Math.floor(h.min)} max={Math.ceil(h.max)} step={1} onChange={set('humidity')} typical={[h.p05, h.p95]}
          gradient="linear-gradient(90deg,#efe2c6,#9fc3b4 60%,#4d8a76)" />
      )}

      {rain && (
        <div className="field">
          <div className="field-head">
            <span className="field-label"><CloudRain size={16} /> Rainfall intensity</span>
            <span className="mono subtle">{rain.name}</span>
          </div>
          <div className="rain-chips" role="radiogroup" aria-label="Rainfall intensity">
            {rain.options.map((o, i) => (
              <button type="button" role="radio" aria-checked={values.rainfall_intensity === o} key={o}
                className={`rain-chip ${values.rainfall_intensity === o ? 'on' : ''}`} onClick={() => set('rainfall_intensity')(o)}>
                <span className="drops" aria-hidden="true">{Array.from({ length: 4 }, (_, k) => <i key={k} className={k < i ? 'f' : ''} />)}</span>
                {o === 'None' ? 'No rain' : o}
              </button>
            ))}
          </div>
        </div>
      )}

      {schema.weekend && (
        <div className="field">
          <div className="field-head">
            <span className="field-label"><CalendarDays size={16} /> Day type</span>
            <span className="mono subtle">{schema.weekend.name}</span>
          </div>
          <div className="row wrap" style={{ gap: 12 }}>
            <Segmented label="Day type" value={values.is_weekend} onChange={(v) => onChange({ ...values, is_weekend: v, date: undefined })}
              options={[{ value: false, label: 'Weekday' }, { value: true, label: 'Weekend' }]} />
            <label className="date-pick">
              <span className="sr-only">Pick a date to set weekday or weekend</span>
              <input type="date" value={values.date || ''} onChange={pickDate} />
            </label>
          </div>
          <p className="subtle">The dataset has no date column, so a date is only used to work out weekday vs weekend.</p>
        </div>
      )}

      <button type="submit" className="btn pink lg predict-btn" disabled={busy}>
        <span className="predict-btn-glow" aria-hidden="true" />
        {busy ? 'Predicting…' : 'Predict Ice Cream Sales'}
        <Sparkles size={18} className="icon" />
      </button>
    </form>
  )
}
