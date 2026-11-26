'use client'

import { useEffect } from 'react'

/* ================================================================== */
/* Service worker lifecycle — P9-W8 ("Fortify" wave 8).                */
/*                                                                     */
/* sw.js ships with skipWaiting, so a freshly installed worker takes    */
/* control immediately; this module makes that safe and observable:     */
/*                                                                     */
/*  1. Registers with `updateViaCache: 'none'` so update checks always  */
/*     see the newest /sw.js bytes (no heuristic-cached stale script).  */
/*  2. When an updated worker takes over mid-session, reloads ONCE —    */
/*     the classic stale-chunk killer. Armed only when a real update     */
/*     was detected, so a first-visit `clients.claim()` never reloads.   */
/*  3. Exposes checkForSwUpdate() for Settings → Software update and    */
/*     getSwInfo() for the version/cache readout.                       */
/* ================================================================== */

export interface SwInfo {
  supported: boolean
  registered: boolean
  /** newest toolhub-* cache snapshot name, e.g. "toolhub-v5" */
  cache?: string
}

/** Read the live SW registration + newest toolhub cache snapshot. */
export async function getSwInfo(): Promise<SwInfo> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { supported: false, registered: false }
  }
  const reg = await navigator.serviceWorker.getRegistration()
  let cache: string | undefined
  try {
    if ('caches' in window) {
      const names = await caches.keys()
      cache = names
        .filter((n) => n.startsWith('toolhub-'))
        .sort()
        .pop()
    }
  } catch {
    /* cache inspection is best-effort */
  }
  return { supported: true, registered: Boolean(reg), cache }
}

/**
 * Ask the browser to re-fetch /sw.js and install any newer worker.
 * Resolves 'updated' the moment an update is discovered (the page then
 * reloads itself), 'current' when nothing new arrived within the wait
 * window, or 'unsupported' where service workers don't exist.
 */
export async function checkForSwUpdate(waitMs = 8000): Promise<'updated' | 'current' | 'unsupported'> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported'
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) return 'unsupported'

  let found = false
  const onUpdate = () => {
    found = true
  }
  reg.addEventListener('updatefound', onUpdate)
  try {
    await reg.update()
  } catch {
    return 'current'
  }

  const deadline = Date.now() + waitMs
  while (Date.now() < deadline && !found) {
    await new Promise((r) => setTimeout(r, 250))
  }
  reg.removeEventListener('updatefound', onUpdate)
  return found ? 'updated' : 'current'
}

/**
 * Reload the page exactly once when a NEW worker takes control of an
 * already-controlled page. First-visit activation (no previous
 * controller) must not reload — that's just the initial claim.
 */
function armUpdateReload(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  let fresh = true
  if (navigator.serviceWorker.controller) fresh = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (fresh) {
      /* first controller claiming this page — normal boot, no reload */
      fresh = false
      return
    }
    try {
      const k = 'toolhub.sw.reloaded'
      const at = Number(sessionStorage.getItem(k) ?? 0)
      if (Date.now() - at < 15_000) return /* loop guard */
      sessionStorage.setItem(k, String(Date.now()))
    } catch {
      /* private mode — still reload once per navigation */
    }
    window.location.reload()
  })
}

/** Registers the service worker for PWA/offline support */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
    armUpdateReload()
    const onLoad = () => {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
        /* SW registration is best-effort; app still works without it */
      })
    }
    if (document.readyState === 'complete') onLoad()
    else window.addEventListener('load', onLoad)
    return () => window.removeEventListener('load', onLoad)
  }, [])
  return null
}
