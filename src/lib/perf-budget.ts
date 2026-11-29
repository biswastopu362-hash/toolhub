'use client'

/*
 * P9-W9 — Performance budgets
 *
 * Every app belongs to one of three budget classes and is measured
 * locally each time it opens:
 *
 *  - startup     — AppWindow mount → first real content paint
 *                  (lazy chunk load + first commit, skeleton excluded)
 *  - interaction — worst long frame / interaction latency observed
 *                  while the app is open (longtask + event timing)
 *
 * Measurements live in localStorage `toolhub.perf.v1` (14-day retention,
 * 40-session cap — same privacy contract as crash telemetry: never
 * uploaded). The Admin Console aggregates them into per-app verdicts
 * against the class budget and flags regressions.
 */

export type PerfClass = 'light' | 'standard' | 'heavy'
export type PerfTier = 'phone' | 'tablet' | 'desktop'
export type PerfVerdict = 'pass' | 'warn' | 'fail'

export interface PerfBudget {
  startupMs: number
  interactionMs: number
}

export const PERF_BUDGETS: Record<PerfClass, PerfBudget> = {
  light: { startupMs: 300, interactionMs: 50 },
  standard: { startupMs: 500, interactionMs: 100 },
  heavy: { startupMs: 900, interactionMs: 160 },
}

export const PERF_CLASS_LABEL: Record<PerfClass, string> = {
  light: 'Light',
  standard: 'Standard',
  heavy: 'Heavy',
}

/* Games, media studios and code surfaces carry canvas/video/worker loads */
const HEAVY_APPS = new Set([
  'gallery',
  'camera',
  'video-studio',
  'video-player',
  'video-converter',
  'paint-studio',
  'design-studio',
  'sheet-studio',
  'audio-studio',
  'image-tools',
  'collage-maker',
  'sticker-studio',
  'subtitle-studio',
  'gif-maker',
  'screen-recorder',
  'presentation-studio',
  'wallpaper-studio',
  'game-2048',
  'sudoku',
  'minesweeper',
  'snake',
  'memory-match',
  'bangla-wordle',
  '2p-arcade',
  'solitaire',
  'trivia-quiz',
  'game-center',
  'code-editor',
  'ai-chat',
  'ai-writer',
  'translator',
  'tts-studio',
  'speech-to-text',
])

/* Tiny stateless utilities that must snap open */
const LIGHT_APPS = new Set([
  'calculator',
  'unit-converter',
  'qr-generator',
  'password-generator',
  'age-calculator',
  'emi-calculator',
  'travel-fuel',
  'text-tools',
  'color-tool',
  'base64-tool',
  'random-tools',
  'hash-uuid',
  'clock',
  'metronome',
  'compass',
  'device-info',
  'font-playground',
  'flashcards',
])

export function perfClassFor(appId: string): PerfClass {
  if (HEAVY_APPS.has(appId)) return 'heavy'
  if (LIGHT_APPS.has(appId)) return 'light'
  return 'standard'
}

export function budgetFor(appId: string): PerfBudget & { perfClass: PerfClass } {
  const perfClass = perfClassFor(appId)
  return { perfClass, ...PERF_BUDGETS[perfClass] }
}

/* ------------------------------------------------------------------ */
/* Local session store                                                 */
/* ------------------------------------------------------------------ */

export interface PerfSession {
  appId: string
  ts: number
  /** AppWindow mount → first real content, ms (only ready sessions kept) */
  startupMs: number
  /** Worst long frame / interaction latency while open, ms */
  interactionMs: number
  tier: PerfTier
}

const KEY = 'toolhub.perf.v1'
const RETAIN_DAYS = 14
const MAX_SESSIONS = 40

interface PerfStore {
  sessions: PerfSession[]
}

const EMPTY_STORE: PerfStore = { sessions: [] }

