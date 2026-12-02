import type {
  BlacksmithRun,
  Check,
  CheckCounts,
  CheckState,
  Comment,
  Commit,
  FetchResult,
  GreptileReview,
  InlineComment,
  MergeState,
  Pr,
  ReviewState,
  Reviewer,
} from '../types/index.js'

const MAX_CHECKS = 20
const MAX_COMMITS = 10
const MAX_COMMENTS = 5
const TIMEOUT_MS = 30_000

const QUERY = `
query($q: String!, $after: String) {
  search(query: $q, type: ISSUE, first: 20, after: $after) {
    issueCount
    pageInfo { hasNextPage endCursor }
    nodes {
      __typename
      ... on PullRequest {
        id
        number
        title
        url
        createdAt
        isDraft
        state
        merged
        mergedAt
        closedAt
        mergeable
        mergeStateStatus
        isInMergeQueue
        headRefName
        repository { nameWithOwner }
        author { login }
        commits(last: 10) { nodes { commit { messageHeadline committedDate } } }
        rollup: commits(last: 1) {
          nodes {
            commit {
              statusCheckRollup {
                contexts(first: 100) {
                  totalCount
                  checkRunCountsByState { state count }
                  statusContextCountsByState { state count }
                  nodes {
                    __typename
                    ... on CheckRun {
                      name
                      status
                      conclusion
                      startedAt
                      completedAt
                      detailsUrl
                      checkSuite {
                        app { slug name }
                        workflowRun { workflow { name } }
                      }
                    }
                    ... on StatusContext { context state targetUrl }
                  }
                }
              }
            }
          }
        }
        reviewRequests(first: 20) {
          nodes {
            requestedReviewer {
              __typename
              ... on User { login name }
              ... on Team { name }
              ... on Bot { login }
              ... on Mannequin { login }
            }
          }
        }
        latestReviews(first: 20) { nodes { author { login } state body submittedAt } }
        reviewThreads(first: 50) {
          totalCount
          pageInfo { hasNextPage endCursor }
          nodes {
            isResolved
            comments(first: 1) { nodes { author { login } body path line url } }
          }
        }
        comments(last: 10) { nodes { author { login } body createdAt } }
        timelineItems(last: 20, itemTypes: [REVIEW_REQUESTED_EVENT]) {
          nodes { ... on ReviewRequestedEvent { createdAt } }
        }
      }
    }
  }
}`

type Obj = Record<string, any>

const MORE_THREADS_QUERY = `
query($id: ID!, $after: String) {
  node(id: $id) {
    ... on PullRequest {
      reviewThreads(first: 100, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes {
          isResolved
          comments(first: 1) { nodes { author { login } body path line url } }
        }
      }
    }
  }
}`

const nodesOf = (v: unknown): Obj[] => {
  const nodes = (v as Obj | null | undefined)?.nodes
  return Array.isArray(nodes) ? nodes.filter((n): n is Obj => !!n && typeof n === 'object') : []
}

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

const firstLine = (v: unknown): string => {
  if (typeof v !== 'string') return ''
  const line = v.split(/\r?\n/).find(l => l.trim() !== '') ?? ''
  return line.trim().slice(0, 300)
}

const isGreptile = (login: unknown): boolean =>
  typeof login === 'string' && login.toLowerCase().includes('greptile')

const hasBlacksmith = (v: unknown): boolean =>
  typeof v === 'string' && v.toLowerCase().includes('blacksmith')

const hostHasBlacksmith = (v: unknown): boolean => {
  if (typeof v !== 'string') return false
  try {
    return new URL(v).hostname.toLowerCase().includes('blacksmith')
  } catch {
    return false
  }
}

const seconds = (from: string | null, to: string | null): number | null => {
  if (!from || !to) return null
  const ms = Date.parse(to) - Date.parse(from)
  return Number.isFinite(ms) && ms >= 0 ? Math.round(ms / 1000) : null
}

const RANK: Record<CheckState, number> = { failing: 0, running: 1, passing: 2, skipped: 3 }

const runState = (status: unknown, conclusion: unknown): CheckState => {
  if (status !== 'COMPLETED') return 'running'
  switch (conclusion) {
    case 'SUCCESS':
      return 'passing'
    case 'NEUTRAL':
    case 'SKIPPED':
    case 'CANCELLED':
      return 'skipped'
    default:
      return 'failing'
  }
}

