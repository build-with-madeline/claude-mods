// Synthetic output shaped like `gh api repos/{owner}/{repo}/actions/runs/{id}/jobs`. All names are made up.
export const jobs = {
  total_count: 3,
  jobs: [
    {
      id: 13,
      name: 'build (blacksmith-4vcpu)',
      html_url: 'https://github.com/acme-co/widgets/actions/runs/1/job/13',
      created_at: '2026-01-05T10:00:50Z',
      started_at: '2026-01-05T10:01:05Z',
      completed_at: '2026-01-05T10:04:05Z',
      runner_name: 'blacksmith-4vcpu-ubuntu-2404-abc',
      labels: ['blacksmith-4vcpu-ubuntu-2404'],
    },
    {
      id: 11,
      name: 'lint',
      html_url: 'https://github.com/acme-co/widgets/actions/runs/1/job/11',
      created_at: '2026-01-05T10:00:50Z',
      started_at: '2026-01-05T10:01:00Z',
      completed_at: '2026-01-05T10:02:10Z',
      runner_name: 'GitHub Actions 7',
      labels: ['ubuntu-latest'],
    },
    {
      id: 14,
      name: 'e2e',
      html_url: 'https://github.com/acme-co/widgets/actions/runs/1/job/14',
      created_at: '2026-01-05T10:00:50Z',
      started_at: '2026-01-05T10:03:00Z',
      completed_at: null,
      runner_name: null,
      labels: ['Blacksmith-8vCPU-Ubuntu-2404'],
    },
  ],
}
