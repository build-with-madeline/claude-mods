import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Plugin } from 'claude-code/testing'
import type { On } from 'claude-code'

import { SWATCH_GRID, lookFromColor } from './palette.js'
import { previewSvg } from './preview.js'
import { SCENE_LABELS, SCENE_NAMES, SCENES, sceneSvg } from './scenes.js'

const PANE = {
  plugin: 'themes',
  component: 'Pane',
  requestId: 'theme',
  props: {
    title: 'Theme',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 80 },
    view: {},
  },
} as const

const CHERRY = { hex: '#c93a6b', scene: 'petals' } as const
const WINTER = { hex: '#2c6ba6', scene: 'snow' } as const
const argsOf = (pick: { hex: string; scene: any }) => lookFromColor(pick.hex, pick.scene).args

type World = { surfaces?: string[]; store?: Record<string, unknown>; clock?: { sleep: (ms: number) => Promise<void> } }

/** Stands in for the app: the theme, the pane, the surfaces and the store. */
async function start($: Engine, on: On, w: World = {}) {
  const store = new Map<string, unknown>(Object.entries(w.store ?? {}))
  const seen = {
    sets: [] as unknown[],
    clears: 0,
    opens: [] as unknown[],
    /** Holds the next theme.set's answer this many ms of the mock clock. */
    holdNextSet: 0,
    /** Answers the next read of the trial this many ms late, with what it held when asked. */
    staleNextTrialRead: 0,
    /** Holds the next store write this many ms of the mock clock. */
    holdNextStoreSet: 0,
  }
  // The plugin's own `$.store`, answered from a map the test can read.
  on('store.get', (_, e) => ({ value: store.get(e.key) as never }))
  on('store.set', async (_, e) => {
    const hold = seen.holdNextStoreSet
    seen.holdNextStoreSet = 0

    if (hold && w.clock) {
      await w.clock.sleep(hold)
    }

    store.set(e.key, e.value)

    return { value: undefined as never }
  })
  on('store.delete', (_, e) => {
    store.delete(e.key)

    return { value: undefined as never }
  })
  on('command.register', () => ({ value: { command: 'themes' } }))
  on('theme.set', async (_, e) => {
    seen.sets.push(e)
    const hold = seen.holdNextSet
    seen.holdNextSet = 0

    if (hold && w.clock) {
      await w.clock.sleep(hold)
    }

    return { value: { isDrawn: true, requestId: 'r1' } }
  })
  on('state.get', async (_, e, next) => {
    const late = (e as { key?: string }).key === 'trial' ? seen.staleNextTrialRead : 0
    const answer = await next(e)

    if (late && w.clock) {
      seen.staleNextTrialRead = 0
      await w.clock.sleep(late)
    }

    return answer
  })
  on('theme.clear', () => {
    seen.clears += 1

    return { value: { isDrawn: false, reason: 'cleared' } }
  })
  on('ui.open', (_, e) => {
    seen.opens.push(e)

    return { value: { isPlaced: true } }
  })
  on('session.surfaces', () => ({ value: (w.surfaces ?? ['desktop']) as never }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  return Object.assign(seen, { store })
}

const run = async ($: Engine, args: string) =>
  ((await $.command.run({ command: 'themes', args } as never)) as { text?: string }).text ?? ''

const pane = async ($: Engine) => {
  await run($, '')

  return $.ui.mount({ ...PANE, surface: 'desktop' })
}

/** The scene whose button is marked selected, or undefined. */
const chosenScene = async (ui: any) => {
  const marked = (await ui.findAll({ type: 'Button' })).filter(
    (b: any) => b.key?.startsWith('scene-') && String(b.props.label).endsWith(', selected'),
  )

  return marked.length === 1 ? (marked[0].key as string).slice('scene-'.length) : undefined
}

const previewOf = async (ui: any) => (await ui.find({ type: 'Svg' }))?.props.source as string | undefined

test('/themes opens the Theme pane on desktop', async ($, on) => {
  const seen = await start($, on)

  expect(await run($, '')).toContain('opened')
  expect(seen.opens).toEqual([expect.objectContaining({ id: 'theme', title: 'Theme' })])
})

test('/themes on the terminal says themes need the desktop or mobile app', async ($, on) => {
  const seen = await start($, on, { surfaces: ['terminal'] })

  expect(await run($, '')).toBe('Themes show in the Claude desktop and mobile apps, not the terminal.')
  expect(seen.opens).toEqual([])
})

test('/themes cherry applies the built-in and stores it', async ($, on) => {
  const seen = await start($, on)

  expect(await run($, 'Cherry')).toBe('Cherry set.')
  expect(seen.sets.at(-1)).toEqual(argsOf(CHERRY))
  expect(seen.store.get('current')).toEqual(CHERRY)
})

test('/themes with a saved preset name applies and stores it', async ($, on) => {
  const ocean = { name: 'Ocean', hex: '#1188aa', scene: 'none' }
  const seen = await start($, on, { store: { presets: [ocean] } })

  expect(await run($, 'ocean')).toBe('Ocean set.')
  expect(seen.sets.at(-1)).toEqual(argsOf(ocean))
  expect(seen.store.get('current')).toEqual({ hex: '#1188aa', scene: 'none' })
})

test('/themes off clears the theme and the stored pick', async ($, on) => {
  const seen = await start($, on, { store: { current: CHERRY } })

  expect(await run($, 'off')).toBe("Back to the app's own look.")
  expect(seen.clears).toBe(1)
  expect(seen.store.has('current')).toBe(false)
})

test('an unknown name lists the choices, saved presets included', async ($, on) => {
  const seen = await start($, on, { store: { presets: [{ name: 'Ocean', hex: '#1188aa', scene: 'none' }] } })
  const before = seen.sets.length

  expect(await run($, 'plaid')).toBe('No preset named "plaid". Pick one of: Cherry, Christmas, Winter, Ocean, or off.')
  expect(seen.sets.length).toBe(before)
})

test('session start reapplies the stored pick and never clears', async ($, on) => {
  const seen = await start($, on, { store: { current: WINTER } })

  expect(seen.sets).toEqual([argsOf(WINTER)])
  expect(seen.clears).toBe(0)
})

test('session start with nothing stored sets nothing and clears nothing', async ($, on) => {
  const seen = await start($, on)

  expect(seen.sets).toEqual([])
  expect(seen.clears).toBe(0)
})

test('a 0.1.x store loads as the Cherry preset with no scene', async ($, on) => {
  const seen = await start($, on, { store: { current: 'cherry', scene: 'off' } })

  expect(seen.sets).toEqual([argsOf({ hex: '#c93a6b', scene: 'none' })])
  expect('backdrop' in (seen.sets[0] as object)).toBe(false)
  expect(seen.store.get('current')).toEqual({ hex: '#c93a6b', scene: 'none' })
  expect(seen.store.has('scene')).toBe(false)
})

test('the pane shows the preview, swatches, color, scene, buttons and saved presets', async ($, on) => {
  await start($, on, { store: { current: WINTER, presets: [{ name: 'Ocean', hex: '#1188aa', scene: 'none' }] } })
  const ui = await pane($)

  expect(await previewOf(ui)).toBe(previewSvg(WINTER.hex, WINTER.scene))
  for (const key of ['swatch-cherry', 'swatch-christmas', 'swatch-winter', 'try', 'apply', 'save', 'off', 'load-ocean', 'delete-ocean']) {
    expect(await ui.find({ key }), key).toBeDefined()
  }
  expect((await ui.find({ key: 'hex' }))?.props.value).toBe('#2c6ba6')
  expect(await chosenScene(ui)).toBe('snow')
  expect(await ui.find({ type: 'Text', text: 'Saved presets' })).toBeDefined()
  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  await ui.unmount()
})

test('the terminal draws the pane with no preview', async ($, on) => {
  await start($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ key: 'hex' })).toBeDefined()
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await ui.unmount()
})