/** A `CheckRunState` from the rollup's counts, which merges status and conclusion. */
const runCountState = (state: unknown): CheckState => {
  switch (state) {
    case 'SUCCESS':
    case 'COMPLETED':
      return 'passing'
    case 'NEUTRAL':
    case 'SKIPPED':
    case 'CANCELLED':
    case 'STALE':
      return 'skipped'
    case 'FAILURE':
    case 'TIMED_OUT':
    case 'STARTUP_FAILURE':
    case 'ACTION_REQUIRED':
      return 'failing'
    default:
      return 'running'
  }
}

const statusState = (state: unknown): CheckState => {
  switch (state) {
    case 'SUCCESS':
      return 'passing'
    case 'PENDING':
    case 'EXPECTED':
      return 'running'
    default:
      return 'failing'
  }
}

const reviewState = (state: unknown): ReviewState => {
  switch (state) {
    case 'APPROVED':
      return 'approved'
    case 'CHANGES_REQUESTED':
      return 'changes_requested'
    default:
      return 'commented'
  }
}

const mergeStateOf = (node: Obj): MergeState => {
  if (node.isInMergeQueue === true) return 'in_queue'
  if (node.mergeable === 'CONFLICTING' || node.mergeStateStatus === 'DIRTY') return 'conflicts'
  switch (node.mergeStateStatus) {
    case 'BEHIND':
      return 'behind'
    case 'BLOCKED':
      return 'blocked'
    case 'UNSTABLE':
      return 'unstable'
    case 'DRAFT':
      return 'draft'
    case 'CLEAN':
    case 'HAS_HOOKS':
      return 'mergeable'
    default:
      return node.mergeable === 'MERGEABLE' ? 'mergeable' : 'unknown'
  }
}

