import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip, axisProps, gridProps } from '../../components/ChartTooltip'
import { ModelLegend } from '../../components/ModelLegend'
import { Reveal } from '../../components/Reveal'
import { Segmented } from '../../components/Segmented'
import { MODEL_META, MODEL_ORDER, modelHex } from '../../utils/models'
import { fmt0, fmt1, fmtR2 } from '../../utils/format'

export function WhyDifferent({ comparison, dataset }) {
  const tempName = dataset.feature_schema.find((f) => f.role === 'temperature')?.name
  const curves = comparison.insights.response_curves[tempName]
  const b = comparison.insights.baseline
  return (
    <Reveal className="card">
      <div className="card-head">
        <div className="stack-sm">
          <span className="card-title">Same question, four answers</span>
          <span className="subtle">Predicted sales as temperature changes, with the other inputs fixed at typical values ({Object.entries(b).filter(([k]) => k !== tempName).map(([k, v]) => `${k} = ${typeof v === 'number' ? fmt0(v) : v}`).join(', ')})</span>
        </div>
      </div>
      <div className="chart-box tall">
        <ResponsiveContainer>
          <LineChart data={curves} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => `${Math.round(v)}°`} {...axisProps} />
            <YAxis width={52} tickFormatter={fmt0} {...axisProps} axisLine={false} />
            <Tooltip content={<ChartTooltip labelFormatter={(l) => `${fmt1(l)} °C`} nameFormatter={(n) => MODEL_META[n]?.name || n} />} />
            {MODEL_ORDER.map((k) => <Line key={k} dataKey={k} name={k} stroke={modelHex(k)} strokeWidth={k === comparison.best_model ? 3 : 2} dot={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ModelLegend best={comparison.best_model} />
      <div className="grid grid-2" style={{ marginTop: 18 }}>
        <p className="muted">Linear Regression draws one straight line. The decision tree builds the curve out of flat steps. The forest averages many step functions into a smoother curve, and KNN follows its local neighbours, so it is slightly jumpy where training days are scarce.</p>
        <p className="muted">Outside the training range (beyond the edges of this chart), trees and KNN flatten out at the last values they saw, while Linear Regression keeps extending its line. None of them can be trusted far beyond the data.</p>
      </div>
    </Reveal>
  )
}

export function MetricsLab({ comparison }) {
  const [model, setModel] = useState(comparison.best_model)
  const [extra, setExtra] = useState(0)
  const residuals = useMemo(() => comparison.test_predictions_sample.map((r) => r.actual - r[model]), [comparison, model])
  const stats = useMemo(() => {
    const res = residuals.map((e, i) => (i === 0 ? e + extra : e))
    const mae = res.reduce((a, e) => a + Math.abs(e), 0) / res.length
    const rmse = Math.sqrt(res.reduce((a, e) => a + e * e, 0) / res.length)
    const actual = comparison.test_predictions_sample.map((r) => r.actual)
    const mean = actual.reduce((a, b) => a + b, 0) / actual.length
    const sst = actual.reduce((a, y) => a + (y - mean) ** 2, 0)
    const r2 = 1 - res.reduce((a, e) => a + e * e, 0) / sst
    return { mae, rmse, r2 }
  }, [residuals, extra, comparison])
  const base = useMemo(() => {
    const mae = residuals.reduce((a, e) => a + Math.abs(e), 0) / residuals.length
    const rmse = Math.sqrt(residuals.reduce((a, e) => a + e * e, 0) / residuals.length)
    return { mae, rmse }
  }, [residuals])

  const cards = [
    { k: 'MAE', v: fmt1(stats.mae), d: stats.mae - base.mae, f: 'mean( |actual − predicted| )', t: 'The average size of a mistake, in sales units. Every error counts in proportion to its size. "On a typical day we are off by about this much."' },
    { k: 'RMSE', v: fmt1(stats.rmse), d: stats.rmse - base.rmse, f: '√ mean( (actual − predicted)² )', t: 'Errors are squared before averaging, so large mistakes count much more. RMSE ≥ MAE always; a big gap between them means a few large misses.' },
    { k: 'R²', v: stats.r2.toFixed(3), f: '1 − Σ(error²) / Σ(actual − mean)²', t: 'The share of the day-to-day variation in sales that the model explains. 1 is perfect; 0 is no better than always predicting the average.' },
  ]
  return (
    <Reveal className="card">
      <div className="tabbar">
        <div className="stack-sm">
          <span className="card-title">Metrics lab</span>
          <span className="subtle">Live MAE, RMSE and R² on the {residuals.length} test days shown on the dashboard. Add a large error to one day and watch which metric reacts.</span>
        </div>
        <Segmented label="Model" value={model} onChange={setModel} options={MODEL_ORDER.map((k) => ({ value: k, label: MODEL_META[k].short }))} />
      </div>
      <div className="lab-slider">
        <label htmlFor="lab-x" className="field-label">Extra error on one day: <b>{fmt0(extra)}</b></label>
        <input id="lab-x" type="range" min={0} max={3000} step={50} value={extra} onChange={(e) => setExtra(Number(e.target.value))} className="plain-range" />
      </div>
      <div className="grid grid-3">
        {cards.map((c) => (
          <div key={c.k} className="metric-explain">
            <div className="row between"><span className="mono">{c.k}</span>{c.d != null && extra > 0 && <span className="badge pink-soft">+{fmt1(c.d)}</span>}</div>
            <b className="metric-big">{c.v}</b>
            <code className="formula">{c.f}</code>
            <p className="muted">{c.t}</p>
          </div>
        ))}
      </div>
      {extra > 0 && <p className="subtle" style={{ marginTop: 14 }}>One bad day out of {residuals.length} moved RMSE by {fmt1(stats.rmse - base.rmse)} but MAE by only {fmt1(stats.mae - base.mae)}. That's why we cleaned out the 50 impossible ~10× sales values before training.</p>}
    </Reveal>
  )
}

export function CrossValidation({ comparison }) {
  const [model, setModel] = useState(comparison.best_model)
  const m = comparison.models.find((x) => x.key === model)
  return (
    <Reveal className="card">
      <div className="tabbar">
        <div className="stack-sm">
          <span className="card-title">5-fold cross-validation</span>
          <span className="subtle">The {fmt0(comparison.split.train_rows)} training days are split into 5 folds. Each round trains on 4 folds and scores on the 5th, so every day is used for validation exactly once. The test set is never touched.</span>
        </div>
        <Segmented label="Model" value={model} onChange={setModel} options={MODEL_ORDER.map((k) => ({ value: k, label: MODEL_META[k].short }))} />
      </div>
      <div className="cv-grid">
        {m.cv.r2_folds.map((score, round) => (
          <motion.div key={round} className="cv-row" initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: round * 0.08 }}>
            <span className="mono">Round {round + 1}</span>
            <div className="cv-folds">
              {[0, 1, 2, 3, 4].map((f) => (
                <span key={f} className={`cv-fold ${f === round ? 'val' : ''}`} style={f === round ? { background: modelHex(model) } : undefined}>{f === round ? 'validate' : 'train'}</span>
              ))}
              <span className="cv-fold test">test set (held out)</span>
            </div>
            <b className="num">R² {score.toFixed(3)}</b>
          </motion.div>
        ))}
      </div>
      <p className="muted" style={{ marginTop: 16 }}>
        {m.name}: mean R² {m.cv.r2_mean.toFixed(3)} ± {m.cv.r2_std.toFixed(3)}. A small standard deviation means the score is stable and not a lucky split. The pipeline (imputer, scaler, encoder) is re-fitted inside each round, so the validation fold never leaks into preprocessing.
      </p>
    </Reveal>
  )
}

export function FitCurve({ comparison }) {
  const curve = comparison.insights.depth_curve
  const bestDepth = curve.reduce((a, b) => (b.cv_r2 > a.cv_r2 ? b : a))
  const knn = comparison.models.find((x) => x.key === 'knn')
  return (
    <Reveal className="card">
      <div className="card-head">
        <div className="stack-sm">
          <span className="card-title">Underfitting and overfitting, measured</span>
          <span className="subtle">Decision trees of depth 1–{curve.length} trained on the real data. Train R² keeps rising; cross-validated R² peaks and then falls.</span>
        </div>
      </div>
      <div className="chart-box tall">
        <ResponsiveContainer>
          <LineChart data={curve} margin={{ top: 16, right: 16, bottom: 18, left: 0 }}>
            <CartesianGrid {...gridProps} />
            <ReferenceArea x1={1} x2={4} fill="#c98216" fillOpacity={0.07} label={{ value: 'underfitting', position: 'insideTop', fill: '#8a5a10', fontSize: 12 }} />
            <ReferenceArea x1={Math.min(bestDepth.depth + 3, curve.length - 1)} x2={curve.length} fill="#e0308f" fillOpacity={0.06} label={{ value: 'overfitting', position: 'insideTop', fill: '#b5245f', fontSize: 12 }} />
            <XAxis dataKey="depth" type="number" domain={[1, curve.length]} ticks={curve.map((c) => c.depth).filter((d) => d % 2 === 1)} {...axisProps} label={{ value: 'max_depth', position: 'insideBottom', offset: -10 }} />
            <YAxis width={48} domain={[0.5, 1]} tickFormatter={(v) => v.toFixed(2)} {...axisProps} axisLine={false} />
            <Tooltip content={<ChartTooltip labelFormatter={(l) => `max_depth = ${l}`} valueFormatter={(v) => v.toFixed(3)} />} />
            <ReferenceLine x={bestDepth.depth} stroke="#1e3b2f" strokeOpacity={0.4} label={{ value: `best CV at depth ${bestDepth.depth}`, position: 'insideBottomRight', fill: 'rgba(30,59,47,.7)', fontSize: 12 }} />
            <Line dataKey="train_r2" name="Train R²" stroke="#1e3b2f" strokeWidth={2} dot={false} />
            <Line dataKey="cv_r2" name="Cross-validated R²" stroke="#ff3ea5" strokeWidth={3} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="legend"><span><i className="key" style={{ background: '#1e3b2f' }} />Train R²</span><span><i className="key" style={{ background: '#ff3ea5' }} />Cross-validated R²</span></div>
      <div className="grid grid-2" style={{ marginTop: 18 }}>
        <div className="concept"><b>Underfitting</b><p className="muted">The model is too simple to capture the pattern, so it is wrong on training and new data alike. A depth-1 tree reaches only R² {curve[0].cv_r2.toFixed(2)}, and Linear Regression only {fmtR2(comparison.models.find((x) => x.key === 'linear_regression').cv.r2_mean)}.</p></div>
        <div className="concept"><b>Overfitting</b><p className="muted">The model memorises noise in the training days. At depth {curve[curve.length - 1].depth} train R² is {curve[curve.length - 1].train_r2.toFixed(3)} but CV R² drops to {curve[curve.length - 1].cv_r2.toFixed(3)}. KNN shows the same pattern: train R² {fmtR2(knn.train.r2)} vs test {fmtR2(knn.test.r2)}.</p></div>
      </div>
    </Reveal>
  )
}

export function Scaling({ comparison }) {
  const s = comparison.insights.scaling_experiment
  return (
    <Reveal className="card">
      <div className="card-head"><span className="card-title">Why scaling matters for KNN</span></div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="stack-md">
          <p className="muted">KNN measures closeness with Euclidean distance. If one feature is measured in large numbers and another in small ones, the large one dominates the distance and the small one is effectively ignored. <code>StandardScaler</code> rescales each continuous feature to mean 0 and standard deviation 1, fitted on training data only.</p>
          <p className="muted">In this dataset Temperature and Humidity happen to have similar spreads, so the gain is modest. The real effect is on the 0/1 features (weekend and the rainfall indicators): without scaling, a whole unit of weekend counts the same as 1 °C, which is tiny next to a temperature spread of {fmt1(s.feature_spread[0].std)}. Scaling puts them on comparable footing.</p>
        </div>
        <div className="stack-md">
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Feature</th><th className="n">Raw std</th><th>Raw range</th></tr></thead>
              <tbody>{s.feature_spread.map((f) => <tr key={f.feature}><td className="mono">{f.feature}</td><td className="n">{fmt1(f.std)}</td><td>{f.range[0]} – {f.range[1]}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="scale-compare">
            <div><span className="subtle">With scaling</span><b>{fmtR2(s.scaled.cv_r2)}</b><span className="subtle">CV R² · RMSE {fmt1(s.scaled.cv_rmse)}</span></div>
            <div><span className="subtle">Without scaling</span><b>{fmtR2(s.unscaled.cv_r2)}</b><span className="subtle">CV R² · RMSE {fmt1(s.unscaled.cv_rmse)}</span></div>
          </div>
        </div>
      </div>
    </Reveal>
  )
}

export function Selection({ comparison }) {
  const sel = comparison.selection
  return (
    <Reveal className="card dark">
      <div className="card-head"><span className="card-title">Why {MODEL_META[sel.best_model].name} is the best model</span></div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="stack-md">
          <p className="muted">{sel.rule}</p>
          <p className="muted">Choosing by cross-validated error, not by the test score, keeps the test set as an honest final exam. {sel.test_agrees ? 'Here the test set agrees: the ranking on unseen days is exactly the same.' : 'Here the test ranking differs slightly from the CV ranking, which is a reminder that small differences can be noise.'}</p>
          <p className="subtle">{sel.cv_note}</p>
        </div>
        <ol className="select-list">
          {sel.ranking.map((k, i) => {
            const m = comparison.models.find((x) => x.key === k)
            return (
              <li key={k}>
                <span className="mono">{i + 1}</span>
                <span className="swatch" style={{ background: modelHex(k) }} />
                <span>{m.name}</span>
                <b className="num">CV RMSE {fmt1(m.cv.rmse_mean)}</b>
              </li>
            )
          })}
        </ol>
      </div>
    </Reveal>
  )
}

export function Importances({ comparison }) {
  const feats = comparison.features
  const imp = comparison.insights.permutation_importance
  const max = Math.max(...MODEL_ORDER.flatMap((k) => imp[k].map((r) => r.rmse_increase)))
  return (
    <Reveal className="card">
      <div className="card-head"><div className="stack-sm"><span className="card-title">What each model relies on</span><span className="subtle">Permutation importance on the test set: how much RMSE rises when one feature's values are shuffled</span></div></div>
      <div className="table-wrap">
        <table className="data imp-table">
          <thead><tr><th>Feature</th>{MODEL_ORDER.map((k) => <th key={k}>{MODEL_META[k].short}</th>)}</tr></thead>
          <tbody>
            {feats.map((f) => (
              <tr key={f}>
                <td className="mono">{f}</td>
                {MODEL_ORDER.map((k) => {
                  const v = imp[k].find((r) => r.feature === f)?.rmse_increase ?? 0
                  return (
                    <td key={k}>
                      <span className="imp-cell"><i style={{ width: `${Math.max(2, (v / max) * 100)}%`, background: modelHex(k) }} /><b className="num">+{fmt0(v)}</b></span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Reveal>
  )
}
