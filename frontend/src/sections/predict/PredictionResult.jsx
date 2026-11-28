import { motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, ArrowRight, BrainCircuit, CheckCircle2, GitBranch, Info, Network, Scale, Trees, Trophy } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip, axisProps, gridProps } from '../../components/ChartTooltip'
import { ModelLegend } from '../../components/ModelLegend'
import { Reveal } from '../../components/Reveal'
import { useCountUp } from '../../hooks/useCountUp'
import { MODEL_META, MODEL_ORDER, modelHex } from '../../utils/models'
import { fmt0, fmt1, ordinal, signed } from '../../utils/format'

const DEMAND_COPY = {
  LOW: 'Bottom third of training days',
  MODERATE: 'Middle third of training days',
  HIGH: 'Top third of training days',
}

function DemandMeter({ demand }) {
  const p = demand.percentile
  return (
    <div className="demand-meter" aria-label={`Predicted sales are at the ${ordinal(p)} percentile of training days`}>
      <div className="dm-track">
        <span className="dm-zone" style={{ left: 0, width: '33.33%' }}>LOW</span>
        <span className="dm-zone" style={{ left: '33.33%', width: '33.34%' }}>MODERATE</span>
        <span className="dm-zone" style={{ left: '66.67%', width: '33.33%' }}>HIGH</span>
        <motion.span className="dm-marker" initial={{ left: '0%' }} animate={{ left: `${p}%` }} transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1], delay: 0.3 }} />
      </div>
      <div className="dm-scale">
        <span>{fmt0(demand.thresholds.low_max)}</span>
        <span>{fmt0(demand.thresholds.high_min)}</span>
      </div>
    </div>
  )
}

function ResultHero({ result }) {
  const value = useCountUp(result.best_model.prediction, { duration: 1.8 })
  const best = result.predictions.find((p) => p.is_best)
  const d = result.demand
  return (
    <div className="card dark result-hero">
      <div className="result-hero-main">
        <span className="eyebrow">Predicted sales</span>
        <div className="result-number" aria-live="polite">{fmt0(value)}</div>
        <p className="result-unit">Predicted <span className="mono">{result.target}</span> for one day. The dataset doesn't name a currency, so this is shown in the dataset's own units.</p>
        <div className="row wrap" style={{ gap: 10 }}>
          <span className={`demand-pill big d-${d.level}`}>{d.level} demand</span>
          <span className="badge on-dark"><Trophy size={14} /> {result.best_model.name}</span>
          <span className="badge on-dark">Typical error ± {fmt0(best.test_mae)} (test MAE)</span>
        </div>
      </div>
      <div className="result-hero-side">
        <div className="stack-sm">
          <span className="subtle">Expected demand</span>
          <b className="demand-big">{d.level}</b>
          <span className="muted" style={{ fontSize: 14 }}>{DEMAND_COPY[d.level]}. This forecast is higher than {fmt0(d.percentile)}% of the days in the training data.</span>
        </div>
        <DemandMeter demand={d} />
        <p className="subtle" style={{ fontSize: 12.5 }}>{d.basis}</p>
      </div>
    </div>
  )
}

function ModelBars({ result }) {
  const reduce = useReducedMotion()
  const max = Math.max(...result.predictions.map((p) => p.prediction)) * 1.12
  const ordered = MODEL_ORDER.map((k) => result.predictions.find((p) => p.key === k))
  const median = result.agreement.median
  return (
    <div className="card">
      <div className="card-head">
        <div className="stack-sm">
          <span className="card-title">Prediction from each model</span>
          <span className="subtle">Same inputs, four different learning methods. The line marks the median of the four.</span>
        </div>
      </div>
      <div className="mbars" role="table" aria-label="Predictions by model">
        {ordered.map((p, i) => (
          <div className={`mbar ${p.is_best ? 'best' : ''}`} key={p.key} role="row">
            <div className="mbar-name" role="cell">
              <span className="swatch" style={{ background: modelHex(p.key) }} />
              <span>{p.name}</span>
              {p.is_best && <span className="badge pink-soft">best</span>}
            </div>
            <div className="mbar-track" role="cell">
              <span className="mbar-median" style={{ left: `${(median / max) * 100}%` }} />
              <motion.span className="mbar-fill" style={{ background: modelHex(p.key) }}
                initial={reduce ? false : { width: 0 }} animate={{ width: `${(p.prediction / max) * 100}%` }}
                transition={{ duration: 1.1, delay: 0.15 + i * 0.12, ease: [0.16, 1, 0.3, 1] }} />
            </div>
            <div className="mbar-val num" role="cell">
              <b>{fmt0(p.prediction)}</b>
              <small>{signed(p.prediction - median)} vs median</small>
            </div>
          </div>
        ))}
      </div>
      <div className="mbar-foot subtle">
        Test RMSE per model: {ordered.map((p) => `${MODEL_META[p.key].short} ${fmt1(p.test_rmse)}`).join(' · ')}
      </div>
    </div>
  )
}

