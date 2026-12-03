import { expect, mock, test } from 'claude-code/testing'

import { closedSearch } from './fixtures/closed.js'
import { search } from './fixtures/search.js'
import { parsePr } from './github.js'
import { jobs } from './fixtures/jobs.js'

const OPTS = { options: { accounts: 'acct', refreshSeconds: 120 } } as const
const NOW = Date.parse('2026-01-06T10:00:00Z')
const SURFACES = ['terminal', 'desktop'] as const

const PANE = {
  plugin: 'pr-tracker',
  component: 'Pane',
  requestId: 'prs',
  props: {
    title: 'Pull requests',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 80 },
    view: {},
  },
} as const

const STRIP = {
  plugin: 'pr-tracker',
  component: 'BesidePrompt',
  props: { maxColumns: 40, floatRows: 0, floatColumns: 80, isWorking: false, view: {} },
} as const

const run = (stdout: string, exitCode = 0) => ({
  value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
})
const mcpText = (v: unknown) => ({ value: { content: [{ type: 'text', text: JSON.stringify(v) }], isError: false } })

const EMPTY_SEARCH = { data: { search: { issueCount: 0, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } }

type World = {
  graphql?: () => ReturnType<typeof run>
  /** Answers the closed-PR search; empty by default. */
  closed?: () => ReturnType<typeof run>
  /** Answers `get_status` for self; null means no session tools. */
  selfStatus?: unknown
  noApp?: boolean
  asks?: string[]
  answer?: string
  /** Leave `$.clock` to the test's own `mock.clock`. */
  ownClock?: boolean
  /** The store every session on the machine shares; a fresh one per world by default. */
  store?: Map<string, unknown>
  /** Make these engine calls reject. */
  fail?: { clock?: boolean; store?: boolean }
}

/** Stands in for the engine: gh, the app's tools, the pane and the clock. */
const world = (on: any, w: World = {}) => {
  const calls = { jobs: 0, graphql: 0, closed: 0, mcp: [] as { tool: string; args: any }[], breakMcp: false, toasts: [] as string[], asks: [] as string[] }
  on('process.run', (_: unknown, e: { argv: readonly string[] }) => {
    const a = e.argv
    if (a[1] === 'auth') return run('tok-acct\n')
    if (a[2] === 'user') return run('acct\n')
    if (a[2] === 'graphql' && a.some(x => x.startsWith('q=is:pr is:closed'))) {
      calls.closed++
      return w.closed ? w.closed() : run(JSON.stringify(EMPTY_SEARCH))
    }
    if (a[2] === 'graphql') {
      calls.graphql++
      return w.graphql ? w.graphql() : run(JSON.stringify(search))
    }
    if (String(a[2]).includes('/jobs')) {
      calls.jobs++
      return run(JSON.stringify(jobs))
    }
    return run('', 1)
  })
  on('mcp.call', (_: unknown, e: { tool: string; args: any }) => {
    calls.mcp.push({ tool: e.tool, args: e.args })
    if (calls.breakMcp) throw new Error('mcp refused')
    if (w.noApp) return { value: { content: [{ type: 'text', text: 'no such server' }], isError: true } }
    if (e.tool === 'get_status' && e.args?.session_id === 'self') {
      return mcpText(
        w.selfStatus ?? {
          bound: true,
          pr: { number: 101, url: 'https://github.com/acme-co/widgets/pull/101' },
          monitor: { auto_fix: true, auto_merge: false, auto_archive_on_close: false },
        },
      )
    }
    if (e.tool === 'list_sessions') return mcpText([])
    return mcpText({ ok: true })
  })
  // `$.ui.ask` is the AskUserQuestion tool; this hook plays the person.
  on('tool.call', (_: unknown, e: any) => {
    if (e.tool !== 'AskUserQuestion') return { result: {} }
    const q = e.questions[0].question
    calls.asks.push(q)
    return { result: { questions: e.questions, answers: { [q]: w.answer ?? 'No' } } }
  })
  on('ui.toast', (_: unknown, e: { text: string }) => {
    calls.toasts.push(e.text)
    return { value: undefined }
  })
  const store = w.store ?? new Map<string, unknown>()
  on('store.get', (_: unknown, e: { key: string }) => {
    if (w.fail?.store) throw new Error('store refused')
    return { value: store.get(e.key) }
  })
  on('store.set', (_: unknown, e: { key: string; value: unknown }) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'prs' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  if (!w.ownClock) {
    on('clock.now', () => {
      if (w.fail?.clock) throw new Error('$.clock.now refused')
      return { value: NOW }
    })
    // Hold the refresh timer: no period ever ends during a test.
    on('clock.every', () => new Promise(() => {}))
  }
  return calls
}

const rowsOf = async (ui: any) =>
  ((await ui.findAll({ type: 'Button' })) as { key?: string }[]).filter(b => String(b.key).startsWith('row-'))

const start = async ($: any) => {
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The first refresh runs on its own; reading the pane waits for it to land.
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await rowsOf(ui)
  await ui.unmount()
}

test('list: a row per PR with CI word and age', OPTS, async ($, on) => {
  world(on)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const rows = await rowsOf(ui)
    expect(rows.length).toBe(2)
    expect((await ui.find({ type: 'Text', text: /widgets#101 Add widget export/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /failing/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /open \d+[dhm]/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Auto-fix/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Updated/ }))).toBeDefined()
    // #101 is failing with changes requested; #7 has nothing waiting.
    expect((await ui.find({ type: 'Text', text: 'Needs you' }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: 'Everything else' }))).toBeDefined()
    await ui.unmount()
  }
})

test('list: no open pull requests', OPTS, async ($, on) => {
  world(on, { graphql: () => run(JSON.stringify({ data: { search: { nodes: [] } } })) })
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /No open pull requests/ }))).toBeDefined()
    await ui.unmount()
  }
})

