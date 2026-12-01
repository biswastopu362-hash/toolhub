'use client'

/**
 * P10-W1 Onboarding v2 — upgrade digest + discoverability nudges.
 *
 * <WhatsNewDigest/>
 *   One-time "What's new in ToolHub" modal for the running APP_VERSION.
 *   Sequenced behind the first-run tour: it only opens once the D85
 *   onboarding flag exists, the shell sits on the home route, and the
 *   user hasn't acked this version yet (`toolhub-store.platformVersionSeen`).
 *   Re-openable any time via the `toolhub:whats-new` window event
 *   (Settings → About) or Help Center's changelog tab.
 *
 * <DiscoverabilityNudges/>
 *   Invisible boot watcher: ~6s after launch, computes discoverability
 *   nudges from the persisted store (never-opened apps, empty folders /
 *   widgets / favorites) and pushes up to two into the existing OS
 *   notification shade. Every nudge id fires once ever.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { NotebookPen, Sparkles, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useLang } from '@/hooks/use-lang'
import { APP_VERSION } from '@/lib/constants'
import { getCurrentWhatsNew } from '@/lib/whats-new'
import { useGlassLayer } from '@/lib/blur-budget'
import { useAppStore } from '@/lib/store/app-store'
import { pushPendingNudges } from '@/lib/nudges'

const ONBOARDED_KEY = 'toolhub-onboarded'
/** celebration toast lands at 1800ms — the digest never races it */
const FIRST_CHECK_MS = 2600
const POLL_MS = 1500
const NUDGE_DELAY_MS = 6000

function onHomeRoute(): boolean {
  const h = window.location.hash
  return h === '' || h === '#' || h === '#/'
}

export function WhatsNewDigest() {
  const { t } = useLang()
  const entry = useMemo(() => getCurrentWhatsNew(), [])
  const [open, setOpen] = useState(false)
  /* P9-W9 blur budget: the digest takes the phone's single blur slot */
  const glassMuted = useGlassLayer('whats-new', open, 95)
  const doneRef = useRef(false)

  const ack = useCallback(() => {
    if (!entry) return
    useAppStore.getState().setPlatformVersionSeen(entry.version)
    setOpen(false)
  }, [entry])

  useEffect(() => {
    if (!entry) return
    /* manual re-open from Settings → About */
    const onManual = () => setOpen(true)
    window.addEventListener('toolhub:whats-new', onManual)

    const timer = setTimeout(() => {
      const tick = () => {
        if (doneRef.current) return
        try {
          if (useAppStore.getState().platformVersionSeen === entry.version) {
            doneRef.current = true
            return
          }
          /* first-run tour owns the spotlight until it's finished */
          if (!localStorage.getItem(ONBOARDED_KEY)) return
          /* never ambush an app session or a deep link */
          if (!onHomeRoute()) return
        } catch {
          doneRef.current = true
          return
        }
        doneRef.current = true
        setOpen(true)
      }
      tick()
      const interval = setInterval(() => {
        if (doneRef.current) {
          clearInterval(interval)
          return
        }
        tick()
      }, POLL_MS)
    }, FIRST_CHECK_MS)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('toolhub:whats-new', onManual)
    }
  }, [entry])

  if (!entry) return null

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="whats-new"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={ack}
          data-glass-muted={glassMuted ? 'true' : undefined}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t('whatsNewTitle')}
            className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-border/70 bg-background shadow-2xl"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* header */}
            <div className="relative flex items-start gap-3 p-5 pb-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-600 text-white shadow">
                <Sparkles className="size-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold leading-tight text-foreground">
                    {t('whatsNewTitle')}
                  </h2>
                  <Badge variant="secondary">v{entry.version}</Badge>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {entry.tagline} · {t('whatsNewSub')}
                </p>
              </div>
              <button
                type="button"
                onClick={ack}
                aria-label={t('tipDismiss')}
                className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* highlights */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-1">
              {entry.items.map((item) => (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <item.icon className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold leading-snug text-foreground">{item.title}</h3>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* footer */}
            <div className="space-y-2 p-5 pt-4">
              <Button className="h-11 w-full" onClick={ack}>
                {t('whatsNewContinue')}
              </Button>
              <Button
                variant="outline"
                className="h-11 w-full"
                onClick={() => {
                  ack()
                  window.dispatchEvent(
                    new CustomEvent<string>('toolhub:open-app', { detail: 'help' })
                  )
                }}
              >
                <NotebookPen className="size-4" aria-hidden="true" />
                {t('whatsNewFull')}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Invisible mount — pushes discoverability nudges once per session. */
export function DiscoverabilityNudges() {
  const fired = useRef(false)
  useEffect(() => {
    if (fired.current) return
    fired.current = true
    const timer = setTimeout(() => {
      const s = useAppStore.getState()
      pushPendingNudges(s, (id) => useAppStore.getState().markNudgeSeen(id))
    }, NUDGE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [])
  return null
}

/** Kept next to the digest so the whole wave reads as one unit. */
export const ONBOARDING_V2_VERSION = APP_VERSION
