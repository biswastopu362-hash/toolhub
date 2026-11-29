'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { deviceTierNow } from '@/lib/blur-budget'
import { recordPerfSession, type PerfSession } from '@/lib/perf-budget'

/**
 * P9-W9 — startup & interaction probe for AppWindow.
 *
 *  - startup:   AppWindow mount → first real content commit inside the
 *               app body (the lazy chunk's ToolSkeleton is excluded via
 *               its `data-tool-skeleton` marker). Detected with a
 *               MutationObserver + an initial double-rAF check for the
 *               cached-chunk path.
 *  - interaction: worst long task / interaction-event latency observed
 *               while the app is open (PerformanceObserver, guarded for
 *               unsupported browsers).
 *
 * One session is recorded per app close — only if real content was
 * reached (closed-mid-load sessions are dropped, they carry no budget
 * signal). Never uploaded; see perf-budget.ts.
 */
export function usePerfProbe(
  appId: string,
  bodyRef: RefObject<HTMLElement | null>,
  enabled: boolean
): void {
  const startRef = useRef(0)
  const readyRef = useRef(0)
  const interactRef = useRef(0)

  useEffect(() => {
    if (!enabled) return

    startRef.current = performance.now()
    readyRef.current = 0
    interactRef.current = 0

    const checkReady = () => {
      if (readyRef.current > 0) return
      const el = bodyRef.current
      if (!el) return
      /* Ready = content committed and the lazy loader's skeleton is gone.
       * querySelector covers every nesting shape (fragment children or a
       * wrapper); app-internal loaders without the marker don't block. */
      const hasReal = el.children.length > 0 && el.querySelector('[data-tool-skeleton]') === null
      if (hasReal) {
        readyRef.current = performance.now() - startRef.current
      }
    }

    /* content swap watcher (skeleton → real DOM) */
    const mo = new MutationObserver(() => checkReady())
    if (bodyRef.current) {
      mo.observe(bodyRef.current, { childList: true, subtree: true })
    }

    /* initial check for already-cached chunks (content before observer ticks) */
    const rafs = [0, 0]
    rafs[0] = requestAnimationFrame(() => {
      rafs[1] = requestAnimationFrame(checkReady)
    })

    /* jank / interaction latency watchers */
    const observers: PerformanceObserver[] = []
    const bump = (ms: number) => {
      if (ms > interactRef.current) interactRef.current = ms
    }
    try {
      const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) bump(e.duration)
      })
      po.observe({ type: 'longtask', buffered: false })
      observers.push(po)
    } catch {
      /* longtask unsupported — event timing still covers interactions */
    }
    try {
      const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          const et = e as PerformanceEventTiming & { interactionId?: number }
          /* only real user interactions (interactionId), not synthetics */
          if (et.interactionId && et.interactionId > 0) bump(e.duration)
        }
      })
      po.observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit)
      observers.push(po)
    } catch {
      /* event timing unsupported */
    }

    const session: PerfSession = {
      appId,
      ts: 0,
      startupMs: 0,
      interactionMs: 0,
      tier: deviceTierNow(),
    }

    return () => {
      mo.disconnect()
      for (const po of observers) po.disconnect()
      cancelAnimationFrame(rafs[0])
      cancelAnimationFrame(rafs[1])

      /* record only sessions that reached real content */
      if (readyRef.current > 0) {
        recordPerfSession({
          ...session,
          ts: Date.now(),
          startupMs: Math.round(readyRef.current),
          interactionMs: Math.round(interactRef.current),
        })
      }
    }
  }, [appId, bodyRef, enabled])
}
