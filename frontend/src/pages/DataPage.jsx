import { Database, FileSpreadsheet, Shuffle } from 'lucide-react'
import { useData } from '../hooks/DataContext'
import { StatusGate } from '../components/StatusGate'
import { Reveal } from '../components/Reveal'
import { CleaningReport } from '../sections/data/CleaningReport'
import { ColumnTable, Correlations, Distributions, PreviewTable, Relationships, StatsTable } from '../sections/data/Explorer'

export function DataPage() {
  const { dataset, comparison } = useData()
  return (
    <div className="page">
      <StatusGate>
        {dataset && (
          <div className="container">
            <section className="page-hero">
              <span className="eyebrow">Dataset explorer</span>
              <div className="page-hero-row">
                <h1 className="display h1">Real data, <em>cleaned</em> in the open.</h1>
                <div className="pill-list" style={{ maxWidth: 460 }}>
                  <span className="badge forest"><Database size={13} /> {dataset.source.label}</span>
                  <span className="badge"><FileSpreadsheet size={13} /> {dataset.source.file}</span>
                  <span className="badge outline">{dataset.source.csv_files_found.length} CSV file{dataset.source.csv_files_found.length > 1 ? 's' : ''} found</span>
                </div>
              </div>
            </section>

            <section className="section" style={{ marginTop: 40 }}>
              <div className="section-head">
                <div className="stack">
                  <span className="eyebrow">Data cleaning report</span>
                  <h2 className="display h2">From {dataset.shape.raw_rows.toLocaleString()} rows to {dataset.shape.clean_rows.toLocaleString()}.</h2>
                </div>
              </div>
              <CleaningReport dataset={dataset} />
            </section>

            <section className="section">
              <div className="section-head">
                <div className="stack">
                  <span className="eyebrow">Structure</span>
                  <h2 className="display h2">Columns, types and statistics.</h2>
                </div>
              </div>
              <div className="stack-md" style={{ gap: 20 }}>
                <Reveal><ColumnTable dataset={dataset} /></Reveal>
                <Reveal><PreviewTable dataset={dataset} /></Reveal>
                <Reveal><StatsTable dataset={dataset} /></Reveal>
              </div>
            </section>

            <section className="section">
              <div className="section-head">
                <div className="stack">
                  <span className="eyebrow">Visual exploration</span>
                  <h2 className="display h2">What drives sales.</h2>
                </div>
              </div>
              <div className="stack-md" style={{ gap: 20 }}>
                <Distributions dataset={dataset} />
                <Relationships dataset={dataset} />
                <Correlations dataset={dataset} />
              </div>
            </section>

            {comparison && (
              <section className="section">
                <Reveal className="card dark split-card">
                  <Shuffle size={22} style={{ color: 'var(--pink)' }} />
                  <div className="stack-sm">
                    <span className="card-title">Train/test split decision</span>
                    <p className="muted">{comparison.split.reason}</p>
                    <p className="subtle">{comparison.split.strategy}: {comparison.split.train_rows.toLocaleString()} training rows, {comparison.split.test_rows.toLocaleString()} test rows. Cross-validation: {comparison.split.cv}.</p>
                  </div>
                </Reveal>
              </section>
            )}
          </div>
        )}
      </StatusGate>
    </div>
  )
}