test('list: no accounts set asks for settings and fetches nothing', { options: { accounts: '' } }, async ($, on) => {
  const calls = world(on)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /\/config/ }))).toBeDefined()
    expect(await ui.find({ type: 'Button' })).toBeUndefined()
    await ui.unmount()
  }
  expect(calls.graphql).toBe(0)
})

test('list: an account error shows beside the other account\'s PRs', { options: { accounts: 'acct, other' } }, async ($, on) => {
  world(on)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Couldn't sign in to GitHub as other/ }))).toBeDefined()
    expect((await rowsOf(ui)).length).toBe(2)
    expect(JSON.stringify(await ui.drawn())).not.toContain('tok-')
    await ui.unmount()
  }
})

const HEADINGS = ['Time', 'Checks', 'Greptile', 'Blacksmith', 'Reviewers', 'Commits', 'Comments', 'Switches']

test('deep view: every section, then back to the list', OPTS, async ($, on) => {
  world(on)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'row-acme-co-widgets-101' })
    for (const h of HEADINGS) {
      expect((await ui.find({ type: 'Text', text: h }))?.text).toBe(h)
    }
    expect((await ui.find({ type: 'Text', text: /Add widget export/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /feat\/widget-export/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /1 failing/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /src\/export.ts:42/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /build \(blacksmith-4vcpu\)/ }))).toBeDefined()
    expect((await ui.find({ type: 'Link', text: /Open on GitHub/ }))).toBeDefined()
    expect((await ui.find({ type: 'Link', text: 'log' }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Waiting on review since \d+[dhm]/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Session: this session/ }))).toBeDefined()
    await ui.press({ key: 'back' })
    expect((await rowsOf(ui)).length).toBe(2)
    await ui.unmount()
  }
})

test('deep view: Blacksmith loads once per PR per refresh', OPTS, async ($, on) => {
  const calls = world(on)
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'row-acme-co-widgets-101' })
  await ui.press({ key: 'back' })
  await ui.press({ key: 'row-acme-co-widgets-101' })
  expect(calls.jobs).toBe(1)
  await ui.press({ key: 'refresh' })
  expect(calls.graphql).toBe(2)
  expect(calls.jobs).toBe(2)
  await ui.unmount()
})

