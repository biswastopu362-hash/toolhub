'use client'

/* ================================================================== */
/* OfflineBanner — P9-W8 ("Fortify" wave 8).                           */
/*                                                                     */
/* A slim floating pill under the status bar, visible only while the    */
/* device is offline (the status bar's WifiOff glyph stays as the       */
/* persistent indicator; this pill adds the explanation + a real Retry). */
/*                                                                     */
/*  - Retry performs a genuine reachability probe (not just onLine).    */
/*  - Recovery fires the platform-wide "Back online" toast — one funnel */
/*    so apps opening/closing never duplicate it.                       */
/*  - Dismiss hides it until the NEXT offline transition (never hides   */
/*    the actual condition permanently).                                */
/*  - Suppressed while the home screen is in edit mode (drag engine     */
/*    owns that surface) — the StatusBar glyph still informs.           */
/* ================================================================== */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { RefreshCw, WifiOff, X } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useLang } from '@/hooks/use-lang'
import { probeConnectivity, useOnline } from '@/lib/offline'
import { useGlassLayer } from '@/lib/blur-budget'

export function OfflineBanner({
  suppressed = false,
  onVisibleChange,
}: {
  suppressed?: boolean
  onVisibleChange?: (visible: boolean) => void
}) {
  const online = useOnline()
  const { t } = useLang()
  const { toast } = useToast()
  const [dismissed, setDismissed] = useState(false)
  const [probing, setProbing] = useState(false)
  const wasOffline = useRef(false)

  /* Reset dismissal on each NEW offline spell — render-time adjustment
   * (React's recommended alternative to setState-in-effect). */
  const [prevOnline, setPrevOnline] = useState(online)
  if (prevOnline !== online) {
    setPrevOnline(online)
    if (!online) setDismissed(false)
  }

  /* One funnel for the back-online celebration — fires wherever the
   * banner happens to be mounted (home or under an open app window). */
  useEffect(() => {
    if (!online) {
      wasOffline.current = true
    } else if (wasOffline.current) {
      wasOffline.current = false
      toast({
        title: t('backOnline'),
        description: t('backOnlineDesc'),
      })
    }
  }, [online, t, toast])

  const retry = useCallback(async () => {
    if (probing) return
    setProbing(true)
    const ok = await probeConnectivity()
    setProbing(false)
    if (!ok) {
      toast({
        title: t('offlineStillDown'),
        description: t('offlineStillDownDesc'),
      })
    }
    /* On success the browser fires `online` → the effect above celebrates. */
  }, [probing, t, toast])

  const visible = !online && !dismissed && !suppressed
  /* P9-W9 blur budget: the pill holds a blur slot only while visible */
  const glassMuted = useGlassLayer('offline-banner', visible, 30)

  /* Home screen shifts its grid down (mirrors the install banner contract). */
  useEffect(() => {
    onVisibleChange?.(visible)
  }, [visible, onVisibleChange])

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: -24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -24, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="pointer-events-none absolute inset-x-0 top-[max(3.6rem,calc(env(safe-area-inset-top)+3.1rem))] z-30 flex justify-center px-4"
        >
          <div
            data-offline-banner="true"
            className="pointer-events-auto flex w-full max-w-sm items-center gap-2 rounded-full border border-amber-300/40 bg-amber-950/85 py-1.5 pl-3.5 pr-1.5 text-amber-50 shadow-2xl backdrop-blur-xl"
            data-glass-muted={glassMuted ? 'true' : undefined}
          >
            <WifiOff className="size-3.5 shrink-0 text-amber-300" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-xs font-medium" title={t('offlineBannerDesc')}>
              {t('offlineBanner')}
              <span className="hidden sm:inline text-amber-200/70"> — {t('offlineBannerShort')}</span>
            </span>
            <button
              onClick={() => void retry()}
              disabled={probing}
              className="ml-1 flex h-7 shrink-0 items-center gap-1 rounded-full bg-amber-400 px-3 text-xs font-bold text-amber-950 shadow transition-transform active:scale-95 disabled:opacity-60"
              aria-label={t('offlineRetry')}
            >
              <RefreshCw className={`size-3.5 ${probing ? 'animate-spin' : ''}`} aria-hidden />
              {probing ? t('offlineRetryChecking') : t('offlineRetry')}
            </button>
            <button
              onClick={() => setDismissed(true)}
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-amber-100/70 transition-colors hover:bg-white/10 hover:text-amber-50"
              aria-label={t('offlineDismiss')}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
