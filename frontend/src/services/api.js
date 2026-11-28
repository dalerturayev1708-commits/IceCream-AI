// Thin client for the FastAPI backend. In development Vite proxies /api to :8000.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function request(path, options = {}) {
  let res
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    })
  } catch {
    throw new ApiError('Cannot reach the ICECREAM AI backend. Start it with `uvicorn main:app --port 8000` in the backend folder.', 0)
  }
  let body = null
  try { body = await res.json() } catch { /* empty body */ }
  if (!res.ok) {
    let detail = body?.detail
    if (Array.isArray(detail)) detail = detail.map((d) => `${d.loc?.slice(-1)[0]}: ${d.msg}`).join(' · ')
    throw new ApiError(detail || `Request failed (${res.status})`, res.status)
  }
  return body
}

export const api = {
  health: () => request('/api/health'),
  datasetInfo: () => request('/api/dataset/info'),
  metrics: () => request('/api/models/metrics'),
  comparison: () => request('/api/models/comparison'),
  predict: (payload) => request('/api/predict', { method: 'POST', body: JSON.stringify(payload) }),
  retrain: () => request('/api/retrain', { method: 'POST' }),
}