test('switches: hidden when the app has no session tools', OPTS, async ($, on) => {
  world(on, { noApp: true })
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'row-acme-co-widgets-101' })
    expect(await ui.find({ type: 'Text', text: 'Switches' })).toBeUndefined()
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test('switches: "No session" for a PR no session works', OPTS, async ($, on) => {
  world(on)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'row-acme-co-api-7' })
    expect((await ui.find({ type: 'Text', text: 'Switches' }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /No session/ }))).toBeDefined()
    expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('sw-'))).toEqual([])
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test('switches: a toggle asks first and changes nothing on No', OPTS, async ($, on) => {
  const calls = world(on, { answer: 'No' })
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'row-acme-co-widgets-101' })
  await ui.press({ key: 'sw-autoFix-acme-co-widgets-101' })
  expect(calls.asks).toEqual(['Turn Auto-fix off for acme-co/widgets#101?'])
  expect(calls.mcp.some(c => c.tool === 'set_monitor' || c.tool === 'set_auto_merge')).toBe(false)
  expect(calls.toasts).toEqual([])
  await ui.unmount()
})

test('switches: a toggle on Yes calls the app and toasts the result', OPTS, async ($, on) => {
  const calls = world(on, { answer: 'Yes' })
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'row-acme-co-widgets-101' })
  await ui.press({ key: 'sw-autoMerge-acme-co-widgets-101' })
  expect(calls.asks).toEqual(['Turn Merge when ready on for acme-co/widgets#101?'])
  const set = calls.mcp.filter(c => c.tool === 'set_auto_merge')
  expect(set.length).toBe(1)
  expect(set[0]?.args).toEqual({ enabled: true, url: 'https://github.com/acme-co/widgets/pull/101' })
  expect(calls.toasts).toEqual(['Merge when ready is on.'])
  await ui.unmount()
})

test('strip: one cell per PR on desktop; a click opens that PR', OPTS, async ($, on) => {
  world(on)
  await start($)
  const ui = await $.ui.mount({ ...STRIP, surface: 'desktop' })
  const cells = await ui.findAll({ type: 'Text', in: 'strip' } as any)
  expect(cells.map(c => c.text)).toEqual(['✗101•', '○7'])
  await ui.pointer({ type: 'down', x: 0, y: 0, button: 'left' })
  await ui.unmount()
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await pane.find({ type: 'Text', text: 'Greptile' }))).toBeDefined()
  await pane.unmount()
})

test('strip: nothing when there are no PRs', OPTS, async ($, on) => {
  world(on, { graphql: () => run(JSON.stringify({ data: { search: { nodes: [] } } })) })
  await start($)
  const ui = await $.ui.mount({ ...STRIP, surface: 'desktop' })
  expect(await ui.find({ type: 'Client' } as any)).toBeUndefined()
  expect(await ui.keepsBeneath()).toBe(true)
  await ui.unmount()
})

test('deep view: the session line shows without app tools', OPTS, async ($, on) => {
  world(on, { noApp: true })
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'row-acme-co-widgets-101' })
    expect((await ui.find({ type: 'Text', text: 'No session' }))?.text).toBe('No session')
    expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('sw-'))).toEqual([])
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test('refresh: the timer fetches again after refreshSeconds and the list follows', OPTS, async ($, on) => {
  const one = JSON.parse(JSON.stringify(search))
  one.data.search.nodes = one.data.search.nodes.slice(1)
  let n = 0
  const calls = world(on, {
    ownClock: true,
    graphql: () => run(JSON.stringify(++n === 1 ? search : one)),
  })
  const clock = mock.clock(on, { now: NOW })
  await start($)
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await rowsOf(ui)).length).toBe(2)
  expect(calls.graphql).toBe(1)

  await clock.advance(119_000)
  expect(calls.graphql).toBe(1)
  await clock.advance(2_000)
  expect(calls.graphql).toBe(2)
  expect((await rowsOf(ui)).length).toBe(1)
  expect((await ui.find({ type: 'Text', text: /api#7/ }))).toBeDefined()
  await ui.unmount()
})

// A session on the same machine, sharing the store: the first test fetches, the second finds it fresh.
const SHARED = new Map<string, unknown>()

test('shared cache: the first session fetches and writes the store', OPTS, async ($, on) => {
  const calls = world(on, { store: SHARED })
  await start($)
  expect(calls.graphql).toBe(1)
  expect(SHARED.has('cache')).toBe(true)
})

test('shared cache: a second session inside refreshSeconds makes no gh calls', OPTS, async ($, on) => {
  const calls = world(on, { store: SHARED })
  await start($)
  expect(calls.graphql).toBe(0)
  expect(calls.mcp.some(c => c.tool === 'get_status')).toBe(true)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await rowsOf(ui)).length).toBe(2)
  await ui.press({ key: 'refresh' })
  expect(calls.graphql).toBe(1)
  await ui.unmount()
})

