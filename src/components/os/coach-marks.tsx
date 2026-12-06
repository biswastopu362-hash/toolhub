'use client'

/**
 * P10-W2 — Coach mark overlay: a one-at-a-time spotlight hint that points
 * at a real launcher element (`data-coach="<id>"`).
 *
 * Mechanics:
 *  - The scrim is FOUR rects around the target (top/bottom/left/right), so
 *    the hole is genuinely click-through — tapping the dock icon or search
 *    button inside the ring performs the real action; tapping anywhere else
 *    dismisses (and acks). (A box-shadow "hole" would swallow those taps.)
 *  - One mark per session, first pending in registry order (see
 *    coach-marks.ts). Watcher starts at 9s and polls 2s: it waits for the
 *    first-run tour flag, the digest ack, and the home route, so the three
 *    onboarding surfaces never stack.
 *  - Closes itself when the route leaves home or any scroll starts — a
 *    misaligned hole is worse than no hint.
 *  - No backdrop-blur: the transient scrim must not take the phone's
 *    single glass slot (blur budget).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLang } from '@/hooks/use-lang'
import type { TKey } from '@/lib/i18n'
import { APP_VERSION } from '@/lib/constants'
import { COACH_MARKS, allCoachIds, nextPendingCoach, type CoachId } from '@/lib/coach-marks'
import { useAppStore } from '@/lib/store/app-store'

const ONBOARDED_KEY = 'toolhub-onboarded'
/** digest (2.6s+) gets the stage first; the tour flag gates fresh users */
const START_AFTER_MS = 9000
const POLL_MS = 2000
/** ring padding around the target rect */
const PAD = 8

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

function onHomeRoute(): boolean {
  const h = window.location.hash
  return h === '' || h === '#' || h === '#/'
}

