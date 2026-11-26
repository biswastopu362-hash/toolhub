'use client'

/* ================================================================== */
/* Offline resilience core — P9-W8 ("Fortify" wave 8).                 */
/*                                                                     */
/* Every connectivity decision on the platform routes through here:    */
/*                                                                     */
/*  - useOnline()      → shared `navigator.onLine` state kept honest    */
/*                       by the window's online/offline events.        */
/*  - probeConnectivity() → a REAL network round-trip used by every    */
/*                       "Retry" button, because navigator.onLine only  */
/*                       reports an interface, not reachability (dead  */
/*                       Wi-Fi and captive portals still say "online"). */
/*                                                                     */
/* The probe is a HEAD to this origin — the service worker ignores     */
/* non-GET requests, so the request always hits the actual network.    */
/* ================================================================== */

import { useSyncExternalStore } from 'react'

/**
 * Device connectivity as reported by the browser, event-synced.
 *
 * Hydration-safe by construction: React hydrates against the SERVER
 * snapshot (`true` — the server can never know better) and immediately
 * re-renders with the real client snapshot afterwards. Reading
 * `navigator.onLine` during hydration instead caused a hydration
 * mismatch whenever a session booted in airplane mode (found by the
 * P9-W8 airplane drill via the Next.js dev overlay).
 */
function subscribeConnectivity(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeConnectivity,
    () => navigator.onLine,
    () => true /* server snapshot */
  )
}

/**
 * Ask the network directly whether anything is reachable. Resolves false
 * on timeout, DNS failure, or refusal — never throws. A server that
 * rejects HEAD (405) still proves the network is up, so it counts.
 */
export async function probeConnectivity(timeoutMs = 4000): Promise<boolean> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch('/', {
      method: 'HEAD',
      cache: 'no-store',
      signal: ctrl.signal,
    })
    return res.ok || res.status === 405
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
