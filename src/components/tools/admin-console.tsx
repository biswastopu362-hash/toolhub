'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  DatabaseZap,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  FileUp,
  Globe,
  Link2,
  Loader2,
  LockKeyhole,
  LogOut,
  MousePointerClick,
  Pencil,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
  TriangleAlert,
  Unlock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { useExternalApps } from '@/lib/tools/external'
import type { ExternalAppPayload } from '@/lib/tools/external'
import { EXTERNAL_GRADIENTS, EXTERNAL_ICONS, externalIcon } from '@/lib/tools/external-icons'
import { getDailyOpens, type DailyOpens } from '@/lib/telemetry'
import { LIMITS, validatePlatformForm, type FieldErrors } from '@/lib/input-hardening'
import { DiagnosticsCenter } from '@/components/tools/diagnostics-center'
import { CrashTelemetryPanel } from '@/components/tools/crash-telemetry-panel'
import { StorageAuditPanel } from '@/components/tools/storage-audit-panel'
import { PerformancePanel } from '@/components/tools/performance-panel'

/* ------------------------------------------------------------------ */
/* Local metadata                                                      */
/* ------------------------------------------------------------------ */

const CATEGORIES: { id: string; name: string }[] = [
  { id: 'utilities', name: 'Utilities' },
  { id: 'daily', name: 'Everyday' },
  { id: 'media', name: 'Media' },
  { id: 'games', name: 'Games' },
  { id: 'calculator', name: 'Calculators' },
  { id: 'converter', name: 'Converters' },
  { id: 'generator', name: 'Generators' },
  { id: 'text', name: 'Text' },
  { id: 'developer', name: 'Developer' },
]

interface FormState {
  name: string
  url: string
  description: string
  tagline: string
  category: string
  icon: string
  gradient: string
  glow: string
  keywords: string
  featured: boolean
  active: boolean
}

