import { expect, test } from 'claude-code/testing'

import { closedNode, closedSearch, mergedNode } from './fixtures/closed.js'
import { search } from './fixtures/search.js'
import { jobs } from './fixtures/jobs.js'
import { fetchBlacksmith, fetchPrs, parsePr, tokenFor } from './github.js'
import type { GhHost } from './github.js'

const nodes = search.data.search.nodes as unknown[]
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

test('parsePr: the first PR', () => {
  const pr = parsePr(clone(nodes[0]))
  expect(pr.key).toBe('acme-co/widgets#101')
  expect(pr.repo).toBe('acme-co/widgets')
  expect(pr.number).toBe(101)
  expect(pr.branch).toBe('feat/widget-export')
  expect(pr.author).toBe('dev-one')
  expect(pr.isDraft).toBe(false)
  expect(pr.mergeState).toBe('blocked')
})

test('parsePr: failing checks sort first, then running, passing, skipped', () => {
  const pr = parsePr(clone(nodes[0]))
  expect(pr.checks.map(c => c.state)).toEqual([
    'failing', 'running', 'passing', 'passing', 'passing', 'passing', 'skipped',
  ])
  expect(pr.checks[0]?.name).toBe('unit tests')
  expect(pr.checkCounts).toEqual({ passing: 4, failing: 1, running: 1, skipped: 1 })
})

test('parsePr: Greptile is split from reviewers and comments', () => {
  const pr = parsePr(clone(nodes[0]))
  expect(pr.greptile?.state).toBe('commented')
  expect(pr.greptile?.summary).toBe('Confidence 3/5: two issues found.')
  expect(pr.greptile?.openComments).toEqual([
    {
      author: 'greptile-apps',
      path: 'src/export.ts',
      line: 42,
      text: 'Null check missing here.',
      url: 'https://github.com/acme-co/widgets/pull/101#discussion_r1',
    },
  ])
  expect(pr.reviewers.map(r => r.login).sort()).toEqual(['dev-two', 'octo-reviewer', 'qa-bot-human'])
  expect(pr.comments.every(c => c.author !== 'greptile-apps')).toBe(true)
  expect(pr.unresolvedCount).toBe(2)
})

test('parsePr: reviewer states and review request time', () => {
  const pr = parsePr(clone(nodes[0]))
  const state = (l: string) => pr.reviewers.find(r => r.login === l)?.state
  expect(state('dev-two')).toBe('approved')
  expect(state('qa-bot-human')).toBe('changes_requested')
  expect(state('octo-reviewer')).toBe('pending')
  expect(pr.reviewRequestedAt).toBe('2026-01-05T09:50:00Z')
})

test('parsePr: Blacksmith runs by app slug or details url, with duration', () => {
  const pr = parsePr(clone(nodes[0]))
  expect(pr.blacksmith.map(b => b.name)).toEqual(['build (blacksmith-4vcpu)', 'deploy'])
  expect(pr.blacksmith[0]?.durationSec).toBe(180)
  expect(pr.blacksmith[0]?.queueSec).toBe(null)
  expect(pr.blacksmith[0]?.url).toBe('https://github.com/acme-co/widgets/actions/runs/1/job/13')
})

test('parsePr: caps are 20 checks, 10 commits, 5 comments, newest first', () => {
  const node = clone(nodes[0]) as any
  const ctx = node.rollup.nodes[0].commit.statusCheckRollup.contexts.nodes
  for (let i = 0; i < 30; i++) {
    ctx.push({ __typename: 'StatusContext', context: `extra ${i}`, state: 'SUCCESS', targetUrl: null })
  }
  const pr = parsePr(node)
  expect(pr.checks.length).toBe(20)
  expect(pr.checkCounts.passing).toBe(34)
  expect(pr.checks[0]?.state).toBe('failing')
  expect(pr.commits.length).toBe(10)
  expect(pr.commits[0]?.message).toBe('Step 11')
  expect(pr.lastCommitAt).toBe('2026-01-05T09:11:00Z')
  expect(pr.comments.length).toBe(5)
  expect(pr.comments[0]?.text).toBe('Comment 5')
})

test('parsePr: a draft with conflicts and no checks', () => {
  const pr = parsePr(clone(nodes[1]))
  expect(pr.isDraft).toBe(true)
  expect(pr.mergeState).toBe('conflicts')
  expect(pr.checks).toEqual([])
  expect(pr.greptile).toBeUndefined()
  expect(pr.reviewRequestedAt).toBeUndefined()
  expect(pr.blacksmith).toEqual([])
})

