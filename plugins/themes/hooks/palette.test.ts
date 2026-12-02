import { expect, test } from 'claude-code/testing'

import { SWATCH_GRID, contrast, lookFromColor, normalizeHex } from './palette.js'

const BUILT_IN_HEXES = ['#c93a6b', '#a8232f', '#2c6ba6']
const EXTREMES = ['#fafafa', '#050505']
const BRIGHT = ['#ffff00', '#ff8800', '#00ff00']
const PICKS = [...BUILT_IN_HEXES, ...EXTREMES, ...BRIGHT, '#888888', '#ffffff', '#000000']

const KEPT_APP_COLORS = /^role-(danger|success|warning|pro|tooltip)-|-git-/

const inputsOf = (hex: string) => {
  const inputs = lookFromColor(hex, 'none').args.colors?.inputs

  return { light: inputs?.light ?? {}, dark: inputs?.dark ?? {} }
}

test('normalizeHex accepts six and three digit hex, with or without #, any case', { timeoutMs: 30000 }, () => {
  expect(normalizeHex('c93a6b')).toBe('#c93a6b')
  expect(normalizeHex('#C93A6B')).toBe('#c93a6b')
  expect(normalizeHex('#c3a')).toBe('#cc33aa')
  expect(normalizeHex('  #2c6ba6 ')).toBe('#2c6ba6')
})

test('normalizeHex rejects names, wrong lengths and empty input', { timeoutMs: 30000 }, () => {
  expect(normalizeHex('pink')).toBeNull()
  expect(normalizeHex('#12345')).toBeNull()
  expect(normalizeHex('')).toBeNull()
  expect(normalizeHex('#')).toBeNull()
  expect(normalizeHex('#gggggg')).toBeNull()
})

test('contrast matches WCAG', { timeoutMs: 30000 }, () => {
  expect(Math.abs(contrast('#ffffff', '#000000') - 21)).toBeLessThan(1e-9)
  expect(contrast('#000000', '#ffffff')).toBe(contrast('#ffffff', '#000000'))
  expect(Math.abs(contrast('#777777', '#777777') - 1)).toBeLessThan(1e-9)
  expect(contrast('#767676', '#ffffff')).toBeGreaterThanOrEqual(4.5)
})

test('dark mode keeps the app surfaces and text: no gray keys', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    const { dark } = inputsOf(hex)

    expect(Object.keys(dark).filter(key => key.startsWith('gray-'))).toEqual([])
  }
})

test('danger, success, warning, pro, tooltip and git colors stay the app own in both modes', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    const { light, dark } = inputsOf(hex)

    expect(Object.keys(light).filter(key => KEPT_APP_COLORS.test(key))).toEqual([])
    expect(Object.keys(dark).filter(key => KEPT_APP_COLORS.test(key))).toEqual([])
  }
})

test('light mode has tinted surfaces and the accent covers both modes', { timeoutMs: 30000 }, () => {
  const { light, dark } = inputsOf('#c93a6b')

  expect(light['gray-20']).toBeDefined()
  expect(light['role-accent-fill']).toBe('#c93a6b')
  expect(dark['role-accent-fill']).toBe('#c93a6b')
})

test('the accent fill is the same shade in light and dark', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    const look = lookFromColor(hex, 'none')
    const { light, dark } = inputsOf(hex)

    expect(light['role-accent-fill']).toBe(dark['role-accent-fill'])
    expect(light['role-accent-fill']).toBe(look.accent)
  }
})