test('shared cache: an entry older than refreshSeconds is not reused', OPTS, async ($, on) => {
  const old = { ...(SHARED.get('cache') as object), at: NOW - 121_000 }
  const calls = world(on, { store: new Map([['cache', old]]) })
  await start($)
  expect(calls.graphql).toBe(1)
})

test('shared cache: an entry for other accounts is not reused', OPTS, async ($, on) => {
  const other = { ...(SHARED.get('cache') as object), accountsKey: 'someone-else' }
  const calls = world(on, { store: new Map([['cache', other]]) })
  await start($)
  expect(calls.graphql).toBe(1)
})

test('/prs refresh forces a fetch even when the cache is fresh', OPTS, async ($, on) => {
  const calls = world(on, { store: SHARED })
  await start($)
  expect(calls.graphql).toBe(0)
  const out = (await $.command.run({ command: 'prs', args: 'refresh' } as never)) as { text?: string }
  expect(calls.graphql).toBe(1)
  expect(out.text).toBe('Pull requests refreshed.')
})

test('/prs refresh with no accounts tells the person to set them', { options: { accounts: '' } }, async ($, on) => {
  world(on)
  await start($)
  const out = (await $.command.run({ command: 'prs', args: 'refresh' } as never)) as { text?: string }
  expect(out.text).toContain('/config')
  expect(out.text).not.toContain('refreshed')
})

test('a refused engine call during refresh does not leave a rejection', OPTS, async ($, on) => {
  world(on, { fail: { clock: true, store: true } })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const out = (await $.command.run({ command: 'prs', args: 'refresh' } as never)) as { text?: string }
  expect(out.text).toBeDefined()
})

test('a failing toggle tail shows no rejection', OPTS, async ($, on) => {
  const calls = world(on, { answer: 'Yes' })
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'row-acme-co-widgets-101' })
  calls.breakMcp = true
  await ui.press({ key: 'sw-autoFix-acme-co-widgets-101' })
  expect(calls.asks.length).toBe(1)
  await ui.unmount()
})

test('deep view: merge when ready shows the reason and no toggle when unavailable', OPTS, async ($, on) => {
  world(on, {
    selfStatus: {
      bound: true,
      pr: { number: 101, url: 'https://github.com/acme-co/widgets/pull/101' },
      monitor: { auto_fix: true, auto_merge: false, auto_archive_on_close: false },
      auto_merge_unavailable: 'Not enabled on this repo',
    },
  })
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'row-acme-co-widgets-101' })
  expect((await ui.find({ type: 'Text', text: /Not enabled on this repo/ }))).toBeDefined()
  const keys = (await ui.findAll({ type: 'Button' })).map(b => String(b.key))
  expect(keys).not.toContain('sw-autoMerge-acme-co-widgets-101')
  expect(keys).toContain('sw-autoFix-acme-co-widgets-101')
  await ui.unmount()
})

const withClosed = { closed: () => run(JSON.stringify(closedSearch)) }

test('list: merged and closed PRs get a second section with badges and ages', OPTS, async ($, on) => {
  world(on, withClosed)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: 'Merged and closed · last 7 days' }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: 'Needs you' }))?.text).toBe('Needs you')
    expect((await ui.find({ type: 'Text', text: /widgets#99 Fix widget cache/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /api#5 Try a new parser/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /^Merged$/ }))?.text).toBe('Merged')
    expect((await ui.find({ type: 'Text', text: /^Closed$/ }))?.text).toBe('Closed')
    expect((await ui.find({ type: 'Text', text: /merged 3h ago/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /closed 2d ago/ }))).toBeDefined()
    // Open rows first, then the newest merge or close first.
    const keys = (await rowsOf(ui)).map(b => b.key)
    expect(keys).toEqual(['row-acme-co-widgets-101', 'row-acme-co-api-7', 'row-acme-co-widgets-99', 'row-acme-co-api-5'])
    await ui.unmount()
  }
})

test('list: the merged and closed section is hidden when there are none', OPTS, async ($, on) => {
  world(on)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await rowsOf(ui)).length).toBe(2)
    expect(await ui.find({ type: 'Text', text: /Merged and closed/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^Merged$/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('list: only merged PRs and no open ones still says no open pull requests', OPTS, async ($, on) => {
  world(on, { graphql: () => run(JSON.stringify(EMPTY_SEARCH)), ...withClosed })
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /No open pull requests/ }))).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /Merged and closed/ }))).toBeDefined()
  await ui.unmount()
})

