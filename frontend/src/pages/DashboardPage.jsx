import { useState } from 'react'
import { CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react'
import { useData } from '../hooks/DataContext'
import { StatusGate } from '../components/StatusGate'
import { Reveal } from '../components/Reveal'
import { Overview } from '../sections/dashboard/Overview'
import { CvTable, MetricCharts, PredVsActual, Ranking } from '../sections/dashboard/ModelPerformance'
import { QuickPredict } from '../sections/dashboard/QuickPredict'
import { timeAgo } from '../utils/format'
import '../sections/dashboard/dashboard.css'

function RetrainButton() {
  const { retrain, retraining, comparison } = useData()
  const [msg, setMsg] = useState(null)
  const run = async () => {
    setMsg(null)
    try {
      const r = await retrain()
      setMsg({ ok: true, text: `Retrained in ${r.training_seconds}s · best: ${r.best_model}` })
    } catch (e) {
      setMsg({ ok: false, text: e.message })
    }
  }
  return (
    <div className="retrain">
      <button className="btn ghost sm" onClick={run} disabled={retraining}>
        {retraining ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />}
        {retraining ? 'Retraining on the dataset…' : 'Retrain models'}
      </button>
      <span className="subtle">{msg ? <span className={msg.ok ? 'ok' : 'err'}>{msg.ok && <CheckCircle2 size={13} />} {msg.text}</span> : `Last trained ${timeAgo(comparison?.trained_at)} · ${comparison?.training_seconds}s`}</span>
    </div>
  )
}

export function DashboardPage() {
  const { comparison, dataset } = useData()
  return (
    <div className="page">
      <StatusGate>
        {comparison && dataset && (
          <div className="container">
            <section className="page-hero">
              <span className="eyebrow">Dashboard</span>
              <div className="page-hero-row">
                <h1 className="display h1">Four models. <em>One</em> clear winner.</h1>
                <RetrainButton />
              </div>
            </section>

            <section className="section" style={{ marginTop: 40 }} aria-labelledby="ov">
              <div className="section-head"><div className="stack"><span className="eyebrow" id="ov">Overview</span></div></div>
              <Overview comparison={comparison} dataset={dataset} />
            </section>

            <section className="section" aria-labelledby="mp">
              <div className="section-head">
                <div className="stack">
                  <span className="eyebrow" id="mp">Model performance</span>
                  <h2 className="display h2">Ranked by cross-validated error.</h2>
                </div>
                <p className="lede" style={{ maxWidth: 460 }}>{comparison.selection.rule}</p>
              </div>
              <Reveal><Ranking comparison={comparison} /></Reveal>
              <div style={{ marginTop: 20 }}><MetricCharts comparison={comparison} /></div>
              <Reveal style={{ marginTop: 20 }}><PredVsActual comparison={comparison} /></Reveal>
              <Reveal style={{ marginTop: 20 }}><CvTable comparison={comparison} /></Reveal>
            </section>

            <section className="section" aria-labelledby="qp">
              <div className="section-head">
                <div className="stack">
                  <span className="eyebrow" id="qp">AI prediction</span>
                  <h2 className="display h2">Try it live.</h2>
                </div>
                <p className="lede" style={{ maxWidth: 420 }}>Every change sends a real request to the API, and all four trained models answer.</p>
              </div>
              <Reveal><QuickPredict dataset={dataset} /></Reveal>
            </section>
          </div>
        )}
      </StatusGate>
    </div>
  )
}