test('user bubble text is white or near black and reads at 4.5:1 in both modes', { timeoutMs: 30000 }, () => {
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

test('text on accent buttons reads at 4.5:1 on the fill', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    for (const half of Object.values(inputsOf(hex))) {
      expect(contrast(half['role-accent-on']!, half['role-accent-fill']!)).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('button text is light or dark, whichever reads better, on the fill and the hover fill', { timeoutMs: 30000 }, () => {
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

test('bright yellow, orange and green get dark button text', { timeoutMs: 30000 }, () => {
  for (const hex of BRIGHT) {
    for (const half of Object.values(inputsOf(hex))) {
      expect(half['role-accent-on']).toBe('#1a1a1a')
    }
  }
})

test('orange already reads, so it is used as picked', { timeoutMs: 30000 }, () => {
  const look = lookFromColor('#ff8800', 'none')

  expect(look.nudged).toBe(false)
  expect(look.accent).toBe('#ff8800')
})

// Yellow and green are lighter than the pale light page allows (a button needs
// 2:1 on its page), so they move only until that passes: about 24 and 15 points
// of OKLCH lightness. Button text alone never forces a move for these.
test('bright picks move only as far as the 2:1 page rule forces', { timeoutMs: 30000 }, () => {
  for (const hex of ['#ffff00', '#00ff00']) {
    const look = lookFromColor(hex, 'none')
    const { light } = inputsOf(hex)
    const onPage = contrast(look.accent, light['gray-20']!)

    expect(look.nudged).toBe(true)
    expect(onPage).toBeGreaterThanOrEqual(2)
    expect(onPage).toBeLessThan(2.2)
  }
})

test('near white and near black picks are nudged and still paint', { timeoutMs: 30000 }, () => {
  for (const hex of EXTREMES) {
    const look = lookFromColor(hex, 'none')

    expect(look.nudged).toBe(true)
    expect(look.accent).not.toBe(hex)
    expect(look.problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  }
})

test('built-in preset colors are used as picked', { timeoutMs: 30000 }, () => {
  for (const hex of BUILT_IN_HEXES) {
    const look = lookFromColor(hex, 'petals')

    expect(look.nudged).toBe(false)
    expect(look.accent).toBe(hex)
    expect(look.problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  }
})

test('no pick leaves a line that stops Desktop painting', { timeoutMs: 30000 }, () => {
  for (const hex of PICKS) {
    const look = lookFromColor(hex, 'none')

    expect(look.problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  }
})

test('a scene names the backdrop in the picked color, none leaves it out', { timeoutMs: 30000 }, () => {
  expect(lookFromColor('#c93a6b', 'petals').args.backdrop).toEqual({ scene: 'petals_c93a6b' })
  expect(lookFromColor('#C3A', 'snow').args.backdrop).toEqual({ scene: 'snow_cc33aa' })
  // The scene keeps the pick, not the nudged accent.
  expect(lookFromColor('#fafafa', 'aurora').args.backdrop).toEqual({ scene: 'aurora_fafafa' })
  expect('backdrop' in lookFromColor('#c93a6b', 'none').args).toBe(false)
})

test('the same pick gives the same look', { timeoutMs: 30000 }, () => {
  expect(lookFromColor('#2c6ba6', 'snow')).toEqual(lookFromColor('#2c6ba6', 'snow'))
})

test('the swatch grid is 12 hues from red and a gray column, 5 shades down', { timeoutMs: 30000 }, () => {
  expect(SWATCH_GRID.length).toBe(5)

  for (const row of SWATCH_GRID) {
    expect(row.length).toBe(13)
    expect(row.map(cell => cell.hue)).toEqual([
      'Red', 'Orange', 'Gold', 'Yellow', 'Lime', 'Green', 'Teal', 'Cyan', 'Blue', 'Indigo', 'Purple', 'Pink', 'Gray',
    ])
  }

  const hexes = SWATCH_GRID.flat().map(cell => cell.hex)
  expect(new Set(hexes).size).toBe(65)
  expect(new Set(SWATCH_GRID.flat().map(cell => cell.key)).size).toBe(65)

  for (const hex of hexes) {
    expect(normalizeHex(hex)).toBe(hex)
  }

  // Red leads: its red channel is the strongest in every shade.
  for (const row of SWATCH_GRID) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(row[0]!.hex.slice(i, i + 2), 16)) as [number, number, number]
    expect(r).toBeGreaterThan(g)
    expect(r).toBeGreaterThan(b)
  }

  // The gray column has no hue.
  for (const row of SWATCH_GRID) {
    const gray = row[12]!.hex
    expect(gray.slice(1, 3)).toBe(gray.slice(3, 5))
    expect(gray.slice(3, 5)).toBe(gray.slice(5, 7))
  }
})

test('each swatch column runs light to deep', { timeoutMs: 30000 }, () => {
  for (let column = 0; column < 13; column += 1) {
    const shades = SWATCH_GRID.map(row => contrast(row[column]!.hex, '#ffffff'))

    for (let i = 1; i < shades.length; i += 1) {
      expect(shades[i]!).toBeGreaterThan(shades[i - 1]!)
    }
  }
})

// 65 whole looks: give it room on a busy machine.
test('every swatch is a usable pick', { timeoutMs: 30000 }, () => {
  for (const cell of SWATCH_GRID.flat()) {
    const look = lookFromColor(cell.hex, 'petals')

    expect(look.problems.filter(line => line.startsWith("Desktop won't paint")), cell.key).toEqual([])
    const light = look.args.colors?.inputs.light ?? {}
    expect(contrast(light['role-accent-on']!, light['role-accent-fill']!), cell.key).toBeGreaterThanOrEqual(4.5)
  }
})
