/**
 * P10-W1 Onboarding v2 — per-app first-open tips.
 *
 * A parallel registry keyed by tool id: the first time an app opens, the
 * shell shows a compact non-blocking tip card over the window (dismissed
 * state persists in `toolhub-store.tipsSeen`). Content stays English like
 * the rest of the app-internal surfaces; the card chrome is fully i18n'd.
 *
 * Every tip must be grounded in a real shipped feature of that app — no
 * aspirational copy. Bump an entry's `id` (v1 → v2) to re-show an updated
 * tip to users who already saw the old one.
 */

export interface AppTip {
  /** tip content id — bumping it re-triggers the card for that app */
  id: string
  title: string
  body: string
}

export const APP_TIPS: Record<string, AppTip> = {
  notes: {
    id: 'notes-v1',
    title: 'Notes that stay yours',
    body: 'Folders, pins and colors keep things tidy — and the lock icon protects a note with a passcode. Everything lives on this device.',
  },
  store: {
    id: 'store-v1',
    title: 'Install once, use offline',
    body: 'Tap any app for details and Install. When an installed app ships an update, its badge appears right here.',
  },
  clock: {
    id: 'clock-v1',
    title: 'Three tools in one',
    body: 'A stopwatch with laps, a countdown timer with alarm, and a world clock strip — swipe between them.',
  },
  weather: {
    id: 'weather-v1',
    title: 'Any city, 7 days ahead',
    body: 'Type a city to pull its live forecast, then scroll the 7-day outlook.',
  },
  calendar: {
    id: 'calendar-v1',
    title: 'Plan with color',
    body: 'Add events with custom colors and reminders. This week\u2019s events also surface in the notification shade.',
  },
  reminders: {
    id: 'reminders-v1',
    title: 'Check things off',
    body: 'Tap the circle to complete, filter to focus — open reminders appear in the notification shade automatically.',
  },
  'qr-generator': {
    id: 'qr-v1',
    title: 'From Wi-Fi to bulk CSV',
    body: 'Generate codes for links, Wi-Fi and contacts — or paste CSV rows to create a whole batch. History is reusable.',
  },
  'unit-converter': {
    id: 'unit-v1',
    title: '10+ categories',
    body: 'Length, weight, temperature and more. Spotlight understands conversions too — try \u201c5km to mi\u201d.',
  },
  calculator: {
    id: 'calc-v1',
    title: 'Scientific, with history',
    body: 'Trig, powers and logs are built in, and every result lands in history so you can tap to reuse it.',
  },
  'expense-tracker': {
    id: 'expense-v1',
    title: 'Budgets that warn you',
    body: 'Set a monthly budget per category and alerts fire as spending climbs. Live charts break down every expense.',
  },
  'habit-tracker': {
    id: 'habit-v1',
    title: 'Streaks that stick',
    body: 'Check off daily, watch the week dots fill and milestones toast. Each habit keeps a 30-day heatmap.',
  },
  flashcards: {
    id: 'flash-v1',
    title: 'Grade yourself honestly',
    body: 'Flip a card, mark what you knew — accuracy stats update live so exam prep stays honest.',
  },
  'backup-restore': {
    id: 'backup-v1',
    title: 'One file, every app',
    body: 'Export all your data to a single JSON file and restore it on any device — files never leave your device.',
  },
  'code-editor': {
    id: 'code-v1',
    title: '8 languages, snippets included',
    body: 'Syntax highlighting for 8 languages, a built-in snippet library, plus download and share as files.',
  },
  'task-board': {
    id: 'taskboard-v1',
    title: 'Your projects, visual',
    body: 'Drag cards between columns, set due dates and priorities — the whole board is drag-and-drop.',
  },
  'game-center': {
    id: 'game-center-v1',
    title: 'Your trophy shelf',
    body: 'High scores, play counts and achievement badges for every game in one place.',
  },
  journal: {
    id: 'journal-v1',
    title: 'One entry a day',
    body: 'Write one entry with today\u2019s mood — keep the streak alive and watch the 30-day mood ribbon grow.',
  },
  'ai-chat': {
    id: 'ai-chat-v1',
    title: 'Six personalities',
    body: 'Pick a persona, ask anything — conversations are saved on-device with full markdown rendering.',
  },
  'wallpaper-studio': {
    id: 'wallpaper-v1',
    title: 'Design your own wallpaper',
    body: 'Compose gradient meshes with grain and vignette, then apply it to the home screen or export a PNG.',
  },
  'health-tracker': {
    id: 'health-v1',
    title: 'Water rings & trends',
    body: 'Log water to fill the daily ring, track weight trends, and keep a 30-day goal heatmap.',
  },
  translator: {
    id: 'translator-v1',
    title: '25+ languages',
    body: 'Translate with swap, copy and share — history keeps your recent phrases close.',
  },
  'pdf-tools': {
    id: 'pdf-v1',
    title: 'Private PDF surgery',
    body: 'Merge, split, rotate and extract pages — lossless and right on your device.',
  },
  'goal-tracker': {
    id: 'goal-v1',
    title: 'Rings, flames, heatmaps',
    body: 'Daily goals build streaks with progress rings and flames — consistency shows in the heatmap.',
  },
  'shopping-list': {
    id: 'shopping-v1',
    title: 'Share in one tap',
    body: 'Build lists with quantities, categories and prices, then share the whole list in one tap.',
  },
  settings: {
    id: 'settings-v1',
    title: 'Make it yours',
    body: 'Themes, wallpapers, icon shapes, density and languages all live here — plus app data tools and software updates.',
  },
  help: {
    id: 'help-v1',
    title: 'Answers on-device',
    body: 'Searchable FAQ, power-user tips, the privacy policy and the full changelog — no internet needed.',
  },
  'voice-recorder': {
    id: 'voice-v1',
    title: 'Trim and speed up',
    body: 'Record memos, trim them, rename, and listen at different speeds — all on-device.',
  },
}

/** The tip for an app id, or null when the app ships without a first-open tip. */
export function getTipFor(appId: string): AppTip | null {
  return APP_TIPS[appId] ?? null
}
