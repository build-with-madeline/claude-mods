import { expect, test } from 'claude-code/testing'

import { contrast, lookFromColor, normalizeHex } from './palette.js'

const BUILT_IN_HEXES = ['#c93a6b', '#a8232f', '#2c6ba6']
const EXTREMES = ['#fafafa', '#050505']
const BRIGHT = ['#ffff00', '#ff8800', '#00ff00']
const PICKS = [...BUILT_IN_HEXES, ...EXTREMES, ...BRIGHT, '#888888', '#ffffff', '#000000']

const KEPT_APP_COLORS = /^role-(danger|success|warning|pro|tooltip)-|-git-/

const inputsOf = (hex: string) => {
  const inputs = lookFromColor(hex, 'none').args.colors?.inputs

  return { light: inputs?.light ?? {}, dark: inputs?.dark ?? {} }
}

test('normalizeHex accepts six and three digit hex, with or without #, any case', () => {
  expect(normalizeHex('c93a6b')).toBe('#c93a6b')
  expect(normalizeHex('#C93A6B')).toBe('#c93a6b')
  expect(normalizeHex('#c3a')).toBe('#cc33aa')
  expect(normalizeHex('  #2c6ba6 ')).toBe('#2c6ba6')
})

test('normalizeHex rejects names, wrong lengths and empty input', () => {
  expect(normalizeHex('pink')).toBeNull()
  expect(normalizeHex('#12345')).toBeNull()
  expect(normalizeHex('')).toBeNull()
  expect(normalizeHex('#')).toBeNull()
  expect(normalizeHex('#gggggg')).toBeNull()
})

test('contrast matches WCAG', () => {
  expect(Math.abs(contrast('#ffffff', '#000000') - 21)).toBeLessThan(1e-9)
  expect(contrast('#000000', '#ffffff')).toBe(contrast('#ffffff', '#000000'))
  expect(Math.abs(contrast('#777777', '#777777') - 1)).toBeLessThan(1e-9)
  expect(contrast('#767676', '#ffffff')).toBeGreaterThanOrEqual(4.5)
})

test('dark mode keeps the app surfaces and text: no gray keys', () => {
  for (const hex of PICKS) {
    const { dark } = inputsOf(hex)

    expect(Object.keys(dark).filter(key => key.startsWith('gray-'))).toEqual([])
  }
})

test('danger, success, warning, pro, tooltip and git colors stay the app own in both modes', () => {
  for (const hex of PICKS) {
    const { light, dark } = inputsOf(hex)

    expect(Object.keys(light).filter(key => KEPT_APP_COLORS.test(key))).toEqual([])
    expect(Object.keys(dark).filter(key => KEPT_APP_COLORS.test(key))).toEqual([])
  }
})

test('light mode has tinted surfaces and the accent covers both modes', () => {
  const { light, dark } = inputsOf('#c93a6b')

  expect(light['gray-20']).toBeDefined()
  expect(light['role-accent-fill']).toBe('#c93a6b')
  expect(dark['role-accent-fill']).toBe('#c93a6b')
})

test('the accent fill is the same shade in light and dark', () => {
  for (const hex of PICKS) {
    const look = lookFromColor(hex, 'none')
    const { light, dark } = inputsOf(hex)

    expect(light['role-accent-fill']).toBe(dark['role-accent-fill'])
    expect(light['role-accent-fill']).toBe(look.accent)
  }
})

test('user bubble text is white or near black and reads at 4.5:1 in both modes', () => {
  for (const hex of PICKS) {
    for (const half of Object.values(inputsOf(hex))) {
      const bubble = half['bg-user-message']
      const text = half['text-user-message']

      expect(bubble).toMatch(/^#[0-9a-f]{6}$/)
      expect(['#ffffff', '#1a1a1a']).toContain(text)
      expect(contrast(text!, bubble!)).toBeGreaterThanOrEqual(4.5)

      const other = text === '#ffffff' ? '#1a1a1a' : '#ffffff'

      expect(contrast(text!, bubble!)).toBeGreaterThanOrEqual(contrast(other, bubble!))
    }
  }
})

test('text on accent buttons reads at 4.5:1 on the fill', () => {
  for (const hex of PICKS) {
    for (const half of Object.values(inputsOf(hex))) {
      expect(contrast(half['role-accent-on']!, half['role-accent-fill']!)).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('button text is light or dark, whichever reads better, on the fill and the hover fill', () => {
  for (const hex of PICKS) {
    for (const half of Object.values(inputsOf(hex))) {
      const fill = half['role-accent-fill']!
      const hover = half['role-accent-fill-hover']!
      const on = half['role-accent-on']!

      expect(['#ffffff', '#1a1a1a']).toContain(on)

      const other = on === '#ffffff' ? '#1a1a1a' : '#ffffff'

      expect(contrast(on, fill)).toBeGreaterThanOrEqual(contrast(other, fill))
      expect(contrast(on, hover)).toBeGreaterThanOrEqual(4.5)
      expect(hover).not.toBe(fill)
    }
  }
})

test('bright yellow, orange and green get dark button text', () => {
  for (const hex of BRIGHT) {
    for (const half of Object.values(inputsOf(hex))) {
      expect(half['role-accent-on']).toBe('#1a1a1a')
    }
  }
})

test('orange already reads, so it is used as picked', () => {
  const look = lookFromColor('#ff8800', 'none')

  expect(look.nudged).toBe(false)
  expect(look.accent).toBe('#ff8800')
})

// Yellow and green are lighter than the pale light page allows (a button needs
// 2:1 on its page), so they move only until that passes: about 24 and 15 points
// of OKLCH lightness. Button text alone never forces a move for these.
test('bright picks move only as far as the 2:1 page rule forces', () => {
  for (const hex of ['#ffff00', '#00ff00']) {
    const look = lookFromColor(hex, 'none')
    const { light } = inputsOf(hex)
    const onPage = contrast(look.accent, light['gray-20']!)

    expect(look.nudged).toBe(true)
    expect(onPage).toBeGreaterThanOrEqual(2)
    expect(onPage).toBeLessThan(2.2)
  }
})

test('near white and near black picks are nudged and still paint', () => {
  for (const hex of EXTREMES) {
    const look = lookFromColor(hex, 'none')

    expect(look.nudged).toBe(true)
    expect(look.accent).not.toBe(hex)
    expect(look.problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  }
})

test('built-in preset colors are used as picked', () => {
  for (const hex of BUILT_IN_HEXES) {
    const look = lookFromColor(hex, 'petals')

    expect(look.nudged).toBe(false)
    expect(look.accent).toBe(hex)
    expect(look.problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  }
})

test('no pick leaves a line that stops Desktop painting', () => {
  for (const hex of PICKS) {
    const look = lookFromColor(hex, 'none')

    expect(look.problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  }
})

test('a scene names the backdrop in the picked color, none leaves it out', () => {
  expect(lookFromColor('#c93a6b', 'petals').args.backdrop).toEqual({ scene: 'petals_c93a6b' })
  expect(lookFromColor('#C3A', 'snow').args.backdrop).toEqual({ scene: 'snow_cc33aa' })
  // The scene keeps the pick, not the nudged accent.
  expect(lookFromColor('#fafafa', 'aurora').args.backdrop).toEqual({ scene: 'aurora_fafafa' })
  expect('backdrop' in lookFromColor('#c93a6b', 'none').args).toBe(false)
})

test('the same pick gives the same look', () => {
  expect(lookFromColor('#2c6ba6', 'snow')).toEqual(lookFromColor('#2c6ba6', 'snow'))
})