test('hex input takes six or three digits with or without #, any case', { timeoutMs: 30000 }, async ($, on) => {
  await start($, on)
  const ui = await pane($)

  for (const [text, hex] of [
    ['2c6ba6', '#2c6ba6'],
    ['#C93A6B', '#c93a6b'],
    ['#c3a', '#cc33aa'],
  ] as const) {
    await ui.input({ key: 'hex', text })
    expect((await ui.find({ key: 'hex' }))?.props.value).toBe(hex)
    expect(await previewOf(ui)).toBe(previewSvg(hex, 'petals'))
  }
  await ui.unmount()
})

test('a bad hex says why and leaves the preview as it was', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  const before = await previewOf(ui)

  for (const text of ['pink', '#12345', '']) {
    await ui.input({ key: 'hex', text })
    expect((await ui.find({ type: 'Text', text: /isn't a hex color/ })), text).toBeDefined()
    expect(await previewOf(ui)).toBe(before)
    expect((await ui.find({ key: 'hex' }))?.props.value).toBe('#c93a6b')
  }
  expect(seen.sets).toEqual([])
  await ui.unmount()
})

test('typing a valid hex redraws the preview at once; a partial one waits quietly for Enter', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  await ui.input({ key: 'hex', text: '#2c6ba6', kind: 'change' })

  expect(await previewOf(ui)).toBe(previewSvg('#2c6ba6', 'petals'))
  expect(await ui.find({ type: 'Text', text: /isn't a hex color/ })).toBeUndefined()
  // The field keeps what the person typed: the pane draws no other value under them.
  expect((await ui.find({ key: 'hex' }))?.props.value).toBe('#c93a6b')

  await ui.input({ key: 'hex', text: '#2c6ba', kind: 'change' })
  expect(await previewOf(ui)).toBe(previewSvg('#2c6ba6', 'petals'))
  expect(await ui.find({ type: 'Text', text: /isn't a hex color/ })).toBeUndefined()

  await ui.press({ key: 'apply' })
  expect(seen.sets.at(-1)).toEqual(argsOf({ hex: '#2c6ba6', scene: 'petals' }))

  await ui.input({ key: 'hex', text: '#2c6ba' })
  expect(await ui.find({ type: 'Text', text: /isn't a hex color/ })).toBeDefined()
  await ui.unmount()
})

test('a scene pick redraws the preview', async ($, on) => {
  await start($, on)
  const ui = await pane($)
  await ui.press({ key: 'scene-snow' })

  expect(await previewOf(ui)).toBe(previewSvg('#c93a6b', 'snow'))
  await ui.unmount()
})

test('the scene picker shows None and every scene by its label, the chosen one marked', async ($, on) => {
  await start($, on)
  const ui = await pane($)

  expect((await ui.find({ key: 'scene-none' }))?.props.label).toBe('None')
  for (const name of SCENE_NAMES) {
    expect((await ui.find({ key: `scene-${name}` }))?.text, name).toContain(SCENE_LABELS[name])
  }
  expect(await chosenScene(ui)).toBe('petals')
  expect((await ui.find({ key: 'scene-petals' }))?.props.label).toBe('Petals, selected')
  await ui.unmount()
})

test('picking a scene marks it and redraws the preview with its mark in the picked color', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  await ui.press({ key: 'color-blue-4' })

  for (const name of ['lava', 'shooting-stars', 'none'] as const) {
    await ui.press({ key: `scene-${name}` })
    const preview = await previewOf(ui)

    expect(await chosenScene(ui), name).toBe(name)
    expect(preview).toBe(previewSvg(SWATCH_GRID[3]![8]!.hex, name))
    expect(preview!.length).toBeLessThan(40000)
    expect(preview!.includes('class="motif"'), name).toBe(name !== 'none')
  }
  expect(seen.sets).toEqual([])
  await ui.unmount()
})

test('a near-white or near-black pick says it was adjusted', { timeoutMs: 30000 }, async ($, on) => {
  await start($, on)
  const ui = await pane($)

  expect(await ui.find({ type: 'Text', text: /Adjusted/ })).toBeUndefined()
  for (const hex of ['#fafafa', '#050505']) {
    await ui.input({ key: 'hex', text: hex })
    const accent = lookFromColor(hex, 'none').accent

    expect((await ui.find({ type: 'Text', text: /Adjusted/ }))?.text).toBe(`Adjusted to ${accent} so text stays readable.`)
  }
  await ui.unmount()
})

test('a swatch loads its preset into the pane without touching the app', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })

  expect((await ui.find({ key: 'hex' }))?.props.value).toBe('#2c6ba6')
  expect(await chosenScene(ui)).toBe('snow')
  expect(seen.sets).toEqual([])
  await ui.unmount()
})

test('the pane shows a 5 by 13 color grid, each cell a colored, labeled button', async ($, on) => {
  await start($, on)
  const ui = await pane($)

  for (const cell of SWATCH_GRID.flat()) {
    const button = await ui.find({ key: `color-${cell.key}` })
    expect(button, cell.key).toBeDefined()
    expect(button?.props.label).toBe(`${cell.hue}, shade ${cell.shade}`)
    expect(button?.children, cell.key).toEqual([
      expect.objectContaining({ type: 'Text', props: expect.objectContaining({ backgroundColor: cell.hex }) }),
    ])
  }
  for (const row of [1, 2, 3, 4, 5]) {
    expect(await ui.find({ key: `color-row-${row}` }), String(row)).toBeDefined()
  }
  await ui.unmount()
})

test('a grid color loads into the field and preview, marks itself, and leaves the app alone', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  const cell = SWATCH_GRID[3]![8]!
  await ui.press({ key: `color-${cell.key}` })

  expect((await ui.find({ key: 'hex' }))?.props.value).toBe(cell.hex)
  expect(await previewOf(ui)).toBe(previewSvg(cell.hex, 'petals'))
  expect((await ui.find({ key: `color-${cell.key}` }))?.props.label).toBe(`${cell.hue}, shade ${cell.shade}, selected`)
  expect(JSON.stringify((await ui.find({ key: `color-${cell.key}` }))?.children)).toContain('✓')
  expect(JSON.stringify((await ui.find({ key: 'color-red-1' }))?.children)).not.toContain('✓')
  expect((await ui.find({ key: 'color-red-1' }))?.props.label).toBe('Red, shade 1')
  expect(seen.sets).toEqual([])
  expect(seen.clears).toBe(0)
  await ui.unmount()
})

test('a hex typed that matches a grid cell marks it', { timeoutMs: 30000 }, async ($, on) => {
  await start($, on)
  const ui = await pane($)
  const cell = SWATCH_GRID[0]![12]!
  await ui.input({ key: 'hex', text: cell.hex.toUpperCase() })

  expect((await ui.find({ key: `color-${cell.key}` }))?.props.label).toContain('selected')
  await ui.unmount()
})

test('Apply sets the look and stores it', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'apply' })

  expect(seen.sets.at(-1)).toEqual(argsOf(WINTER))
  expect(seen.store.get('current')).toEqual(WINTER)
  expect(await ui.find({ type: 'Text', text: 'Theme set.' })).toBeDefined()
  await ui.unmount()
})

test('Off in the pane clears the theme', async ($, on) => {
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'off' })

  expect(seen.clears).toBe(1)
  expect(seen.store.has('current')).toBe(false)
  await ui.unmount()
})

test('Try sets the look, offers Keep and Undo, and goes back to the stored look at 20 s', async ($, on) => {
  const clock = mock.clock(on, { now: 1000 })
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })

  expect(seen.sets.at(-1)).toEqual(argsOf(WINTER))
  expect(await ui.find({ key: 'keep' })).toBeDefined()
  expect(await ui.find({ key: 'undo' })).toBeDefined()
  expect(seen.store.get('current')).toEqual(CHERRY)

  await clock.advance(19_999)
  expect(seen.sets.at(-1)).toEqual(argsOf(WINTER))

  await clock.advance(1)
  expect(seen.sets.at(-1)).toEqual(argsOf(CHERRY))
  expect(seen.clears).toBe(0)
  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  expect(seen.store.get('current')).toEqual(CHERRY)
  await ui.unmount()
})

