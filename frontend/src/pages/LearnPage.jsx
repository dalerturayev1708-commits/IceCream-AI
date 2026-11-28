import { useData } from '../hooks/DataContext'
import { StatusGate } from '../components/StatusGate'
import { ModelCards } from '../sections/learn/ModelCards'
import { CrossValidation, FitCurve, Importances, MetricsLab, Scaling, Selection, WhyDifferent } from '../sections/learn/Concepts'
import '../sections/learn/learn.css'

function Head({ eyebrow, title, lede }) {
  return (
    <div className="section-head">
      <div className="stack">
        <span className="eyebrow">{eyebrow}</span>
        <h2 className="display h2">{title}</h2>
      </div>
      {lede && <p className="lede" style={{ maxWidth: 440 }}>{lede}</p>}
    </div>
  )
}

export function LearnPage() {
  const { comparison, dataset } = useData()
  return (
    <div className="page">
      <StatusGate>
        {comparison && dataset && (
          <div className="container">
            <section className="page-hero">
              <span className="eyebrow">Model insights</span>
              <div className="page-hero-row">
                <h1 className="display h1">How the models <em>think</em>.</h1>
                <p className="lede" style={{ maxWidth: 440 }}>Plain-language explanations, built from the models trained on this dataset: their real weights, real tree splits and real neighbours.</p>
              </div>
            </section>

            <section className="section" style={{ marginTop: 40 }}>
              <Head eyebrow="The four models" title="Four ways to learn from the same days." />
              <ModelCards comparison={comparison} dataset={dataset} />
            </section>

            <section className="section">
              <Head eyebrow="Why they behave differently" title="One curve, four interpretations." />
              <div className="stack-md" style={{ gap: 20 }}>
                <WhyDifferent comparison={comparison} dataset={dataset} />
                <Importances comparison={comparison} />
              </div>
            </section>

            <section className="section">
              <Head eyebrow="What the metrics mean" title="Measuring a good forecast." lede="All scores come from days the model never trained on." />
              <MetricsLab comparison={comparison} />
            </section>

            <section className="section">
              <Head eyebrow="Honest evaluation" title="Cross-validation, overfitting and scaling." />
              <div className="stack-md" style={{ gap: 20 }}>
                <CrossValidation comparison={comparison} />
                <FitCurve comparison={comparison} />
                <Scaling comparison={comparison} />
              </div>
            </section>

            <section className="section">
              <Head eyebrow="Model selection" title="Picking the winner." />
              <Selection comparison={comparison} />
            </section>
          </div>
        )}
      </StatusGate>
    </div>
  )
}
