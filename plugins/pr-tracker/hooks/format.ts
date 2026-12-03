import type { MergeState, Pr, ReviewState } from '../types/index.js'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/** A compact age from `iso` to `now`: 3d, 2h, 40m. A dash when absent. */
export const age = (iso: string | null | undefined, now: number): string => {
  if (!iso) return '-'
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return '-'
  const ms = Math.max(0, now - t)
  if (ms >= DAY) return `${Math.floor(ms / DAY)}d`
  if (ms >= HOUR) return `${Math.floor(ms / HOUR)}h`
  return `${Math.floor(ms / MIN)}m`
}

/** Minutes since `at`, for "Updated 3m ago". */
export const updatedLabel = (at: number | null, now: number): string => {
  if (at === null) return 'Loading pull requests...'
  const m = Math.max(0, Math.floor((now - at) / MIN))
  return m === 0 ? 'Updated just now' : `Updated ${m}m ago`
}

/** Seconds as 45s or 3m 5s; a dash when unknown. */
export const duration = (sec: number | null): string => {
  if (sec === null) return '-'
  const s = Math.round(sec)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rest = s % 60
  return rest === 0 ? `${m}m` : `${m}m ${rest}s`
}

export type Ci = 'failing' | 'running' | 'passing' | 'none'

export const ciOf = (pr: Pr): Ci => {
  const c = pr.checkCounts
  if (c.failing > 0) return 'failing'
  if (c.running > 0) return 'running'
  if (c.passing > 0) return 'passing'
  return 'none'
}

export const CI_ICON: Record<Ci, string> = { failing: '✗', running: '●', passing: '✓', none: '○' }
export const CI_COLOR: Record<Ci, string> = {
  failing: 'error',
  running: 'warning',
  passing: 'success',
  none: 'inactive',
}
export const CI_WORD: Record<Ci, string> = {
  failing: 'failing',
  running: 'running',
  passing: 'passing',
  none: 'no checks',
}

export const REVIEW_WORD: Record<ReviewState, string> = {
  approved: 'approved',
  changes_requested: 'changes requested',
  commented: 'commented',
  pending: 'pending',
}

/** The PR's overall review state from its human reviewers. */
export const reviewOf = (pr: Pr): string => {
  const states = pr.reviewers.map(r => r.state)
  if (states.includes('changes_requested')) return 'changes requested'
  if (states.includes('approved')) return 'approved'
  if (states.includes('pending')) return 'review pending'
  if (states.includes('commented')) return 'commented'
  return 'no review'
}

export const MERGE_WORD: Record<MergeState, string> = {
  mergeable: 'mergeable',
  blocked: 'blocked',
  behind: 'behind',
  conflicts: 'conflicts',
  unstable: 'unstable',
  draft: 'draft',
  in_queue: 'in merge queue',
  unknown: 'merge state unknown',
}

/**
 * The strip's dot and the list's marker: a human asked for changes, a review
 * thread is unresolved (Greptile's included), or a comment came after the
 * latest commit. Greptile's own comments carry no time in the data, so they
 * count through the unresolved threads.
 */
export const needsAttention = (pr: Pr): boolean => {
  if (pr.reviewers.some(r => r.state === 'changes_requested')) return true
  if (pr.unresolvedCount > 0) return true
  const commit = pr.lastCommitAt ? Date.parse(pr.lastCommitAt) : Number.NaN
  return pr.comments.some(c => {
    const t = Date.parse(c.createdAt)
    return !Number.isNaN(t) && (Number.isNaN(commit) || t > commit)
  })
}

/**
 * A PR the author has to act on right now: CI is failing, a human asked for
 * changes, or a review thread is unresolved (Greptile's included). Groups the
 * list's "Needs you" section. A comment newer than the last commit is left out
 * on purpose: it fires on stale PRs and would swamp the section.
 */
export const needsYou = (pr: Pr): boolean =>
  ciOf(pr) === 'failing' ||
  pr.reviewers.some(r => r.state === 'changes_requested') ||
  pr.unresolvedCount > 0

const lastActivity = (pr: Pr): number => {
  const times = [pr.createdAt, pr.lastCommitAt, pr.comments[0]?.createdAt]
    .map(t => (t ? Date.parse(t) : NaN))
    .filter(t => !Number.isNaN(t))
  return times.length ? Math.max(...times) : 0
}

/** Newest activity first. */
export const byActivity = (prs: readonly Pr[]): Pr[] => [...prs].sort((a, b) => lastActivity(b) - lastActivity(a))

/** One strip cell's text: CI icon, number, and a dot when it needs attention. */
export const cellText = (pr: Pr): string => `${CI_ICON[ciOf(pr)]}${pr.number}${needsAttention(pr) ? '•' : ''}`

/** When a merged or closed PR ended, as an ISO time; undefined while open. */
export const endedAt = (pr: Pr): string | undefined => pr.mergedAt ?? pr.closedAt

/** Newest merge or close first. */
export const byEnded = (prs: readonly Pr[]): Pr[] => {
  const t = (pr: Pr) => {
    const v = Date.parse(endedAt(pr) ?? '')
    return Number.isNaN(v) ? 0 : v
  }
  return [...prs].sort((a, b) => t(b) - t(a))
}

/** "merged 3h ago" or "closed 2d ago"; the word alone when the time is unknown. */
export const endedLabel = (pr: Pr, now: number): string => {
  const word = pr.state === 'merged' ? 'merged' : 'closed'
  const at = endedAt(pr)
  return at && age(at, now) !== '-' ? `${word} ${age(at, now)} ago` : word
}