test('Try with no stored theme clears at 20 s', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on)
  const ui = await pane($)
  await ui.press({ key: 'try' })

  expect(seen.sets.at(-1)).toEqual(argsOf(CHERRY))
  expect(seen.clears).toBe(0)
  await clock.advance(20_000)
  expect(seen.clears).toBe(1)
  expect(seen.store.has('current')).toBe(false)
  await ui.unmount()
})

test('Keep stops the revert and stores the look', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await ui.press({ key: 'keep' })
  const count = seen.sets.length

  expect(seen.store.get('current')).toEqual(WINTER)
  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  expect(seen.clears).toBe(0)
  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  await ui.unmount()
})

test('Undo goes back at once and nothing fires later', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await ui.press({ key: 'undo' })

  expect(seen.sets.at(-1)).toEqual(argsOf(CHERRY))
  const count = seen.sets.length
  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  await ui.unmount()
})

test('a second Try restarts the 20 s and still goes back to the first look', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await clock.advance(10_000)
  await ui.press({ key: 'swatch-christmas' })
  await ui.press({ key: 'try' })
  const count = seen.sets.length

  await clock.advance(10_000)
  expect(seen.sets.length).toBe(count)
  await clock.advance(10_000)
  expect(seen.sets.length).toBe(count + 1)
  expect(seen.sets.at(-1)).toEqual(argsOf(CHERRY))
  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count + 1)
  await ui.unmount()
})

