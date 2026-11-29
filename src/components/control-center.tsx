'use client'

import { useEffect, type CSSProperties } from 'react'
import { motion } from 'framer-motion'
import {
  Check,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  Settings2,
  Sparkles,
  Store,
  Sun,
  X,
} from 'lucide-react'
import { ACCENTS, MODES, WALLPAPERS, type ModeId } from '@/lib/theme'
import { useAppStore } from '@/lib/store/app-store'
import { useGlassLayer } from '@/lib/blur-budget'
import { useLang } from '@/hooks/use-lang'
import type { TKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/**
 * iOS Control-Center-style bottom sheet for instant personalization:
 * color mode, accent palette, wallpaper and home-screen layout —
 * reachable from any home screen.
 */

/* mini live previews rendered inside each mode tile */
const MODE_PREVIEW: Record<ModeId, CSSProperties> = {
  light: { background: 'linear-gradient(135deg, #ffffff 0%, #dbeafe 100%)' },
  dark: { background: 'linear-gradient(135deg, #3f3f46 0%, #18181b 100%)' },
  amoled: { background: 'linear-gradient(135deg, #18181b 0%, #000000 100%)' },
  system: {
    background:
      'linear-gradient(135deg, #ffffff 0%, #ffffff 49%, #18181b 51%, #18181b 100%)',
  },
}

const MODE_GLYPH: Record<ModeId, { icon: typeof Sun; cls: string }> = {
  light: { icon: Sun, cls: 'text-amber-500' },
  dark: { icon: Moon, cls: 'text-zinc-100' },
  amoled: { icon: Sparkles, cls: 'text-violet-300' },
  system: { icon: Monitor, cls: 'text-sky-600' },
}

const MODE_NAME_KEY: Record<ModeId, TKey> = {
  light: 'modeLight',
  dark: 'modeDark',
  amoled: 'modeAmoled',
  system: 'modeSystem',
}

const MODE_DESC_KEY: Record<ModeId, TKey> = {
  light: 'descLight',
  dark: 'descDark',
  amoled: 'descAmoled',
  system: 'descSystem',
}

export function ControlCenter({
  onClose,
  onOpenApp,
  onEditIcons,
}: {
  onClose: () => void
  onOpenApp: (id: string) => void
  onEditIcons: () => void
}) {
  const mode = useAppStore((s) => s.mode)
  const setMode = useAppStore((s) => s.setMode)
  const accent = useAppStore((s) => s.accent)
  const setAccent = useAppStore((s) => s.setAccent)
  /* P9-W9 blur budget: the control center holds the phone's single blur slot */
  const glassMuted = useGlassLayer('control-center', true, 60)
  const wallpaper = useAppStore((s) => s.wallpaper)
  const setWallpaper = useAppStore((s) => s.setWallpaper)
  const activeCustom = useAppStore((s) =>
    s.customWallpapers.find((c) => c.id === s.activeCustomId),
  )
  const { t } = useLang()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="absolute inset-0 z-[60] flex flex-col justify-end bg-black/35 backdrop-blur-sm"
      data-glass-muted={glassMuted ? 'true' : undefined}
      onClick={onClose}
      role="dialog"
      aria-label={t('quickSettings')}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 40 }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.5 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 500) onClose()
        }}
        className="w-full rounded-t-[1.75rem] bg-background/90 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-border backdrop-blur-md sm:backdrop-blur-2xl"
        data-glass-muted={glassMuted ? 'true' : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {/* grabber */}
        <div className="flex cursor-grab justify-center pt-2.5 active:cursor-grabbing" aria-hidden>
          <span className="h-1.5 w-10 rounded-full bg-foreground/20" />
        </div>

        <div className="mx-auto w-full max-w-xl space-y-5 px-5 pb-2 pt-4">
          {/* ---------------- header ---------------- */}
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
              <Palette className="size-4.5 text-primary" aria-hidden />
              {t('quickSettings')}
            </h2>
            <button
              onClick={onClose}
              aria-label={t('cancel')}
              className="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground transition hover:bg-accent hover:text-accent-foreground active:scale-90"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* ---------------- mode ---------------- */}
          <section aria-label={t('colorMode')}>
            <div className="grid grid-cols-4 gap-2">
              {MODES.map((m) => {
                const active = mode === m.id
                const glyph = MODE_GLYPH[m.id]
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    aria-pressed={active}
                    aria-label={`${t(MODE_NAME_KEY[m.id])} — ${t(MODE_DESC_KEY[m.id])}`}
                    title={t(MODE_DESC_KEY[m.id])}
                    className={cn(
                      'group relative flex h-[4.6rem] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border text-xs font-semibold transition-all active:scale-95',
                      active
                        ? 'border-transparent bg-primary text-primary-foreground shadow-md shadow-primary/30'
                        : 'border-border bg-muted/60 text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    <span
                      aria-hidden
                      className="absolute inset-x-3 top-2 h-6 rounded-lg ring-1 ring-black/10"
                      style={MODE_PREVIEW[m.id]}
                    >
                      <glyph.icon
                        className={cn('absolute inset-0 m-auto size-3.5', glyph.cls)}
                        aria-hidden
                      />
                    </span>
                    <span className="mt-6">{t(MODE_NAME_KEY[m.id])}</span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* ---------------- accent ---------------- */}
          <section aria-label={t('accent')}>
            <div className="mb-2.5 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('accent')}
              </h3>
              <span className="text-xs font-semibold text-primary">
                {ACCENTS.find((a) => a.id === accent)?.name}
              </span>
            </div>
            <div className="grid grid-cols-8 gap-2" role="group">
              {ACCENTS.map((a) => {
                const active = accent === a.id
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAccent(a.id)}
                    aria-pressed={active}
                    aria-label={`${a.name} accent`}
                    title={a.name}
                    className={cn(
                      'group relative grid aspect-square place-items-center rounded-[30%] bg-gradient-to-br shadow-md ring-1 ring-black/10 transition-all active:scale-90',
                      a.swatch,
                      active
                        ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                        : 'hover:scale-110'
                    )}
                  >
                    {active && (
                      <Check className="size-4 text-white drop-shadow-md" aria-hidden />
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          {/* ---------------- wallpaper ---------------- */}
          <section aria-label={t('wallpaper')}>
            <div className="mb-2.5 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('wallpaper')}
              </h3>
              <span className="text-xs font-semibold text-primary">
                {wallpaper === 'custom'
                  ? (activeCustom?.name ?? 'Custom')
                  : WALLPAPERS.find((w) => w.id === wallpaper)?.name}
              </span>
            </div>
            <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1" role="group">
              {wallpaper === 'custom' && (
                <button
                  type="button"
                  onClick={() => useAppStore.getState().setWallpaper('custom')}
                  aria-pressed
                  aria-label={`${activeCustom?.name ?? 'Custom'} wallpaper`}
                  title={activeCustom?.name ?? 'Custom'}
                  className="relative aspect-square w-14 shrink-0 overflow-hidden rounded-xl shadow-sm ring-2 ring-primary ring-offset-2 ring-offset-background"
                  style={{ background: activeCustom?.css }}
                >
                  <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground shadow">
                    <Check className="size-3" aria-hidden />
                  </span>
                </button>
              )}
              {WALLPAPERS.map((w) => {
                const active = wallpaper === w.id
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWallpaper(w.id)}
                    aria-pressed={active}
                    aria-label={`${w.name} wallpaper`}
                    title={w.name}
                    className={cn(
                      'relative aspect-square w-14 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br shadow-sm ring-1 ring-black/10 transition-all active:scale-90',
                      w.className,
                      active
                        ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                        : 'hover:scale-105'
                    )}
                  >
                    {active && (
                      <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground shadow">
                        <Check className="size-3" aria-hidden />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          {/* ---------------- app store ---------------- */}
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenApp('store')
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-md shadow-primary/25 transition hover:bg-primary/90 active:scale-[0.98]"
          >
            <Store className="size-4" aria-hidden />
            Browse apps in the App Store
          </button>

          {/* ---------------- home screen layout ---------------- */}
          <button
            type="button"
            onClick={onEditIcons}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-muted/70 text-sm font-semibold text-foreground ring-1 ring-border transition hover:bg-accent active:scale-[0.98]"
          >
            <LayoutGrid className="size-4 text-primary" aria-hidden />
            {t('rearrangeIcons')}
          </button>

          {/* ---------------- footer ---------------- */}
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenApp('settings')
            }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-muted/70 text-sm font-semibold text-foreground ring-1 ring-border transition hover:bg-accent active:scale-[0.98]"
          >
            <Settings2 className="size-4 text-primary" aria-hidden />
            More personalization in Settings
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
