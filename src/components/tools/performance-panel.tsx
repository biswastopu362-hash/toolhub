'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CircleCheck,
  Gauge,
  Layers,
  Play,
  Smartphone,
  Tablet,
  Trash2,
  TriangleAlert,
  Monitor,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { tools, prefetchTool } from '@/lib/tools/registry'
import { useGlassLayer, useDeviceTier } from '@/lib/blur-budget'
import {
  getPerfReport,
  clearPerfHistory,
  PERF_CLASS_LABEL,
  type AppPerfRow,
  type PerfVerdict,
} from '@/lib/perf-budget'

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function relativeTime(ts: number): string {
  const diff = Date.now() - ts
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min}m ago`
  const hrs = Math.round(min / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.round(hrs / 24)}d ago`
}

const TIER_ICON = { phone: Smartphone, tablet: Tablet, desktop: Monitor } as const

function ms(v: number | null): string {
  return v == null ? '—' : `${Math.round(v)}ms`
}

function verdictTone(v: PerfVerdict): string {
  return v === 'pass'
    ? 'text-emerald-400 ring-emerald-400/30 bg-emerald-400/10'
    : v === 'warn'
      ? 'text-amber-400 ring-amber-400/30 bg-amber-400/10'
      : 'text-rose-400 ring-rose-400/30 bg-rose-400/10'
}

function classTone(c: AppPerfRow['perfClass']): string {
  return c === 'heavy'
    ? 'text-fuchsia-300 ring-fuchsia-400/30 bg-fuchsia-400/10'
    : c === 'light'
      ? 'text-sky-300 ring-sky-400/30 bg-sky-400/10'
      : 'text-white/70 ring-white/25 bg-white/10'
}

type Filter = 'all' | 'pass' | 'warn' | 'fail'

/**
 * PerformancePanel — P9-W9. Lives in the Admin Console next to the
 * other Fortify panels. Aggregates the local `toolhub.perf.v1` session
 * store into per-app verdicts against the three budget classes, shows
 * the active blur-budget tier and offers one-click chunk warming and
 * history clearing. Local-only; never uploaded.
 */