test('Apply during a trial cancels the revert', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await ui.press({ key: 'apply' })
  const count = seen.sets.length

  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  expect(seen.store.get('current')).toEqual(WINTER)
  await ui.unmount()
})

test('Try, close the pane, then /themes christmas: the revert never fires over it', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  // The test kit has no $.ui.close; unmounting is the pane going away. The
  // mod has no ui.close hook, so a close does nothing more than this.
  await ui.unmount()
  await clock.advance(5_000)
  await run($, 'christmas')
  const count = seen.sets.length

  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  expect(seen.clears).toBe(0)
  expect(seen.sets.at(-1)).toEqual(argsOf({ hex: '#a8232f', scene: 'lights' }))
  expect(seen.store.get('current')).toEqual({ hex: '#a8232f', scene: 'lights' })
})

test('Try, then /themes off: the revert never sets a theme over it', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'try' })
  await run($, 'off')
  const count = seen.sets.length

  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  expect(seen.clears).toBe(1)
  await ui.unmount()
})

const restart = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

test('a reload mid-trial finishes the trial as a revert to the look before it', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await ui.unmount()
  await restart($)

  expect(seen.sets.at(-1)).toEqual(argsOf(CHERRY))
  expect(seen.clears).toBe(0)
  expect(seen.store.get('current')).toEqual(CHERRY)
  const count = seen.sets.length
  const again = await pane($)
  expect(await again.find({ key: 'keep' })).toBeUndefined()
  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  await again.unmount()
})