test('parsePr: an open PR has state open and no end times', () => {
  const pr = parsePr(clone(nodes[0]))
  expect(pr.state).toBe('open')
  expect(pr.mergedAt).toBeUndefined()
  expect(pr.closedAt).toBeUndefined()
})

test('parsePr: a merged PR is merged, with its times', () => {
  const pr = parsePr(clone(mergedNode))
  expect(pr.state).toBe('merged')
  expect(pr.mergedAt).toBe('2026-01-06T07:00:00Z')
  expect(pr.closedAt).toBe('2026-01-06T07:00:00Z')
})

test('parsePr: a closed PR that was not merged is closed', () => {
  const pr = parsePr(clone(closedNode))
  expect(pr.state).toBe('closed')
  expect(pr.mergedAt).toBeUndefined()
  expect(pr.closedAt).toBe('2026-01-04T10:00:00Z')
})

type Reply = { exitCode: number; stdout: string; stderr: string }
type Call = { argv: readonly string[]; env?: Record<string, string> }
const ok = (stdout: string): Reply => ({ exitCode: 0, stdout, stderr: '' })

// The test engine has no `$.process`, so `fetchPrs` gets a stand-in for it.
const host = (answer: (e: Call) => Reply): GhHost => ({
  process: { run: async (argv, init) => answer({ argv, env: init?.env }) },
})

test('fetchPrs: one account failing keeps the other account\'s PRs', async () => {
  const calls: { argv: readonly string[]; token?: string }[] = []
  const $ = host(e => {
    const argv = e.argv
    const token = e.env?.GH_TOKEN
    calls.push({ argv, token })
    if (argv[1] === 'auth') return ok(`tok-${argv[4]}\n`)
    if (argv[2] === 'user') return ok(token === 'tok-good-acct' ? 'good-acct\n' : 'someone-else\n')
    return ok(JSON.stringify(search))
  })

  const out = await fetchPrs($, ['bad-acct', 'good-acct'])
  expect(out.errors).toEqual(["Couldn't sign in to GitHub as bad-acct. Run gh auth login."])
  expect(out.prs.map(p => p.key)).toEqual(['acme-co/widgets#101', 'acme-co/api#7'])
  const gql = calls.filter(c => c.argv[2] === 'graphql' && c.argv.includes('q=is:pr is:open author:good-acct archived:false sort:updated-desc'))
  expect(gql.length).toBe(1)
  expect(calls.some(c => c.argv.some(a => a.startsWith('q=') && a.includes('author:bad-acct')))).toBe(false)
  expect(JSON.stringify(out)).not.toContain('tok-')
})

// A search page: the fixture's nodes renamed so each page holds different PRs.
const page = (n: number, hasNextPage: boolean, issueCount: number) => {
  const body = clone(search) as any
  body.data.search.nodes = body.data.search.nodes.map((node: any) => ({
    ...node,
    id: `${node.id}-p${n}`,
    number: node.number * 100 + n,
    url: `${node.url}${n}`,
  }))
  body.data.search.issueCount = issueCount
  body.data.search.pageInfo = { hasNextPage, endCursor: hasNextPage ? `cur-${n}` : null }
  return JSON.stringify(body)
}

