const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })

export const fmt0 = (v) => (v == null || Number.isNaN(v) ? '—' : nf0.format(v))
export const fmt1 = (v) => (v == null || Number.isNaN(v) ? '—' : nf1.format(v))
export const fmt2 = (v) => (v == null || Number.isNaN(v) ? '—' : nf2.format(v))
export const fmtR2 = (v) => (v == null ? '—' : Number(v).toFixed(3))
export const fmtPct = (v, d = 1) => (v == null ? '—' : `${Number(v).toFixed(d)}%`)
export const signed = (v, d = 0) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`)
export const compact = (v) => (Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(0)}K` : nf0.format(v))
export const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = Math.round(n) % 100
  return `${Math.round(n)}${s[(v - 20) % 10] || s[v] || s[0]}`
}
export const timeAgo = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
}