test('a reload mid-trial with nothing before it clears the tried look', async ($, on) => {
  mock.clock(on)
  const seen = await start($, on)
  const ui = await pane($)
  await ui.press({ key: 'try' })
  await ui.unmount()
  await restart($)

  expect(seen.clears).toBe(1)
  expect(seen.store.has('current')).toBe(false)
  const again = await pane($)
  expect(await again.find({ key: 'keep' })).toBeUndefined()
  await again.unmount()
})

test('Keep pressed as the revert comes due keeps the look, whatever the timer does', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY }, clock })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await clock.advance(19_990)
  seen.staleNextTrialRead = 20
  const pressed = ui.press({ key: 'keep' })
  await clock.advance(20)
  await pressed
  await clock.advance(60_000)

  expect(seen.sets.at(-1)).toEqual(argsOf(WINTER))
  expect(seen.store.get('current')).toEqual(WINTER)
  expect(seen.clears).toBe(0)
  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  await ui.unmount()
})

test('Undo pressed as the revert comes due goes back once', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY }, clock })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  const count = seen.sets.length
  await clock.advance(19_990)
  seen.staleNextTrialRead = 20
  const pressed = ui.press({ key: 'undo' })
  await clock.advance(20)
  await pressed
  await clock.advance(60_000)

  expect(seen.sets.slice(count)).toEqual([argsOf(CHERRY)])
  expect(seen.store.get('current')).toEqual(CHERRY)
  await ui.unmount()
})

