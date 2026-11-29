'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

/*
 * P9-W9 — Blur budget
 *
 * backdrop-filter is one of the priciest GPU operations on phones: every
 * glass surface forces the compositor to re-sample everything behind it
 * each frame. Stacked glass (shade over widgets, dialog over shade) can
 * blow the frame budget on mid-range devices even when nothing else is
 * wrong. The budget has two rules:
 *
 *  1. Radius cap — on phone-tier viewports (<768px) blur radii above
 *     `md` are downgraded to a perceptually-near 4–6px (globals.css).
 *     Desktop/tablet keep the full glass look.
 *  2. Single topmost glass layer — shell surfaces register through
 *     useGlassLayer(); on phones only the most recently opened layer
 *     may blur, everything beneath renders solid (`data-glass-muted`).
 *
 * Both mechanisms read a single `data-blur-budget` attribute on <html>,
 * so the CSS stays declarative and there is no per-frame JS work.
 */

export type DeviceTier = 'phone' | 'tablet' | 'desktop'

const PHONE_MAX = 767.98
const TABLET_MAX = 1023.98

export function deviceTierNow(): DeviceTier {
  if (typeof window === 'undefined') return 'desktop'
  const w = window.innerWidth
  if (w <= PHONE_MAX) return 'phone'
  if (w <= TABLET_MAX) return 'tablet'
  return 'desktop'
}

function syncTierAttr(tier: DeviceTier): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.blurBudget = tier
  }
}

/** Reactive device tier (resize/orientation aware, rAF-throttled). */
export function useDeviceTier(): DeviceTier {
  const [tier, setTier] = useState<DeviceTier>(() => deviceTierNow())

  useEffect(() => {
    syncTierAttr(tier)
  }, [tier])

  useEffect(() => {
    let raf = 0
    const onResize = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setTier(deviceTierNow()))
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
      cancelAnimationFrame(raf)
    }
  }, [])

  return tier
}

/* ------------------------------------------------------------------ */
/* Glass layer stack — newest active surface holds the blur slot       */
/* ------------------------------------------------------------------ */

interface GlassEntry {
  id: string
  /** visual stacking rank — mirrors the surface's z-index */
  rank: number
  /** registration order — tie-breaker for equal ranks */
  seq: number
}

let stack: GlassEntry[] = []
let seqCounter = 0
let listeners = new Set<() => void>()
let snapshot = ''

/** The layer that holds the blur slot: highest rank, then newest. */
function topEntry(): GlassEntry | null {
  let best: GlassEntry | null = null
  for (const e of stack) {
    if (!best || e.rank > best.rank || (e.rank === best.rank && e.seq > best.seq)) {
      best = e
    }
  }
  return best
}

function emit(): void {
  snapshot = stack.map((e) => `${e.id}:${e.rank}`).join('|')
  /* debug aid: lets drills inspect the live stack (harmless string) */
  if (typeof window !== 'undefined') {
    ;(window as unknown as { __glassStack?: string }).__glassStack = snapshot
  }
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function getSnapshot(): string {
  return snapshot
}

export function pushGlassLayer(id: string, rank = 0): void {
  if (!stack.some((e) => e.id === id)) {
    seqCounter += 1
    stack.push({ id, rank, seq: seqCounter })
  }
  emit()
}

export function popGlassLayer(id: string): void {
  stack = stack.filter((e) => e.id !== id)
  emit()
}

/**
 * Register a glass surface for the duration it is mounted/active.
 * Returns `muted` — true when (on phone tier) this surface is NOT the
 * visually-topmost active glass layer (highest `rank`, ties broken by
 * registration order), meaning it must render solid. Attach the result
 * as `data-glass-muted={muted ? 'true' : undefined}` on every element
 * of the surface that carries a backdrop-blur class.
 */
export function useGlassLayer(id: string, active: boolean, rank = 0): boolean {
  const tier = useDeviceTier()

  useEffect(() => {
    if (!active) return
    pushGlassLayer(id, rank)
    return () => popGlassLayer(id)
  }, [id, active, rank])

  const top = useSyncExternalStore(subscribe, getSnapshot, () => '')

  if (!active || tier !== 'phone') return false
  const parts = top ? top.split('|') : []
  if (parts.length === 0) return false
  let bestId = ''
  let bestRank = -1
  let bestSeq = -1
  parts.forEach((p, i) => {
    const sep = p.lastIndexOf(':')
    const id = sep < 0 ? p : p.slice(0, sep)
    const rank = sep < 0 ? 0 : Number(p.slice(sep + 1)) || 0
    if (rank > bestRank || (rank === bestRank && i > bestSeq)) {
      bestId = id
      bestRank = rank
      bestSeq = i
    }
  })
  return bestId !== id
}

/* test-only: reset module state between drills */
export function __resetGlassStack(): void {
  stack = []
  listeners = new Set()
  snapshot = ''
}