/** Turns one GraphQL `PullRequest` node into a `Pr`. */
export const parsePr = (node: unknown): Pr => {
  const n = (node ?? {}) as Obj
  const repo = String(n.repository?.nameWithOwner ?? '')
  const number = Number(n.number)

  // Checks
  const contexts = nodesOf(nodesOf(n.rollup)[0]?.commit?.statusCheckRollup?.contexts)
  const allChecks: Check[] = []
  const blacksmith: BlacksmithRun[] = []
  for (const c of contexts) {
    if (c.__typename === 'CheckRun') {
      const app = c.checkSuite?.app
      const check: Check = {
        name: String(c.name ?? ''),
        state: runState(c.status, c.conclusion),
        url: str(c.detailsUrl),
        app: str(app?.slug),
        startedAt: str(c.startedAt),
        completedAt: str(c.completedAt),
      }
      allChecks.push(check)
      if (hasBlacksmith(app?.slug) || hasBlacksmith(app?.name) || hostHasBlacksmith(c.detailsUrl)) {
        blacksmith.push({
          name: check.name,
          url: check.url,
          durationSec: seconds(check.startedAt, check.completedAt),
          queueSec: null,
        })
      }
    } else if (c.__typename === 'StatusContext') {
      allChecks.push({
        name: String(c.context ?? ''),
        state: statusState(c.state),
        url: str(c.targetUrl),
        app: null,
        startedAt: null,
        completedAt: null,
      })
    }
  }
  const checkCounts: CheckCounts = { passing: 0, failing: 0, running: 0, skipped: 0 }
  const rollupContexts = nodesOf(n.rollup)[0]?.commit?.statusCheckRollup?.contexts as Obj | undefined
  const byState = [
    ...(Array.isArray(rollupContexts?.checkRunCountsByState)
      ? (rollupContexts.checkRunCountsByState as Obj[]).map(x => ({ s: runCountState(x.state), n: x.count }))
      : []),
    ...(Array.isArray(rollupContexts?.statusContextCountsByState)
      ? (rollupContexts.statusContextCountsByState as Obj[]).map(x => ({ s: statusState(x.state), n: x.count }))
      : []),
  ]
  if (byState.length > 0) {
    for (const x of byState) checkCounts[x.s] += Number(x.n) || 0
  } else {
    for (const c of allChecks) checkCounts[c.state]++
  }
  const checks = allChecks
    .map((c, i) => ({ c, i }))
    .sort((a, b) => RANK[a.c.state] - RANK[b.c.state] || a.i - b.i)
    .map(x => x.c)
    .slice(0, MAX_CHECKS)

  // Commits, newest first
  const commits: Commit[] = nodesOf(n.commits)
    .map(x => ({
      message: firstLine(x.commit?.messageHeadline),
      committedAt: String(x.commit?.committedDate ?? ''),
    }))
    .reverse()
    .slice(0, MAX_COMMITS)

  // Reviews
  const reviewers = new Map<string, Reviewer>()
  let greptileReview: Obj | null = null
  for (const r of nodesOf(n.latestReviews)) {
    const login = r.author?.login
    if (typeof login !== 'string') continue
    if (isGreptile(login)) {
      if (!greptileReview || String(r.submittedAt) > String(greptileReview.submittedAt)) greptileReview = r
      continue
    }
    reviewers.set(login, { login, state: reviewState(r.state), submittedAt: str(r.submittedAt) })
  }
  let hasPending = false
  for (const req of nodesOf(n.reviewRequests)) {
    const who = req.requestedReviewer
    const login = str(who?.login) ?? str(who?.name)
    if (!login || isGreptile(login)) continue
    hasPending = true
    reviewers.set(login, { login, state: 'pending', submittedAt: null })
  }
  let reviewRequestedAt: string | undefined
  if (hasPending) {
    const times = nodesOf(n.timelineItems)
      .map(t => str(t.createdAt))
      .filter((t): t is string => t !== null)
      .sort()
    reviewRequestedAt = times[times.length - 1]
  }

  // Threads
  let unresolvedCount = 0
  const openComments: InlineComment[] = []
  let greptileThreads = 0
  for (const t of nodesOf(n.reviewThreads)) {
    const first = nodesOf(t.comments)[0]
    const author = String(first?.author?.login ?? '')
    if (isGreptile(author)) greptileThreads++
    if (t.isResolved === true) continue
    unresolvedCount++
    if (isGreptile(author)) {
      openComments.push({
        author,
        path: str(first?.path),
        line: typeof first?.line === 'number' ? first.line : null,
        text: firstLine(first?.body),
        url: str(first?.url),
      })
    }
  }
  const greptile: GreptileReview | undefined =
    greptileReview || greptileThreads > 0
      ? {
          state: greptileReview ? reviewState(greptileReview.state) : 'commented',
          summary: firstLine(greptileReview?.body),
          openComments,
        }
      : undefined

  // Comments, newest first, no Greptile
  const comments: Comment[] = nodesOf(n.comments)
    .filter(c => !isGreptile(c.author?.login))
    .map(c => ({
      author: String(c.author?.login ?? ''),
      createdAt: String(c.createdAt ?? ''),
      text: firstLine(c.body),
    }))
    .reverse()
    .slice(0, MAX_COMMENTS)

  const pr: Pr = {
    key: `${repo}#${number}`,
    state: n.merged === true || n.state === 'MERGED' ? 'merged' : n.state === 'CLOSED' ? 'closed' : 'open',
    repo,
    number,
    title: String(n.title ?? ''),
    url: String(n.url ?? ''),
    author: String(n.author?.login ?? ''),
    branch: String(n.headRefName ?? ''),
    isDraft: n.isDraft === true,
    mergeState: mergeStateOf(n),
    createdAt: String(n.createdAt ?? ''),
    lastCommitAt: commits[0]?.committedAt || null,
    checks,
    checkCounts,
    reviewers: [...reviewers.values()],
    unresolvedCount,
    commits,
    comments,
    blacksmith,
  }
  const mergedAt = str(n.mergedAt)
  const closedAt = str(n.closedAt)
  if (pr.state === 'merged' && mergedAt) pr.mergedAt = mergedAt
  if (pr.state !== 'open' && (closedAt ?? mergedAt)) pr.closedAt = closedAt ?? mergedAt!
  if (reviewRequestedAt) pr.reviewRequestedAt = reviewRequestedAt
  if (greptile) pr.greptile = greptile
  return pr
}

type RunResult = { exitCode: number; stdout: string; stderr: string }
type Run = (argv: string[], env?: Record<string, string>) => Promise<RunResult>

const signInError = (acct: string) => `Couldn't sign in to GitHub as ${acct}. Run gh auth login.`
const loadError = (acct: string) => `Couldn't load pull requests for ${acct}.`
const MISSING = "GitHub CLI (gh) isn't installed."

class Failure extends Error {}

const isMissing = (err: unknown): boolean => {
  const e = err as { code?: unknown; message?: unknown } | null
  return e?.code === 'ENOENT' || /ENOENT/.test(String(e?.message ?? ''))
}

