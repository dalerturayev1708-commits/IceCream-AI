import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, ErrorBar, LabelList, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from 'recharts'
import { ChartTooltip, axisProps, gridProps } from '../../components/ChartTooltip'
import { Segmented } from '../../components/Segmented'
import { Reveal } from '../../components/Reveal'
import { MODEL_META, MODEL_ORDER, modelHex } from '../../utils/models'
import { fmt0, fmt1, fmtR2 } from '../../utils/format'

export function Ranking({ comparison }) {
  const [open, setOpen] = useState(comparison.best_model)
  return (
    <div className="rank-list">
      {comparison.ranking.map((r) => {
        const m = comparison.models.find((x) => x.key === r.key)
        const isOpen = open === r.key
        return (
          <div key={r.key}>
            <button className={`rank-item ${r.rank === 1 ? 'best' : ''}`} onClick={() => setOpen(isOpen ? null : r.key)} aria-expanded={isOpen}>
              <span className="rank-n">{r.rank}</span>
              <span className="m-name"><span className="swatch" style={{ background: modelHex(r.key) }} />{r.name}</span>
              <span className="cell"><small>RMSE</small><b>{fmt1(r.rmse)}</b></span>
              <span className="cell"><small>MAE</small><b>{fmt1(r.mae)}</b></span>
              <span className="cell hide-sm"><small>R²</small><b>{fmtR2(r.r2)}</b></span>
              <span className="cell hide-sm"><small>CV R²</small><b>{fmtR2(r.cv_r2_mean)} ± {r.cv_r2_std.toFixed(3)}</b></span>
              <motion.span className="chev" animate={{ rotate: isOpen ? 90 : 0 }}><ChevronRight size={18} /></motion.span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35 }} style={{ overflow: 'hidden' }}>
                  <div className="rank-detail">
                    <div className="pill-list">
                      <span className="badge outline">{m.family}</span>
                      {Object.entries(m.hyperparameters).map(([k, v]) => <span key={k} className="badge"><span className="mono">{k}</span>&nbsp;{String(v)}</span>)}
                      <span className="badge outline">{r.rank === 1 ? 'best RMSE' : `RMSE +${r.rmse_vs_best_pct}% vs best`}</span>
                    </div>
                    <p>
                      Train R² {fmtR2(m.train.r2)} vs test R² {fmtR2(m.test.r2)} (gap {r.overfit_gap_r2.toFixed(3)}).
                      {' '}Cross-validated RMSE {fmt1(m.cv.rmse_mean)} ± {fmt1(m.cv.rmse_std)} across {m.cv.folds} folds.
                      {m.search && ` GridSearchCV compared ${m.search.candidates} settings; fitted in ${m.fit_seconds}s.`}
                      {r.overfit_gap_r2 > 0.03 && ' The train–test gap shows some memorisation of the training days.'}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

function MetricChart({ title, note, data, dataKey, format, errorKey, domain, tickFormat }) {
  return (
    <div className="card metric-card">
      <div className="card-head">
        <div className="stack-sm"><span className="card-title">{title}</span><span className="subtle">{note}</span></div>
      </div>
      <div className="chart-box short">
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 58, bottom: 0, left: 0 }} barCategoryGap="28%">
            <CartesianGrid {...gridProps} horizontal={false} vertical />
            <XAxis type="number" domain={domain || [0, 'auto']} tickFormatter={tickFormat || format} {...axisProps} />
            <YAxis type="category" dataKey="short" width={64} {...axisProps} axisLine={false} />
            <Tooltip cursor={{ fill: 'rgba(30,59,47,0.05)' }} content={<ChartTooltip labelFormatter={(l, p) => p?.[0]?.payload?.name} valueFormatter={(v, p) => (errorKey ? `${format(v)} ± ${p.payload[errorKey].toFixed(3)}` : format(v))} nameFormatter={() => title} />} />
            <Bar dataKey={dataKey} radius={[0, 4, 4, 0]} maxBarSize={24} animationDuration={1200}>
              {data.map((d) => <Cell key={d.key} fill={modelHex(d.key)} />)}
              {errorKey && <ErrorBar dataKey={errorKey} width={6} strokeWidth={1.5} stroke="#1e3b2f" direction="x" />}
              <LabelList dataKey={dataKey} position="right" formatter={format} style={{ fontSize: 12.5, fontWeight: 650, fill: '#1e3b2f' }} offset={errorKey ? 20 : 8} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function MetricCharts({ comparison }) {
  const data = MODEL_ORDER.map((k) => {
    const m = comparison.models.find((x) => x.key === k)
    return { key: k, name: m.name, short: MODEL_META[k].short, mae: m.test.mae, rmse: m.test.rmse, r2: m.test.r2, cv: m.cv.r2_mean, cvStd: m.cv.r2_std }
  })
  return (
    <div className="grid grid-2">
      <Reveal><MetricChart title="MAE" note="Mean absolute error on the test set · lower is better" data={data} dataKey="mae" format={fmt1} tickFormat={fmt0} /></Reveal>
      <Reveal delay={0.05}><MetricChart title="RMSE" note="Root mean squared error on the test set · lower is better" data={data} dataKey="rmse" format={fmt1} tickFormat={fmt0} /></Reveal>
      <Reveal delay={0.1}><MetricChart title="R²" note="Share of variance explained on the test set · higher is better" data={data} dataKey="r2" format={(v) => Number(v).toFixed(3)} domain={[0, 1]} /></Reveal>
      <Reveal delay={0.15}><MetricChart title="CV R² mean" note="5-fold cross-validation on training data · whiskers = ±1 std" data={data} dataKey="cv" errorKey="cvStd" format={(v) => Number(v).toFixed(3)} domain={[0, 1]} /></Reveal>
    </div>
  )
}

export function PredVsActual({ comparison }) {
  const [model, setModel] = useState(comparison.best_model)
  const pts = comparison.test_predictions_sample.map((r) => ({ actual: r.actual, predicted: r[model] }))
  const max = Math.ceil(Math.max(...comparison.test_predictions_sample.map((r) => Math.max(r.actual, ...MODEL_ORDER.map((k) => r[k])))) / 250) * 250
  const resid = comparison.residual_histograms[model]
  const m = comparison.models.find((x) => x.key === model)
  return (
    <div className="card">
      <div className="tabbar">
        <div className="stack-sm">
          <span className="card-title">Predicted vs actual on unseen test days</span>
          <span className="subtle">350 random test days. Points on the diagonal are perfect predictions.</span>
        </div>
        <Segmented label="Model" value={model} onChange={setModel} options={MODEL_ORDER.map((k) => ({ value: k, label: MODEL_META[k].short }))} />
      </div>
      <div className="pva">
        <div className="chart-box tall">
          <ResponsiveContainer>
            <ScatterChart margin={{ top: 10, right: 16, bottom: 18, left: 4 }}>
              <CartesianGrid {...gridProps} vertical />
              <XAxis type="number" dataKey="actual" name="Actual" domain={[0, max]} tickFormatter={fmt0} {...axisProps} label={{ value: 'Actual sales', position: 'insideBottom', offset: -10 }} />
              <YAxis type="number" dataKey="predicted" name="Predicted" domain={[0, max]} tickFormatter={fmt0} width={52} {...axisProps} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: max, y: max }]} stroke="#1e3b2f" strokeOpacity={0.4} />
              <Tooltip cursor={{ strokeDasharray: '0' }} content={<ChartTooltip title={MODEL_META[model].name} nameFormatter={(n) => n} />} />
              <Scatter data={pts} fill={modelHex(model)} fillOpacity={0.55} isAnimationActive animationDuration={700} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <div className="pva-side">
          <div className="stack-sm">
            <span className="subtle">{MODEL_META[model].name} · test set</span>
            <dl className="kv">
              <dt>MAE</dt><dd>{fmt1(m.test.mae)}</dd>
              <dt>RMSE</dt><dd>{fmt1(m.test.rmse)}</dd>
              <dt>R²</dt><dd>{fmtR2(m.test.r2)}</dd>
            </dl>
          </div>
          <div>
            <span className="subtle">Residuals (actual − predicted)</span>
            <div className="chart-box short">
              <ResponsiveContainer>
                <BarChart data={resid} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={1}>
                  <XAxis dataKey="mid" tickFormatter={fmt0} {...axisProps} interval={4} />
                  <YAxis hide />
                  <ReferenceLine x={resid.reduce((a, b) => (Math.abs(b.mid) < Math.abs(a.mid) ? b : a)).mid} stroke="#1e3b2f" strokeOpacity={0.4} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `error ≈ ${fmt0(l)}`} nameFormatter={() => 'Test days'} />} />
                  <Bar dataKey="count" fill={modelHex(model)} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function CvTable({ comparison }) {
  const folds = comparison.models[0].cv.r2_folds.map((_, i) => i)
  return (
    <div className="card">
      <div className="card-head">
        <div className="stack-sm">
          <span className="card-title">Cross-validation, fold by fold</span>
          <span className="subtle">R² on each held-out fold of the training set. Small spread means the score doesn't depend on which days were held out.</span>
        </div>
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr><th>Model</th>{folds.map((f) => <th key={f} className="n">Fold {f + 1}</th>)}<th className="n">Mean</th><th className="n">Std</th><th className="n">CV RMSE</th></tr>
          </thead>
          <tbody>
            {MODEL_ORDER.map((k) => {
              const m = comparison.models.find((x) => x.key === k)
              return (
                <tr key={k}>
                  <td><span className="row" style={{ gap: 8 }}><span className="swatch" style={{ background: modelHex(k) }} />{m.name}</span></td>
                  {m.cv.r2_folds.map((v, i) => <td key={i} className="n">{v.toFixed(3)}</td>)}
                  <td className="n"><b>{m.cv.r2_mean.toFixed(3)}</b></td>
                  <td className="n">{m.cv.r2_std.toFixed(4)}</td>
                  <td className="n">{fmt1(m.cv.rmse_mean)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="subtle" style={{ marginTop: 14 }}>{comparison.selection.cv_note}</p>
    </div>
  )
}
