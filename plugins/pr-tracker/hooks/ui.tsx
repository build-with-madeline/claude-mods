import type { Elements, RenderChildren } from 'claude-code'

import type { BlacksmithEntry, Pr, SwitchName, Switches } from '../types/index.js'
import {
  CI_COLOR,
  CI_ICON,
  CI_WORD,
  MERGE_WORD,
  REVIEW_WORD,
  age,
  byActivity,
  byEnded,
  ciOf,
  endedAt,
  endedLabel,
  needsYou,
  duration,
  reviewOf,
  updatedLabel,
} from './format.js'

/** The elements every surface that draws the pane carries. */
export type UI = Pick<Elements['terminal'], 'Box' | 'Text' | 'Button' | 'Link'>

export type Handlers = {
  open: (key: string) => void
  back: () => void
  refresh: () => void
  toggle: (pr: Pr, sw: Switches, name: SwitchName, value: boolean) => void
}

export type PaneData = {
  hasAccounts: boolean
  prs: Pr[]
  errors: string[]
  selected: string | null
  /** By PR url. */
  switches: Record<string, Switches>
  blacksmith: BlacksmithEntry | undefined
  updatedAt: number | null
  now: number
}

/** Button keys stay to letters, digits and dashes. */
export const keyOf = (prKey: string): string => prKey.replace(/[^A-Za-z0-9]+/g, '-')

export const NO_ACCOUNTS = "Set your GitHub accounts in this mod's settings (/config) to see your pull requests."

const Header = (ui: UI, d: PaneData, hs: Handlers) => (
  <ui.Box flexDirection="row" justifyContent="space-between">
    <ui.Text dimColor>{updatedLabel(d.updatedAt, d.now)}</ui.Text>
    <ui.Button key="refresh" label="Refresh" onPress={hs.refresh} />
  </ui.Box>
)

/** `number` label, repo name only; the owner joins it when PRs span owners. */
const repoLabel = (pr: Pr, multiOwner: boolean): string => {
  const slash = pr.repo.indexOf('/')
  const name = slash === -1 ? pr.repo : pr.repo.slice(slash + 1)
  return `${multiOwner ? pr.repo : name}#${pr.number}`
}

/** The dim line under a row: CI word, review state, unresolved count. */
const metaBits = (pr: Pr): string => {
  const bits = [CI_WORD[ciOf(pr)], reviewOf(pr)]
  if (pr.unresolvedCount > 0) bits.push(`${pr.unresolvedCount} unresolved`)
  return bits.join('  ·  ')
}

const Row = (ui: UI, d: PaneData, hs: Handlers, pr: Pr, multiOwner: boolean) => {
  const { Box, Text, Button } = ui
  const ci = ciOf(pr)
  const autoFix = d.switches[pr.url]?.autoFix === true
  return (
    <Box key={`r-${keyOf(pr.key)}`} flexDirection="column" marginTop={1}>
      <Button key={`row-${keyOf(pr.key)}`} plain onPress={() => hs.open(pr.key)}>
        <Text wrap="truncate-end">
          <Text color={CI_COLOR[ci]}>{CI_ICON[ci]} </Text>
          <Text bold>
            {repoLabel(pr, multiOwner)} {pr.title}
          </Text>
        </Text>
      </Button>
      <Text dimColor>
        {'    '}
        {metaBits(pr)}
        {'  ·  '}open {age(pr.createdAt, d.now)}
        {autoFix && <Text color="suggestion">{'  ·  '}Auto-fix</Text>}
      </Text>
    </Box>
  )
}

const endedRow = (ui: UI, d: PaneData, hs: Handlers, pr: Pr, multiOwner: boolean) => {
  const { Box, Text, Button } = ui
  const merged = pr.state === 'merged'
  return (
    <Box key={`e-${keyOf(pr.key)}`} flexDirection="column" marginTop={1}>
      <Button key={`row-${keyOf(pr.key)}`} plain onPress={() => hs.open(pr.key)}>
        <Text bold wrap="truncate-end">
          {repoLabel(pr, multiOwner)} {pr.title}
        </Text>
      </Button>
      <Text>
        <Text color={merged ? 'success' : 'inactive'}>{merged ? 'Merged' : 'Closed'}</Text>
        <Text dimColor>
          {'  '}
          {endedLabel(pr, d.now)}
        </Text>
      </Text>
    </Box>
  )
}

const Group = (
  ui: UI,
  d: PaneData,
  hs: Handlers,
  title: string,
  prs: Pr[],
  multiOwner: boolean,
  allClear?: string,
) => {
  const { Box, Text } = ui
  return (
    <Box key={`g-${title}`} flexDirection="column" marginTop={1}>
      <Text bold>{title}</Text>
      {prs.length === 0 && allClear !== undefined && <Text dimColor>{allClear}</Text>}
      {prs.map(pr => Row(ui, d, hs, pr, multiOwner))}
    </Box>
  )
}

