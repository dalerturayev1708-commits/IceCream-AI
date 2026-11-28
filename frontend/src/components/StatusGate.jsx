import { motion } from 'framer-motion'
import { AlertTriangle, LoaderCircle, RefreshCw } from 'lucide-react'
import { useData } from '../hooks/DataContext'

/** Renders children only when the backend has trained models loaded. */
export function StatusGate({ children }) {
  const { status, error, reload } = useData()
  if (status === 'ready') return children
  return (
    <div className="container">
      <motion.div className="card status-card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        {status === 'error' ? (
          <>
            <div className="status-icon bad"><AlertTriangle size={22} /></div>
            <h2 className="display h3">The backend isn't available</h2>
            <pre className="status-error">{error}</pre>
            <ol className="status-steps">
              <li>Open a terminal in <code>backend/</code> and run <code>uvicorn main:app --port 8000</code>.</li>
              <li>If the dataset could not be downloaded, check your internet connection, or put <code>Ice_cream_sales_data.csv</code> in the project root.</li>
            </ol>
            <button className="btn" onClick={reload}><RefreshCw size={16} /> Try again</button>
          </>
        ) : (
          <>
            <div className="status-icon"><LoaderCircle size={22} className="spin" /></div>
            <h2 className="display h3">{status === 'training' ? 'Training four models on the real dataset…' : 'Connecting to the models…'}</h2>
            <p className="muted">
              {status === 'training'
                ? 'First start downloads the Kaggle dataset, cleans it, tunes four models with 5-fold cross-validation and saves them. This takes about a minute and happens once.'
                : 'Loading metrics, dataset analysis and trained models from the FastAPI backend.'}
            </p>
            <div className="status-bar"><span /></div>
          </>
        )}
      </motion.div>
    </div>
  )
}