const isClosedSearch = (argv: readonly string[]) => argv.some(a => a.startsWith('q=is:pr is:closed'))
const emptySearch = { data: { search: { issueCount: 0, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } }

const signedIn = (answer: (e: Call) => Reply) =>
  host(e => {
    if (e.argv[1] === 'auth') return ok('tok-acct')
    if (e.argv[2] === 'user') return ok('acct')
    return answer(e)
  })

test('fetchPrs: pages through the search, most recently updated first', async () => {
  const searches: (readonly string[])[] = []
  const $ = signedIn(e => {
    if (isClosedSearch(e.argv)) return ok(JSON.stringify(emptySearch))
    searches.push(e.argv)
    const cursor = e.argv.find(a => a.startsWith('after='))
    if (cursor === undefined) return ok(page(1, true, 6))
    if (cursor === 'after=cur-1') return ok(page(2, true, 6))
    return ok(page(3, false, 6))
  })
  const out = await fetchPrs($, ['acct'])
  expect(searches.length).toBe(3)
  expect(searches.every(a => a.includes('q=is:pr is:open author:acct archived:false sort:updated-desc'))).toBe(true)
  expect(searches[1]).toContain('after=cur-1')
  expect(searches[2]).toContain('after=cur-2')
  expect(out.prs.length).toBe(6)
  expect(out.errors).toEqual([])
})

test('fetchPrs: stops at 5 pages and says how many it left out', async () => {
  let n = 0
  const $ = signedIn(e => {
    if (isClosedSearch(e.argv)) return ok(JSON.stringify(emptySearch))
    n += 1
    return ok(page(n, true, 57))
  })
  const out = await fetchPrs($, ['acct'])
  expect(n).toBe(5)
  expect(out.prs.length).toBe(10)
  expect(out.errors).toEqual(['Showing the 10 most recently updated of 57 open pull requests for acct.'])
})

const NOW = Date.parse('2026-01-06T10:00:00Z')

test('fetchPrs: the closed search covers the last 7 days, newest update first', async () => {
  const closed: (readonly string[])[] = []
  const $ = signedIn(e => {
    if (isClosedSearch(e.argv)) {
      closed.push(e.argv)
      return ok(JSON.stringify(closedSearch))
    }
    return ok(JSON.stringify(search))
  })
  const out = await fetchPrs($, ['acct'], NOW)
  expect(closed.length).toBe(1)
  expect(closed[0]).toContain('q=is:pr is:closed author:acct archived:false closed:>=2025-12-30 sort:updated-desc')
  expect(closed[0]?.some(a => a.startsWith('after='))).toBe(false)
  expect(out.errors).toEqual([])
  expect(out.prs.map(p => [p.key, p.state])).toEqual([
    ['acme-co/widgets#101', 'open'],
    ['acme-co/api#7', 'open'],
    ['acme-co/api#5', 'closed'],
    ['acme-co/widgets#99', 'merged'],
  ])
})

test('fetchPrs: the closed date follows the injected clock, in UTC', async () => {
  const qs: string[] = []
  const $ = signedIn(e => {
    if (isClosedSearch(e.argv)) {
      qs.push(e.argv.find(a => a.startsWith('q=')) ?? '')
      return ok(JSON.stringify(emptySearch))
    }
    return ok(JSON.stringify(emptySearch))
  })
  await fetchPrs($, ['acct'], Date.parse('2026-03-01T00:30:00Z'))
  expect(qs).toEqual(['q=is:pr is:closed author:acct archived:false closed:>=2026-02-22 sort:updated-desc'])
})

test('fetchPrs: a failing closed search keeps the open PRs and adds a merged-load error', async () => {
  const $ = signedIn(e =>
    isClosedSearch(e.argv) ? { exitCode: 1, stdout: '', stderr: 'HTTP 502 tok-acct' } : ok(JSON.stringify(search)),
  )
  const out = await fetchPrs($, ['acct'], NOW)
  expect(out.prs.map(p => p.key)).toEqual(['acme-co/widgets#101', 'acme-co/api#7'])
  expect(out.errors).toEqual(["Couldn't load merged pull requests for acct."])
  expect(JSON.stringify(out)).not.toContain('tok-')
})

test('fetchPrs: a closed search with no data keeps the open PRs and adds the same error', async () => {
  const $ = signedIn(e =>
    isClosedSearch(e.argv) ? ok(JSON.stringify({ data: null, errors: [{ message: 'nope' }] })) : ok(JSON.stringify(search)),
  )
  const out = await fetchPrs($, ['acct'], NOW)
  expect(out.prs.length).toBe(2)
  expect(out.errors).toEqual(["Couldn't load merged pull requests for acct."])
})

test('fetchPrs: the open notice stays beside the merged-load error', async () => {
  const $ = signedIn(e =>
    isClosedSearch(e.argv) ? { exitCode: 1, stdout: '', stderr: '' } : ok(page(1, false, 57)),
  )
  const out = await fetchPrs($, ['acct'], NOW)
  expect(out.errors).toEqual([
    'Showing the 2 most recently updated of 57 open pull requests for acct.',
    "Couldn't load merged pull requests for acct.",
  ])
})

test('fetchPrs: a PR in both searches appears once, as open', async () => {
  const dup = clone(closedSearch) as any
  dup.data.search.nodes.push(clone(nodes[0]))
  const $ = signedIn(e => (isClosedSearch(e.argv) ? ok(JSON.stringify(dup)) : ok(JSON.stringify(search))))
  const out = await fetchPrs($, ['acct'], NOW)
  expect(out.prs.filter(p => p.key === 'acme-co/widgets#101').map(p => p.state)).toEqual(['open'])
})

test('fetchPrs: an account that cannot sign in runs no closed search', async () => {
  let closed = 0
  const $ = host(e => {
    if (isClosedSearch(e.argv)) closed++
    return { exitCode: 1, stdout: '', stderr: '' }
  })
  const out = await fetchPrs($, ['acct'], NOW)
  expect(closed).toBe(0)
  expect(out.errors).toEqual(["Couldn't sign in to GitHub as acct. Run gh auth login."])
})

test('fetchPrs: a later search page failing is a load error', async () => {
  const $ = signedIn(e =>
    e.argv.some(a => a.startsWith('after=')) ? { exitCode: 1, stdout: '', stderr: 'HTTP 502' } : ok(page(1, true, 4)),
  )
  const out = await fetchPrs($, ['acct'])
  expect(out.prs).toEqual([])
  expect(out.errors).toEqual(["Couldn't load pull requests for acct."])
})

test('fetchPrs: the same PR from two accounts appears once', async () => {
  const $ = host(e => {
    if (e.argv[1] === 'auth') return ok(`tok-${e.argv[4]}`)
    if (e.argv[2] === 'user') return ok((e.env?.GH_TOKEN ?? '').replace('tok-', ''))
    return ok(JSON.stringify(search))
  })
  const out = await fetchPrs($, ['a', 'b'])
  expect(out.errors).toEqual([])
  expect(out.prs.length).toBe(2)
})

test('fetchPrs: a failed query names the account and no secret', async () => {
  const $ = host(e => {
    if (e.argv[1] === 'auth') return ok('tok-secret-123')
    if (e.argv[2] === 'user') return ok('acct')
    return { exitCode: 1, stdout: '', stderr: 'boom tok-secret-123' }
  })
  const out = await fetchPrs($, ['acct'])
  expect(out.prs).toEqual([])
  expect(out.errors).toEqual(["Couldn't load pull requests for acct."])
})

test('fetchPrs: gh missing is one clear message', async () => {
  const $: GhHost = {
    process: {
      run: async () => {
        throw new Error('spawn gh ENOENT')
      },
    },
  }
  const out = await fetchPrs($, ['a', 'b'])
  expect(out.prs).toEqual([])
  expect(out.errors).toEqual(["GitHub CLI (gh) isn't installed."])
})

test('parsePr: counts come from the rollup totals past 100 checks', () => {
  const node = clone(nodes[0]) as any
  const ctx = node.rollup.nodes[0].commit.statusCheckRollup.contexts
  for (let i = 0; i < 120; i++) {
    ctx.nodes.push({ __typename: 'StatusContext', context: `s${i}`, state: 'SUCCESS', targetUrl: null })
  }
  ctx.totalCount = 160
  ctx.checkRunCountsByState = [
    { state: 'SUCCESS', count: 100 },
    { state: 'FAILURE', count: 2 },
    { state: 'TIMED_OUT', count: 1 },
    { state: 'IN_PROGRESS', count: 1 },
    { state: 'QUEUED', count: 2 },
    { state: 'SKIPPED', count: 3 },
  ]
  ctx.statusContextCountsByState = [
    { state: 'SUCCESS', count: 50 },
    { state: 'PENDING', count: 1 },
  ]
  const pr = parsePr(node)
  expect(pr.checkCounts).toEqual({ passing: 150, failing: 3, running: 4, skipped: 3 })
  expect(pr.checks.length).toBe(20)
})

test('fetchPrs: review threads past one page are all counted', async () => {
  const thread = (i: number, resolved: boolean, author = 'octo-reviewer') => ({
    isResolved: resolved,
    comments: {
      nodes: [{ author: { login: author }, body: `t${i}`, path: 'a.ts', line: i, url: `u${i}` }],
    },
  })
  const first = clone(nodes[0]) as any
  first.id = 'PR_1'
  first.reviewThreads = {
    totalCount: 130,
    pageInfo: { hasNextPage: true, endCursor: 'c1' },
    nodes: Array.from({ length: 50 }, (_, i) => thread(i, i % 2 === 0)),
  }
  const pages = [
    { hasNextPage: true, endCursor: 'c2', n: 50 },
    { hasNextPage: false, endCursor: null, n: 30 },
  ]
  const seen: string[] = []
  const $ = host(e => {
    const argv = e.argv
    if (argv[1] === 'auth') return ok('tok')
    if (argv[2] === 'user') return ok('acct')
    const q = argv.find(a => a.startsWith('query=')) ?? ''
    if (q.includes('node(id')) {
      const after = argv.find(a => a.startsWith('after=')) ?? ''
      seen.push(after)
      const p = pages[seen.length - 1]!
      return ok(JSON.stringify({
        data: { node: { reviewThreads: {
          pageInfo: { hasNextPage: p.hasNextPage, endCursor: p.endCursor },
          nodes: Array.from({ length: p.n }, (_, i) => thread(100 + i, false, seen.length === 2 ? 'greptile-apps' : 'octo-reviewer')),
        } } },
      }))
    }
    return ok(JSON.stringify({ data: { search: { nodes: [first] } } }))
  })
  const out = await fetchPrs($, ['acct'])
  expect(out.errors).toEqual([])
  expect(seen).toEqual(['after=c1', 'after=c2'])
  // 25 unresolved on page 1, 50 + 30 on later pages
  expect(out.prs[0]?.unresolvedCount).toBe(105)
  expect(out.prs[0]?.greptile?.openComments.length).toBe(30)
})

test('fetchPrs: a spawn error other than ENOENT is a sign-in problem', async () => {
  const $: GhHost = {
    process: { run: async () => { throw new Error('spawn gh EACCES') } },
  }
  const out = await fetchPrs($, ['acct'])
  expect(out.errors).toEqual(["Couldn't sign in to GitHub as acct. Run gh auth login."])
})

test('fetchPrs: gh auth token exiting non-zero is a sign-in problem', async () => {
  const $ = host(() => ({ exitCode: 1, stdout: '', stderr: 'no oauth token' }))
  const out = await fetchPrs($, ['acct'])
  expect(out.errors).toEqual(["Couldn't sign in to GitHub as acct. Run gh auth login."])
})

test('fetchPrs: a GraphQL answer with errors and no data is a load error', async () => {
  const $ = host(e => {
    if (e.argv[1] === 'auth') return ok('tok')
    if (e.argv[2] === 'user') return ok('acct')
    return ok(JSON.stringify({ data: null, errors: [{ message: 'nope' }] }))
  })
  const out = await fetchPrs($, ['acct'])
  expect(out.errors).toEqual(["Couldn't load pull requests for acct."])
})

test('tokenFor: the verified token, or null', async () => {
  const good = host(e =>
    e.argv[1] === 'auth' ? ok('tok-1\n') : e.env?.GH_TOKEN === 'tok-1' ? ok('acct') : ok('other'),
  )
  expect(await tokenFor(good.process, 'acct')).toBe('tok-1')
  expect(await tokenFor(good.process, 'someone')).toBe(null)
})

test('fetchBlacksmith: finds jobs by runner name or label, with duration and queue', async () => {
  const calls: Call[] = []
  const $ = host(e => {
    calls.push(e)
    return ok(JSON.stringify(jobs))
  })
  const pr = parsePr(clone(nodes[0]))
  const runs = await fetchBlacksmith($.process, 'tok-1', pr)
  expect(runs).toEqual([
    {
      name: 'build (blacksmith-4vcpu)',
      url: 'https://github.com/acme-co/widgets/actions/runs/1/job/13',
      durationSec: 180,
      queueSec: 15,
    },
    {
      name: 'e2e',
      url: 'https://github.com/acme-co/widgets/actions/runs/1/job/14',
      durationSec: null,
      queueSec: 130,
    },
  ])
  // every check shares run 1: one call, token only in env
  expect(calls.length).toBe(1)
  expect(calls[0]?.argv.join(' ')).toContain('repos/acme-co/widgets/actions/runs/1/jobs')
  expect(calls[0]?.argv.join(' ')).not.toContain('tok-1')
  expect(calls[0]?.env).toEqual({ GH_TOKEN: 'tok-1' })
})

test('fetchBlacksmith: a run that fails to load is skipped', async () => {
  const $ = host(() => ({ exitCode: 1, stdout: '', stderr: 'x' }))
  const pr = parsePr(clone(nodes[0]))
  expect(await fetchBlacksmith($.process, 't', pr)).toEqual([])
})
