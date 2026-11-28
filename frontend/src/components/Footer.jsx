import { LogoMark } from './Logo'
import { useData } from '../hooks/DataContext'
import { timeAgo } from '../utils/format'

export function Footer() {
  const { comparison, dataset } = useData()
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="row">
          <LogoMark size={28} />
          <span className="subtle">ICECREAM AI · machine learning sales forecasting</span>
        </div>
        <div className="subtle footer-meta">
          {dataset && <span>Data: {dataset.source?.label}</span>}
          {comparison && <span>Models trained {timeAgo(comparison.trained_at)} · scikit-learn {comparison.versions?.scikit_learn}</span>}
        </div>
      </div>
    </footer>
  )
}
