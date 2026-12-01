'use client'

/**
 * P10-W1 Onboarding v2 — per-app first-open tip card.
 *
 * A compact, non-blocking bottom card that floats above an app window the
 * first time that app opens. Dismissal persists in `toolhub-store.tipsSeen`
 * (appId → tip id), so the card never repeats — unless a tip's content id
 * is bumped or the user replays tips from Settings.
 *
 * Deliberately solid `bg-card` with a shadow (no backdrop-blur): the phone
 * keeps its single glass slot (blur-budget) for full-screen overlays, and
 * a small card gains nothing from glass. pointer-events stay on the card
 * only, so the app beneath remains fully usable while the tip is up.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Lightbulb, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLang } from '@/hooks/use-lang'
import { getTipFor } from '@/lib/tools/app-tips'
import { useAppStore } from '@/lib/store/app-store'

/** Delay so the 440ms app-zoom settles before the card slides in. */
const SHOW_DELAY_MS = 700

export function AppTipOverlay({ appId }: { appId: string | null }) {
  const { t } = useLang()
  /* reactive: Settings "Replay tips" re-shows cards even mid-session */
  const tipsSeen = useAppStore((s) => s.tipsSeen)
  const [visibleId, setVisibleId] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const tip = appId ? getTipFor(appId) : null
  const ackedId = appId ? tipsSeen[appId] : undefined

  /* React's documented "adjust state during render" pattern: when the open
   * app changes or a tip gets acked, drop the stale card immediately — no
   * effect, no cascading render. */
  const stale = visibleId !== null && (!tip || tip.id !== visibleId || ackedId === tip.id)
  if (stale) setVisibleId(null)

  useEffect(() => {
    /* nothing to show, or already showing — make sure no timer lingers */
    if (visibleId !== null || !appId || !tip || ackedId === tip.id) {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      return
    }
    if (timerRef.current) return
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      setVisibleId(tip.id)
    }, SHOW_DELAY_MS)
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [appId, tip, ackedId, visibleId])

  const dismiss = useCallback(() => {
    if (!appId || !visibleId) return
    useAppStore.getState().markTipSeen(appId, visibleId)
    setVisibleId(null)
  }, [appId, visibleId])

  const show = Boolean(appId && tip && !stale && visibleId === tip.id)

  return (
    <AnimatePresence>
      {show && tip && (
        <motion.div
          key={`${appId}-${tip.id}`}
          /* above AppWindow (z-50), below quick menus (z-60) + onboarding (z-95) */
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[55] flex justify-center px-3"
          style={{ paddingBottom: 'calc(0.9rem + env(safe-area-inset-bottom))' }}
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.26, ease: [0.32, 0.72, 0, 1] }}
        >
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto w-full max-w-md rounded-2xl border border-border/70 bg-card p-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow">
                <Lightbulb className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t('tipLabel')}
                </p>
                <h3 className="mt-0.5 text-sm font-bold leading-snug text-foreground">
                  {tip.title}
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {tip.body}
                </p>
              </div>
              <button
                type="button"
                onClick={dismiss}
                aria-label={t('tipDismiss')}
                className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 flex justify-end">
              <Button size="sm" className="h-9 px-4" onClick={dismiss}>
                {t('tipGotIt')}
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
