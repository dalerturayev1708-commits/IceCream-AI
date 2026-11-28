import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CalendarDays, CloudRain, RotateCcw, SkipForward, Thermometer, Users } from 'lucide-react'
import { ShopScene } from '../../animations/ShopScene'
import { AnalysisLoader } from './AnalysisLoader'
import { useCountUp } from '../../hooks/useCountUp'
import { fmt0 } from '../../utils/format'

const CAPTIONS = {
  scene: 'Opening the shop with your weather…',
  counting: 'Customers respond to the predicted demand',
  revealed: 'Forecast locked in',
}

/**
 * The cinematic sequence: model analysis → shop scene reacting to the inputs
 * and predicted demand → animated counter → reveal.
 */
export function CinematicStage({ inputs, result, runId, onRevealed, onReplay }) {
  const reduced = !!useReducedMotion()
  const [phase, setPhase] = useState('analysis')
  const demand = result?.demand?.level

  useEffect(() => { setPhase('analysis') }, [runId])

  const toScene = useCallback(() => setPhase(reduced ? 'revealed' : 'scene'), [reduced])

  useEffect(() => {
    if (phase === 'scene') {
      const t = setTimeout(() => setPhase('counting'), 1100)
      return () => clearTimeout(t)
    }
    if (phase === 'counting') {
      const t = setTimeout(() => setPhase('revealed'), 2300)
      return () => clearTimeout(t)
    }
    if (phase === 'revealed') onRevealed?.()
    return undefined
  }, [phase, onRevealed])

  const skip = () => { if (result) setPhase('revealed') }
  const counting = phase === 'counting' || phase === 'revealed'
  const value = useCountUp(result?.best_model?.prediction ?? 0, { duration: reduced ? 0 : 2, start: counting })
  const queueSize = { LOW: 2, MODERATE: 4, HIGH: 7 }[demand]

  return (
    <div className="stage" data-phase={phase}>
      <AnimatePresence mode="wait">
        {phase === 'analysis' ? (
          <AnalysisLoader key={`a-${runId}`} ready={!!result} inputs={inputs} onDone={toScene} reduced={reduced} />
        ) : (
          <motion.div key={`s-${runId}`} className="stage-scene" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
            <ShopScene temperature={inputs.temperature} rainfall={inputs.rainfall_intensity} weekend={inputs.is_weekend}
              demand={demand || 'IDLE'} active seed={runId * 31 + 7} />
            <div className="hud">
              <div className="hud-top">
                <span className="hud-chip live"><span className="pulse" />Live simulation</span>
                <div className="hud-weather">
                  <span className="hud-chip"><Thermometer size={14} />{inputs.temperature}°C</span>
                  <span className="hud-chip"><CloudRain size={14} />{inputs.rainfall_intensity === 'None' ? 'Dry' : inputs.rainfall_intensity}</span>
                  <span className="hud-chip"><CalendarDays size={14} />{inputs.is_weekend ? 'Weekend' : 'Weekday'}</span>
                </div>
              </div>
              <div className="hud-bottom">
                <AnimatePresence mode="wait">
                  <motion.div key={phase} className="hud-caption" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.45 }}>
                    <span className="mono">{phase === 'revealed' ? '03' : phase === 'counting' ? '02' : '01'} / 03</span>
                    {CAPTIONS[phase]}
                    {phase !== 'scene' && queueSize && (
                      <span className="hud-queue"><Users size={14} /> {demand.toLowerCase()} demand · up to {queueSize} in line</span>
                    )}
                  </motion.div>
                </AnimatePresence>
                <motion.div className="hud-counter" initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={counting ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 24, scale: 0.96 }}
                  transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
                  <span className="hud-counter-label">Predicted sales · {result?.best_model?.name}</span>
                  <span className="hud-counter-value">{fmt0(value)}</span>
                  <AnimatePresence>
                    {phase === 'revealed' && demand && (
                      <motion.span className={`demand-pill d-${demand}`} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
                        {demand} demand
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="stage-controls">
        {phase !== 'revealed' && result && (
          <button className="btn sm cream" onClick={skip}><SkipForward size={15} /> Skip</button>
        )}
        {phase === 'revealed' && (
          <button className="btn sm cream" onClick={onReplay}><RotateCcw size={15} /> Replay</button>
        )}
      </div>
    </div>
  )
}