export const listView = (ui: UI, d: PaneData, hs: Handlers) => {
  const { Box, Text } = ui
  if (!d.hasAccounts) return <Text>{NO_ACCOUNTS}</Text>
  const open = byActivity(d.prs.filter(pr => pr.state === 'open'))
  const ended = byEnded(d.prs.filter(pr => pr.state !== 'open'))
  const multiOwner = new Set(d.prs.map(p => p.repo.slice(0, Math.max(0, p.repo.indexOf('/'))))).size > 1
  const needs = open.filter(needsYou)
  const rest = open.filter(p => !needsYou(p))
  return (
    <Box flexDirection="column">
      {Header(ui, d, hs)}
      {d.errors.map(err => (
        <Text dimColor>{err}</Text>
      ))}
      {open.length === 0
        ? d.updatedAt !== null && <Text>No open pull requests</Text>
        : [
            Group(ui, d, hs, 'Needs you', needs, multiOwner, 'Nothing waiting on you'),
            rest.length > 0 && Group(ui, d, hs, 'Everything else', rest, multiOwner),
          ]}
      {ended.length > 0 && (
        <Box key="ended" flexDirection="column" marginTop={1}>
          <Text bold>Merged and closed · last 7 days</Text>
          {ended.map(pr => endedRow(ui, d, hs, pr, multiOwner))}
        </Box>
      )}
    </Box>
  )
}

const Section = (ui: UI, title: string, body: RenderChildren) => (
  <ui.Box flexDirection="column" marginTop={1}>
    <ui.Text bold>{title}</ui.Text>
    {body}
  </ui.Box>
)

const SWITCHES: { name: SwitchName; label: string }[] = [
  { name: 'autoFix', label: 'Auto-fix' },
  { name: 'autoMerge', label: 'Merge when ready' },
  { name: 'autoArchive', label: 'Archive session when merged' },
]

