import { MODEL_META, MODEL_ORDER } from '../utils/models'

export function ModelLegend({ keys = MODEL_ORDER, kind = 'line', best, extra }) {
  return (
    <div className="legend" aria-label="Legend">
      {keys.map((k) => (
        <span key={k}>
          <i className={kind === 'line' ? 'key' : 'swatch'} style={{ background: MODEL_META[k].hex }} />
          {MODEL_META[k].name}{best === k ? ' (best)' : ''}
        </span>
      ))}
      {extra}
    </div>
  )
}