function isSession(v: unknown): v is PerfSession {
  if (typeof v !== 'object' || v === null) return false
  const s = v as Record<string, unknown>
  return (
    typeof s.appId === 'string' &&
    s.appId.length > 0 &&
    typeof s.ts === 'number' &&
    Number.isFinite(s.ts) &&
    typeof s.startupMs === 'number' &&
    s.startupMs >= 0 &&
    typeof s.interactionMs === 'number' &&
    s.interactionMs >= 0 &&
    (s.tier === 'phone' || s.tier === 'tablet' || s.tier === 'desktop')
  )
}

function load(): PerfStore {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PerfStore | null
    if (!raw || !Array.isArray(raw.sessions)) return EMPTY_STORE
    return { sessions: raw.sessions.filter(isSession) }
  } catch {
    /* corrupt store — the storage audit quarantines it; start fresh */
    return EMPTY_STORE
  }
}

function save(store: PerfStore): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    /* quota exceeded — measurement is best-effort */
  }
}

function prune(sessions: PerfSession[]): PerfSession[] {
  const cutoff = Date.now() - RETAIN_DAYS * 86_400_000
  const fresh = sessions.filter((s) => s.ts >= cutoff)
  return fresh.slice(-MAX_SESSIONS)
}

export function recordPerfSession(session: PerfSession): void {
  const store = load()
  store.sessions = prune([...store.sessions, session])
  save(store)
}

export function getPerfSessions(): PerfSession[] {
  return load().sessions
}

export function clearPerfHistory(): void {
  save({ sessions: [] })
}

/* ------------------------------------------------------------------ */
/* Aggregation — per-app verdicts against the class budget             */
/* ------------------------------------------------------------------ */

export interface AppPerfRow {
  appId: string
  perfClass: PerfClass
  budget: PerfBudget
  sessions: number
  p50: number | null
  p90: number | null
  worstStartup: number | null
  worstInteraction: number
  verdict: PerfVerdict
}

export interface PerfReport {
  rows: AppPerfRow[]
  measured: number
  pass: number
  warn: number
  fail: number
  totalSessions: number
  worstStartupApp: string | null
  worstStartupMs: number
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  return sorted[Math.max(0, idx)]
}

export function getPerfReport(): PerfReport {
  const sessions = getPerfSessions()
  const byApp = new Map<string, PerfSession[]>()
  for (const s of sessions) {
    const list = byApp.get(s.appId) ?? []
    list.push(s)
    byApp.set(s.appId, list)
  }

  const rows: AppPerfRow[] = []
  let worstStartupApp: string | null = null
  let worstStartupMs = 0

  for (const [appId, list] of byApp) {
    const starts = list.map((s) => s.startupMs).sort((a, b) => a - b)
    const worstInteraction = Math.max(...list.map((s) => s.interactionMs))
    const budget = budgetFor(appId)
    const p50 = percentile(starts, 50)
    const p90 = percentile(starts, 90)
    const worstStartup = starts[starts.length - 1] ?? null
    if ((worstStartup ?? 0) > worstStartupMs) {
      worstStartupMs = worstStartup ?? 0
      worstStartupApp = appId
    }

    const startupReference = list.length >= 3 ? p90 : (worstStartup ?? 0)
    const fail =
      startupReference > budget.startupMs || worstInteraction > budget.interactionMs
    const warn =
      !fail && startupReference > budget.startupMs * 0.8

    rows.push({
      appId,
      perfClass: budget.perfClass,
      budget: { startupMs: budget.startupMs, interactionMs: budget.interactionMs },
      sessions: list.length,
      p50,
      p90,
      worstStartup,
      worstInteraction,
      verdict: fail ? 'fail' : warn ? 'warn' : 'pass',
    })
  }

  const rank = { fail: 0, warn: 1, pass: 2 } as const
  rows.sort(
    (a, b) => rank[a.verdict] - rank[b.verdict] || (b.p90 ?? 0) - (a.p90 ?? 0)
  )

  return {
    rows,
    measured: rows.length,
    pass: rows.filter((r) => r.verdict === 'pass').length,
    warn: rows.filter((r) => r.verdict === 'warn').length,
    fail: rows.filter((r) => r.verdict === 'fail').length,
    totalSessions: sessions.length,
    worstStartupApp,
    worstStartupMs,
  }
}