/** The part of the engine's `$` that this file uses. */
export type GhHost = {
  process: {
    run: (
      argv: readonly string[],
      init?: { env?: Record<string, string>; timeoutMs?: number },
    ) => Promise<RunResult>
  }
}

const runner = (proc: GhHost['process']): Run => (argv, env) =>
  proc.run(argv, { env, timeoutMs: TIMEOUT_MS }).then(r => ({
    exitCode: r.exitCode,
    stdout: r.stdout,
    stderr: r.stderr,
  }))

/** The account's token, after checking it belongs to that account. Throws a `Failure`. */
const getToken = async (run: Run, acct: string): Promise<string> => {
  let token: string
  try {
    const t = await run(['gh', 'auth', 'token', '--user', acct])
    token = t.stdout.trim()
    if (t.exitCode !== 0 || token === '') throw new Failure(signInError(acct))
  } catch (err) {
    if (err instanceof Failure) throw err
    throw new Failure(isMissing(err) ? MISSING : signInError(acct))
  }
  try {
    const who = await run(['gh', 'api', 'user', '--jq', '.login'], { GH_TOKEN: token })
    if (who.exitCode !== 0 || who.stdout.trim().toLowerCase() !== acct.toLowerCase()) {
      throw new Failure(signInError(acct))
    }
  } catch (err) {
    throw err instanceof Failure ? err : new Failure(signInError(acct))
  }
  return token
}

/**
 * The verified token for a GitHub login, for `fetchBlacksmith`; null when that
 * account can't sign in. Keep it in memory only.
 */
export const tokenFor = async (proc: GhHost['process'], acct: string): Promise<string | null> => {
  try {
    return await getToken(runner(proc), acct)
  } catch {
    return null
  }
}

const MAX_THREAD_PAGES = 20
const MAX_SEARCH_PAGES = 5
const CLOSED_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

const mergedLoadError = (acct: string) => `Couldn't load merged pull requests for ${acct}.`

/** Merged and closed PRs from the last week: one page, most recently updated first. */
const fetchClosed = async (run: Run, env: Record<string, string>, acct: string, now: number): Promise<Pr[]> => {
  const since = new Date(now - CLOSED_DAYS * DAY_MS).toISOString().slice(0, 10)
  const res = await run(
    [
      'gh', 'api', 'graphql',
      '-f', `query=${QUERY}`,
      '-F', `q=is:pr is:closed author:${acct} archived:false closed:>=${since} sort:updated-desc`,
    ],
    env,
  )
  if (res.exitCode !== 0) throw new Failure(mergedLoadError(acct))
  const search = (JSON.parse(res.stdout) as Obj).data?.search as Obj | undefined
  if (search == null) throw new Failure(mergedLoadError(acct))
  return nodesOf(search)
    .filter(x => x.__typename === 'PullRequest')
    .map(parsePr)
    .filter(pr => pr.state !== 'open')
}

type Fetched = { prs: Pr[]; total: number; closed: Pr[]; closedFailed: boolean }

const fetchOne = async (run: Run, acct: string, now: number): Promise<Fetched> => {
  const token = await getToken(run, acct)
  const env = { GH_TOKEN: token }
  try {
    // Most recently updated first, a page at a time: a bigger page gets 502s.
    const nodes: Obj[] = []
    let total = 0
    let after: string | null = null
    for (let i = 0; i < MAX_SEARCH_PAGES; i++) {
      const argv = [
        'gh', 'api', 'graphql',
        '-f', `query=${QUERY}`,
        '-F', `q=is:pr is:open author:${acct} archived:false sort:updated-desc`,
      ]
      if (after !== null) argv.push('-F', `after=${after}`)
      const res = await run(argv, env)
      if (res.exitCode !== 0) throw new Failure(loadError(acct))
      const parsed = JSON.parse(res.stdout) as Obj
      const search = parsed.data?.search as Obj | undefined
      if (search == null) throw new Failure(loadError(acct))
      total = Number(search.issueCount ?? 0)
      nodes.push(...nodesOf(search).filter(x => x.__typename === 'PullRequest'))
      if (search.pageInfo?.hasNextPage !== true || !search.pageInfo.endCursor) break
      after = String(search.pageInfo.endCursor)
    }

    // A PR with more review threads than one page gets the rest, so the counts are whole.
    for (const node of nodes) {
      let page = node.reviewThreads as Obj | undefined
      for (let i = 0; page?.pageInfo?.hasNextPage === true && i < MAX_THREAD_PAGES; i++) {
        const more = await run(
          [
            'gh', 'api', 'graphql',
            '-f', `query=${MORE_THREADS_QUERY}`,
            '-F', `id=${String(node.id)}`,
            '-F', `after=${String(page.pageInfo.endCursor)}`,
          ],
          env,
        )
        if (more.exitCode !== 0) throw new Failure(loadError(acct))
        const next = (JSON.parse(more.stdout) as Obj).data?.node?.reviewThreads as Obj | undefined
        if (!next) throw new Failure(loadError(acct))
        node.reviewThreads.nodes = [...nodesOf(node.reviewThreads), ...nodesOf(next)]
        node.reviewThreads.pageInfo = next.pageInfo
        page = next
      }
    }
    const prs = nodes.map(parsePr)
    // The closed search is extra: if it fails, the open PRs still show.
    let closed: Pr[] = []
    let closedFailed = false
    try {
      closed = await fetchClosed(run, env, acct, now)
    } catch {
      closedFailed = true
    }
    return { prs, total, closed, closedFailed }
  } catch (err) {
    throw err instanceof Failure ? err : new Failure(loadError(acct))
  }
}

