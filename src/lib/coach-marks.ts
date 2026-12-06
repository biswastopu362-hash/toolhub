/**
 * P10-W2 — Coach marks: first-time hints for the shell gestures.
 *
 * Targets real launcher elements via `data-coach="<id>"` attributes:
 *
 *   dock       — the pinned dock (every page)
 *   spotlight  — the status-bar search button
 *   longpress  — the first home tile (quick-actions menu entry point)
 *   widgets    — the page-1 widget strip (only when widgets are enabled)
 *   folders    — the second home tile, for grids busy enough to organize
 *
 * Delivery discipline mirrors the nudges: at most ONE mark per session,
 * queued in registry order, each shown once ever (`coachSeen` in
 * toolhub-store). The watcher only fires after the first-run tour flag
 * exists AND the "What's new" digest is acked, and only on the home
 * route — so onboarding → digest → coach marks never stack.
 *
 * Titles/bodies are i18n keys: coach marks are OS chrome, so all four
 * locales ship them (unlike per-app tip content).
 */

export type CoachId = 'dock' | 'spotlight' | 'longpress' | 'widgets' | 'folders'

export interface CoachState {
  /** enabled home widget ids */
  widgets: string[]
  /** app tiles on the home grid (dock excluded) */
  homeApps: number
  /** user folders on the home grid */
  folders: number
}

export interface CoachMark {
  id: CoachId
  titleKey: string
  bodyKey: string
  /** precondition over persisted state — failing marks are silently skipped */
  when?: (s: CoachState) => boolean
}

export const COACH_MARKS: CoachMark[] = [
  { id: 'dock', titleKey: 'coachDockTitle', bodyKey: 'coachDockBody' },
  { id: 'spotlight', titleKey: 'coachSpotlightTitle', bodyKey: 'coachSpotlightBody' },
  { id: 'longpress', titleKey: 'coachLongpressTitle', bodyKey: 'coachLongpressBody' },
  {
    id: 'widgets',
    titleKey: 'coachWidgetsTitle',
    bodyKey: 'coachWidgetsBody',
    when: (s) => s.widgets.length > 0,
  },
  {
    id: 'folders',
    titleKey: 'coachFoldersTitle',
    bodyKey: 'coachFoldersBody',
    when: (s) => s.folders === 0 && s.homeApps >= 10,
  },
]

/**
 * The first mark worth showing: not yet seen AND its precondition holds.
 * Marks whose precondition fails are skipped (never shown, never acked) so
 * the queue always advances.
 */
export function nextPendingCoach(
  seen: Record<string, string> | undefined,
  state: CoachState
): CoachMark | null {
  for (const mark of COACH_MARKS) {
    if (seen?.[mark.id]) continue
    if (mark.when && !mark.when(state)) continue
    return mark
  }
  return null
}

/** Every registry id — used by "Dismiss all hints" and Settings resets. */
export function allCoachIds(): string[] {
  return COACH_MARKS.map((m) => m.id)
}
