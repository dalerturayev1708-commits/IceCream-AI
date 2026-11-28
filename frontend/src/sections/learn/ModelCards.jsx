import { useEffect, useState } from 'react'
import { GitBranch, LoaderCircle, Network, Scale, Trees } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from 'recharts'
import { ChartTooltip, axisProps, gridProps } from '../../components/ChartTooltip'
import { Reveal } from '../../components/Reveal'
import { api } from '../../services/api'
import { useDebounced } from '../../hooks/useDebounced'
import { modelHex } from '../../utils/models'
import { fmt0, fmt1, fmtR2, signed } from '../../utils/format'

function ModelCard({ k, icon: Icon, title, kicker, metrics, children, plain }) {
  return (
    <Reveal className="card model-card">
      <div className="model-card-head">
        <span className="model-icon lg" style={{ '--c': modelHex(k) }}><Icon size={22} /></span>
        <div className="stack-sm">
          <span className="eyebrow plain">{kicker}</span>
          <h3 className="display h3">{title}</h3>
        </div>
        <div className="model-card-metrics">
          <span><small>Test RMSE</small><b>{fmt1(metrics.test.rmse)}</b></span>
          <span><small>Test R²</small><b>{fmtR2(metrics.test.r2)}</b></span>
        </div>
      </div>
      <p className="plain">{plain}</p>
      {children}
    </Reveal>
  )
}

function TreeNode({ node, depth = 0 }) {
  if (node.leaf) {
    return (
      <div className="tnode leaf">
        <b>{fmt0(node.value)}</b>
        <span>{fmt0(node.samples)} days{node.truncated ? ' · continues' : ''}</span>
      </div>
    )
  }
  return (
    <div className="tbranch">
      <div className={`tnode ${depth === 0 ? 'root' : ''}`}>
        <b>{node.kind === 'threshold' ? `${node.feature} ≤ ${node.threshold}?` : node.kind === 'category' ? `${node.feature} = ${node.level}?` : `${node.feature} = 1?`}</b>
        <span>{fmt0(node.samples)} days · avg {fmt0(node.value)}</span>
      </div>
      <div className="tchildren">
        <div className="tchild"><span className="tedge">{node.kind === 'threshold' ? 'yes' : 'no'}</span><TreeNode node={node.left} depth={depth + 1} /></div>
        <div className="tchild"><span className="tedge">{node.kind === 'threshold' ? 'no' : 'yes'}</span><TreeNode node={node.right} depth={depth + 1} /></div>
      </div>
    </div>
  )
}