function measure(id: string): Rect | null {
  const el = document.querySelector(`[data-coach="${id}"]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return null
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
}

function coachState() {
  const s = useAppStore.getState()
  return {
    widgets: s.widgets ?? [],
    homeApps: s.layout.filter((it) => it.kind === 'app').length,
    folders: s.layout.filter((it) => it.kind === 'folder').length,
  }
}

export function CoachMarks() {
  const { t } = useLang()
  const [activeId, setActiveId] = useState<CoachId | null>(null)
  const [rect, setRect] = useState<Rect | null>(null)
  const activeRef = useRef(false)
  const lastActiveRef = useRef<CoachId | null>(null)

  const mark = COACH_MARKS.find((m) => m.id === activeId) ?? null

  const dismiss = useCallback((all = false) => {
    const id = lastActiveRef.current
    if (id || all) {
      const store = useAppStore.getState()
      if (all) {
        for (const cid of allCoachIds()) store.markCoachSeen(cid)
      } else if (id) {
        store.markCoachSeen(id)
      }
    }
    activeRef.current = false
    lastActiveRef.current = null
    setActiveId(null)
    setRect(null)
  }, [])

  /* watcher — at most one eligible mark per session */
  useEffect(() => {
    let stopped = false
    let interval: ReturnType<typeof setInterval> | null = null
    const stopWatcher = () => {
      stopped = true
      if (interval) {
        clearInterval(interval)
        interval = null
      }
    }
    const tick = () => {
      if (stopped || activeRef.current) {
        stopWatcher()
        return
      }
      try {
        /* first-run tour owns the screen until it's finished */
        if (!localStorage.getItem(ONBOARDED_KEY)) return
        /* the "What's new" digest owns the spotlight until it's acked */
        if (useAppStore.getState().platformVersionSeen !== APP_VERSION) return
        /* never ambush an app session or a deep link */
        if (!onHomeRoute()) return
        const pending = nextPendingCoach(useAppStore.getState().coachSeen, coachState())
        if (!pending) {
          stopWatcher() /* queue drained — nothing left to teach */
          return
        }
        const el = document.querySelector(`[data-coach="${pending.id}"]`)
        if (!el) return /* target not mounted — retry next tick */
        stopWatcher()
        const r = measure(pending.id)
        if (!r) {
          /* raced with a layout change — stay pending, watcher restarts on
           * the next poll… which we just stopped. Restart a light poll. */
          stopped = false
          interval = setInterval(tick, POLL_MS)
          return
        }
        activeRef.current = true
        lastActiveRef.current = pending.id
        setRect(r)
        setActiveId(pending.id)
      } catch {
        stopWatcher()
      }
    }
    const start = setTimeout(() => {
      tick()
      if (!stopped && !activeRef.current && interval === null && !stopped) {
        interval = setInterval(tick, POLL_MS)
      }
    }, START_AFTER_MS)
    return () => stopWatcher()
  }, [])

  /* leave home mid-hint (tap-through on the target) → ack + close */
  useEffect(() => {
    if (!activeId) return
    const onLeave = () => {
      if (!onHomeRoute()) dismiss(false)
    }
    const onScroll = () => dismiss(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss(false)
    }
    window.addEventListener('hashchange', onLeave)
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('hashchange', onLeave)
      window.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('keydown', onKey)
    }
  }, [activeId, dismiss])

  /* tooltip card placement — below the ring when it fits, above otherwise */
  const card = useMemo(() => {
    if (!rect) return null
    const vw = window.innerWidth
    const vh = window.innerHeight
    const cardW = Math.min(320, vw - 24)
    const cardH = 150 /* estimate; real card is 120-175px tall */
    const below = rect.bottom + PAD + cardH + 12 < vh
    const top = below ? rect.bottom + PAD + 10 : Math.max(12, rect.top - PAD - cardH - 10)
    let left = rect.left + rect.width / 2 - cardW / 2
    left = Math.max(12, Math.min(left, vw - cardW - 12))
    return { top, left, width: cardW, below }
  }, [rect])

  const title = mark ? t(mark.titleKey as TKey) : ''
  const body = mark ? t(mark.bodyKey as TKey) : ''

  return (
    <AnimatePresence>
      {activeId && rect && card && (
        <motion.div
          key={activeId}
          className="fixed inset-0 z-[90]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          {/* four scrim panels — the hole between them is click-through */}
          <button
            type="button"
            aria-label={t('tipDismiss')}
            onClick={() => dismiss(false)}
            className="absolute cursor-default bg-black/55"
            style={{ left: 0, top: 0, width: '100%', height: Math.max(0, rect.top - PAD) }}
          />
          <button
            type="button"
            aria-label={t('tipDismiss')}
            onClick={() => dismiss(false)}
            className="absolute cursor-default bg-black/55"
            style={{
              left: 0,
              top: rect.bottom + PAD,
              width: '100%',
              height: Math.max(0, window.innerHeight - rect.bottom - PAD),
            }}
          />
          <button
            type="button"
            aria-label={t('tipDismiss')}
            onClick={() => dismiss(false)}
            className="absolute cursor-default bg-black/55"
            style={{
              left: 0,
              top: Math.max(0, rect.top - PAD),
              width: Math.max(0, rect.left - PAD),
              height: rect.height + PAD * 2,
            }}
          />
          <button
            type="button"
            aria-label={t('tipDismiss')}
            onClick={() => dismiss(false)}
            className="absolute cursor-default bg-black/55"
            style={{
              left: rect.right + PAD,
              top: Math.max(0, rect.top - PAD),
              width: Math.max(0, window.innerWidth - rect.right - PAD),
              height: rect.height + PAD * 2,
            }}
          />

          {/* pulsing ring around the target (pointer-events-none → passthrough) */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute rounded-2xl ring-2 ring-white/90"
            style={{
              left: rect.left - PAD,
              top: rect.top - PAD,
              width: rect.width + PAD * 2,
              height: rect.height + PAD * 2,
            }}
            animate={{ opacity: [0.85, 1, 0.85] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          />

          {/* tooltip card */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="fixed rounded-2xl border border-border/70 bg-card p-4 shadow-2xl"
            style={{ top: card.top, left: card.left, width: card.width }}
            initial={{ opacity: 0, y: card.below ? -8 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            <div className="flex items-start gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-cyan-600 text-white shadow">
                <Compass className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold leading-snug text-foreground">{title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{body}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => dismiss(true)}
                className="rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('coachSkipAll')}
              </button>
              <Button size="sm" className="h-9 px-4" onClick={() => dismiss(false)} autoFocus>
                {t('tipGotIt')}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
