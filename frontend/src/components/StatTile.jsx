import { useCountUp } from '../hooks/useCountUp'

/** Stat tile: label, value (count-up), optional note. */
export function StatTile({ label, value, format = (v) => v, note, accent, icon: Icon, dark, delay = 0 }) {
  const numeric = typeof value === 'number'
  const shown = useCountUp(numeric ? value : null, { duration: 1.4, delay })
  return (
    <div className={`card stat-tile ${dark ? 'dark' : ''} ${accent ? 'accent' : ''}`}>
      <div className="row between">
        <span className="stat-label">{label}</span>
        {Icon && <Icon size={18} className="stat-icon" />}
      </div>
      <div className={`stat-value ${!numeric && String(value).length > 11 ? 'long' : ''}`}>{numeric ? format(shown) : value}</div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  )
}
