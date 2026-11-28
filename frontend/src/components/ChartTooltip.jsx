import { fmt0 } from '../utils/format'

/** Shared Recharts tooltip in the dark ink style. */
export function ChartTooltip({ active, payload, label, title, labelFormatter, valueFormatter = fmt0, nameFormatter }) {
  if (!active || !payload?.length) return null
  const head = title ?? (labelFormatter ? labelFormatter(label, payload) : label)
  return (
    <div className="tt">
      {head != null && head !== '' && <div className="tt-title">{head}</div>}
      {payload.map((p, i) => (
        <div className="tt-row" key={`${p.dataKey}-${i}`}>
          <span className="l">
            <span className="dot" style={{ background: p.color || p.payload?.fill || p.fill }} />
            {nameFormatter ? nameFormatter(p.name, p) : p.name}
          </span>
          <span className="v">{valueFormatter(p.value, p)}</span>
        </div>
      ))}
    </div>
  )
}

export const axisProps = {
  tickLine: false,
  axisLine: { stroke: 'rgba(30,59,47,0.18)' },
  tick: { fontSize: 12, fill: 'rgba(30,59,47,0.56)' },
}
export const gridProps = { stroke: 'rgba(30,59,47,0.08)', vertical: false }
