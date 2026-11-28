import { motion } from 'framer-motion'
import { Eraser, Info, ListChecks, ShieldCheck, Shuffle } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip, axisProps, gridProps } from '../../components/ChartTooltip'
import { Reveal } from '../../components/Reveal'
import { StatTile } from '../../components/StatTile'
import { fmt0, fmt1, fmtPct } from '../../utils/format'

const KIND_ICON = { validate: ListChecks, remove: Eraser, transform: Shuffle }

function RowsFunnel({ steps, original }) {
  const removing = steps.filter((s) => s.kind === 'remove')
  const rows = [{ label: 'Raw rows', n: original }, ...removing.map((s) => ({ label: s.title.replace(/^(Remove|Drop) /, ''), n: s.rows_after }))]
  return (
    <div className="rows-funnel">
      {rows.map((r, i) => (
        <div className="rf-row" key={r.label}>
          <span>{i === 0 ? r.label : `after: ${r.label}`}</span>
          <span className="rf-track">
            <motion.span className="rf-bar" style={{ display: 'block', opacity: 0.35 + (0.65 * (i + 1)) / rows.length }}
              initial={{ width: 0 }} whileInView={{ width: `${(r.n / original) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1, delay: i * 0.1 }} />
          </span>
          <span>{fmt0(r.n)}</span>
        </div>
      ))}
    </div>
  )
}

export function CleaningReport({ dataset }) {
  const r = dataset.cleaning_report
  const rain = r.categorical_harmonisation[0]
  const target = dataset.target
  const missingData = r.missing.map((m) => ({ column: m.column, raw: m.raw_count, after: m.after_cleaning }))
  return (
    <div className="stack-md" style={{ gap: 20 }}>
      <div className="grid grid-4">
        <StatTile label="Original rows" value={r.original_rows} format={fmt0} note={`${r.original_columns} columns, ${fmt0(r.total_missing_raw)} missing cells`} />
        <StatTile label="Duplicates removed" value={r.duplicates.count} format={fmt0} note="exact repeats of an earlier row" accent />
        <StatTile label="Rows removed in total" value={r.rows_removed} format={fmt0} note={`${r.missing_target_removed} missing target · ${r.gross_target_errors.count} gross errors · ${r.duplicates.count} duplicates`} accent />
        <StatTile label="Final dataset" value={r.final_rows} format={fmt0} note={`${fmtPct((r.final_rows / r.original_rows) * 100)} of rows kept`} dark />
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <Reveal className="card">
          <div className="card-head"><div className="stack-sm"><span className="card-title">Cleaning operations, in order</span><span className="subtle">Implemented in backend/data_cleaning.py and run before every training</span></div></div>
          <div className="timeline">
            {r.steps.map((s) => {
              const Icon = KIND_ICON[s.kind] || ListChecks
              return (
                <div className="tl-step" key={s.title}>
                  <span className={`tl-icon ${s.kind}`}><Icon size={17} /></span>
                  <div><h4>{s.title}</h4><p>{s.description}</p></div>
                  <div className="tl-count">
                    <b>{s.kind === 'remove' ? `−${fmt0(s.affected)}` : fmt0(s.affected)}</b>
                    <span>{s.kind === 'remove' ? 'rows' : s.kind === 'transform' ? 'values changed' : 'issues'}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </Reveal>
        <div className="stack-md" style={{ gap: 20 }}>
          <Reveal className="card">
            <div className="card-head"><span className="card-title">Rows through the pipeline</span></div>
            <RowsFunnel steps={r.steps} original={r.original_rows} />
          </Reveal>
          <Reveal className="card">
            <div className="card-head"><div className="stack-sm"><span className="card-title">Missing values per column</span><span className="subtle">Raw file vs after cleaning (remaining gaps are imputed inside the model pipelines)</span></div></div>
            <div className="chart-box short">
              <ResponsiveContainer>
                <BarChart data={missingData} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
                  <CartesianGrid {...gridProps} horizontal={false} vertical />
                  <XAxis type="number" tickFormatter={fmt0} {...axisProps} />
                  <YAxis type="category" dataKey="column" width={128} {...axisProps} axisLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="raw" name="Raw file" fill="#1e3b2f" radius={[0, 4, 4, 0]} maxBarSize={14}>
                    <LabelList dataKey="raw" position="right" formatter={fmt0} style={{ fontSize: 11.5, fill: '#1e3b2f' }} />
                  </Bar>
                  <Bar dataKey="after" name="After cleaning" fill="#e0308f" radius={[0, 4, 4, 0]} maxBarSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="legend"><span><i className="swatch" style={{ background: '#1e3b2f' }} />Raw file</span><span><i className="swatch" style={{ background: '#e0308f' }} />After cleaning (to impute)</span></div>
          </Reveal>
        </div>
      </div>

      <Reveal className="card">
        <div className="card-head"><span className="card-title">How missing values are handled</span></div>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Column</th><th className="n">Missing (raw)</th><th className="n">%</th><th className="n">Missing after cleaning</th><th>Strategy</th></tr></thead>
            <tbody>
              {r.missing.map((m) => (
                <tr key={m.column}>
                  <td className="mono">{m.column}</td><td className="n">{fmt0(m.raw_count)}</td><td className="n">{fmtPct(m.raw_pct, 2)}</td>
                  <td className="n">{fmt0(m.after_cleaning)}</td><td style={{ whiteSpace: 'normal', minWidth: 260 }}>{m.strategy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rain && <div className="callout" style={{ marginTop: 14 }}><Info size={16} />{rain.missing_meaning}</div>}
      </Reveal>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        {rain?.measurements && (
          <Reveal className="card">
            <div className="card-head"><div className="stack-sm"><span className="card-title">{rain.column}: {rain.unique_before} labels → {rain.levels.length}</span><span className="subtle">{fmt0(rain.measurements.converted_rows)} rows held a measurement such as "25.5mm" instead of a label. They were mapped to equal-width bands of the {rain.measurements.measured_range_mm[0]}–{rain.measurements.measured_range_mm[1]} mm range.</span></div></div>
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>Band</th><th>Range (mm)</th><th className="n">Rows</th><th className="n">Mean sales (converted)</th><th className="n">Mean sales (labelled)</th></tr></thead>
                <tbody>
                  {rain.measurements.bands.map((b) => (
                    <tr key={b.label}><td><b>{b.label}</b></td><td>{b.from_mm}–{b.to_mm}</td><td className="n">{b.rows}</td><td className="n">{fmt0(b.mean_target)}</td><td className="n">{fmt0(rain.measurements.labelled_mean_target[b.label])}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="subtle" style={{ marginTop: 12 }}>Sanity check: converted rows follow the same downward sales trend as rows that were labelled directly.</p>
          </Reveal>
        )}
        <Reveal className="card">
          <div className="card-head"><div className="stack-sm"><span className="card-title">Invalid values and gross errors</span><span className="subtle">Detected by rules in code, not by hand</span></div></div>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Column</th><th>Value</th><th className="n">Rows</th><th>Evidence</th></tr></thead>
              <tbody>
                {r.invalid_values.map((v) => (
                  <tr key={`${v.column}${v.value}`}>
                    <td className="mono">{v.column}</td><td><b>{v.value}</b></td><td className="n">{v.count}</td>
                    <td style={{ whiteSpace: 'normal' }}>exact repeat, {v.gap} {v.side} the nearest real value ({v.nearest_regular_value}) → set to missing</td>
                  </tr>
                ))}
                <tr>
                  <td className="mono">{target}</td><td><b>{fmt0(r.gross_target_errors.min_removed_value)}–{fmt0(r.gross_target_errors.max_removed_value)}</b></td>
                  <td className="n">{r.gross_target_errors.count}</td>
                  <td style={{ whiteSpace: 'normal' }}>robust z ≥ {r.gross_target_errors.min_removed_z}; largest kept value {fmt0(r.gross_target_errors.max_kept_value)} (z {r.gross_target_errors.max_kept_z}) → rows removed</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Reveal>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <Reveal className="card">
          <div className="card-head"><div className="stack-sm"><span className="card-title">Potential outliers (kept)</span><span className="subtle">IQR fences (1.5×) and robust z &gt; 3.5. Legitimate extremes are not deleted.</span></div></div>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Column</th><th className="n">IQR range</th><th className="n">Beyond IQR</th><th className="n">Robust z &gt; 3.5</th><th>Handling</th></tr></thead>
              <tbody>
                {r.outliers.map((o) => (
                  <tr key={o.column}><td className="mono">{o.column}</td><td className="n">{fmt1(o.iqr_lower)} – {fmt1(o.iqr_upper)}</td><td className="n">{o.iqr_count} ({o.share_pct}%)</td><td className="n">{o.robust_z_count}</td><td>{o.handling}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.outliers.filter((o) => o.note && o.iqr_count > 0).map((o) => <p key={o.column} className="subtle" style={{ marginTop: 12 }}><b>{o.column}:</b> {o.note}</p>)}
        </Reveal>
        <Reveal className="card">
          <div className="card-head"><span className="card-title">Data types validated</span></div>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Column</th><th>Raw type</th><th>Validated as</th><th>Check</th></tr></thead>
              <tbody>
                {r.type_checks.map((t) => (
                  <tr key={t.column}><td className="mono">{t.column}</td><td className="mono">{t.from}</td><td>{t.to}</td><td style={{ whiteSpace: 'normal' }}>{t.action}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="subtle" style={{ marginTop: 12 }}>Infinite values found: {r.infinite_values}. Date columns found: {dataset.time_structure.date_columns.length || 'none'}.</p>
        </Reveal>
      </div>

      <Reveal className="callout pink"><ShieldCheck size={18} /><span><b>No data leakage.</b> {r.leakage_note}</span></Reveal>
    </div>
  )
}
