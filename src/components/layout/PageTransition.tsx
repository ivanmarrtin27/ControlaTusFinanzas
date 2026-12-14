import { useLayoutEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

/** Subtle fade on route change (pathname only — query updates stay quiet). */
export function PageTransition() {
  const { pathname } = useLocation()

  // Reset scroll before paint so the new page never mounts mid-scroll then snaps.
  useLayoutEffect(() => {
    const { scrollingElement } = document
    window.scrollTo(0, 0)
    if (scrollingElement) scrollingElement.scrollTop = 0
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [pathname])

  return (
    <div key={pathname} className="page-transition">
      <Outlet />
    </div>
  )
}
