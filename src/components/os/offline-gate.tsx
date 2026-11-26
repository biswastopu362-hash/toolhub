'use client'

/* ================================================================== */
/* Offline app screens — P9-W8 ("Fortify" wave 8).                     */
/*                                                                     */
/* Two states rendered by the OS app window:                           */
/*                                                                     */
/*  - OfflineAppScreen  → full gate for apps whose core experience is  */
/*    a live service (AI set, linked platforms). Replaces the app body  */
/*    entirely so no failing network call ever surfaces to the user.    */
/*                                                                     */
/*  - OfflineStrip      → slim, non-blocking notice for apps that      */
/*    degrade gracefully offline (cached rates, last forecast, local   */
/*    prayer calculation). Content keeps rendering underneath.          */
/*                                                                     */
/* Both are privacy-honest: the copy reminds the owner that offline     */
/* behavior never sends their data anywhere.                            */
/* ================================================================== */

import { useState } from 'react'
import { ArrowLeft, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { useLang } from '@/hooks/use-lang'
import { probeConnectivity } from '@/lib/offline'
import type { Tool } from '@/lib/tools/types'

/**
 * Full-screen offline state for network-required apps. "Retry" performs a
 * real reachability probe — if the network is back, `onRecovered` lets the
 * parent re-mount the app body fresh (with `navigator.vibrate` feedback).
 */
export function OfflineAppScreen({
  app,
  onRecovered,
  onHome,
}: {
  app: Tool
  onRecovered: () => void
  onHome: () => void
}) {
  const { t } = useLang()
  const { toast } = useToast()
  const [probing, setProbing] = useState(false)

  const retry = async () => {
    if (probing) return
    setProbing(true)
    const ok = await probeConnectivity()
    setProbing(false)
    if (ok) {
      try {
        navigator.vibrate?.(18)
      } catch {
        /* haptics optional */
      }
      onRecovered()
    } else {
      toast({
        title: t('offlineStillDown'),
        description: t('offlineStillDownDesc'),
      })
    }
  }

  return (
    <div
      data-offline-screen={app.id}
      className="flex min-h-full flex-col items-center justify-center gap-5 px-6 py-12 text-center"
    >
      <div className="relative">
        <span
          style={{ '--glow': app.glow } as React.CSSProperties}
          className={`flex size-20 items-center justify-center rounded-[1.4rem] bg-gradient-to-br ${app.gradient} text-white ring-1 ring-black/10 shadow-[0_10px_28px_-10px_var(--glow)] opacity-90`}
        >
          <app.icon className="size-10" aria-hidden />
        </span>
        <span className="absolute -bottom-2 -right-2 grid size-9 place-items-center rounded-full border-4 border-background bg-amber-500 text-white shadow-lg">
          <WifiOff className="size-4" aria-hidden />
        </span>
      </div>

      <div className="max-w-sm space-y-1.5">
        <h2 className="text-lg font-extrabold tracking-tight">{t('offlineScreenTitle')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t('offlineScreenDesc', { name: app.name })}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <Button
          onClick={() => void retry()}
          disabled={probing}
          className="h-11 gap-2 rounded-full px-6 font-semibold"
        >
          <RefreshCw className={`size-4 ${probing ? 'animate-spin' : ''}`} aria-hidden />
          {probing ? t('offlineRetryChecking') : t('offlineRetry')}
        </Button>
        <Button
          variant="ghost"
          onClick={onHome}
          className="h-11 gap-2 rounded-full px-5 text-muted-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('offlineGoHome')}
        </Button>
      </div>

      <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-muted-foreground/70">
        {t('offlinePrivacyNote')}
      </p>
    </div>
  )
}

/**
 * Slim non-blocking notice shown above content in apps that keep working
 * offline with degraded (cached) data — currency rates, weather, prayer times.
 */
export function OfflineStrip() {
  const { t } = useLang()
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-400/25 bg-amber-400/10 px-4 py-2 text-[12px] font-medium text-amber-700 dark:text-amber-300"
    >
      <WifiOff className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{t('offlineStrip')}</span>
    </div>
  )
}
