import { expect, test } from 'claude-code/testing'

import { lookFromColor } from './palette.js'
import { previewSvg } from './preview.js'

const PICKS = ['#c93a6b', '#a8232f', '#2c6ba6', '#fafafa', '#050505']
const SCENES = ['none', 'petals', 'lights', 'snow'] as const

test('the preview stays small, vector-only and still', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    for (const scene of SCENES) {
      const svg = previewSvg(hex, scene)

      expect(svg.startsWith('<svg')).toBe(true)
      expect(svg.length).toBeLessThan(40000)
      expect(svg).not.toMatch(/<image|href|<script|<text|&|@keyframes|animation|<animate/)
    }
  }
})

test('the preview draws the accent, the light page and the bubble colors', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    const look = lookFromColor(hex, 'none')
    const light = look.args.colors?.inputs.light ?? {}
    const dark = look.args.colors?.inputs.dark ?? {}
    const svg = previewSvg(hex, 'none')

    expect(svg).toContain(look.accent)
    expect(svg).toContain(light['gray-20'])
    expect(svg).toContain(light['bg-user-message'])
    expect(svg).toContain(light['text-user-message'])
    expect(svg).toContain(dark['bg-user-message'])
    expect(svg).toContain(light['role-accent-on'])
  }
})

test('each scene draws its own motif and none draws none', { timeoutMs: 30000 }, () => {
  const drawn = SCENES.map(scene => previewSvg('#c93a6b', scene))

  expect(new Set(drawn).size).toBe(SCENES.length)
  expect(drawn[0]).not.toContain('class="motif"')

  for (const svg of drawn.slice(1)) {
    expect(svg).toContain('class="motif"')
  }
})

test('the same pick draws the same preview', { timeoutMs: 30000 }, () => {
  expect(previewSvg('#2c6ba6', 'snow')).toBe(previewSvg('#2c6ba6', 'snow'))
})

test('the scene mark takes the picked color', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    const light = lookFromColor(hex, 'none').args.colors?.inputs.light ?? {}
    const mark = /<g class="motif">(.*?)<\/g>/.exec(previewSvg(hex, 'lava'))?.[1] ?? ''

    expect(mark).toContain(light['role-accent-300'] ?? lookFromColor(hex, 'none').accent)
  }
})