/**
 * Per account, the open PRs plus the merged and closed ones from the last 7
 * days (`now` sets the window), merged and deduped by `key`, open first.
 */
export const fetchPrs = async ($: GhHost, accounts: string[], now: number = Date.now()): Promise<FetchResult> => {
  const run = runner($.process)
  const settled = await Promise.all(
    accounts.map(acct =>
      fetchOne(run, acct, now).then(
        ({ prs, total, closed, closedFailed }) => {
          const errors: string[] = []
          if (total > prs.length) {
            errors.push(`Showing the ${prs.length} most recently updated of ${total} open pull requests for ${acct}.`)
          }
          if (closedFailed) errors.push(mergedLoadError(acct))
          return { prs: [...prs, ...closed], errors }
        },
        (err: unknown) => ({
          prs: [] as Pr[],
          errors: [err instanceof Failure ? err.message : loadError(acct)],
        }),
      ),
    ),
  )

  const seen = new Set<string>()
  const prs: Pr[] = []
  const errors: string[] = []
  for (const s of settled) {
    for (const error of s.errors) if (!errors.includes(error)) errors.push(error)
    for (const pr of s.prs) {
      if (seen.has(pr.key)) continue
      seen.add(pr.key)
      prs.push(pr)
    }
  }
  return { prs, errors }
}

const MAX_RUNS = 10

/**
 * Which of a PR's jobs ran on Blacksmith runners, with duration and queue time.
 * One REST call per distinct Actions run behind the PR's checks; call it when
 * the deep view opens, not on every refresh. A run that fails to load is skipped.
 */
export const fetchBlacksmith = async (
  proc: GhHost['process'],
  token: string,
  pr: Pick<Pr, 'repo' | 'checks'>,
): Promise<BlacksmithRun[]> => {
  const run = runner(proc)
  const ids: string[] = []
  for (const c of pr.checks) {
    const id = /\/actions\/runs\/(\d+)/.exec(c.url ?? '')?.[1]
    if (id && !ids.includes(id)) ids.push(id)
  }
  const found = await Promise.all(
    ids.slice(0, MAX_RUNS).map(async (id): Promise<BlacksmithRun[]> => {
      try {
        const res = await run(
          ['gh', 'api', `repos/${pr.repo}/actions/runs/${id}/jobs?per_page=100`],
          { GH_TOKEN: token },
        )
        if (res.exitCode !== 0) return []
        const jobs = (JSON.parse(res.stdout) as Obj).jobs
        if (!Array.isArray(jobs)) return []
        const out: BlacksmithRun[] = []
        for (const j of jobs as Obj[]) {
          const labels = Array.isArray(j.labels) ? j.labels : []
          if (!hasBlacksmith(j.runner_name) && !labels.some(hasBlacksmith)) continue
          const created = str(j.created_at)
          const started = str(j.started_at)
          out.push({
            name: String(j.name ?? ''),
            url: str(j.html_url),
            durationSec: seconds(started, str(j.completed_at)),
            queueSec: seconds(created, started),
          })
        }
        return out
      } catch {
        return []
      }
    }),
  )
  return found.flat()
}