test('a second Try while the revert is landing starts a fresh trial the revert leaves alone', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY }, clock })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await ui.press({ key: 'swatch-christmas' })
  seen.holdNextSet = 50
  await clock.advance(20_000)
  const pressed = ui.press({ key: 'try' })
  await clock.advance(50)
  await pressed
  const christmas = argsOf({ hex: '#a8232f', scene: 'lights' })

  expect(seen.sets.at(-1)).toEqual(christmas)
  expect(await ui.find({ key: 'keep' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Back to the theme/ })).toBeUndefined()
  expect(seen.store.get('current')).toEqual(CHERRY)

  await clock.advance(20_000)
  expect(seen.sets.at(-1)).toEqual(argsOf(CHERRY))
  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  await ui.unmount()
})

test('Try pressed while Keep is still storing goes back to the kept look', async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY }, clock })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await ui.press({ key: 'swatch-christmas' })
  seen.holdNextStoreSet = 50
  const kept = ui.press({ key: 'keep' })
  const tried = ui.press({ key: 'try' })
  await clock.advance(50)
  await Promise.all([kept, tried])

  expect(seen.sets.at(-1)).toEqual(argsOf({ hex: '#a8232f', scene: 'lights' }))
  await clock.advance(20_000)
  expect(seen.sets.at(-1)).toEqual(argsOf(WINTER))
  expect(seen.store.get('current')).toEqual(WINTER)
  await ui.unmount()
})

const THEIRS = { overrideColorScheme: 'dark' }

/** Another mod that sets or clears the theme on its own commands. It loads on its own, so it spells its look out. */
const OTHER: Plugin = {
  name: 'other',
  register: on => {
    on('command.run', { command: 'other-set' }, async $ => {
      await $.theme.set({ overrideColorScheme: 'dark' })

      return { text: 'set' }
    })
    on('command.run', { command: 'other-clear' }, async $ => {
      await $.theme.clear()

      return { text: 'cleared' }
    })
  },
}

const other = ($: Engine, command: 'other-set' | 'other-clear') => $.command.run({ command, args: '' } as never)

test('a theme set by someone else during a trial drops the revert and leaves their look', { plugins: [OTHER] }, async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await other($, 'other-set')
  await clock.settle()
  const count = seen.sets.length

  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  expect(seen.sets.at(-1)).toEqual(THEIRS)
  expect(seen.clears).toBe(0)
  expect(seen.store.get('current')).toEqual(CHERRY)
  await ui.unmount()
})

test('a clear by someone else during a trial drops the revert', { plugins: [OTHER] }, async ($, on) => {
  const clock = mock.clock(on)
  const seen = await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'try' })
  await other($, 'other-clear')
  await clock.settle()
  const count = seen.sets.length

  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  await clock.advance(60_000)
  expect(seen.sets.length).toBe(count)
  expect(seen.clears).toBe(1)
  await ui.unmount()
})

test('opening the pane during a trial starts from the look being tried', async ($, on) => {
  mock.clock(on)
  await start($, on, { store: { current: CHERRY } })
  const ui = await pane($)
  await ui.press({ key: 'swatch-winter' })
  await ui.press({ key: 'try' })
  await ui.unmount()
  const again = await pane($)

  expect((await again.find({ key: 'hex' }))?.props.value).toBe(WINTER.hex)
  expect(await chosenScene(again)).toBe(WINTER.scene)
  expect(await again.find({ key: 'keep' })).toBeDefined()
  await again.unmount()
})

test('Save preset asks for a name, refuses a built-in or empty name, and saves', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  await ui.input({ key: 'hex', text: '#1188aa' })
  await ui.press({ key: 'save' })

  expect(await ui.find({ key: 'name' })).toBeDefined()

  await ui.input({ key: 'name', text: 'winter' })
  expect(await ui.find({ type: 'Text', text: 'Winter is a built-in preset. Pick another name.' })).toBeDefined()
  await ui.input({ key: 'name', text: '   ' })
  expect(await ui.find({ type: 'Text', text: 'Give the preset a name.' })).toBeDefined()
  expect(seen.store.has('presets')).toBe(false)

  await ui.input({ key: 'name', text: 'Ocean' })
  expect(await ui.find({ type: 'Text', text: 'Saved Ocean.' })).toBeDefined()
  expect(await ui.find({ key: 'name' })).toBeUndefined()
  expect(seen.store.get('presets')).toEqual([{ name: 'Ocean', hex: '#1188aa', scene: 'petals' }])
  expect((await ui.find({ key: 'load-ocean' }))?.text).toContain('Ocean')
  await ui.unmount()
})