function Agreement({ agreement, predictions }) {
  const icon = agreement.level === 'strong' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />
  const title = { strong: 'Models agree', partial: 'Models partly agree', disagree: 'Models disagree' }[agreement.level]
  const outlier = predictions.find((p) => p.key === agreement.outlier_model)
  return (
    <div className="card agreement">
      <div className={`agree-head a-${agreement.level}`}>{icon}<span className="card-title">{title}</span></div>
      <p className="muted">{agreement.message} {agreement.detail}</p>
      {agreement.consensus && <div className="callout pink"><CheckCircle2 size={16} />{agreement.consensus}</div>}
      <dl className="kv">
        <dt>Spread (max − min)</dt><dd>{fmt0(agreement.spread)}</dd>
        <dt>Spread without {outlier?.name}</dt><dd>{fmt0(agreement.spread_without_outlier)}</dd>
        <dt>Best model test RMSE</dt><dd>{fmt1(agreement.best_test_rmse)}</dd>
        <dt>Spread ÷ RMSE</dt><dd>{agreement.spread_vs_rmse}×</dd>
      </dl>
      <p className="subtle" style={{ fontSize: 12.5 }}><Info size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> {agreement.rule}</p>
    </div>
  )
}

function TemperatureCurve({ result }) {
  const temp = result.inputs.Temperature
  const best = result.best_model.key
  const curve = result.temperature_curve
  if (!curve?.length) return null
  return (
    <div className="card">
      <div className="card-head">
        <div className="stack-sm">
          <span className="card-title">What if the temperature changed?</span>
          <span className="subtle">Each model's prediction across the training temperature range, with humidity, rain and day type held at your values.</span>
        </div>
      </div>
      <div className="chart-box tall">
        <ResponsiveContainer>
          <LineChart data={curve} margin={{ top: 10, right: 16, bottom: 6, left: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => `${Math.round(v)}°`} {...axisProps} />
            <YAxis width={52} tickFormatter={fmt0} {...axisProps} axisLine={false} />
            <Tooltip content={<ChartTooltip labelFormatter={(l) => `${fmt1(l)} °C`} nameFormatter={(n) => MODEL_META[n]?.name || n} />} />
            <ReferenceLine x={temp} stroke="#1e3b2f" strokeOpacity={0.35} label={{ value: `your input ${temp}°C`, position: 'insideTopLeft', fill: 'rgba(30,59,47,.6)', fontSize: 12 }} />
            {MODEL_ORDER.map((k) => (
              <Line key={k} dataKey={k} name={k} stroke={modelHex(k)} strokeWidth={k === best ? 3 : 2} dot={false} isAnimationActive animationDuration={1400} />
            ))}
            <ReferenceDot x={temp} y={result.best_model.prediction} r={6} fill={modelHex(best)} stroke="#fbf6ea" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ModelLegend best={best} />
    </div>
  )
}

function Explanation({ result }) {
  return (
    <div className="card tint explain">
      <div className="card-head"><span className="card-title">Why this number</span></div>
      <ol className="explain-list">
        {result.explanation.map((line, i) => (
          <motion.li key={i} initial={{ opacity: 0, x: -12 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
            <span className="mono">{String(i + 1).padStart(2, '0')}</span>{line}
          </motion.li>
        ))}
      </ol>
      <p className="subtle">These are averages from the training data. They describe the patterns the models learned; they are not causal claims.</p>
    </div>
  )
}

function LinearInternals({ ex }) {
  const total = ex.intercept + ex.contributions.reduce((a, c) => a + c.value, 0)
  const maxAbs = Math.max(...ex.contributions.map((c) => Math.abs(c.value)), 1)
  return (
    <div className="internal">
      <p className="subtle">Starts at the intercept and adds one term per feature (coefficient × scaled input).</p>
      <div className="wf">
        <div className="wf-row"><span>Intercept</span><span className="wf-bar-wrap" /><b className="num">{fmt0(ex.intercept)}</b></div>
        {ex.contributions.map((c) => (
          <div className="wf-row" key={c.feature}>
            <span className="mono">{c.feature.replace('Rainfall_Intensity_', 'Rain = ')}</span>
            <span className="wf-bar-wrap">
              <span className={`wf-bar ${c.value < 0 ? 'neg' : 'pos'}`} style={{ width: `${(Math.abs(c.value) / maxAbs) * 50}%`, [c.value < 0 ? 'right' : 'left']: '50%' }} />
            </span>
            <b className="num">{signed(c.value)}</b>
          </div>
        ))}
        <div className="wf-row total"><span>Prediction</span><span className="wf-bar-wrap" /><b className="num">{fmt0(total)}</b></div>
      </div>
    </div>
  )
}

function TreeInternals({ ex }) {
  return (
    <div className="internal">
      <p className="subtle">The path this day took through the tree: {ex.depth} yes/no questions, ending in a leaf of {fmt0(ex.leaf_samples)} training days.</p>
      <div className="tree-path">
        {ex.rules.map((r, i) => (
          <span key={i} className="rule-chip"><span className="mono">{i + 1}</span>{r}</span>
        ))}
        <span className="rule-chip leaf"><ArrowRight size={13} /> leaf average {fmt0(ex.leaf_value)}</span>
      </div>
    </div>
  )
}

function ForestInternals({ ex }) {
  return (
    <div className="internal">
      <p className="subtle">{ex.n_trees} trees each give an answer; the forest averages them ({fmt0(ex.mean)}). 80% of trees fall between {fmt0(ex.p10)} and {fmt0(ex.p90)}.</p>
      <div className="chart-box short">
        <ResponsiveContainer>
          <BarChart data={ex.histogram} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="mid" tickFormatter={fmt0} {...axisProps} interval="preserveStartEnd" minTickGap={24} />
            <YAxis width={30} allowDecimals={false} {...axisProps} axisLine={false} />
            <Tooltip content={<ChartTooltip labelFormatter={(l) => `≈ ${fmt0(l)}`} nameFormatter={() => 'Trees'} />} />
            <ReferenceLine x={ex.histogram.reduce((a, b) => (Math.abs(b.mid - ex.mean) < Math.abs(a.mid - ex.mean) ? b : a)).mid} stroke="#1e3b2f" strokeOpacity={0.4} />
            <Bar dataKey="count" name="Trees" fill={modelHex('random_forest')} radius={[4, 4, 0, 0]} maxBarSize={24} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="subtle" style={{ fontSize: 12.5 }}>{ex.note}</p>
    </div>
  )
}

function KnnInternals({ ex, target }) {
  return (
    <div className="internal">
      <p className="subtle">The {ex.k} most similar training days after scaling (weights: {ex.weights}). Their plain average is {fmt0(ex.neighbors_mean)}.</p>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th className="n">Temp</th><th className="n">Humid.</th><th>Day</th><th>Rain</th><th className="n">Dist.</th><th className="n">Sales</th></tr></thead>
          <tbody>
            {ex.neighbors.slice(0, 6).map((n, i) => (
              <tr key={i}>
                <td className="n">{n.Temperature == null ? <span className="null">imputed</span> : fmt1(n.Temperature)}</td>
                <td className="n">{n.Humidity == null ? <span className="null">imputed</span> : fmt0(n.Humidity)}</td>
                <td>{n.Is_Weekend ? 'Weekend' : 'Weekday'}</td>
                <td>{n.Rainfall_Intensity}</td>
                <td className="n">{n.distance.toFixed(3)}</td>
                <td className="n"><b>{fmt0(n[target])}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Internals({ result }) {
  const ex = result.model_explanations
  const items = [
    { key: 'linear_regression', icon: Scale, body: <LinearInternals ex={ex.linear_regression} /> },
    { key: 'decision_tree', icon: GitBranch, body: <TreeInternals ex={ex.decision_tree} /> },
    { key: 'random_forest', icon: Trees, body: <ForestInternals ex={ex.random_forest} /> },
    { key: 'knn', icon: Network, body: <KnnInternals ex={ex.knn} target={result.target} /> },
  ]
  return (
    <div className="grid grid-2">
      {items.map(({ key, icon: Icon, body }, i) => {
        const p = result.predictions.find((x) => x.key === key)
        return (
          <Reveal key={key} delay={i * 0.06} className="card internal-card">
            <div className="card-head">
              <div className="row">
                <span className="model-icon" style={{ '--c': modelHex(key) }}><Icon size={18} /></span>
                <div className="stack-sm">
                  <span className="card-title">{MODEL_META[key].name}</span>
                  <span className="subtle">predicts {fmt0(p.prediction)}</span>
                </div>
              </div>
              {p.is_best && <span className="badge pink">best model</span>}
            </div>
            {body}
          </Reveal>
        )
      })}
    </div>
  )
}

export function PredictionResult({ result }) {
  const inputs = result.inputs
  return (
    <motion.div className="result" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>
      <ResultHero result={result} />
      {result.warnings?.length > 0 && result.warnings.map((w) => (
        <div key={w} className="callout warn" style={{ marginTop: 16 }}><AlertTriangle size={16} />{w}</div>
      ))}
      <div className="input-echo">
        <span className="eyebrow plain">Input parameters</span>
        {Object.entries(inputs).map(([k, v]) => (
          <span className="badge outline" key={k}><span className="mono">{k}</span> {k === 'Is_Weekend' ? (v ? '1 (weekend)' : '0 (weekday)') : String(v)}</span>
        ))}
      </div>
      <div className="grid result-grid">
        <ModelBars result={result} />
        <Agreement agreement={result.agreement} predictions={result.predictions} />
      </div>
      <div className="grid result-grid-2">
        <TemperatureCurve result={result} />
        <Explanation result={result} />
      </div>
      <div className="section-head" style={{ marginTop: 56 }}>
        <div className="stack">
          <span className="eyebrow">Inside the models</span>
          <h2 className="display h3">How each model reached its answer</h2>
        </div>
        <a href="#/learn" className="btn ghost sm"><BrainCircuit size={16} /> Learn how they work</a>
      </div>
      <Internals result={result} />
    </motion.div>
  )
}
