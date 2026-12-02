// Synthetic output shaped like `gh api graphql` for the closed-PR search. All names are made up.
import { search } from './search.js'

const base = (search.data.search.nodes as unknown[])[1]
const node = (over: Record<string, unknown>) => ({ ...JSON.parse(JSON.stringify(base)), ...over })

export const mergedNode = node({
  id: 'PR_merged',
  number: 99,
  title: 'Fix widget cache',
  url: 'https://github.com/acme-co/widgets/pull/99',
  repository: { nameWithOwner: 'acme-co/widgets' },
  isDraft: false,
  mergeable: 'UNKNOWN',
  mergeStateStatus: 'UNKNOWN',
  state: 'MERGED',
  merged: true,
  mergedAt: '2026-01-06T07:00:00Z',
  closedAt: '2026-01-06T07:00:00Z',
})

export const closedNode = node({
  id: 'PR_closed',
  number: 5,
  title: 'Try a new parser',
  url: 'https://github.com/acme-co/api/pull/5',
  repository: { nameWithOwner: 'acme-co/api' },
  isDraft: false,
  mergeable: 'UNKNOWN',
  mergeStateStatus: 'UNKNOWN',
  state: 'CLOSED',
  merged: false,
  mergedAt: null,
  closedAt: '2026-01-04T10:00:00Z',
})

/** The closed search: one merged PR (3h before the tests' clock) and one closed (2d before). */
export const closedSearch = {
  data: {
    search: {
      issueCount: 2,
      pageInfo: { hasNextPage: false, endCursor: null },
      nodes: [closedNode, mergedNode],
    },
  },
}
