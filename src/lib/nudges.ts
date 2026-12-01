/**
 * P10-W1 Onboarding v2 — discoverability nudges.
 *
 * One-shot, data-driven hints delivered as notifications in the existing
 * OS shade (tap opens the suggested app — `appId` rides on the payload).
 * Everything is computed from the persisted app store, so no new tracking
 * or storage keys are needed:
 *
 *   1. "Try" nudges    — installed apps never opened (recents is the proxy)
 *   2. Folders nudge   — big home grid, zero folders created
 *   3. Widgets nudge   — user disabled every home widget
 *   4. Favorites nudge — active user with an empty favorites list
 *
 * Delivery discipline: at most MAX_PER_SESSION per boot, each nudge id is
 * pushed once ever (`nudgesSeen` in toolhub-store), and ids already present
 * in the shade are skipped so the list can never double up.
 */

import { tools } from '@/lib/tools/registry'
import { DOCK_IDS } from '@/lib/constants'
import type { HomeItem } from '@/lib/home-layout'
import { listOsNotifications, pushOsNotification } from '@/lib/os/notifications'

export interface Nudge {
  /** stable id — doubles as the notification id + seen-marker key */
  id: string
  /** app the shade deep-opens on tap */
  appId: string
  title: string
  body: string
}

/** Inputs the engine needs — a subset of AppState for easy pure testing. */
export interface NudgeState {
  installed: string[]
  recents: string[]
  favorites: string[]
  layout: HomeItem[]
  widgets: string[]
  nudgesSeen: Record<string, string>
}

export const MAX_PER_SESSION = 2

/** Apps that are chrome, not discovery targets. */
const NUDGE_SKIP = new Set<string>([...DOCK_IDS, 'admin-console', 'help', 'settings'])

export function computeNudges(state: NudgeState): Nudge[] {
  const out: Nudge[] = []
  const seen = state.nudgesSeen ?? {}
  const opened = new Set(state.recents)

  /* 1) never-opened installed apps, registry order = curated priority */
  for (const t of tools) {
    if (out.length >= MAX_PER_SESSION) break
    if (!state.installed.includes(t.id)) continue
    if (NUDGE_SKIP.has(t.id)) continue
    if (opened.has(t.id)) continue
    if (seen[`nudge.try-${t.id}`]) continue
    out.push({
      id: `nudge.try-${t.id}`,
      appId: t.id,
      title: `Try ${t.name}`,
      body: t.description,
    })
  }

  if (out.length >= MAX_PER_SESSION) return out

  /* 2) folders: a crowded home with zero organization */
  const homeAppCount = state.layout.filter((it) => it.kind === 'app').length
  const hasFolder = state.layout.some((it) => it.kind === 'folder')
  if (!hasFolder && homeAppCount >= 10 && !seen['nudge.folders']) {
    out.push({
      id: 'nudge.folders',
      appId: 'help',
      title: 'Tidy up with folders',
      body: 'Long-press an icon and drop it on another app to create a folder — quick actions live in the same menu.',
    })
    if (out.length >= MAX_PER_SESSION) return out
  }

  /* 3) widgets: all disabled — point the way back */
  if ((state.widgets ?? []).length === 0 && !seen['nudge.widgets']) {
    out.push({
      id: 'nudge.widgets',
      appId: 'settings',
      title: 'Bring widgets back',
      body: 'Clock, weather and more can live on your first home page again — re-enable them from Settings.',
    })
    if (out.length >= MAX_PER_SESSION) return out
  }

  /* 4) favorites: an active user with none pinned */
  if (state.favorites.length === 0 && state.recents.length >= 3 && !seen['nudge.favorites']) {
    out.push({
      id: 'nudge.favorites',
      appId: 'help',
      title: 'Pin a favorite',
      body: 'Long-press any app and choose “Add to favorites” to keep it one tap away.',
    })
  }

  return out
}

/**
 * Push the pending nudges for this boot into the OS shade and mark them
 * delivered. Returns how many were pushed. `markSeen` is injected so the
 * caller wires it to the zustand store without importing it here.
 */
export function pushPendingNudges(
  state: NudgeState,
  markSeen: (id: string) => void
): number {
  const pending = computeNudges(state)
  if (pending.length === 0) return 0
  const existing = new Set(listOsNotifications().map((n) => n.id))
  let pushed = 0
  for (const n of pending.slice(0, MAX_PER_SESSION)) {
    if (existing.has(n.id)) {
      markSeen(n.id)
      continue
    }
    pushOsNotification({ id: n.id, appId: n.appId, title: n.title, body: n.body })
    markSeen(n.id)
    pushed += 1
  }
  return pushed
}
