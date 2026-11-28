import { useEffect } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { DataProvider } from './hooks/DataContext'
import { useHashRoute } from './hooks/useHashRoute'
import { Nav } from './components/Nav'
import { Footer } from './components/Footer'
import { HomePage } from './pages/HomePage'
import { PredictPage } from './pages/PredictPage'
import { DashboardPage } from './pages/DashboardPage'
import { DataPage } from './pages/DataPage'
import { LearnPage } from './pages/LearnPage'

const PAGES = { home: HomePage, predict: PredictPage, dashboard: DashboardPage, data: DataPage, learn: LearnPage }
const TITLES = { home: 'Home', predict: 'Predict', dashboard: 'Dashboard', data: 'Dataset', learn: 'Learn' }

export default function App() {
  const [route] = useHashRoute()
  const Page = PAGES[route]

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.title = `${TITLES[route]} · ICECREAM AI`
  }, [route])

  return (
    <MotionConfig reducedMotion="user">
      <DataProvider>
        <Nav route={route} />
        <AnimatePresence mode="wait">
          <motion.main
            key={route}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <Page />
          </motion.main>
        </AnimatePresence>
        <Footer />
      </DataProvider>
    </MotionConfig>
  )
}
