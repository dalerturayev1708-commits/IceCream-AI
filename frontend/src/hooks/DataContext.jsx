import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

const DataCtx = createContext(null)

/**
 * Loads everything the pages need from the backend once, and keeps polling
 * /api/health while the backend is still training on first start.
 */
export function DataProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', error: null, health: null, comparison: null, dataset: null })
  const [retraining, setRetraining] = useState(false)
  const timer = useRef(null)

  const load = useCallback(async () => {
    clearTimeout(timer.current)
    try {
      const health = await api.health()
      if (!health.models_loaded) {
        setState((s) => ({ ...s, health, status: health.status === 'error' ? 'error' : 'training', error: health.error }))
        if (health.status !== 'error') timer.current = setTimeout(load, 3000)
        return
      }
      const [comparison, dataset] = await Promise.all([api.comparison(), api.datasetInfo()])
      setState({ status: 'ready', error: null, health, comparison, dataset })
    } catch (err) {
      setState((s) => ({ ...s, status: 'error', error: err.message }))
    }
  }, [])

  useEffect(() => {
    load()
    return () => clearTimeout(timer.current)
  }, [load])

  const retrain = useCallback(async () => {
    setRetraining(true)
    try {
      const res = await api.retrain()
      await load()
      return res
    } finally {
      setRetraining(false)
    }
  }, [load])

  return <DataCtx.Provider value={{ ...state, reload: load, retrain, retraining }}>{children}</DataCtx.Provider>
}

export const useData = () => useContext(DataCtx)
