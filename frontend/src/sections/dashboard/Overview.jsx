import { Database, Gauge, Layers, Scissors, Sigma, Target, Trophy, TrendingDown } from 'lucide-react'
import { StatTile } from '../../components/StatTile'
import { Reveal } from '../../components/Reveal'
import { fmt0, fmt1, fmtR2 } from '../../utils/format'

export function Overview({ comparison, dataset }) {
  const best = comparison.models.find((m) => m.key === comparison.best_model)
  const avgCv = comparison.models.reduce((a, m) => a + m.cv.r2_mean, 0) / comparison.models.length
  const tiles = [
    { label: 'Dataset size', value: dataset.shape.clean_rows, format: fmt0, icon: Database, note: `clean rows, from ${fmt0(dataset.shape.raw_rows)} raw rows` },
    { label: 'Input features', value: comparison.features.length, format: fmt0, icon: Layers, note: comparison.features.join(' · ') },
    { label: 'Target variable', value: comparison.target, icon: Target, note: 'continuous daily revenue (regression)' },
    { label: 'Train / test split', value: `${fmt0(comparison.split.train_rows)} / ${fmt0(comparison.split.test_rows)}`, icon: Scissors, note: `test_size=${comparison.split.test_size}, random_state=${comparison.split.random_state}` },
    { label: 'Best model', value: best.name, icon: Trophy, note: 'lowest 5-fold CV RMSE, confirmed on the test set', dark: true },
    { label: 'Best model RMSE', value: best.test.rmse, format: fmt1, icon: TrendingDown, note: `MAE ${fmt1(best.test.mae)} on unseen test days`, dark: true, accent: true },
    { label: 'Best model R²', value: best.test.r2, format: fmtR2, icon: Gauge, note: `explains ${(best.test.r2 * 100).toFixed(1)}% of the variance in test sales`, dark: true },
    { label: 'Average CV R² (4 models)', value: avgCv, format: fmtR2, icon: Sigma, note: `ranges from ${fmtR2(Math.min(...comparison.models.map((m) => m.cv.r2_mean)))} to ${fmtR2(Math.max(...comparison.models.map((m) => m.cv.r2_mean)))}`, dark: true },
  ]
  return (
    <div className="grid grid-4">
      {tiles.map((t, i) => (
        <Reveal key={t.label} delay={i * 0.04}>
          <StatTile {...t} delay={0.1 + i * 0.05} />
        </Reveal>
      ))}
    </div>
  )
}
