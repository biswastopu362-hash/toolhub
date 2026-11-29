'use client'

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Delete, Fingerprint, Folder, ShieldCheck, X } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { getToolById } from '@/lib/tools/registry'
import { useAppStore } from '@/lib/store/app-store'
import { hashPin } from '@/lib/pin-hash'
import { unlockBiometric } from '@/lib/webauthn'
import { cn } from '@/lib/utils'
import { useGlassLayer } from '@/lib/blur-budget'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const

/**
 * Full-screen PIN gate (D9, extended v2.1). Shown instead of the app/folder
 * whenever the user opens something locked. Unlocks with the 4-digit PIN,
 * the device biometric (when registered), or a "forgot" wipe.
 */
export function LockGate({
  appId,
  folderName,
  onUnlock,
  onCancel,
}: {
  appId: string
  /** v2.1: when set, the gate guards a user folder instead of an app */
  folderName?: string
  onUnlock: () => void
  onCancel: () => void
}) {
  const { toast } = useToast()
  const tool = getToolById(appId)
  /* P9-W9 blur budget: the gate takes the phone's single blur slot */
  const glassMuted = useGlassLayer('lock-gate', true, 70)
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [checking, setChecking] = useState(false)
  const [bioBusy, setBioBusy] = useState(false)
  const busy = useRef(false)

  const appLock = useAppStore((s) => s.appLock)
  const credId = appLock?.webauthnCredId ?? null

  /* verify the 4th digit — async, event-driven (no setState-in-effect) */
  const verify = (code: string) => {
    busy.current = true
    setChecking(true)
    void (async () => {
      const hash = await hashPin(code)
      if (hash === appLock?.pinHash) {
        try {
          navigator.vibrate?.(16)
        } catch {}
        onUnlock()
        return
      }
      try {
        navigator.vibrate?.([40, 60, 40])
      } catch {}
      setError(true)
      setChecking(false)
      busy.current = false
      setTimeout(() => {
        setPin('')
        setError(false)
      }, 550)
    })()
  }

  const push = (k: string) => {
    if (busy.current) return
    setError(false)
    const next = pin.length >= 4 ? pin : pin + k
    setPin(next)
    if (next.length === 4) verify(next)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
      if (/^[0-9]$/.test(e.key)) push(e.key)
      if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const forgot = () => {
    if (confirm('Remove App Lock? Your apps and their data stay untouched.')) {
      useAppStore.getState().setAppLock(null)
      toast({ title: 'App Lock removed', description: 'You can set it up again anytime in Settings.' })
      onCancel()
    }
  }

  /** v2.1 — device biometric path: a resolved get() means the platform
   *  authenticator verified the user. */
  const bio = async () => {
    if (!credId || bioBusy || busy.current) return
    setBioBusy(true)
    const ok = await unlockBiometric(credId)
    setBioBusy(false)
    if (ok) {
      try {
        navigator.vibrate?.(16)
      } catch {}
      onUnlock()
    } else {
      toast({ title: 'Biometric unlock didn’t complete', description: 'Use your PIN instead.' })
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="absolute inset-0 z-[70] flex flex-col items-center justify-center bg-zinc-950/80 px-6 backdrop-blur-2xl"
      data-glass-muted={glassMuted ? 'true' : undefined}
      role="dialog"
      aria-label={folderName ? `${folderName} is locked` : `${tool?.name ?? 'App'} is locked`}
    >
      <button
        onClick={onCancel}
        aria-label="Cancel"
        className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 active:scale-90"
      >
        <X className="h-5 w-5" />
      </button>

      <motion.span
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 26 }}
        style={{ '--glow': tool?.glow } as React.CSSProperties}
        className={cn(
          'flex size-16 items-center justify-center rounded-[1.2rem] bg-gradient-to-br text-white ring-1 ring-white/20',
          'shadow-[0_12px_30px_-10px_var(--glow),inset_0_1px_1px_rgb(255_255_255/0.4)]',
          !folderName && tool?.gradient
        )}
      >
        {folderName ? (
          <Folder className="h-7 w-7" aria-hidden />
        ) : tool ? (
          <tool.icon className="h-7 w-7" aria-hidden />
        ) : (
          <ShieldCheck className="h-7 w-7" aria-hidden />
        )}
      </motion.span>

      <h1 className="mt-4 text-lg font-bold text-white">
        {folderName ?? `${tool?.name ?? 'App'} is locked`}
        {folderName && ' is locked'}
      </h1>
      <p className="mt-1 text-sm text-white/60">Enter your 4-digit PIN to continue</p>

      {/* PIN dots */}
      <motion.div
        animate={error ? { x: [0, -10, 10, -6, 6, 0] } : { x: 0 }}
        transition={{ duration: 0.4 }}
        className="mt-6 flex items-center gap-4"
        aria-label={checking ? 'Checking PIN' : `${pin.length} of 4 digits entered`}
      >
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              'size-3.5 rounded-full ring-1 transition-all duration-150',
              error
                ? 'bg-rose-400 ring-rose-300/60'
                : i < pin.length
                  ? 'scale-110 bg-emerald-300 ring-emerald-200/60'
                  : 'bg-white/10 ring-white/25'
            )}
          />
        ))}
      </motion.div>

      {/* v2.1: biometric shortcut above the keypad */}
      {credId && (
        <button
          onClick={() => void bio()}
          disabled={bioBusy}
          className="mt-5 flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-95 disabled:opacity-60"
        >
          <Fingerprint className={cn('size-5', bioBusy && 'animate-pulse')} aria-hidden />
          {bioBusy ? 'Verifying…' : 'Unlock with biometrics'}
        </button>
      )}

      {/* keypad */}
      <div className="mt-8 grid w-full max-w-[264px] grid-cols-3 gap-3">
        {KEYS.map((k, i) =>
          k === '' ? (
            <span key={i} aria-hidden />
          ) : k === 'del' ? (
            <button
              key={i}
              onClick={() => setPin((p) => p.slice(0, -1))}
              aria-label="Delete last digit"
              className="grid h-16 place-items-center rounded-2xl text-white/70 transition hover:bg-white/10 active:scale-90"
            >
              <Delete className="h-5.5 w-5.5" />
            </button>
          ) : (
            <button
              key={i}
              onClick={() => push(k)}
              aria-label={`Digit ${k}`}
              className="grid h-16 select-none place-items-center rounded-2xl bg-white/[0.08] text-xl font-semibold text-white ring-1 ring-white/10 transition hover:bg-white/[0.16] active:scale-90"
            >
              {k}
            </button>
          )
        )}
      </div>

      <button
        onClick={forgot}
        className="mt-6 rounded-full px-4 py-2 text-xs font-medium text-white/50 transition hover:bg-white/10 hover:text-white/80"
      >
        Forgot PIN?
      </button>
    </motion.div>
  )
}
