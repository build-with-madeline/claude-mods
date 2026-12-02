import { expect, test } from 'claude-code/testing'

import { readSwitches, setSwitch } from './app.js'
import type { AppHost } from './app.js'
import type { Switches } from '../types/index.js'

type Call = { server: string; tool: string; args: Record<string, unknown> | undefined }

const text = (v: unknown, isError = false) => ({
  content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v) }],
  isError,
})

const status = (n: number, monitor: Record<string, boolean>, extra: object = {}) => ({
  bound: true,
  pr: { number: n, url: `https://github.com/acme/widgets/pull/${n}`, repo: 'acme/widgets', state: 'open' },
  monitor,
  ...extra,
})

const host = (handler: (server: string, tool: string, args?: Record<string, unknown>) => unknown) => {
  const calls: Call[] = []
  const $: AppHost = {
    mcp: {
      call: async (server, tool, args) => {
        calls.push({ server, tool, args })
        return handler(server, tool, args) as ReturnType<AppHost['mcp']['call']> extends Promise<infer R> ? R : never
      },
    },
  }
  return { $, calls }
}

const sessions = [
  { sessionId: 's1', title: 'Fix export', prNumber: 11, prState: 'OPEN', isArchived: false, live: true, state: 'idle' },
  { sessionId: 's2', title: 'Old', prNumber: 12, prState: 'MERGED', isArchived: false, live: false, state: 'idle' },
  { sessionId: 's3', title: 'Gone', prNumber: 13, prState: 'OPEN', isArchived: true, live: false, state: 'idle' },
  { sessionId: 's4', title: 'No PR', isArchived: false, live: true, state: 'idle' },
]

const happy = (server: string, tool: string, args?: Record<string, unknown>) => {
  if (tool === 'list_sessions') return text(sessions)
  if (tool === 'get_status' && args?.session_id === 'self')
    return text(status(9, { auto_fix: true, address_comments: true, auto_merge: false, auto_archive_on_close: true }, { auto_merge_unavailable: 'Not enabled on repo' }))
  if (tool === 'get_status' && args?.session_id === 's1')
    return text(status(11, { auto_fix: false, auto_merge: true, auto_archive_on_close: false }, { policy: { auto_fix: 'locked' } }))
  return text({ bound: false }, false)
}

test('readSwitches maps open sessions to PR urls and marks self', async () => {
  const { $, calls } = host(happy)
  const map = await readSwitches($)
  expect([...map.keys()].sort()).toEqual([
    'https://github.com/acme/widgets/pull/11',
    'https://github.com/acme/widgets/pull/9',
  ])
  const self = map.get('https://github.com/acme/widgets/pull/9')!
  expect(self).toEqual({
    sessionId: 'self', sessionTitle: '', isSelf: true,
    autoFix: true, autoMerge: false, autoArchive: true,
    autoMergeUnavailable: 'Not enabled on repo', isPolicyLocked: false,
  })
  const other = map.get('https://github.com/acme/widgets/pull/11')!
  expect(other.isSelf).toBe(false)
  expect(other.sessionId).toBe('s1')
  expect(other.sessionTitle).toBe('Fix export')
  expect(other.autoMerge).toBe(true)
  expect(other.isPolicyLocked).toBe(true)
  // closed, archived and PR-less sessions are never queried
  expect(calls.filter(c => c.tool === 'get_status').map(c => c.args?.session_id).sort()).toEqual(['s1', 'self'])
})

test('readSwitches caps at 20 sessions', async () => {
  const many = Array.from({ length: 30 }, (_, i) => ({
    sessionId: `x${i}`, title: 't', prNumber: 100 + i, prState: 'OPEN', isArchived: false, live: true, state: 'idle',
  }))
  const { $, calls } = host((s, tool, args) => {
    if (tool === 'list_sessions') return text(many)
    if (args?.session_id === 'self') return text({ bound: false })
    return text(status(Number(String(args?.session_id).slice(1)) + 100, {}))
  })
  const map = await readSwitches($)
  expect(map.size).toBe(20)
  expect(calls.filter(c => c.tool === 'get_status').length).toBeLessThanOrEqual(21)
})

test('readSwitches returns an empty map when the server is unavailable', async () => {
  const { $ } = host(() => { throw new Error('no such server') })
  expect((await readSwitches($)).size).toBe(0)
})

test('readSwitches returns an empty map when calls return isError', async () => {
  const { $ } = host(() => text('boom', true))
  expect((await readSwitches($)).size).toBe(0)
})

const sw = (over: Partial<Switches> = {}): Switches => ({
  sessionId: 'self', sessionTitle: '', isSelf: true,
  autoFix: false, autoMerge: false, autoArchive: false, isPolicyLocked: false, ...over,
})
const url = 'https://github.com/acme/widgets/pull/9'

test('setSwitch self autoFix sends auto_fix and address_comments with url', async () => {
  const { $, calls } = host(() => text({ ok: true }))
  const r = await setSwitch($, url, sw(), 'autoFix', true)
  expect(r.ok).toBe(true)
  expect(calls).toEqual([
    { server: 'ccd_pr', tool: 'set_monitor', args: { auto_fix: true, address_comments: true, url } },
  ])
})

test('setSwitch self autoArchive sets auto_archive_on_close', async () => {
  const { $, calls } = host(() => text({ ok: true }))
  await setSwitch($, url, sw(), 'autoArchive', false)
  expect(calls[0]?.args).toEqual({ auto_archive_on_close: false })
})

test('setSwitch self autoMerge uses set_auto_merge', async () => {
  const { $, calls } = host(() => text({ ok: true }))
  await setSwitch($, url, sw(), 'autoMerge', true)
  expect(calls).toEqual([{ server: 'ccd_pr', tool: 'set_auto_merge', args: { enabled: true, url } }])
})

test('setSwitch reports a failed call', async () => {
  const { $ } = host(() => text('denied', true))
  const r = await setSwitch($, url, sw(), 'autoMerge', true)
  expect(r.ok).toBe(false)
  expect(r.text).toContain('denied')
})

test('setSwitch other session sends a one-line message', async () => {
  const { $, calls } = host(() => text('delivered'))
  const r = await setSwitch($, url, sw({ isSelf: false, sessionId: 's1', sessionTitle: 'Fix export' }), 'autoFix', true)
  expect(calls).toEqual([
    { server: 'ccd_session_mgmt', tool: 'send_message', args: { session_id: 's1', message: `Please turn Auto-fix on for ${url}.` } },
  ])
  expect(r.ok).toBe(true)
  expect(r.text).toContain('Fix export')
})

test('setSwitch other session names each switch and state', async () => {
  const { $, calls } = host(() => text('delivered'))
  const o = sw({ isSelf: false, sessionId: 's1' })
  await setSwitch($, url, o, 'autoMerge', false)
  await setSwitch($, url, o, 'autoArchive', true)
  expect(calls.map(c => c.args?.message)).toEqual([
    `Please turn Merge when ready off for ${url}.`,
    `Please turn Archive this session when the PR merges on for ${url}.`,
  ])
})

test('setSwitch makes no call when policy locks the switch', async () => {
  const { $, calls } = host(() => text({}))
  const locked = sw({ isPolicyLocked: true })
  for (const name of ['autoFix', 'autoArchive'] as const) {
    expect(await setSwitch($, url, locked, name, true)).toEqual({ ok: false, text: 'Your organization manages this switch.' })
  }
  expect(calls.length).toBe(0)
})
