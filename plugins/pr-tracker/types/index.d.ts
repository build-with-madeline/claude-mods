export type CheckState = 'failing' | 'running' | 'passing' | 'skipped'

export type Check = {
  name: string
  state: CheckState
  /** Link to the check's logs. */
  url: string | null
  /** Slug of the GitHub App that ran it, or null for a commit status. */
  app: string | null
  startedAt: string | null
  completedAt: string | null
}

export type CheckCounts = {
  passing: number
  failing: number
  running: number
  skipped: number
}

export type ReviewState = 'approved' | 'changes_requested' | 'commented' | 'pending'

export type Reviewer = {
  login: string
  state: ReviewState
  submittedAt: string | null
}

export type Commit = {
  /** First line of the message. */
  message: string
  committedAt: string
}

export type Comment = {
  author: string
  createdAt: string
  /** First line of the comment. */
  text: string
}

export type InlineComment = {
  author: string
  path: string | null
  line: number | null
  /** First line of the comment. */
  text: string
  url: string | null
}

export type GreptileReview = {
  state: ReviewState
  /** First line of its latest review. */
  summary: string
  /** Its unresolved inline comments. */
  openComments: InlineComment[]
}

export type BlacksmithRun = {
  name: string
  url: string | null
  durationSec: number | null
  queueSec: number | null
}

export type MergeState =
  | 'mergeable'
  | 'blocked'
  | 'behind'
  | 'conflicts'
  | 'unstable'
  | 'draft'
  | 'in_queue'
  | 'unknown'

export type PrState = 'open' | 'merged' | 'closed'

export type Pr = {
  /** `owner/repo#number`, unique across accounts. */
  key: string
  /** Open, merged, or closed without merging. */
  state: PrState
  /** When it merged; set only when `state` is `merged`. */
  mergedAt?: string
  /** When it closed or merged; set for merged and closed. */
  closedAt?: string
  /** `owner/repo`. */
  repo: string
  number: number
  title: string
  url: string
  author: string
  branch: string
  isDraft: boolean
  mergeState: MergeState
  createdAt: string
  lastCommitAt: string | null
  /** Set while a non-Greptile review is requested. */
  reviewRequestedAt?: string
  /** Failing first, then running, passing, skipped. At most 20. */
  checks: Check[]
  /** Counts over every check, not just the 20 kept. */
  checkCounts: CheckCounts
  /** Human reviewers; Greptile is in `greptile`. */
  reviewers: Reviewer[]
  /** Unresolved review threads, Greptile's included. */
  unresolvedCount: number
  /** Newest first. At most 10. */
  commits: Commit[]
  /** Newest first. At most 5, Greptile's excluded. */
  comments: Comment[]
  greptile?: GreptileReview
  blacksmith: BlacksmithRun[]
}

export type FetchResult = {
  prs: Pr[]
  /** Plain messages, never a token. */
  errors: string[]
}

export type SwitchName = 'autoFix' | 'autoMerge' | 'autoArchive'

export type Switches = {
  /** `self` for the session running the mod, else the other session's id. */
  sessionId: string
  sessionTitle: string
  /** True when the session is the one running the mod. */
  isSelf: boolean
  autoFix: boolean
  autoMerge: boolean
  autoArchive: boolean
  /** Why Merge when ready can't be turned on, when the app says so. */
  autoMergeUnavailable?: string
  /** The organization manages Auto-fix and archive on close. */
  isPolicyLocked: boolean
}

/** A PR's Blacksmith runs, loaded when its deep view opens. */
export type BlacksmithEntry = {
  state: 'loading' | 'done' | 'failed'
  runs: BlacksmithRun[]
}

/** Blacksmith runs by PR key, for the refresh stamped `at`. */
export type BlacksmithCache = {
  at: number
  byPr: Record<string, BlacksmithEntry>
}

/** One cell of the strip beside the prompt. */
export type StripCell = {
  key: string
  text: string
  color: string
}

declare module 'claude-code' {
  interface PluginState {
    'pr-tracker': {
      prs: Shaped<Pr[]>
      errors: Shaped<string[]>
      selected: Shaped<string | null>
      switches: Shaped<Record<string, Switches>>
      blacksmith: Shaped<BlacksmithCache>
      updatedAt: Shaped<number | null>
    }
  }
}
