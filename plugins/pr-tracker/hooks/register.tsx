import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { BlacksmithCache, BlacksmithEntry, Pr, StripCell, SwitchName, Switches } from '../types/index.js'
import { readSwitches, setSwitch } from './app.js'
import type { AppHost } from './app.js'
import { CI_COLOR, byActivity, cellText, ciOf } from './format.js'
import { fetchBlacksmith, fetchPrs, tokenFor } from './github.js'
import type { GhHost } from './github.js'
import { NO_ACCOUNTS, paneView } from './ui.js'
import type { Handlers, UI } from './ui.js'

const PANE = 'prs'
const TITLE = 'Pull requests'
const CACHE_KEY = 'cache'

// Change a tag when that value's fields change: it declines what an earlier version stored.
const prsAtom = atom({ plugin: 'pr-tracker', key: 'prs' } as const, [], { shape: 'prs-2' })
const errorsAtom = atom({ plugin: 'pr-tracker', key: 'errors' } as const, [], { shape: 'errors-1' })
const selectedAtom = atom({ plugin: 'pr-tracker', key: 'selected' } as const, null, { shape: 'selected-1' })
const switchesAtom = atom({ plugin: 'pr-tracker', key: 'switches' } as const, {}, { shape: 'switches-1' })
const EMPTY_CACHE: BlacksmithCache = { at: 0, byPr: {} }
const blacksmithAtom = atom({ plugin: 'pr-tracker', key: 'blacksmith' } as const, EMPTY_CACHE, {
  shape: 'blacksmith-1',
})
const updatedAtom = atom({ plugin: 'pr-tracker', key: 'updatedAt' } as const, null, { shape: 'updatedAt-1' })

const SWITCH_LABEL: Record<SwitchName, string> = {
  autoFix: 'Auto-fix',
  autoMerge: 'Merge when ready',
  autoArchive: 'Archive session when merged',
}

const parseAccounts = (v: unknown): string[] =>
  typeof v === 'string'
    ? v
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
    : []

type Engine = EngineInterface

// The engine's nouns the data layers use, handed on without `$` itself.
function gh($: Engine): GhHost {
  return { process: { run: (argv, init) => $.process.run(argv, init) } }
}
function app($: Engine): AppHost {
  return { mcp: { call: (server, tool, args) => $.mcp.call(server, tool, args) } }
}

type Ctx = { accounts: string[]; refreshMs: number; inFlight: Promise<void> | null }

// A PR's Blacksmith runs, fetched once per refresh, when its deep view opens.
async function loadBlacksmith($: Engine, ctx: Ctx, key: string): Promise<void> {
  const pr = (await read($, prsAtom)).find(p => p.key === key)
  if (!pr || pr.state !== 'open') return
  let at = 0
  let isNew = false
  await update($, blacksmithAtom, cache => {
    at = cache.at
    isNew = !cache.byPr[key]
    return isNew ? { at, byPr: { ...cache.byPr, [key]: { state: 'loading' as const, runs: [] } } } : cache
  })
  if (!isNew) return

  const proc = gh($).process
  const own = ctx.accounts.find(a => a.toLowerCase() === pr.author.toLowerCase())
  let entry: BlacksmithEntry = { state: 'failed', runs: [] }
  for (const acct of own ? [own] : ctx.accounts) {
    const token = await tokenFor(proc, acct)
    if (!token) continue
    entry = { state: 'done', runs: await fetchBlacksmith(proc, token, pr) }
    break
  }
  // A refresh since this started cleared the cache; its own load wins.
  await update($, blacksmithAtom, cache => (cache.at === at ? { at, byPr: { ...cache.byPr, [key]: entry } } : cache))
}

// Change the version when Pr's fields change: an entry from an earlier one is ignored.
const CACHE_VERSION = 2

type Cache = { version: number; accountsKey: string; at: number; prs: Pr[]; errors: string[] }

const isCache = (v: unknown): v is Cache => {
  const c = v as Partial<Cache> | null
  return !!c && c.version === CACHE_VERSION && typeof c.accountsKey === 'string' && typeof c.at === 'number' && Array.isArray(c.prs) && Array.isArray(c.errors)
}

// One GitHub fetch is shared by every session on this machine through the store.
async function fetchShared($: Engine, ctx: Ctx, force: boolean, maxAgeMs: number, now: number) {
  const accountsKey = ctx.accounts.map(a => a.toLowerCase()).sort().join(',')
  if (!force) {
    const cached = await $.store.get(CACHE_KEY)
    if (isCache(cached) && cached.accountsKey === accountsKey && now - cached.at >= 0 && now - cached.at < maxAgeMs) {
      return cached
    }
  }
  const res = await fetchPrs(gh($), ctx.accounts, now)
  const fresh: Cache = { version: CACHE_VERSION, accountsKey, at: now, prs: res.prs, errors: res.errors }
  await $.store.set(CACHE_KEY, fresh)
  return fresh
}