export function PerformancePanel() {
  const { toast } = useToast()
  const tier = useDeviceTier()
  /* the panel itself participates in the blur budget on phones */
  const muted = useGlassLayer('admin-perf', true)

  const [report, setReport] = useState(() => getPerfReport())
  const [filter, setFilter] = useState<Filter>('all')
  const [lastTs, setLastTs] = useState(0)

  const sessionsSeen = useRef(0)
  const refresh = useCallback(() => {
    const next = getPerfReport()
    setReport(next)
    if (next.totalSessions !== sessionsSeen.current) {
      sessionsSeen.current = next.totalSessions
      setLastTs(next.totalSessions > 0 ? Date.now() : 0)
    }
  }, [])

  /* sessions only land on app close — poll lightly while the console is open */
  useEffect(() => {
    const t = setInterval(refresh, 10_000)
    return () => clearInterval(t)
  }, [refresh])

  const names = useMemo(() => new Map(tools.map((t) => [t.id, t.name])), [])
  const visible = report.rows.filter((r) => filter === 'all' || r.verdict === filter)

  const warmAll = useCallback(() => {
    let i = 0
    const tick = () => {
      if (i >= tools.length) return
      prefetchTool(tools[i].id)
      i += 1
      setTimeout(tick, 60)
    }
    tick()
    toast({
      title: 'Warming app chunks',
      description: `Prefetching all ${tools.length} lazy app bundles in the background.`,
    })
  }, [toast])

  const clearHistory = useCallback(() => {
    clearPerfHistory()
    refresh()
    toast({ title: 'Budget history cleared', description: 'All recorded performance sessions were wiped.' })
  }, [refresh, toast])

  const TierIcon = TIER_ICON[tier]

  return (
    <section
      aria-label="Performance budgets"
      className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm"
    >
      {/* header */}
      <div className="flex items-start gap-3 border-b border-border/60 bg-gradient-to-r from-sky-950/70 via-slate-900 to-stone-950 p-4 text-white">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20">
          <Gauge className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-white/55">
            Fortify · P9-W9
          </p>
          <h2 className="text-base font-extrabold tracking-tight">Performance Budgets</h2>
          <p className="mt-0.5 text-xs text-white/65">
            Startup &amp; interaction budgets per app, blur-budget tier — measured locally, never uploaded.
          </p>
        </div>
        <span
          data-glass-muted={muted ? 'true' : undefined}
          className="grid shrink-0 place-items-center gap-0.5 rounded-full px-3 py-1.5 text-xs font-extrabold ring-1 ring-white/25 bg-white/10 backdrop-blur"
          title="Device tier (blur budget)"
        >
          <TierIcon className="size-4" aria-hidden />
          <span className="sr-only">Device tier:</span>
          {tier}
        </span>
      </div>

      <div className="space-y-4 p-4">
        {/* summary strip */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-2xl border border-border/50 bg-background/60 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
              <Layers className="size-3" aria-hidden /> Measured apps
            </p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums">{report.measured}</p>
          </div>
          <div className="rounded-2xl border border-border/50 bg-background/60 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
              <CircleCheck className="size-3 text-emerald-500" aria-hidden /> Within budget
            </p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums">{report.pass}</p>
          </div>
          <div className="rounded-2xl border border-border/50 bg-background/60 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
              <TriangleAlert className="size-3 text-amber-500" aria-hidden /> Warn
            </p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums">{report.warn}</p>
          </div>
          <div className="rounded-2xl border border-border/50 bg-background/60 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
              <TriangleAlert className="size-3 text-rose-500" aria-hidden /> Over budget
            </p>
            <p className="mt-0.5 text-sm font-extrabold tabular-nums">{report.fail}</p>
          </div>
        </div>

        {report.measured === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 p-6 text-center">
            <p className="text-sm font-semibold">No sessions measured yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
              Open a few apps and come back — every app close records a startup/interaction
              sample against its budget class (Light ≤300ms · Standard ≤500ms · Heavy ≤900ms).
            </p>
          </div>
        ) : (
          <>
            {/* filter chips */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter verdicts">
              {(['all', 'fail', 'warn', 'pass'] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-bold capitalize ring-1 transition-colors',
                    filter === f
                      ? 'bg-primary text-primary-foreground ring-primary'
                      : 'bg-background/60 text-muted-foreground ring-border hover:bg-background'
                  )}
                >
                  {f} {f !== 'all' && report[f]}
                </button>
              ))}
              {lastTs > 0 && (
                <span className="ml-auto text-[10px] text-muted-foreground">
                  {report.totalSessions} session{report.totalSessions === 1 ? '' : 's'} · {relativeTime(lastTs)}
                </span>
              )}
            </div>

            {/* per-app budget table */}
            <div className="max-h-96 overflow-y-auto rounded-2xl border border-border/50" data-testid="perf-rows">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-background/95 text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur-sm">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-bold">App</th>
                    <th scope="col" className="px-2 py-2 font-bold">Class</th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">Budget</th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">p50</th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">p90</th>
                    <th scope="col" className="px-2 py-2 text-right font-bold">Inter.</th>
                    <th scope="col" className="px-2 py-2 text-center font-bold">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {visible.map((r) => (
                    <tr key={r.appId} data-testid="perf-row" data-app={r.appId} data-verdict={r.verdict}>
                      <td className="px-3 py-2 font-semibold">
                        {names.get(r.appId) ?? r.appId}
                        <span className="block text-[10px] font-normal text-muted-foreground">
                          {r.sessions} session{r.sessions === 1 ? '' : 's'}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold ring-1', classTone(r.perfClass))}>
                          {PERF_CLASS_LABEL[r.perfClass]}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                        ≤{r.budget.startupMs}/{r.budget.interactionMs}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{ms(r.p50)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{ms(r.p90)}</td>
                      <td className={cn('px-2 py-2 text-right tabular-nums', r.worstInteraction > r.budget.interactionMs && 'font-bold text-rose-400')}>
                        {ms(r.worstInteraction)}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ring-1', verdictTone(r.verdict))}>
                          {r.verdict}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {visible.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                        No apps with this verdict yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <p className="text-[10px] text-muted-foreground">
              Budget = startup p90 (3+ sessions) / worst-case otherwise, and worst interaction latency.
              Verdicts recompute on every app close. All data stays on this device.
            </p>
          </>
        )}

        {/* actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={warmAll} data-testid="perf-warm">
            <Play className="size-4" aria-hidden /> Warm all app chunks
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="text-rose-500 hover:text-rose-600" data-testid="perf-clear">
                <Trash2 className="size-4" aria-hidden /> Clear history
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Clear performance history?</AlertDialogTitle>
                <AlertDialogDescription>
                  All {report.totalSessions} recorded performance session
                  {report.totalSessions === 1 ? '' : 's'} on this device will be deleted. This
                  cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={clearHistory}>Clear history</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </section>
  )
}
