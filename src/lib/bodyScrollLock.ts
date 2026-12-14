/**
 * iOS Safari / PWA–friendly body scroll lock.
 * `overflow: hidden` alone still allows rubber-band scroll on iOS;
 * freezing the body with position:fixed + restoring scrollY is the reliable fix
 * for full sheets/modals.
 *
 * Soft mode (notifications dropdown): overflow + touch guards only — no
 * position:fixed — so sticky header / bottom nav do not jump when opening.
 *
 * Important: never preventDefault touchmove inside dialogs/sheets. Doing so when
 * the panel content does not overflow (or while typing in inputs) breaks taps and
 * form submit on iPhone.
 *
 * While hard-locked, never change document scrollY (iOS focus/keyboard can try to).
 * Sheets pin themselves to visualViewport separately so the overlay stays stable.
 */

export type BodyScrollLockMode = 'hard' | 'soft'

let lockCount = 0
let lockedScrollY = 0
let activeMode: BodyScrollLockMode = 'hard'

type SavedStyles = {
  bodyPosition: string
  bodyTop: string
  bodyLeft: string
  bodyRight: string
  bodyWidth: string
  bodyOverflow: string
  bodyPaddingRight: string
  htmlOverflow: string
  htmlOverscroll: string
  htmlPaddingRight: string
}

let saved: SavedStyles | null = null
let compensatedFixed: { el: HTMLElement; paddingRight: string }[] = []

const INTERACTIVE_ROOT =
  '[role="dialog"], .sheet-panel, .notif-panel, .sheet-body, .notif-list'

function isInsideInteractiveSurface(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(INTERACTIVE_ROOT))
}

function onTouchMove(event: TouchEvent) {
  if (lockCount === 0) return
  // Allow all interaction inside sheets/dialogs/notification panels.
  if (isInsideInteractiveSurface(event.target)) return
  event.preventDefault()
}

function onWheel(event: WheelEvent) {
  if (lockCount === 0) return
  if (isInsideInteractiveSurface(event.target)) return
  event.preventDefault()
}

/** Keep document scroll frozen while body is position:fixed (keyboard focus can nudge it). */
function onWindowScroll() {
  if (lockCount === 0 || activeMode !== 'hard') return
  if (window.scrollY !== 0) {
    window.scrollTo(0, 0)
  }
}

function scrollbarGap(): number {
  return Math.max(0, window.innerWidth - document.documentElement.clientWidth)
}

function applyScrollbarCompensation(gap: number) {
  if (gap <= 0) return
  const pad = `${gap}px`
  document.documentElement.style.paddingRight = pad
  document.body.style.paddingRight = pad
  compensatedFixed = []
  document.querySelectorAll<HTMLElement>('.bottom-nav, .side-rail').forEach((el) => {
    compensatedFixed.push({ el, paddingRight: el.style.paddingRight })
    el.style.paddingRight = pad
  })
}

function clearScrollbarCompensation(prev: SavedStyles | null) {
  document.documentElement.style.paddingRight = prev?.htmlPaddingRight ?? ''
  document.body.style.paddingRight = prev?.bodyPaddingRight ?? ''
  for (const item of compensatedFixed) {
    item.el.style.paddingRight = item.paddingRight
  }
  compensatedFixed = []
}

export function lockBodyScroll(mode: BodyScrollLockMode = 'hard') {
  if (typeof document === 'undefined') return

  lockCount += 1
  if (lockCount > 1) return

  activeMode = mode
  const { body } = document
  const html = document.documentElement

  lockedScrollY = window.scrollY || window.pageYOffset || html.scrollTop || 0

  saved = {
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
    bodyOverflow: body.style.overflow,
    bodyPaddingRight: body.style.paddingRight,
    htmlOverflow: html.style.overflow,
    htmlOverscroll: html.style.overscrollBehavior,
    htmlPaddingRight: html.style.paddingRight,
  }

  const gap = scrollbarGap()

  if (mode === 'hard') {
    body.style.position = 'fixed'
    body.style.top = `-${lockedScrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
  }

  body.style.overflow = 'hidden'
  html.style.overflow = 'hidden'
  html.style.overscrollBehavior = 'none'
  applyScrollbarCompensation(gap)

  document.addEventListener('touchmove', onTouchMove, { passive: false })
  document.addEventListener('wheel', onWheel, { passive: false })
  if (mode === 'hard') {
    window.addEventListener('scroll', onWindowScroll, { passive: true })
  }
}

export function unlockBodyScroll() {
  if (typeof document === 'undefined' || lockCount === 0) return

  lockCount -= 1
  if (lockCount > 0) return

  document.removeEventListener('touchmove', onTouchMove)
  document.removeEventListener('wheel', onWheel)
  window.removeEventListener('scroll', onWindowScroll)

  const { body } = document
  const html = document.documentElement
  const prev = saved
  const mode = activeMode
  const scrollY = lockedScrollY
  saved = null
  activeMode = 'hard'

  clearScrollbarCompensation(prev)

  if (prev) {
    body.style.position = prev.bodyPosition
    body.style.top = prev.bodyTop
    body.style.left = prev.bodyLeft
    body.style.right = prev.bodyRight
    body.style.width = prev.bodyWidth
    body.style.overflow = prev.bodyOverflow
    html.style.overflow = prev.htmlOverflow
    html.style.overscrollBehavior = prev.htmlOverscroll
  }

  if (mode === 'hard') {
    window.scrollTo(0, scrollY)
  }
}
