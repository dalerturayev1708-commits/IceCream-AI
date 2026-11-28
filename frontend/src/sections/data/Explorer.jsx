import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip, axisProps, gridProps } from '../../components/ChartTooltip'
import { Reveal } from '../../components/Reveal'
import { Segmented } from '../../components/Segmented'
import { fmt0, fmt1 } from '../../utils/format'

export function PreviewTable({ dataset }) {
  const [which, setWhich] = useState('raw')
  const rows = which === 'raw' ? dataset.preview_raw : dataset.preview_clean
  const cols = Object.keys(rows[0] || {})
  return (
    <div className="card">
      <div className="tabbar">
        <div className="stack-sm"><span className="card-title">Dataset preview</span><span className="subtle">First 10 rows of the {which === 'raw' ? 'raw Kaggle file' : 'cleaned dataset (before pipeline imputation)'}</span></div>
        <Segmented label="Preview version" value={which} onChange={setWhich} options={[{ value: 'raw', label: 'Raw' }, { value: 'clean', label: 'Cleaned' }]} />
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th className="n">#</th>{cols.map((c) => <th key={c} className={typeof rows[0][c] === 'number' ? 'n' : ''}>{c}{c === dataset.target ? ' · target' : ''}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td className="n subtle">{i}</td>{cols.map((c) => (
                <td key={c} className={typeof r[c] === 'number' ? 'n' : ''}>{r[c] == null ? <span className="null">NaN</span> : typeof r[c] === 'number' ? (Number.isInteger(r[c]) ? r[c] : r[c].toFixed(2)) : r[c]}</td>
              ))}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function ColumnTable({ dataset }) {
  return (
    <div className="card">
      <div className="card-head"><div className="stack-sm"><span className="card-title">Features and target</span><span className="subtle">{dataset.target_reasoning}</span></div></div>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Column</th><th>Role</th><th>Kind</th><th>Raw dtype</th><th className="n">Missing (raw)</th><th className="n">Unique (raw → clean)</th></tr></thead>
          <tbody>
            {dataset.columns.map((c) => (
              <tr key={c.name}>
                <td className="mono">{c.name}</td>
                <td>{c.role === 'target' ? <span className="badge pink">target</span> : <span className="badge">feature</span>}</td>
                <td>{c.kind}</td><td className="mono">{c.dtype_raw}</td>
                <td className="n">{fmt0(c.missing_raw)}</td><td className="n">{fmt0(c.unique_raw)} → {fmt0(c.unique_clean)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function StatsTable({ dataset }) {
  return (
    <div className="card">
      <div className="card-head"><div className="stack-sm"><span className="card-title">Descriptive statistics</span><span className="subtle">Cleaned numeric columns</span></div></div>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Column</th>{['count', 'mean', 'std', 'min', '25%', 'median', '75%', 'max', 'skew'].map((h) => <th key={h} className="n">{h}</th>)}</tr></thead>
          <tbody>
            {dataset.statistics.map((s) => (
              <tr key={s.column}>
                <td className="mono">{s.column}</td><td className="n">{fmt0(s.count)}</td><td className="n">{fmt1(s.mean)}</td><td className="n">{fmt1(s.std)}</td>
                <td className="n">{fmt1(s.min)}</td><td className="n">{fmt1(s.q25)}</td><td className="n">{fmt1(s.median)}</td><td className="n">{fmt1(s.q75)}</td><td className="n">{fmt1(s.max)}</td><td className="n">{s.skew.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Histogram({ data, color = '#1e3b2f', xFormat = fmt0, name }) {
  return (
    <div className="chart-box">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap={1}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="mid" tickFormatter={xFormat} {...axisProps} interval="preserveStartEnd" minTickGap={28} />
          <YAxis width={44} tickFormatter={fmt0} {...axisProps} axisLine={false} />
          <Tooltip content={<ChartTooltip labelFormatter={(l, p) => `${xFormat(p?.[0]?.payload?.x0)} – ${xFormat(p?.[0]?.payload?.x1)}`} nameFormatter={() => name} />} />
          <Bar dataKey="count" name={name} fill={color} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function Distributions({ dataset }) {
  const cont = dataset.feature_types.continuous
  const [feat, setFeat] = useState(cont[0])
  const unit = dataset.feature_schema.find((f) => f.name === feat)?.unit || ''
  return (
    <div className="grid grid-2">
      <Reveal className="card">
        <div className="card-head"><div className="stack-sm"><span className="card-title">Sales distribution</span><span className="subtle">{dataset.target} after cleaning · right-skewed by the busy cold and hot days</span></div></div>
        <Histogram data={dataset.target_histogram} color="#e0308f" name="Days" />
      </Reveal>
      <Reveal className="card" delay={0.05}>
        <div className="tabbar">
          <div className="stack-sm"><span className="card-title">Feature distribution</span><span className="subtle">Cleaned values, before imputation</span></div>
          <Segmented label="Feature" value={feat} onChange={setFeat} options={cont} />
        </div>
        <Histogram data={dataset.feature_histograms[feat]} name="Days" xFormat={(v) => `${fmt0(v)}${unit}`} />
      </Reveal>
    </div>
  )
}

export function Relationships({ dataset }) {
  const cont = dataset.feature_types.continuous
  const [feat, setFeat] = useState(cont[0])
  const unit = dataset.feature_schema.find((f) => f.name === feat)?.unit || ''
  const groups = Object.entries(dataset.group_effects)
  return (
    <div className="grid grid-2" style={{ alignItems: 'start' }}>
      <Reveal className="card span-2">
        <div className="tabbar">
          <div className="stack-sm"><span className="card-title">{feat} vs sales</span><span className="subtle">900 sampled days (dots) with the average per band (line)</span></div>
          <Segmented label="Feature" value={feat} onChange={setFeat} options={cont} />
        </div>
        <div className="chart-box tall">
          <ResponsiveContainer>
            <ComposedChart margin={{ top: 8, right: 16, bottom: 6, left: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v) => `${Math.round(v)}${unit}`} {...axisProps} allowDuplicatedCategory={false} />
              <YAxis width={48} tickFormatter={fmt0} {...axisProps} axisLine={false} />
              <Tooltip content={<ChartTooltip labelFormatter={() => ''} valueFormatter={(v, p) => (p.dataKey === 'x' ? `${fmt1(v)}${unit}` : fmt0(v))} />} />
              <Scatter data={dataset.scatter[feat]} dataKey="y" name="Day" fill="#1e3b2f" fillOpacity={0.16} isAnimationActive={false} />
              <Line data={dataset.binned_target[feat]} dataKey="mean" name="Band average" stroke="#ff3ea5" strokeWidth={3} dot={{ r: 3, fill: '#ff3ea5', stroke: '#fbf6ea', strokeWidth: 2 }} type="monotone" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Reveal>
      {groups.map(([col, rows], i) => (
        <Reveal key={col} className="card" delay={i * 0.05}>
          <div className="card-head"><div className="stack-sm"><span className="card-title">Average sales by {col}</span><span className="subtle">Mean {dataset.target} per level (n = days)</span></div></div>
          <div className="chart-box short">
            <ResponsiveContainer>
              <BarChart data={rows.map((r) => ({ ...r, label: col.includes('Weekend') ? (r.level === '1' ? 'Weekend' : 'Weekday') : r.level }))} margin={{ top: 22, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis width={44} tickFormatter={fmt0} {...axisProps} axisLine={false} />
                <Tooltip content={<ChartTooltip valueFormatter={(v, p) => `${fmt0(v)} (n=${fmt0(p.payload.count)})`} nameFormatter={() => 'Mean sales'} />} />
                <Bar dataKey="mean" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {rows.map((r, k) => <Cell key={r.level} fill="#1e3b2f" fillOpacity={0.45 + (0.55 * (rows.length - k)) / rows.length} />)}
                  <LabelList dataKey="mean" position="top" formatter={fmt0} style={{ fontSize: 12, fontWeight: 650, fill: '#1e3b2f' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Reveal>
      ))}
    </div>
  )
}

const corrColor = (v) => {
  // diverging: pink (negative) – neutral – forest green (positive)
  const neg = [181, 36, 95]
  const mid = [230, 225, 214]
  const pos = [29, 106, 69]
  const t = Math.min(1, Math.abs(v))
  const end = v < 0 ? neg : pos
  const c = mid.map((m, i) => Math.round(m + (end[i] - m) * t))
  return `rgb(${c.join(',')})`
}

export function Correlations({ dataset }) {
  const [method, setMethod] = useState('pearson')
  const { columns } = dataset.correlations
  const m = dataset.correlations[method]
  const short = (c) => c.replace('_Intensity (ordinal)', ' (ord.)').replace('_Revenue', '').replace('Is_', '')
  return (
    <div className="grid grid-2" style={{ alignItems: 'start' }}>
      <Reveal className="card">
        <div className="tabbar">
          <div className="stack-sm"><span className="card-title">Feature correlations</span><span className="subtle">Rainfall levels coded 0–4 (None→Extreme) for this view only</span></div>
          <Segmented label="Method" value={method} onChange={setMethod} options={[{ value: 'pearson', label: 'Pearson' }, { value: 'spearman', label: 'Spearman' }]} />
        </div>
        <div className="heatmap" style={{ gridTemplateColumns: `minmax(70px, auto) repeat(${columns.length}, minmax(0, 1fr))` }} role="table">
          <span />
          {columns.map((c) => <span key={c} className="hm-col">{short(c)}</span>)}
          {columns.map((r, i) => [
            <span key={`l${r}`} className="hm-label">{short(r)}</span>,
            ...columns.map((c, j) => (
              <span key={`${r}${c}`} className="hm-cell" title={`${r} × ${c}: ${m[i][j]}`} style={{ background: corrColor(m[i][j]), color: Math.abs(m[i][j]) > 0.5 ? '#fff' : '#1e3b2f' }}>
                {m[i][j].toFixed(2)}
              </span>
            )),
          ])}
        </div>
        <div className="scale-bar" style={{ marginTop: 14 }}><span>−1</span><span className="grad" /><span>+1</span></div>
      </Reveal>
      <Reveal className="card" delay={0.05}>
        <div className="card-head"><div className="stack-sm"><span className="card-title">Mutual information with sales</span><span className="subtle">Captures non-linear dependence that correlation misses</span></div></div>
        <div className="chart-box short">
          <ResponsiveContainer>
            <BarChart data={dataset.mutual_information} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }}>
              <CartesianGrid {...gridProps} horizontal={false} vertical />
              <XAxis type="number" {...axisProps} tickFormatter={(v) => v.toFixed(1)} />
              <YAxis type="category" dataKey="feature" width={150} {...axisProps} axisLine={false} tickFormatter={short} />
              <Tooltip content={<ChartTooltip valueFormatter={(v) => v.toFixed(3)} nameFormatter={() => 'Mutual information'} />} />
              <Bar dataKey="mi" fill="#1e3b2f" radius={[0, 4, 4, 0]} maxBarSize={22}>
                <LabelList dataKey="mi" position="right" formatter={(v) => v.toFixed(2)} style={{ fontSize: 12, fontWeight: 650, fill: '#1e3b2f' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="muted" style={{ fontSize: 14.5, marginTop: 10 }}>
          Correlation squeezes temperature into one straight-line trend (r = {m[columns.indexOf(dataset.feature_types.continuous[0])][columns.indexOf(dataset.target)].toFixed(2)}) and hides that sales climb again on hot days. Mutual information captures the full U-shape and ranks temperature far above every other feature.
        </p>
      </Reveal>
    </div>
  )
}