function KnnPlayground({ dataset, k }) {
  const temp = dataset.feature_schema.find((f) => f.role === 'temperature')
  const [t, setT] = useState(12)
  const q = useDebounced(t, 250)
  const [res, setRes] = useState(null)
  useEffect(() => {
    let alive = true
    api.predict({ temperature: q, humidity: 65, is_weekend: false, rainfall_intensity: 'None' }).then((r) => alive && setRes(r)).catch(() => {})
    return () => { alive = false }
  }, [q])
  const nb = res?.model_explanations?.knn?.neighbors?.map((n) => ({ x: n.Temperature, y: n[dataset.target] })).filter((p) => p.x != null) || []
  const knnPred = res?.predictions?.find((p) => p.key === 'knn')?.prediction
  return (
    <div className="knn-play">
      <div className="row between wrap">
        <label htmlFor="knn-t" className="field-label">Query day: {t}°C · 65% humidity · weekday · no rain</label>
        {!res && <LoaderCircle size={15} className="spin" />}
      </div>
      <input id="knn-t" type="range" min={Math.floor(temp.min)} max={Math.ceil(temp.max)} value={t} onChange={(e) => setT(Number(e.target.value))} className="plain-range" />
      <div className="chart-box">
        <ResponsiveContainer>
          <ComposedChart margin={{ top: 10, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis type="number" dataKey="x" domain={[Math.floor(temp.min), Math.ceil(temp.max)]} tickFormatter={(v) => `${v}°`} {...axisProps} allowDuplicatedCategory={false} />
            <YAxis type="number" dataKey="y" width={48} tickFormatter={fmt0} {...axisProps} axisLine={false} />
            <Tooltip content={<ChartTooltip labelFormatter={() => ''} valueFormatter={(v, p) => (p.dataKey === 'x' ? `${fmt1(v)}°C` : fmt0(v))} />} />
            <Scatter data={dataset.scatter[temp.name]} name="Training day" fill="#1e3b2f" fillOpacity={0.1} isAnimationActive={false} />
            <Scatter data={nb} name="Nearest neighbour" fill={modelHex('knn')} isAnimationActive={false} />
            <ReferenceLine x={t} stroke={modelHex('knn')} strokeOpacity={0.5} />
            {knnPred != null && <ReferenceLine y={knnPred} stroke="#ff3ea5" strokeWidth={2} label={{ value: `KNN predicts ${fmt0(knnPred)}`, position: 'insideTopRight', fill: '#1e3b2f', fontSize: 12 }} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="legend">
        <span><i className="swatch" style={{ background: 'rgba(30,59,47,.25)' }} />Sample of training days</span>
        <span><i className="swatch" style={{ background: modelHex('knn') }} />The {k} nearest neighbours (after scaling all features)</span>
        <span><i className="key" style={{ background: '#ff3ea5' }} />Weighted average = prediction</span>
      </div>
    </div>
  )
}

export function ModelCards({ comparison, dataset }) {
  const ins = comparison.insights
  const m = (k) => comparison.models.find((x) => x.key === k)
  const tempName = dataset.feature_schema.find((f) => f.role === 'temperature')?.name
  const lrCurve = ins.response_curves[tempName].map((p) => ({ x: p.x, lr: p.linear_regression }))
  const bins = dataset.binned_target[tempName].map((b) => ({ x: b.x, actual: b.mean }))
  const lr = ins.linear_regression
  const rf = ins.random_forest
  const tree = ins.decision_tree
  const scale = ins.scaling_experiment

  return (
    <div className="stack-md" style={{ gap: 24 }}>
      <ModelCard k="linear_regression" icon={Scale} kicker="Model 1 · parametric" title="Linear Regression" metrics={m('linear_regression')}
        plain="Linear Regression finds one weight per feature so that intercept + weight × feature (added up) is as close as possible to the real sales, by minimising squared error. It is fast and easy to read, but it can only draw straight lines (or flat planes) through the data.">
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <div>
            <span className="subtle">Learned weights, in real units</span>
            <div className="table-wrap" style={{ marginTop: 8 }}>
              <table className="data">
                <thead><tr><th>Feature</th><th className="n">Effect on sales</th><th>Meaning</th></tr></thead>
                <tbody>
                  <tr><td className="mono">intercept</td><td className="n">{fmt0(lr.intercept)}</td><td>baseline (average temperature/humidity, weekday, no rain)</td></tr>
                  {lr.coefficients.map((c) => (
                    <tr key={c.feature}><td className="mono">{c.feature.replace('Rainfall_Intensity_', 'Rain=')}</td><td className="n">{signed(c.per_unit, 1)}</td><td>{c.unit_note}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <span className="subtle">The straight line vs the real U-shape (temperature only, other inputs typical)</span>
            <div className="chart-box">
              <ResponsiveContainer>
                <ComposedChart margin={{ top: 10, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis type="number" dataKey="x" domain={['dataMin', 'dataMax']} tickFormatter={(v) => `${Math.round(v)}°`} {...axisProps} allowDuplicatedCategory={false} />
                  <YAxis width={48} tickFormatter={fmt0} {...axisProps} axisLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => `${fmt1(l)} °C`} />} />
                  <Line data={bins} dataKey="actual" name="Actual average" stroke="#1e3b2f" strokeWidth={2} dot={{ r: 3 }} type="monotone" />
                  <Line data={lrCurve} dataKey="lr" name="Linear Regression" stroke={modelHex('linear_regression')} strokeWidth={3} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="legend"><span><i className="key" style={{ background: '#1e3b2f' }} />Actual average sales</span><span><i className="key" style={{ background: modelHex('linear_regression') }} />Linear Regression</span></div>
          </div>
        </div>
        <p className="muted">That is why it comes last here (R² {fmtR2(m('linear_regression').test.r2)}): the true pattern bends, and a single slope of {signed(lr.coefficients[0].per_unit, 1)} per °C averages the cold-day and hot-day effects into one compromise. This is <b>underfitting</b>.</p>
      </ModelCard>

      <ModelCard k="decision_tree" icon={GitBranch} kicker="Model 2 · rules" title="Decision Tree" metrics={m('decision_tree')}
        plain={`A decision tree asks a series of yes/no questions about the features, always choosing the split that reduces the error the most. Each final box (leaf) predicts the average sales of the training days that ended up there. The tuned tree is ${tree.depth} levels deep with ${tree.leaves} leaves. Below are its first three levels, read directly from the trained model.`}>
        <div className="tree-scroll"><TreeNode node={tree.root} /></div>
        <p className="muted">Notice that the very first question is about temperature, and that both branches later split on temperature again. That is how a tree builds the U-shape out of steps. Tuned settings: {Object.entries(m('decision_tree').hyperparameters).map(([k, v]) => `${k}=${v}`).join(', ')}.</p>
      </ModelCard>

      <ModelCard k="random_forest" icon={Trees} kicker="Model 3 · ensemble" title="Random Forest" metrics={m('random_forest')}
        plain={`A random forest trains ${rf.n_estimators} decision trees, each on a random bootstrap sample of the training days. Every tree makes slightly different mistakes, and averaging them cancels much of that noise. One tree is sensitive to which days it saw; the average of ${rf.n_estimators} trees is far more stable.`}>
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <div>
            <span className="subtle">What the forest relies on: permutation importance (increase in test RMSE when a feature is shuffled)</span>
            <div className="chart-box short">
              <ResponsiveContainer>
                <BarChart data={ins.permutation_importance.random_forest} layout="vertical" margin={{ top: 4, right: 54, bottom: 0, left: 0 }}>
                  <CartesianGrid {...gridProps} horizontal={false} vertical />
                  <XAxis type="number" tickFormatter={fmt0} {...axisProps} />
                  <YAxis type="category" dataKey="feature" width={130} {...axisProps} axisLine={false} />
                  <Tooltip content={<ChartTooltip valueFormatter={(v) => `+${fmt1(v)} RMSE`} nameFormatter={() => 'Importance'} />} />
                  <Bar dataKey="rmse_increase" fill={modelHex('random_forest')} radius={[0, 4, 4, 0]} maxBarSize={22}>
                    <LabelList dataKey="rmse_increase" position="right" formatter={(v) => `+${fmt0(v)}`} style={{ fontSize: 12, fontWeight: 650, fill: '#1e3b2f' }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <dl className="kv big-kv">
            <dt>Trees</dt><dd>{rf.n_estimators}</dd>
            <dt>Average tree depth</dt><dd>{rf.mean_depth}</dd>
            <dt>Average leaves per tree</dt><dd>{fmt0(rf.mean_leaves)}</dd>
            <dt>Train R² / test R²</dt><dd>{fmtR2(m('random_forest').train.r2)} / {fmtR2(m('random_forest').test.r2)}</dd>
            <dt>Settings</dt><dd>{Object.entries(m('random_forest').hyperparameters).map(([k, v]) => `${k}=${v}`).join(', ')}</dd>
          </dl>
        </div>
      </ModelCard>

      <ModelCard k="knn" icon={Network} kicker="Model 4 · instance-based" title="KNN Regressor" metrics={m('knn')}
        plain={`K-nearest neighbours doesn't learn a formula. To predict a day, it finds the ${ins.knn.n_neighbors} most similar days among ${fmt0(ins.knn.training_points)} training days and averages their sales (weighted by closeness: weights="${ins.knn.weights}"). "Similar" means close in feature space, which is why the features must be scaled first.`}>
        <KnnPlayground dataset={dataset} k={ins.knn.n_neighbors} />
        <p className="muted">Drag the slider: the highlighted neighbours move with the query day, and the prediction is simply their weighted average. With distance weighting, a training day predicts itself almost perfectly (train R² {fmtR2(m('knn').train.r2)}), so only the test score ({fmtR2(m('knn').test.r2)}) shows its real accuracy.</p>
        <div className="callout"><Network size={16} />Scaling check from training: KNN with StandardScaler reached CV R² {fmtR2(scale.scaled.cv_r2)} (RMSE {fmt1(scale.scaled.cv_rmse)}); the same model without scaling reached {fmtR2(scale.unscaled.cv_r2)} (RMSE {fmt1(scale.unscaled.cv_rmse)}).</div>
      </ModelCard>
    </div>
  )
}