test('a saved preset loads from the list and deletes with its button', async ($, on) => {
  const seen = await start($, on, { store: { presets: [{ name: 'Ocean', hex: '#1188aa', scene: 'none' }] } })
  const ui = await pane($)
  await ui.press({ key: 'load-ocean' })

  expect((await ui.find({ key: 'hex' }))?.props.value).toBe('#1188aa')
  expect(await chosenScene(ui)).toBe('none')

  await ui.press({ key: 'delete-ocean' })
  expect(await ui.find({ key: 'load-ocean' })).toBeUndefined()
  expect(seen.store.get('presets')).toEqual([])
  expect(await ui.find({ type: 'Text', text: 'Deleted Ocean.' })).toBeDefined()
  await ui.unmount()
})

test('saved preset rows keep their keys by name when one before them is deleted', async ($, on) => {
  const ocean = { name: 'Ocean', hex: '#1188aa', scene: 'none' }
  const moss = { name: 'Moss Green', hex: '#4a7a3a', scene: 'none' }
  await start($, on, { store: { presets: [ocean, moss] } })
  const ui = await pane($)

  expect(await ui.find({ key: 'row-moss-green' })).toBeDefined()
  await ui.press({ key: 'delete-ocean' })
  expect((await ui.find({ key: 'load-moss-green' }))?.text).toContain('Moss Green')
  expect(await ui.find({ key: 'delete-moss-green' })).toBeDefined()
  await ui.unmount()
})

test('saved presets whose names share a key each get their own row', async ($, on) => {
  const one = { name: 'Sea Blue', hex: '#1188aa', scene: 'none' }
  const two = { name: 'sea-blue', hex: '#2c6ba6', scene: 'none' }
  await start($, on, { store: { presets: [one, two] } })
  const ui = await pane($)

  expect((await ui.find({ key: 'load-sea-blue' }))?.text).toContain('Sea Blue')
  expect((await ui.find({ key: 'load-sea-blue-2' }))?.text).toContain('sea-blue')
  await ui.unmount()
})

test('the backdrop draws the named scene on desktop and mobile only', async ($, on) => {
  await start($, on)
  const props = { scene: 'snow', plugin: 'themes', glass: false, view: {} }

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ plugin: 'themes', component: 'Backdrop', props, surface } as never)
    expect(((await (ui as any).find({ type: 'Svg' }))?.props.source)).toBe(SCENES.snow)
    await (ui as any).unmount()
  }
})

test('the backdrop draws a scene in the color it carries', async ($, on) => {
  await start($, on)

  for (const [scene, source] of [
    ['lava_2c6ba6', sceneSvg('lava', '#2c6ba6')],
    ['petals_c93a6b', sceneSvg('petals', '#c93a6b')],
    ['snow', SCENES.snow],
  ] as const) {
    const props = { scene, plugin: 'themes', glass: false, view: {} }
    const ui = await $.ui.mount({ plugin: 'themes', component: 'Backdrop', props, surface: 'desktop' } as never)
    expect((await (ui as any).find({ type: 'Svg' }))?.props.source, scene).toBe(source)
    await (ui as any).unmount()
  }
})

test('Apply sends the scene in the picked color', async ($, on) => {
  const seen = await start($, on)
  const ui = await pane($)
  await ui.input({ key: 'hex', text: '#2c6ba6' })
  await ui.press({ key: 'apply' })

  expect((seen.sets.at(-1) as any).backdrop).toEqual({ scene: 'petals_2c6ba6' })
  await ui.unmount()
})

test('each scene stays small and vector-only', () => {
  for (const source of Object.values(SCENES)) {
    expect(source.length).toBeLessThan(40000)
    expect(source).not.toMatch(/<image|href|<script|&/)
  }
})
