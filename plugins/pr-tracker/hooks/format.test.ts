import { expect, test } from 'claude-code/testing'

import { search } from './fixtures/search.js'
import { needsAttention, needsYou } from './format.js'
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