// fetchPrs and readSwitches together; one refresh at a time. A timer tick reuses a
// fetch younger than refreshSeconds; the Refresh button and `/prs refresh` force one.
function refresh($: Engine, ctx: Ctx, force = false): Promise<void> {
  if (ctx.accounts.length === 0) return Promise.resolve()
  if (ctx.inFlight) return ctx.inFlight
  ctx.inFlight = (async () => {
    try {
      const now = await $.clock.now()
      const [res, sw] = await Promise.all([fetchShared($, ctx, force, ctx.refreshMs, now), readSwitches(app($))])
      await update($, prsAtom, () => res.prs)
      await update($, errorsAtom, () => res.errors)
      await update($, switchesAtom, () => Object.fromEntries(sw))
      await update($, blacksmithAtom, () => ({ at: now, byPr: {} }))
      await update($, updatedAtom, () => res.at)
      const sel = await read($, selectedAtom)
      if (sel && res.prs.some(p => p.key === sel)) await loadBlacksmith($, ctx, sel)
    } catch {
      // The engine can refuse a call while unloading; show a line, never reject.
      try {
        await update($, errorsAtom, () => ['Could not refresh pull requests.'])
      } catch {}
    } finally {
      ctx.inFlight = null
    }
  })()
  return ctx.inFlight
}

async function openPr($: Engine, ctx: Ctx, key: string): Promise<void> {
  await update($, selectedAtom, () => key)
  await loadBlacksmith($, ctx, key)
}

// Asks the person first; the app's tools raise no prompt of their own.
async function toggle($: Engine, pr: Pr, sw: Switches, name: SwitchName, value: boolean): Promise<void> {
  let answer = 'No'
  try {
    answer = await $.ui.ask(`Turn ${SWITCH_LABEL[name]} ${value ? 'on' : 'off'} for ${pr.repo}#${pr.number}?`, [
      'Yes',
      'No',
    ])
  } catch {
    return
  }
  if (answer !== 'Yes') return
  try {
    const res = await setSwitch(app($), pr.url, sw, name, value)
    $.ui.toast(res.text)
    const fresh = await readSwitches(app($))
    await update($, switchesAtom, () => Object.fromEntries(fresh))
  } catch {
    try {
      $.ui.toast('Could not change the switch.')
    } catch {}
  }
}

export const register: Register = (on, options) => {
  const refreshMs = Math.max(30, Number(options.refreshSeconds) || 120) * 1000
  const ctx: Ctx = { accounts: parseAccounts(options.accounts), refreshMs, inFlight: null }
  const accounts = ctx.accounts
  let timerStarted = false

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'prs',
      description: 'Show your open pull requests in a pane',
      argumentHint: '[refresh]',
    })
    void $.ui.open({ id: PANE, title: TITLE })
    if (!timerStarted && accounts.length > 0) {
      timerStarted = true
      void refresh($, ctx)
      $.clock.every(refreshMs, () => void refresh($, ctx))
    }
    return next(e)
  })

  on('command.run', { command: 'prs' }, async ($, e) => {
    if (e.args.trim() === 'refresh') {
      if (accounts.length === 0) return { text: NO_ACCOUNTS }
      await refresh($, ctx, true)
      return { text: 'Pull requests refreshed.' }
    }
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Pull requests pane opened.' }
  })

  on('ui.message', async ($, e, next) => {
    const data = e.data as { open?: unknown } | null
    if (e.element === 'strip' && data && typeof data.open === 'string') {
      void $.ui.open({ id: PANE, title: TITLE })
      await openPr($, ctx, data.open)
      return {}
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e) as unknown as UI
    const handlers: Handlers = {
      open: key => void openPr($, ctx, key),
      back: () => void update($, selectedAtom, () => null),
      refresh: () => void refresh($, ctx, true),
      toggle: (pr, sw, name, value) => void toggle($, pr, sw, name, value),
    }
    const prs = await read($, prsAtom)
    const errors = await read($, errorsAtom)
    const selected = await read($, selectedAtom)
    const switches = await read($, switchesAtom)
    const cache = await read($, blacksmithAtom)
    const updatedAt = await read($, updatedAtom)
    const now = await $.clock.now()
    return paneView(
      ui,
      {
        hasAccounts: accounts.length > 0,
        prs,
        errors,
        selected,
        switches,
        blacksmith: selected ? cache.byPr[selected] : undefined,
        updatedAt,
        now,
      },
      handlers,
    )
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (accounts.length === 0 || (e.surface !== 'terminal' && e.surface !== 'desktop')) return next(e)
    const prs = byActivity((await read($, prsAtom)).filter(p => p.state === 'open'))
    const cells: StripCell[] = []
    let width = 0
    for (const pr of prs) {
      const text = cellText(pr)
      const w = width === 0 ? text.length : width + 1 + text.length
      if (w > e.props.maxColumns) break
      width = w
      cells.push({ key: pr.key, text, color: CI_COLOR[ciOf(pr)] })
    }
    if (cells.length === 0) return next(e)
    const { Client } = $.ui.resolve(e)
    return <Client key="strip" module="./strip.tsx" props={{ cells }} width={width} height={1} />
  })
}