export const deepView = (ui: UI, d: PaneData, hs: Handlers, pr: Pr) => {
  const { Box, Text, Button, Link } = ui
  const ci = ciOf(pr)
  const c = pr.checkCounts
  const sw = d.switches[pr.url]
  const hasApp = Object.keys(d.switches).length > 0
  const bs = d.blacksmith
  const id = keyOf(pr.key)
  const isOpen = pr.state === 'open'

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" justifyContent="space-between">
        <Button key="back" label="Back" onPress={hs.back} />
        <Text dimColor>{updatedLabel(d.updatedAt, d.now)}</Text>
        <Button key="refresh" label="Refresh" onPress={hs.refresh} />
      </Box>
      <Box flexDirection="column" marginTop={1}>
        <Text bold>{pr.title}</Text>
        <Text dimColor>
          {pr.repo}#{pr.number}  {pr.branch}
        </Text>
        {isOpen ? (
          <Text>
            {pr.isDraft ? 'Draft' : 'Ready'}  {MERGE_WORD[pr.mergeState]}
          </Text>
        ) : (
          <Text color={pr.state === 'merged' ? 'success' : 'inactive'}>
            {pr.state === 'merged' ? 'Merged' : 'Closed without merging'}
            {' '}
            {age(endedAt(pr), d.now)} ago
          </Text>
        )}
      </Box>

      {Section(
        ui,
        'Time',
        <Box flexDirection="column">
          <Text>Open for {age(pr.createdAt, d.now)}</Text>
          <Text>Last commit {age(pr.lastCommitAt, d.now)}</Text>
          <Text>Waiting on review since {age(pr.reviewRequestedAt, d.now)}</Text>
        </Box>,
      )}

      {Section(
        ui,
        'Checks',
        <Box flexDirection="column">
          <Text color={CI_COLOR[ci]}>
            {c.passing} passing, {c.failing} failing, {c.running} running, {c.skipped} skipped
          </Text>
          {pr.checks.length === 0 && <Text dimColor>No checks</Text>}
          {pr.checks.map(ch => (
            <Box flexDirection="row" gap={1}>
              <Text color={ch.state === 'failing' ? 'error' : ch.state === 'running' ? 'warning' : ch.state === 'passing' ? 'success' : 'inactive'}>
                {ch.state}
              </Text>
              <Text wrap="truncate-end">{ch.name}</Text>
              {ch.state === 'failing' && ch.url && <Link href={ch.url}>log</Link>}
            </Box>
          ))}
          <Text dimColor>{pr.unresolvedCount} unresolved review comments</Text>
        </Box>,
      )}

      {Section(
        ui,
        'Greptile',
        pr.greptile ? (
          <Box flexDirection="column">
            <Text>{REVIEW_WORD[pr.greptile.state]}</Text>
            {pr.greptile.summary !== '' && <Text dimColor>{pr.greptile.summary}</Text>}
            <Text>{pr.greptile.openComments.length} open comments</Text>
            {pr.greptile.openComments.map(oc => (
              <Text wrap="truncate-end">
                {oc.path ?? '?'}:{oc.line ?? '-'} {oc.text}
              </Text>
            ))}
          </Box>
        ) : (
          <Text dimColor>No Greptile review</Text>
        ),
      )}

      {isOpen &&
        Section(
          ui,
          'Blacksmith',
          !bs || bs.state === 'loading' ? (
            <Text dimColor>Loading Blacksmith runs...</Text>
          ) : bs.state === 'failed' ? (
            <Text dimColor>Couldn't load Blacksmith runs</Text>
          ) : bs.runs.length === 0 ? (
            <Text dimColor>No Blacksmith runs</Text>
          ) : (
            <Box flexDirection="column">
              {bs.runs.map(r => (
                <Box flexDirection="row" gap={1}>
                  <Text wrap="truncate-end">{r.name}</Text>
                  <Text dimColor>
                    ran {duration(r.durationSec)}, queued {duration(r.queueSec)}
                  </Text>
                  {r.url && <Link href={r.url}>log</Link>}
                </Box>
              ))}
            </Box>
          ),
        )}

      {Section(
        ui,
        'Reviewers',
        pr.reviewers.length === 0 ? (
          <Text dimColor>No reviewers</Text>
        ) : (
          <Box flexDirection="column">
            {pr.reviewers.map(r => (
              <Text>
                {r.login} <Text dimColor>{REVIEW_WORD[r.state]}</Text>
              </Text>
            ))}
          </Box>
        ),
      )}

      {Section(
        ui,
        'Commits',
        pr.commits.length === 0 ? (
          <Text dimColor>No commits</Text>
        ) : (
          <Box flexDirection="column">
            {pr.commits.map(cm => (
              <Text wrap="truncate-end">
                <Text dimColor>{age(cm.committedAt, d.now)}</Text> {cm.message}
              </Text>
            ))}
          </Box>
        ),
      )}

      {Section(
        ui,
        'Comments',
        pr.comments.length === 0 ? (
          <Text dimColor>No comments</Text>
        ) : (
          <Box flexDirection="column">
            {pr.comments.map(cm => (
              <Text wrap="truncate-end">
                <Text dimColor>
                  {cm.author} {age(cm.createdAt, d.now)}
                </Text>{' '}
                {cm.text}
              </Text>
            ))}
          </Box>
        ),
      )}

      <Box marginTop={1}>
        <Text>{sw ? `Session: ${sw.isSelf ? 'this session' : sw.sessionTitle || sw.sessionId}` : 'No session'}</Text>
      </Box>

      {isOpen &&
        hasApp &&
        Section(
          ui,
          'Switches',
          !sw ? (
            <Text dimColor>Unavailable: no session works this PR</Text>
          ) : (
            <Box flexDirection="column">
              {SWITCHES.map(({ name, label }) => {
                const on = sw[name]
                const locked = sw.isPolicyLocked && name !== 'autoMerge'
                if (name === 'autoMerge' && sw.autoMergeUnavailable) {
                  return (
                    <Box flexDirection="row" gap={1}>
                      <Text>{label}: unavailable</Text>
                      <Text dimColor>{sw.autoMergeUnavailable}</Text>
                    </Box>
                  )
                }
                return (
                  <Box flexDirection="row" gap={1}>
                    <Text>
                      {label}: {on ? 'on' : 'off'}
                    </Text>
                    {locked ? (
                      <Text dimColor>managed by your organization</Text>
                    ) : (
                      <Button
                        key={`sw-${name}-${id}`}
                        label={on ? 'Turn off' : 'Turn on'}
                        onPress={() => hs.toggle(pr, sw, name, !on)}
                      />
                    )}
                  </Box>
                )
              })}
            </Box>
          ),
        )}

      <Box flexDirection="column" marginTop={1}>
        <Link href={pr.url}>Open on GitHub</Link>
        <Button key="back-end" label="Back" onPress={hs.back} />
      </Box>
    </Box>
  )
}

export const paneView = (ui: UI, d: PaneData, hs: Handlers) => {
  const pr = d.selected ? d.prs.find(p => p.key === d.selected) : undefined
  return pr ? deepView(ui, d, hs, pr) : listView(ui, d, hs)
}
