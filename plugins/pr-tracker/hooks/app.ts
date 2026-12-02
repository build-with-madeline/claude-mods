import type { SwitchName, Switches } from '../types/index.js'

const MAX_SESSIONS = 20

/** The part of the engine's `$` that this file uses. */
export type AppHost = {
  mcp: {
    call: (
      server: string,
      tool: string,
      args?: Record<string, unknown>,
    ) => Promise<{ content: { type: string; text?: string }[]; isError: boolean }>
  }
}

type Result = Awaited<ReturnType<AppHost['mcp']['call']>>
type Json = Record<string, unknown>

const PR = 'ccd_pr'
const MGMT = 'ccd_session_mgmt'

const textOf = (r: Result): string =>
  r.content.map(b => (b.type === 'text' ? (b.text ?? '') : '')).join('')

/** The JSON payload of a result, or null on an error result or bad JSON. */
const payload = (r: Result): unknown => {
  if (r.isError) return null
  try {
    return JSON.parse(textOf(r))
  } catch {
    return null
  }
}

const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)

const parseStatus = (
  v: unknown,
  sessionId: string,
  sessionTitle: string,
  isSelf: boolean,
): { url: string; sw: Switches } | null => {
  const s = obj(v)
  if (!s || s.bound === false) return null
  const url = obj(s.pr)?.url
  if (typeof url !== 'string' || !url) return null
  const m = obj(s.monitor) ?? {}
  const unavailable = typeof s.auto_merge_unavailable === 'string' ? s.auto_merge_unavailable : undefined
  const sw: Switches = {
    sessionId,
    sessionTitle,
    isSelf,
    autoFix: m.auto_fix === true,
    autoMerge: m.auto_merge === true,
    autoArchive: m.auto_archive_on_close === true,
    isPolicyLocked: s.policy != null,
  }
  if (unavailable) sw.autoMergeUnavailable = unavailable
  return { url, sw }
}

/**
 * Switch state for this session's PR and each other open session's PR, keyed
 * by PR url. Never throws; an unavailable server gives an empty map.
 */
export const readSwitches = async ($: AppHost): Promise<Map<string, Switches>> => {
  const out = new Map<string, Switches>()
  try {
    const self = parseStatus(
      payload(await $.mcp.call(PR, 'get_status', { session_id: 'self' })),
      'self',
      '',
      true,
    )
    if (self) out.set(self.url, self.sw)

    const list = payload(await $.mcp.call(MGMT, 'list_sessions', { limit: 100 }))
    const open = (Array.isArray(list) ? list : [])
      .map(obj)
      .filter(
        (s): s is Json =>
          !!s &&
          typeof s.sessionId === 'string' &&
          s.prNumber != null &&
          s.prState === 'OPEN' &&
          s.isArchived !== true,
      )
      .slice(0, MAX_SESSIONS)

    const found = await Promise.all(
      open.map(async s => {
        try {
          const id = s.sessionId as string
          const title = typeof s.title === 'string' ? s.title : ''
          return parseStatus(payload(await $.mcp.call(PR, 'get_status', { session_id: id })), id, title, false)
        } catch {
          return null
        }
      }),
    )
    for (const f of found) if (f && !out.has(f.url)) out.set(f.url, f.sw)
    return out
  } catch {
    return new Map()
  }
}

const LABEL: Record<SwitchName, string> = {
  autoFix: 'Auto-fix',
  autoMerge: 'Merge when ready',
  autoArchive: 'Archive this session when the PR merges',
}

/**
 * Turns a switch on or off. This session's switches are set directly (the app
 * asks the person to approve); another session is asked by message.
 */
export const setSwitch = async (
  $: AppHost,
  prUrl: string,
  sw: Switches,
  name: SwitchName,
  value: boolean,
): Promise<{ ok: boolean; text: string }> => {
  if (sw.isPolicyLocked && name !== 'autoMerge') {
    return { ok: false, text: 'Your organization manages this switch.' }
  }
  if (name === 'autoMerge' && sw.autoMergeUnavailable) {
    return { ok: false, text: sw.autoMergeUnavailable }
  }
  try {
    if (!sw.isSelf) {
      const message = `Please turn ${LABEL[name]} ${value ? 'on' : 'off'} for ${prUrl}.`
      const r = await $.mcp.call(MGMT, 'send_message', { session_id: sw.sessionId, message })
      if (r.isError) return { ok: false, text: textOf(r) || 'Could not send the request.' }
      return { ok: true, text: `Asked ${sw.sessionTitle || 'that session'} to turn ${LABEL[name]} ${value ? 'on' : 'off'}.` }
    }
    const r =
      name === 'autoFix'
        ? await $.mcp.call(PR, 'set_monitor', { auto_fix: value, address_comments: value, url: prUrl })
        : name === 'autoArchive'
          ? await $.mcp.call(PR, 'set_monitor', { auto_archive_on_close: value })
          : await $.mcp.call(PR, 'set_auto_merge', { enabled: value, url: prUrl })
    if (r.isError) return { ok: false, text: textOf(r) || 'The change was not applied.' }
    return { ok: true, text: `${LABEL[name]} is ${value ? 'on' : 'off'}.` }
  } catch (err) {
    return { ok: false, text: err instanceof Error ? err.message : 'The change was not applied.' }
  }
}