const EMPTY_FORM: FormState = {
  name: '',
  url: 'https://',
  description: '',
  tagline: '',
  category: 'utilities',
  icon: 'Globe',
  gradient: EXTERNAL_GRADIENTS[0].gradient,
  glow: EXTERNAL_GRADIENTS[0].glow,
  keywords: '',
  featured: false,
  active: true,
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Shape of /api/embed-check responses (D84 embed diagnostics). */
interface EmbedReport {
  verdict: 'yes' | 'no' | 'unknown'
  reason: string
  status: number | null
  checkedMs: number
}

/* ================================================================== */
/* Admin Console                                                       */
/* ================================================================== */

export default function AdminConsole() {
  const { toast } = useToast()
  const reloadExternals = useExternalApps((s) => s.reload)

  const [phase, setPhase] = useState<'checking' | 'locked' | 'unlocked'>('checking')
  const [apps, setApps] = useState<ExternalAppPayload[]>([])
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  /* dialog + delete state */
  const [editing, setEditing] = useState<ExternalAppPayload | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ExternalAppPayload | null>(null)

  /* D83 — reorder, open telemetry, embed diagnostics (D84), import/export */
  const [busySlug, setBusySlug] = useState<string | null>(null)
  const [embedReports, setEmbedReports] = useState<Record<string, EmbedReport>>({})
  const [embedChecking, setEmbedChecking] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  /* ---------------- session ---------------- */
  const checkSession = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/session', { cache: 'no-store' })
      const data = (await res.json()) as { authenticated?: boolean }
      setPhase(data.authenticated ? 'unlocked' : 'locked')
    } catch {
      setPhase('locked')
    }
  }, [])

  useEffect(() => {
    void checkSession()
  }, [checkSession])

  /* ---------------- list ---------------- */
  const loadList = useCallback(async (): Promise<ExternalAppPayload[]> => {
    setLoadingList(true)
    try {
      const res = await fetch('/api/admin/external-apps', { cache: 'no-store' })
      if (res.status === 401) {
        setPhase('locked')
        return []
      }
      const data = (await res.json().catch(() => ({}))) as {
        apps?: ExternalAppPayload[]
        error?: string
      }
      const list = Array.isArray(data?.apps) ? data.apps : []
      setApps(list)
      setListError(
        Array.isArray(data?.apps)
          ? null
          : data.error ||
              'The platform database is not connected on this deployment. In Vercel open your project → Storage → Create Database → Postgres, connect it to this project, then redeploy.'
      )
      return list
    } catch {
      setListError('Network error — the platform list could not be loaded.')
      return []
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    if (phase === 'unlocked') void loadList()
  }, [phase, loadList])

  const afterMutation = useCallback(async () => {
    await loadList()
    await reloadExternals()
  }, [loadList, reloadExternals])

  const logout = useCallback(async () => {
    try {
      await fetch('/api/admin/session', { method: 'DELETE' })
    } catch {
      /* ignore */
    }
    setPhase('locked')
    toast({ title: 'Signed out', description: 'Admin session ended on this device.' })
  }, [toast])

  /* ---------------- derived ---------------- */
  const liveCount = useMemo(() => apps.filter((a) => a.active).length, [apps])
  const totalOpens = useMemo(() => apps.reduce((sum, a) => sum + (a.openCount ?? 0), 0), [apps])
  const topPlatform = useMemo(
    () =>
      apps.reduce<ExternalAppPayload | null>(
        (best, a) => (!best || a.openCount > best.openCount ? a : best),
        null
      ),
    [apps]
  )
  const [hubOrigin, setHubOrigin] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setHubOrigin(window.location.origin)
  }, [])

  const copyHub = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(hubOrigin)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
      toast({ title: 'Hub link copied', description: 'Share it — everyone gets your platforms.' })
    } catch {
      toast({ title: 'Copy failed', description: 'Long-press the link to copy manually.', variant: 'destructive' })
    }
  }, [hubOrigin, toast])

  /* ---------------- D83 reorder ---------------- */
  const move = useCallback(
    async (slug: string, dir: -1 | 1) => {
      if (busySlug) return
      const idx = apps.findIndex((a) => a.id === slug)
      const next = idx + dir
      if (idx < 0 || next < 0 || next >= apps.length) return
      const reordered = [...apps]
      ;[reordered[idx], reordered[next]] = [reordered[next], reordered[idx]]
      setApps(reordered) // optimistic
      setBusySlug(slug)
      try {
        const res = await fetch('/api/admin/external-apps/reorder', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: reordered.map((a) => a.id) }),
        })
        if (!res.ok) throw new Error('failed')
        await reloadExternals()
      } catch {
        toast({ title: 'Could not save the new order', variant: 'destructive' })
        await loadList()
      } finally {
        setBusySlug(null)
      }
    },
    [apps, busySlug, loadList, reloadExternals, toast]
  )

  /* v2.1 telemetry — per-day opens, read once per unlock (local-only data) */
  const [dailyOpens, setDailyOpens] = useState<DailyOpens[]>([])
  useEffect(() => {
    if (phase === 'unlocked') setDailyOpens(getDailyOpens(14))
  }, [phase])
  const maxDaily = useMemo(() => Math.max(1, ...dailyOpens.map((d) => d.total)), [dailyOpens])
  const opensToday = dailyOpens.length > 0 ? dailyOpens[dailyOpens.length - 1].total : 0

  /* ---------------- D84 embed diagnostics ---------------- */
  const checkEmbed = useCallback(
    async (slug: string, url: string) => {
      if (embedChecking) return
      setEmbedChecking(slug)
      try {
        const res = await fetch(`/api/embed-check?url=${encodeURIComponent(url)}`, {
          cache: 'no-store',
        })
        const data = (await res.json().catch(() => ({}))) as EmbedReport & { error?: string }
        if (res.ok && data.verdict) {
          setEmbedReports((m) => ({ ...m, [slug]: data }))
        } else {
          toast({ title: data.error || 'Embed check failed', variant: 'destructive' })
        }
      } catch {
        toast({ title: 'Embed check failed', description: 'Network error — try again.', variant: 'destructive' })
      } finally {
        setEmbedChecking(null)
      }
    },
    [embedChecking, toast]
  )

  /* v2.1 — auto sweep: probe every live platform once per unlock so the
   * owner sees broken embeds without pressing anything (staggered). */
  const sweptRef = useRef(false)
  useEffect(() => {
    if (phase !== 'unlocked' || apps.length === 0 || sweptRef.current) return
    sweptRef.current = true
    void (async () => {
      for (const a of apps.filter((x) => x.active)) {
        await new Promise((r) => setTimeout(r, 250))
        const res = await fetch(`/api/embed-check?url=${encodeURIComponent(a.url)}`, {
          cache: 'no-store',
        }).catch(() => null)
        if (res && res.ok) {
          const data = (await res.json().catch(() => null)) as EmbedReport | null
          if (data?.verdict) {
            setEmbedReports((m) => ({ ...m, [a.id]: data }))
          }
        }
      }
    })()
  }, [phase, apps])

  /* v2.1 — platforms whose latest probe says they cannot embed */
  const brokenPlatforms = useMemo(
    () => apps.filter((a) => embedReports[a.id]?.verdict === 'no'),
    [apps, embedReports]
  )

  /* v2.1 — after a save, auto-run the embed check on the saved platform */
  const handleSaved = useCallback(
    async (savedUrl?: string) => {
      const list = await loadList()
      await reloadExternals()
      if (savedUrl) {
        /* the server normalizes URLs (e.g. adds a trailing slash) — compare loosely */
        const norm = (u: string) => u.replace(/\/+$/, '')
        const saved = list.find((a) => norm(a.url) === norm(savedUrl))
        if (saved) void checkEmbed(saved.id, saved.url)
      }
    },
    [loadList, reloadExternals, checkEmbed]
  )

  /* ---------------- D84 per-platform deep link ---------------- */
  const copyDeepLink = useCallback(
    async (slug: string, name: string) => {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/#/app/${slug}`)
        toast({ title: 'Platform link copied', description: `${name} opens straight from this link.` })
      } catch {
        toast({ title: 'Copy failed', variant: 'destructive' })
      }
    },
    [toast]
  )

  /* ---------------- D83 bulk export / import ---------------- */
  const exportJson = useCallback(() => {
    const payload = {
      kind: 'toolhub-platforms',
      exportedAt: new Date().toISOString(),
      apps,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `toolhub-platforms-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast({ title: 'Export ready', description: `${apps.length} platform${apps.length === 1 ? '' : 's'} saved as JSON.` })
  }, [apps, toast])

  /* ================= render ================= */
  if (phase === 'checking') {
    return (
      <div className="flex items-center justify-center gap-2.5 py-20 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        <span className="text-sm">Checking admin session…</span>
      </div>
    )
  }

  if (phase === 'locked') {
    return <LoginCard onUnlocked={() => setPhase('unlocked')} />
  }

  return (
    <div className="space-y-5 pb-6">
      {/* overview */}
      <div className="overflow-hidden rounded-3xl border border-border/70 bg-gradient-to-br from-slate-900 via-zinc-900 to-stone-950 p-5 text-white shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-white/60">
              <ShieldCheck className="size-3.5" aria-hidden /> Owner controls
            </p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight">Linked platforms</h2>
            <p className="mt-1 text-sm text-white/70">
              {apps.length === 0
                ? 'No platforms yet — add your first PWA below.'
                : `${apps.length} platform${apps.length === 1 ? '' : 's'} · ${liveCount} live in the store`}
            </p>
          </div>
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20">
            <Globe className="size-6" aria-hidden />
          </span>
        </div>

        {/* share hub */}
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-white/[0.08] p-2 pl-3.5 ring-1 ring-white/15">
          <Share2 className="size-4 shrink-0 text-white/60" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-xs text-white/85" title={hubOrigin}>
            {hubOrigin || '…'}
          </span>
          <Button
            size="sm"
            className="h-8 shrink-0 gap-1.5 rounded-full bg-white text-slate-900 hover:bg-white/90"
            onClick={() => void copyHub()}
          >
            {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-white/50">
          Anyone who opens this hub sees your platforms in the App Store — one share, all your apps.
        </p>

        {/* D83 — platform telemetry at a glance */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white/[0.08] p-2.5 ring-1 ring-white/15">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-white/60">
              <MousePointerClick className="size-3" aria-hidden /> Opens
            </p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums">{totalOpens.toLocaleString('en-US')}</p>
          </div>
          <div className="rounded-2xl bg-white/[0.08] p-2.5 ring-1 ring-white/15">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-white/60">
              <Activity className="size-3" aria-hidden /> Live
            </p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums">{liveCount}</p>
          </div>
          <div className="rounded-2xl bg-white/[0.08] p-2.5 ring-1 ring-white/15">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-white/60">
              <EyeOff className="size-3" aria-hidden /> Hidden
            </p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums">{apps.length - liveCount}</p>
          </div>
        </div>
        {topPlatform && (topPlatform.openCount ?? 0) > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-white/60">
            <Star className="size-3 fill-amber-300 text-amber-300" aria-hidden />
            Most opened: <span className="font-semibold text-white/85">{topPlatform.name}</span> ·{' '}
            {topPlatform.openCount.toLocaleString('en-US')} opens
          </p>
        )}

        {/* v2.1 — per-day opens, last 14 days (local telemetry, this device) */}
        {dailyOpens.some((d) => d.total > 0) && (
          <div className="mt-4">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-white/60">
              <BarChart3 className="size-3" aria-hidden /> Opens · last 14 days
              <span className="ml-auto font-semibold normal-case text-white/80">
                {opensToday} today
              </span>
            </p>
            <div className="mt-2 flex h-14 items-end gap-1" role="img" aria-label="Opens per day, last 14 days">
              {dailyOpens.map((d) => (
                <div
                  key={d.date}
                  title={`${d.label}: ${d.total} open${d.total === 1 ? '' : 's'}`}
                  className="flex h-full flex-1 flex-col justify-end"
                >
                  <div
                    className={cn(
                      'w-full rounded-t-[3px] transition-[height] duration-300',
                      d.isToday
                        ? 'bg-gradient-to-t from-emerald-400 to-teal-300'
                        : 'bg-white/25',
                      d.total === 0 && 'opacity-40'
                    )}
                    style={{ height: `${Math.max((d.total / maxDaily) * 100, 6)}%` }}
                  />
                </div>
              ))}
            </div>
            <p className="mt-1 text-[10px] text-white/40">
              Oldest → today · counts opens on this device
            </p>
          </div>
        )}
      </div>

      {/* P9-W1 — nine-point platform health check with owner-triggered fixes */}
      <DiagnosticsCenter />

      {/* P9-W5 — live session health, 14-day error trend, per-app offenders */}
      <CrashTelemetryPanel />

      {/* P9-W7 — migration matrix, corruption quarantine, backup coverage */}
      <StorageAuditPanel />

      {/* P9-W9 — per-app startup/interaction budgets, blur-budget tier */}
      <PerformancePanel />

      {/* list */}
      <div>
        {listError && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200"
          >
            <DatabaseZap className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-bold">Database not connected</p>
              <p className="mt-0.5 text-amber-200/80">{listError}</p>
              <Button
                size="sm"
                variant="outline"
                className="mt-2 h-8 rounded-full border-amber-400/40 text-amber-100 hover:bg-amber-400/10"
                onClick={() => void loadList()}
              >
                Retry
              </Button>
            </div>
          </div>
        )}
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-bold tracking-tight">Your platforms</h2>
          <Button
            size="sm"
            className="h-9 gap-1.5 rounded-full px-4"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="size-4" aria-hidden /> Add platform
          </Button>
        </div>

        {/* v2.1 — broken-platform alert (auto sweep results) */}
        {brokenPlatforms.length > 0 && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="font-bold">
                {brokenPlatforms.length} platform{brokenPlatforms.length === 1 ? '' : 's'} block{' '}
                embedding
              </p>
              <p className="mt-0.5 text-amber-200/80">
                These open in a new tab instead of inside the hub — details on each row below.
              </p>
            </div>
          </div>
        )}

        {loadingList && apps.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            <span className="text-sm">Loading…</span>
          </div>
        ) : apps.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed py-12 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
              <Globe className="size-7" aria-hidden />
            </span>
            <div>
              <p className="text-sm font-semibold">No linked platforms yet</p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">
                Add the PWAs you already own — users tap Get and the platform lands on their home
                screen as a shortcut. Nothing is bundled or uploaded.
              </p>
            </div>
            <Button
              size="sm"
              className="mt-1 h-9 gap-1.5 rounded-full px-4"
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="size-4" aria-hidden /> Add your first platform
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border/60 overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm">
            {apps.map((a, index) => {
              const Icon = externalIcon(a.icon)
              const report = embedReports[a.id]
              return (
                <div key={a.id} className="flex items-center gap-3 px-3.5 py-3">
                  <span
                    className={cn(
                      'flex size-11 shrink-0 items-center justify-center rounded-[0.9rem] bg-gradient-to-br text-white ring-1 ring-black/5',
                      a.gradient
                    )}
                  >
                    <Icon className="size-5.5" strokeWidth={1.9} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                      {a.name}
                      {a.featured && (
                        <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Featured" />
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{hostOf(a.url)}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={a.active ? 'secondary' : 'outline'}
                        className={cn(
                          'h-5 px-1.5 text-[10px]',
                          a.active
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'text-muted-foreground'
                        )}
                      >
                        {a.active ? 'Live' : 'Hidden'}
                      </Badge>
                      {(a.openCount ?? 0) > 0 && (
                        <Badge
                          variant="outline"
                          className="h-5 gap-1 px-1.5 text-[10px] text-muted-foreground"
                          title="How many times users opened this platform"
                        >
                          <MousePointerClick className="size-3" aria-hidden />
                          {(a.openCount ?? 0).toLocaleString('en-US')}
                        </Badge>
                      )}
                      {report?.verdict === 'no' && (
                        <Badge
                          variant="outline"
                          className="h-5 gap-1 border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400"
                        >
                          <TriangleAlert className="size-3" aria-hidden /> Broken
                        </Badge>
                      )}
                      <span className="text-[10px] text-muted-foreground/70">
                        {CATEGORIES.find((c) => c.id === a.category)?.name ?? 'Utilities'}
                      </span>
                    </div>
                    {report && (
                      <p
                        className={cn(
                          'mt-1 flex items-center gap-1 text-[10px] font-medium',
                          report.verdict === 'yes' && 'text-emerald-600 dark:text-emerald-400',
                          report.verdict === 'no' && 'text-amber-600 dark:text-amber-400',
                          report.verdict === 'unknown' && 'text-muted-foreground'
                        )}
                        title={report.reason}
                      >
                        {report.verdict === 'yes' ? (
                          <ShieldCheck className="size-3" aria-hidden />
                        ) : (
                          <TriangleAlert className="size-3" aria-hidden />
                        )}
                        {report.verdict === 'yes'
                          ? 'Embeds fine'
                          : report.verdict === 'no'
                            ? 'Blocks embedding'
                            : 'Embed unknown'}
                        <span className="font-normal text-muted-foreground">· {report.reason}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 rounded-full"
                      onClick={() => void move(a.id, -1)}
                      disabled={index === 0 || busySlug !== null}
                      aria-label={`Move ${a.name} up`}
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 rounded-full"
                      onClick={() => void move(a.id, 1)}
                      disabled={index === apps.length - 1 || busySlug !== null}
                      aria-label={`Move ${a.name} down`}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hidden size-9 rounded-full sm:inline-flex"
                      onClick={() => void copyDeepLink(a.id, a.name)}
                      aria-label={`Copy deep link to ${a.name}`}
                    >
                      <Link2 className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hidden size-9 rounded-full sm:inline-flex"
                      onClick={() => void checkEmbed(a.id, a.url)}
                      disabled={embedChecking !== null}
                      aria-label={`Check embed support for ${a.name}`}
                    >
                      {embedChecking === a.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="size-4" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 rounded-full"
                      onClick={() => window.open(a.url, '_blank', 'noopener,noreferrer')}
                      aria-label={`Open ${a.name} in a new tab`}
                    >
                      <ExternalLink className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 rounded-full"
                      onClick={() => {
                        setEditing(a)
                        setFormOpen(true)
                      }}
                      aria-label={`Edit ${a.name}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 rounded-full text-destructive hover:bg-destructive/10"
                      onClick={() => setPendingDelete(a)}
                      aria-label={`Delete ${a.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* footer actions */}
      <div className="space-y-2.5 rounded-2xl border border-border/70 bg-card px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full"
            onClick={exportJson}
            disabled={apps.length === 0}
          >
            <FileDown className="size-3.5" aria-hidden /> Export JSON
          </Button>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-full" onClick={() => setImportOpen(true)}>
            <FileUp className="size-3.5" aria-hidden /> Import
          </Button>
          <span className="text-[11px] text-muted-foreground">
            Back up your catalog or move it to another hub.
          </span>
        </div>
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Changes apply to every user of this hub instantly.</p>
          <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => void logout()}>
            <LogOut className="size-4" aria-hidden /> Sign out
          </Button>
        </div>
      </div>

      {/* add / edit dialog */}
      <PlatformFormDialog
        open={formOpen}
        editing={editing}
        onOpenChange={setFormOpen}
        onSaved={(savedUrl) => void handleSaved(savedUrl)}
      />

      {/* D83 bulk import dialog */}
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} onImported={() => void afterMutation()} />

      {/* delete confirm */}
      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {pendingDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The platform disappears from the store for everyone and existing home-screen
              shortcuts stop working. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => void confirmDelete(pendingDelete, setPendingDelete, toast, afterMutation)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

async function confirmDelete(
  target: ExternalAppPayload | null,
  clear: (v: null) => void,
  toast: ReturnType<typeof useToast>['toast'],
  after: () => Promise<void>
): Promise<void> {
  if (!target) return
  clear(null)
  try {
    const res = await fetch(`/api/admin/external-apps/${encodeURIComponent(target.id)}`, {
      method: 'DELETE',
    })
    if (!res.ok) throw new Error('failed')
    toast({ title: `${target.name} removed`, description: 'It is gone from every user\u2019s store.' })
    await after()
  } catch {
    toast({ title: 'Could not remove the platform', variant: 'destructive' })
  }
}

/* ================================================================== */
/* D83 bulk import dialog                                              */
/* ================================================================== */

interface ImportSummary {
  created: number
  skipped: number
  errors: { name: string; message: string }[]
}

function ImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onImported: () => void
}) {
  const { toast } = useToast()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  /* reset each time the dialog opens */
  useEffect(() => {
    if (open) {
      setText('')
      setSummary(null)
    }
  }, [open])

  const parsed = useMemo<{ list: unknown[] | null; count: number; error: string | null }>(() => {
    if (!text.trim()) return { list: null, count: 0, error: null }
    try {
      const data = JSON.parse(text) as unknown
      const list = Array.isArray(data)
        ? data
        : ((data as { apps?: unknown })?.apps as unknown[] | undefined) ?? null
      if (!Array.isArray(list)) return { list: null, count: 0, error: 'No platform array found — paste an export file or a JSON array' }
      return { list, count: list.length, error: null }
    } catch {
      return { list: null, count: 0, error: 'Not valid JSON — check the file and paste again' }
    }
  }, [text])

  const run = useCallback(async () => {
    if (!parsed.list || busy) return
    setBusy(true)
    try {
      const res = await fetch('/api/admin/external-apps/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apps: parsed.list }),
      })
      const data = (await res.json().catch(() => ({}))) as ImportSummary & { error?: string }
      if (!res.ok) {
        toast({ title: data.error || 'Import failed', variant: 'destructive' })
        return
      }
      setSummary({ created: data.created, skipped: data.skipped, errors: data.errors ?? [] })
      toast({
        title: `${data.created} platform${data.created === 1 ? '' : 's'} imported ✓`,
        description:
          data.skipped > 0
            ? `${data.skipped} duplicate${data.skipped === 1 ? '' : 's'} skipped.`
            : 'They are live in the store now.',
      })
      onImported()
    } catch {
      toast({ title: 'Import failed', description: 'Network error — try again.', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }, [parsed.list, busy, toast, onImported])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86dvh] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-left">Import platforms</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Paste a ToolHub export file, or your own JSON array of platforms. Each entry needs at
            least a name, url and description. Duplicates (same URL) are skipped.
          </p>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='[{ "name": "My App", "url": "https://…", "description": "…" }]'
            rows={8}
            className="font-mono text-xs"
            aria-label="Platforms JSON"
            spellCheck={false}
          />
          {parsed.error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {parsed.error}
            </p>
          )}
          {!parsed.error && parsed.count > 0 && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {parsed.count} platform{parsed.count === 1 ? '' : 's'} found in the JSON — ready to import.
            </p>
          )}
          {summary && (
            <div className="rounded-2xl border border-border/70 bg-muted/40 p-3 text-xs">
              <p className="font-semibold">
                {summary.created} created · {summary.skipped} skipped
              </p>
              {summary.errors.length > 0 && (
                <ul className="mt-1.5 space-y-1 text-destructive">
                  {summary.errors.slice(0, 6).map((e, i) => (
                    <li key={i} className="truncate">
                      <span className="font-semibold">{e.name}:</span> {e.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {summary ? 'Done' : 'Cancel'}
            </Button>
            <Button onClick={() => void run()} disabled={busy || !parsed.list || parsed.error !== null} className="gap-2">
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Import {parsed.count > 0 ? parsed.count : ''}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ================================================================== */
/* Login card                                                          */
/* ================================================================== */

function LoginCard({ onUnlocked }: { onUnlocked: () => void }) {
  const { toast } = useToast()
  const [passcode, setPasscode] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = useCallback(async () => {
    if (!passcode.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      })
      if (res.ok) {
        setPasscode('')
        toast({ title: 'Welcome back, owner 👑', description: 'Admin session started for 7 days.' })
        onUnlocked()
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        setError(data.error || 'Incorrect passcode')
      }
    } catch {
      setError('Network error — try again')
    } finally {
      setBusy(false)
    }
  }, [passcode, busy, onUnlocked, toast])

  return (
    <div className="flex flex-col items-center pb-6 pt-4">
      <div className="w-full max-w-sm rounded-3xl border border-border/70 bg-card p-6 shadow-lg">
        <div className="flex flex-col items-center text-center">
          <span className="grid size-16 place-items-center rounded-3xl bg-gradient-to-br from-slate-500 via-zinc-600 to-zinc-800 text-white shadow-lg">
            <LockKeyhole className="size-8" strokeWidth={1.8} aria-hidden />
          </span>
          <h1 className="mt-3.5 text-lg font-extrabold tracking-tight">Admin Console</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Only the hub owner can add or remove linked platforms. Enter the admin passcode to
            continue.
          </p>
        </div>

        <form
          className="mt-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className="relative">
            <Input
              type={show ? 'text' : 'password'}
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value)
                setError(null)
              }}
              placeholder="Admin passcode"
              maxLength={LIMITS.adminPasscode}
              aria-label="Admin passcode"
              aria-invalid={Boolean(error)}
              className="h-11 rounded-xl pr-11"
              autoFocus
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide passcode' : 'Show passcode'}
              className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="h-11 w-full gap-2 rounded-xl text-sm font-semibold" disabled={busy || !passcode.trim()}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Unlock className="size-4" aria-hidden />}
            {busy ? 'Checking…' : 'Unlock console'}
          </Button>
        </form>

        <p className="mt-4 rounded-xl bg-muted/60 p-3 text-[11px] leading-snug text-muted-foreground">
          The passcode is configured by the hub owner with the <code className="font-mono">ADMIN_PASSCODE</code>{' '}
          environment variable and never expires until you sign out.
        </p>
      </div>
    </div>
  )
}

/* ================================================================== */
/* Add / edit form dialog                                              */
/* ================================================================== */

/** P9-W6: friendly inline error line under a form field. */
function InlineFieldError({ msg }: { msg?: string }) {
  if (!msg) return null
  return (
    <p
      role="alert"
      className="flex items-start gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
    >
      <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
      {msg}
    </p>
  )
}

function PlatformFormDialog({
  open,
  editing,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  editing: ExternalAppPayload | null
  onOpenChange: (v: boolean) => void
  /** called after a successful save with the saved platform URL (v2.1 auto embed-check hook) */
  onSaved: (savedUrl?: string) => void
}) {
  const { toast } = useToast()
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  /* P9-W6: friendly per-field inline errors (client mirror of the server rules) */
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  /* seed the form each time the dialog opens */
  useEffect(() => {
    if (!open) return
    if (editing) {
      setForm({
        name: editing.name,
        url: editing.url,
        description: editing.description,
        tagline: editing.tagline ?? '',
        category: editing.category || 'utilities',
        icon: editing.icon || 'Globe',
        gradient: editing.gradient,
        glow: editing.glow,
        keywords: editing.keywords ?? '',
        featured: editing.featured,
        active: editing.active,
      })
    } else {
      setForm(EMPTY_FORM)
    }
    setFieldError(null)
    setFieldErrors({})
  }, [open, editing])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  /* P9-W6: clear a field's inline error as soon as the owner edits it again */
  const setClean = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    set(key, value)
    setFieldErrors((prev) => (prev[key as string] ? { ...prev, [key]: undefined } : prev))
  }

  const submit = useCallback(async () => {
    if (busy) return
    /* P9-W6: validate + sanitize before anything leaves the device. The
     * toolkit mirrors the server contract, so this catches every issue
     * with a friendly sentence and returns a cleaned payload. */
    const { errors, values } = validatePlatformForm(form)
    if (errors.name || errors.url || errors.description) {
      setFieldErrors(errors)
      setFieldError(null)
      return
    }
    setBusy(true)
    setFieldError(null)
    setFieldErrors({})
    try {
      const url = editing
        ? `/api/admin/external-apps/${encodeURIComponent(editing.id)}`
        : '/api/admin/external-apps'
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.name,
          url: values.url,
          description: values.description,
          tagline: values.tagline,
          category: form.category,
          icon: form.icon,
          gradient: form.gradient,
          glow: form.glow,
          keywords: values.keywords,
          featured: form.featured,
          active: form.active,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setFieldError(
          data.error ||
            'The server could not save this platform. If this is your Vercel deployment, connect a Postgres database (Storage tab) and redeploy, then try again.'
        )
        return
      }
      toast({
        title: editing ? `${values.name} updated` : `${values.name} is live 🚀`,
        description: editing
          ? 'Changes are visible to everyone using the hub.'
          : 'Users can now install it from the App Store.',
      })
      onOpenChange(false)
      onSaved(values.url)
    } catch {
      setFieldError('Network error — try again.')
    } finally {
      setBusy(false)
    }
  }, [busy, form, editing, onOpenChange, onSaved, toast])

  const IconPreview = externalIcon(form.icon)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86dvh] overflow-y-auto rounded-3xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-left">
            {editing ? `Edit ${editing.name}` : 'Add a linked platform'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* live tile preview */}
          <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-muted/40 p-3">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-[0.95rem] bg-gradient-to-br text-white ring-1 ring-black/5',
                form.gradient
              )}
            >
              <IconPreview className="size-6" strokeWidth={1.9} aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{form.name || 'Platform name'}</p>
              <p className="truncate text-xs text-muted-foreground">
                {form.tagline.trim() || form.description.trim() || 'How it appears in the store'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pa-name">Name *</Label>
            <Input
              id="pa-name"
              value={form.name}
              onChange={(e) => setClean('name', e.target.value)}
              placeholder="e.g. My Recipe App"
              maxLength={LIMITS.platformName}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? 'pa-name-error' : undefined}
            />
            <InlineFieldError msg={fieldErrors.name} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pa-url">Platform URL *</Label>
            <Input
              id="pa-url"
              value={form.url}
              onChange={(e) => setClean('url', e.target.value)}
              placeholder="https://your-app.vercel.app"
              inputMode="url"
              type="url"
              maxLength={LIMITS.platformUrl}
              aria-invalid={Boolean(fieldErrors.url)}
              aria-describedby={fieldErrors.url ? 'pa-url-error' : 'pa-url-hint'}
            />
            {fieldErrors.url ? (
              <span id="pa-url-error">
                <InlineFieldError msg={fieldErrors.url} />
              </span>
            ) : (
              <p id="pa-url-hint" className="text-[11px] text-muted-foreground">
                The PWA or website link — users open it right inside ToolHub.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pa-desc">Description *</Label>
            <Textarea
              id="pa-desc"
              value={form.description}
              onChange={(e) => setClean('description', e.target.value)}
              placeholder="What does this platform do?"
              rows={2}
              maxLength={LIMITS.platformDescription}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? 'pa-desc-error' : undefined}
            />
            <InlineFieldError msg={fieldErrors.description} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pa-tagline">Tagline</Label>
              <Input
                id="pa-tagline"
                value={form.tagline}
                onChange={(e) => setClean('tagline', e.target.value)}
                placeholder="Short store subtitle"
                maxLength={LIMITS.platformTagline}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pa-keywords">Search keywords</Label>
              <Input
                id="pa-keywords"
                value={form.keywords}
                onChange={(e) => setClean('keywords', e.target.value)}
                placeholder="recipes, cooking, food"
                maxLength={LIMITS.platformKeywords}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={form.category} onValueChange={(v) => set('category', v)}>
              <SelectTrigger className="w-full rounded-xl" aria-label="Category">
                <SelectValue placeholder="Pick a category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Icon</Label>
            <div className="grid max-h-36 grid-cols-8 gap-1.5 overflow-y-auto rounded-2xl border border-border/70 p-2 sm:grid-cols-10">
              {Object.entries(EXTERNAL_ICONS).map(([name, Icon]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => set('icon', name)}
                  aria-label={`Icon ${name}`}
                  aria-pressed={form.icon === name}
                  className={cn(
                    'grid aspect-square place-items-center rounded-xl text-muted-foreground transition',
                    form.icon === name
                      ? 'bg-primary text-primary-foreground shadow'
                      : 'hover:bg-muted'
                  )}
                >
                  <Icon className="size-4.5" strokeWidth={1.9} aria-hidden />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Tile color</Label>
            <div className="flex flex-wrap gap-2">
              {EXTERNAL_GRADIENTS.map((g) => (
                <button
                  key={g.label}
                  type="button"
                  onClick={() => {
                    set('gradient', g.gradient)
                    set('glow', g.glow)
                  }}
                  aria-label={`Color ${g.label}`}
                  aria-pressed={form.gradient === g.gradient}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-[11px] font-medium transition',
                    form.gradient === g.gradient
                      ? 'border-primary ring-1 ring-primary'
                      : 'border-border hover:bg-muted'
                  )}
                >
                  <span className={cn('size-5 rounded-full bg-gradient-to-br', g.gradient)} />
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border/70 p-3">
            <div className="flex items-center gap-2.5">
              <Star className={cn('size-4.5', form.featured ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground')} aria-hidden />
              <div>
                <Label htmlFor="pa-featured" className="text-sm">Feature in the store</Label>
                <p className="text-[11px] text-muted-foreground">Highlighted at the top of the App Store.</p>
              </div>
            </div>
            <Switch id="pa-featured" checked={form.featured} onCheckedChange={(v) => set('featured', v)} />
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-border/70 p-3">
            <div className="flex items-center gap-2.5">
              <Globe className="size-4.5 text-muted-foreground" aria-hidden />
              <div>
                <Label htmlFor="pa-active" className="text-sm">Live for everyone</Label>
                <p className="text-[11px] text-muted-foreground">Turn off to hide it from the store without deleting.</p>
              </div>
            </div>
            <Switch id="pa-active" checked={form.active} onCheckedChange={(v) => set('active', v)} />
          </div>

          {fieldError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {fieldError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={busy} className="gap-2">
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {editing ? 'Save changes' : 'Publish platform'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
