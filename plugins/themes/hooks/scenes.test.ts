import { expect, test } from 'claude-code/testing'

import {
  SCENE_ALT,
  SCENE_DEFAULT_HEX,
  SCENE_LABELS,
  SCENE_NAMES,
  SCENES,
  decodeScene,
  encodeScene,
  sceneSvg,
} from './scenes.js'
import { previewSvg } from './preview.js'

const HEXES = ['#c93a6b', '#ffff00', '#202020']

const colorsIn = (svg: string): string[] => [...new Set(svg.match(/#[0-9a-f]{6}\b/g) ?? [])].sort()

// Seconds of every animation and SMIL duration in the scene.
function durations(svg: string): number[] {
  const found: number[] = []

  for (const match of svg.matchAll(/animation(?:-duration)?:([^;}]*)/g)) {
    if (match[1]?.trim() === 'none') {
      continue
    }

    const time = /(\d+(?:\.\d+)?)(m?s)\b/.exec(match[1] ?? '')
    expect(time).not.toBeNull()
    found.push(time?.[2] === 'ms' ? Number(time[1]) / 1000 : Number(time?.[1]))
  }

  for (const match of svg.matchAll(/\bdur="([^"]*)"/g)) {
    const time = /^(\d+(?:\.\d+)?)(m?s)$/.exec(match[1] ?? '')
    expect(time).not.toBeNull()
    found.push(time?.[2] === 'ms' ? Number(time[1]) / 1000 : Number(time?.[1]))
  }

  return found
}

test('the library lists every scene once, with a label and a description', () => {
  expect(SCENE_NAMES.length).toBe(18)
  expect(new Set(SCENE_NAMES).size).toBe(18)
  expect(SCENE_NAMES.slice(0, 3)).toEqual(['petals', 'snow', 'lights'])

  for (const name of SCENE_NAMES) {
    expect(SCENE_LABELS[name].length).toBeGreaterThan(2)
    expect(SCENE_ALT[name].length).toBeGreaterThan(8)
  }
})

test('every scene is small, vector-only, fills its box and moves slowly', () => {
  for (const name of SCENE_NAMES) {
    for (const hex of HEXES) {
      const svg = sceneSvg(name, hex)

      expect(svg.startsWith('<svg')).toBe(true)
      expect(svg.length).toBeLessThan(40000)
      expect(svg).toContain('viewBox="0 0 1000 1000"')
      expect(svg).toContain('preserveAspectRatio="xMidYMid slice"')
      expect(svg).toContain('@media (prefers-color-scheme: dark)')
      expect(svg).toContain('@media (prefers-reduced-motion: reduce)')
      expect(svg).not.toMatch(/<image|href|<script|<!\[CDATA|<foreignObject|&/i)
      expect(svg).not.toMatch(/\son[a-z]+\s*=/i)
      // A comment holds plain words only.
      for (const comment of svg.match(/<!--[\s\S]*?-->/g) ?? []) {
        expect(comment.slice(4, -3)).not.toMatch(/<|--|href/)
      }

      const times = durations(svg)
      expect(times.length).toBeGreaterThan(0)

      for (const seconds of times) {
        expect(seconds).toBeGreaterThanOrEqual(6)
      }
    }
  }
})

test('every scene is drawn in colors taken from the pick', () => {
  for (const name of SCENE_NAMES) {
    const sets = HEXES.map(hex => colorsIn(sceneSvg(name, hex)).join(' '))

    expect(new Set(sets).size).toBe(HEXES.length)
  }

  // A gray pick draws a gray scene.
  for (const name of SCENE_NAMES) {
    for (const color of colorsIn(sceneSvg(name, '#202020'))) {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) as [number, number, number]
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(4)
    }
  }
})

test('every moving part has a resting look', () => {
  for (const name of SCENE_NAMES) {
    const svg = sceneSvg(name, '#c93a6b')

    // Motion only ever comes from a class that reduced motion turns off.
    expect(svg).not.toMatch(/<animate|style="/)

    for (const match of svg.matchAll(/class="([^"]*)"/g)) {
      const classes = (match[1] ?? '').split(' ')
      const moves = classes.some(c => new RegExp(`\\.${c}\\{animation:`).test(svg))

      if (moves) {
        expect(classes).toContain('m')
      }
    }
  }
})

test('the same pick draws the same scene', () => {
  for (const name of SCENE_NAMES) {
    expect(sceneSvg(name, '#2C6BA6')).toBe(sceneSvg(name, '2c6ba6'))
  }
})

test('a scene and its color survive the round trip through backdrop.scene', () => {
  for (const name of SCENE_NAMES) {
    for (const hex of HEXES) {
      const encoded = encodeScene(name, hex)

      // The host takes 1 to 64 letters, digits, _ and - for backdrop.scene.
      expect(encoded).toMatch(/^[a-z-]+_[0-9a-f]{6}$/)
      expect(encoded).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
      expect(decodeScene(encoded)).toEqual({ name, hex })
    }
  }

  expect(encodeScene('petals', '#C93A6B')).toBe('petals_c93a6b')
})

test('the older bare names decode to their own colors', () => {
  expect(decodeScene('petals')).toEqual({ name: 'petals', hex: '#c93a6b' })
  expect(decodeScene('lights')).toEqual({ name: 'lights', hex: '#a8232f' })
  expect(decodeScene('snow')).toEqual({ name: 'snow', hex: '#2c6ba6' })
  expect(decodeScene('aurora')).toEqual({ name: 'aurora', hex: SCENE_DEFAULT_HEX.aurora })
})

test('anything else decodes to null', () => {
  for (const value of ['', 'none', 'none_c93a6b', 'volcano', 'petals_', 'petals_zzzzzz', 'petals_c93a6b_x', '_c93a6b', 'petals~c93a6b']) {
    expect(decodeScene(value)).toBeNull()
  }
})

test('SCENES keeps the older callers working', () => {
  expect(Object.keys(SCENES)).toEqual([...SCENE_NAMES])
  expect('snow' in SCENES).toBe(true)
  expect(SCENES.snow).toBe(sceneSvg('snow', '#2c6ba6'))
  expect(SCENES.petals).toBe(sceneSvg('petals', '#c93a6b'))
})

test('the still preview draws its own mark for every scene', () => {
  const drawn = SCENE_NAMES.map(name => previewSvg('#c93a6b', name))

  expect(new Set(drawn).size).toBe(SCENE_NAMES.length)

  for (const svg of drawn) {
    expect(svg).not.toMatch(/<image|href|<script|<text|&|@keyframes|animation|<animate/)
    expect(svg.length).toBeLessThan(40000)
  }
})
