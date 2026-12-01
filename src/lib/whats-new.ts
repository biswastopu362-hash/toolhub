/**
 * P10-W1 Onboarding v2 — "What's new" digest content.
 *
 * One entry per platform release: the highlights a returning user should
 * know about. The digest modal (onboarding-v2.tsx) shows the entry matching
 * APP_VERSION once per device — acked via `toolhub-store.platformVersionSeen`
 * so it re-appears automatically after the next upgrade and never nags in
 * between. The re-open trigger lives in Settings → About ("See what's new").
 */

import {
  CloudOff,
  DatabaseBackup,
  Gauge,
  Radar,
  ShieldCheck,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react'
import { APP_VERSION } from '@/lib/constants'

export interface WhatsNewItem {
  icon: LucideIcon
  title: string
  body: string
}

export interface WhatsNewEntry {
  version: string
  tagline: string
  items: WhatsNewItem[]
}

export const WHATS_NEW: WhatsNewEntry[] = [
  {
    version: '2.3.0',
    tagline: 'The reliability release',
    items: [
      {
        icon: ShieldCheck,
        title: 'Crash & error telemetry',
        body: 'Apps now report crashes and errors locally — a 14-day trend, per-app breakdowns and a session health score live in the Admin Console.',
      },
      {
        icon: WandSparkles,
        title: 'Input hardening',
        body: 'Pasting into any of the 90 apps is cleaned automatically — control characters, zero-width tricks and 300-character walls never reach a field.',
      },
      {
        icon: CloudOff,
        title: 'Offline resilience',
        body: 'Every app declares an offline contract: network-required ones show graceful offline states and failed calls get one-tap retry banners.',
      },
      {
        icon: Gauge,
        title: 'Performance budgets',
        body: 'Startup and interaction budgets per app, plus blur budgets on phones so glass effects never tax mid-range devices.',
      },
      {
        icon: DatabaseBackup,
        title: 'Storage audit',
        body: 'All data stores are mapped, migration-tested and covered by backup/restore — corrupt files quarantine themselves instead of crashing.',
      },
      {
        icon: Radar,
        title: '90-app QA marathon',
        body: 'The full catalog passed a zero-error marathon at phone and desktop sizes before this release shipped.',
      },
    ],
  },
]

/** The digest entry for the running platform version, if one exists. */
export function getCurrentWhatsNew(): WhatsNewEntry | null {
  return WHATS_NEW.find((e) => e.version === APP_VERSION) ?? null
}
