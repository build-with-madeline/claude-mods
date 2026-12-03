import { expect, test } from 'claude-code/testing'

import { search } from './fixtures/search.js'
import { byEnded, endedLabel, needsAttention, needsYou } from './format.js'
import { parsePr } from './github.js'
import type { Pr } from '../types/index.js'

const base = (): Pr => {
  const pr = parsePr(JSON.parse(JSON.stringify((search.data.search.nodes as unknown[])[1])))
  return {
    ...pr,
    reviewers: [{ login: 'dev-two', state: 'approved', submittedAt: null }],
    unresolvedCount: 0,
    lastCommitAt: '2026-01-05T10:00:00Z',
    comments: [{ author: 'dev-two', createdAt: '2026-01-05T09:00:00Z', text: 'old' }],
  }
}

test('needsAttention: no dot when nothing is waiting', () => {
  expect(needsAttention(base())).toBe(false)
})

test('needsAttention: a human asked for changes', () => {
  const pr = base()
  pr.reviewers = [{ login: 'dev-two', state: 'changes_requested', submittedAt: null }]
  expect(needsAttention(pr)).toBe(true)
})

test('needsAttention: an unresolved review thread, Greptile included', () => {
  const pr = base()
  pr.unresolvedCount = 1
  expect(needsAttention(pr)).toBe(true)
})

test('needsAttention: a comment newer than the latest commit', () => {
  const pr = base()
  pr.comments = [{ author: 'dev-two', createdAt: '2026-01-05T11:00:00Z', text: 'new' }, ...pr.comments]
  expect(needsAttention(pr)).toBe(true)
})

test('needsAttention: a comment on a PR with no commit time counts as new', () => {
  const pr = base()
  pr.lastCommitAt = null
  expect(needsAttention(pr)).toBe(true)
})

const NOW = Date.parse('2026-01-06T10:00:00Z')

const done = (state: 'merged' | 'closed', at: string): Pr => ({
  ...base(),
  state,
  ...(state === 'merged' ? { mergedAt: at, closedAt: at } : { closedAt: at }),
})

test('endedLabel: merged and closed with their age', () => {
  expect(endedLabel(done('merged', '2026-01-06T07:00:00Z'), NOW)).toBe('merged 3h ago')
  expect(endedLabel(done('closed', '2026-01-04T10:00:00Z'), NOW)).toBe('closed 2d ago')
})

test('endedLabel: no time known is the word alone', () => {
  const pr = done('closed', '2026-01-04T10:00:00Z')
  delete pr.closedAt
  expect(endedLabel(pr, NOW)).toBe('closed')
})

test('byEnded: newest merge or close first', () => {
  const a = done('closed', '2026-01-04T10:00:00Z')
  const b = done('merged', '2026-01-06T07:00:00Z')
  const c = done('merged', '2026-01-05T07:00:00Z')
  expect(byEnded([a, b, c])).toEqual([b, c, a])
})

test('needsYou: false when CI is fine and nothing is waiting', () => {
  expect(needsYou(base())).toBe(false)
})

test('needsYou: true when CI is failing', () => {
  const pr = base()
  pr.checkCounts = { ...pr.checkCounts, failing: 1 }
  expect(needsYou(pr)).toBe(true)
})

test('needsYou: true when changes are requested even with CI passing', () => {
  const pr = base()
  pr.checkCounts = { passing: 1, failing: 0, running: 0, skipped: 0 }
  pr.reviewers = [{ login: 'dev-two', state: 'changes_requested', submittedAt: null }]
  expect(needsYou(pr)).toBe(true)
})

test('needsYou: true when a review thread is unresolved', () => {
  const pr = base()
  pr.unresolvedCount = 1
  expect(needsYou(pr)).toBe(true)
})

test('needsYou: false for a comment newer than the last commit, though needsAttention is true', () => {
  const pr = base()
  pr.checkCounts = { passing: 1, failing: 0, running: 0, skipped: 0 }
  pr.comments = [{ author: 'dev-two', createdAt: '2026-01-05T11:00:00Z', text: 'new' }, ...pr.comments]
  expect(needsAttention(pr)).toBe(true)
  expect(needsYou(pr)).toBe(false)
})
