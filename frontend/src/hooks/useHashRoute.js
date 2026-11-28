import { useCallback, useEffect, useState } from 'react'

export const ROUTES = ['home', 'predict', 'dashboard', 'data', 'learn']

const read = () => {
  const r = window.location.hash.replace(/^#\/?/, '').split('?')[0]
  return ROUTES.includes(r) ? r : 'home'
}

export function useHashRoute() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => setRoute(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const navigate = useCallback((to) => {
    if (to === read()) return
    window.location.hash = `/${to}`
  }, [])
  return [route, navigate]
}