test('list: a merged-load error shows at the top and the open rows stay', OPTS, async ($, on) => {
  world(on, { closed: () => run('', 1) })
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Couldn't load merged pull requests for acct/ }))).toBeDefined()
  expect((await rowsOf(ui)).length).toBe(2)
  await ui.unmount()
})

test('deep view: a merged PR shows when it merged, no switches, no Blacksmith call', OPTS, async ($, on) => {
  const calls = world(on, withClosed)
  await start($)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'row-acme-co-widgets-99' })
    expect((await ui.find({ type: 'Text', text: /Merged 3h ago/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Fix widget cache/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Session:|No session/ }))).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Switches' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: 'Blacksmith' })).toBeUndefined()
    expect((await ui.findAll({ type: 'Button' })).filter(b => String(b.key).startsWith('sw-'))).toEqual([])
    expect((await ui.find({ type: 'Link', text: /Open on GitHub/ }))).toBeDefined()
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
  expect(calls.jobs).toBe(0)
})

test('deep view: a closed PR says it closed without merging', OPTS, async ($, on) => {
  const calls = world(on, withClosed)
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'row-acme-co-api-5' })
  expect((await ui.find({ type: 'Text', text: /Closed without merging 2d ago/ }))).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Switches' })).toBeUndefined()
  expect(calls.jobs).toBe(0)
  await ui.unmount()
})

test('deep view: a refresh with a merged PR open looks up no Blacksmith', OPTS, async ($, on) => {
  const calls = world(on, withClosed)
  await start($)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'row-acme-co-widgets-99' })
  await ui.press({ key: 'refresh' })
  expect(calls.jobs).toBe(0)
  expect((await ui.find({ type: 'Text', text: /Merged 3h ago/ }))).toBeDefined()
  await ui.unmount()
})

test('strip: merged and closed PRs get no cell', OPTS, async ($, on) => {
  world(on, withClosed)
  await start($)
  const ui = await $.ui.mount({ ...STRIP, surface: 'desktop' })
  const cells = await ui.findAll({ type: 'Text', in: 'strip' } as any)
  expect(cells.map(c => c.text)).toEqual(['✗101•', '○7'])
  await ui.unmount()
})

test('strip: nothing when only merged PRs exist', OPTS, async ($, on) => {
  world(on, { graphql: () => run(JSON.stringify(EMPTY_SEARCH)), ...withClosed })
  await start($)
  const ui = await $.ui.mount({ ...STRIP, surface: 'desktop' })
  expect(await ui.find({ type: 'Client' } as any)).toBeUndefined()
  await ui.unmount()
})

test('shared cache: an entry from before merged tracking is ignored', OPTS, async ($, on) => {
  const old = {
    accountsKey: 'acct',
    at: NOW - 1_000,
    prs: (search.data.search.nodes as any[]).map(n => ({ key: `${n.repository.nameWithOwner}#${n.number}`, number: n.number })),
    errors: [],
  }
  const calls = world(on, { store: new Map<string, unknown>([['cache', old]]) })
  await start($)
  expect(calls.graphql).toBe(1)
  expect(calls.closed).toBe(1)
})

test('shared cache: a current entry is reused with its merged PRs', OPTS, async ($, on) => {
  const current = {
    version: 2,
    accountsKey: 'acct',
    at: NOW - 1_000,
    prs: [...(search.data.search.nodes as unknown[]), ...closedSearch.data.search.nodes].map(parsePr),
    errors: [],
  }
  const calls = world(on, { store: new Map<string, unknown>([['cache', current]]) })
  await start($)
  expect(calls.graphql).toBe(0)
  expect(calls.closed).toBe(0)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await rowsOf(ui)).length).toBe(4)
  await ui.unmount()
})
