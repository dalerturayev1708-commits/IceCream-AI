import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Logo } from './Logo'
import { useData } from '../hooks/DataContext'
import './Nav.css'

const LINKS = [
  { id: 'home', label: 'Home' },
  { id: 'predict', label: 'Predict' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'data', label: 'Data' },
  { id: 'learn', label: 'Learn' },
]

const STATUS_LABEL = { ready: 'Models live', training: 'Training…', loading: 'Connecting…', error: 'Backend offline' }

export function Nav({ route }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { status } = useData()

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => setOpen(false), [route])
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
  }, [open])

  return (
    <header className={`nav ${scrolled || open ? 'is-scrolled' : ''}`}>
      <div className="nav-inner">
        <Logo />
        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((l) => (
            <a key={l.id} href={`#/${l.id}`} className={route === l.id ? 'active' : ''} aria-current={route === l.id ? 'page' : undefined}>
              {route === l.id && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              <span>{l.label}</span>
            </a>
          ))}
        </nav>
        <div className="nav-end">
          <span className={`api-status s-${status}`} title={STATUS_LABEL[status]}>
            <span className="pulse" />
            <span className="api-label">{STATUS_LABEL[status]}</span>
          </span>
          <a href="#/predict" className="btn pink sm nav-cta">
            Predict <ArrowUpRight size={16} className="icon" />
          </a>
          <button className="icon-btn nav-burger" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="nav-sheet" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            {LINKS.map((l, i) => (
              <motion.a key={l.id} href={`#/${l.id}`} className={route === l.id ? 'active' : ''}
                initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i + 0.05 }}>
                <span className="mono">0{i + 1}</span>{l.label}
              </motion.a>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
