import { expect, test } from 'claude-code/testing'

import {
  BUILT_INS,
  clearCurrent,
  deletePreset,
  findPreset,
  listPresets,
  loadCurrent,
  savePreset,
  saveCurrent,
} from './presets.js'
import type { StoreHolder } from './presets.js'

// A test's $ has no store, and a test hook's $ may not write one, so the
// functions run over a store in memory that round-trips JSON as $.store does.
function memory(entries: Record<string, unknown> = {}): StoreHolder {
  const data = new Map(Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]))
  const store = {
    get: async (key: string) => {
      const text = data.get(key)

      return text === undefined ? undefined : JSON.parse(text)
    },
    set: async (key: string, value: unknown) => {
      data.set(key, JSON.stringify(value))
    },
    delete: async (key: string) => {
      data.delete(key)
    },
    keys: async () => [...data.keys()],
  }

  return { store } as unknown as StoreHolder
}

test('built-ins are Cherry, Christmas and Winter with their colors and scenes', () => {
  expect(BUILT_INS).toEqual([
    { name: 'Cherry', hex: '#c93a6b', scene: 'petals', builtIn: true },
    { name: 'Christmas', hex: '#a8232f', scene: 'lights', builtIn: true },
    { name: 'Winter', hex: '#2c6ba6', scene: 'snow', builtIn: true },
  ])
})

test('nothing stored reads as nothing', async () => {
  const $ = memory()

  expect(await loadCurrent($)).toBeNull()
  expect(await listPresets($)).toEqual([...BUILT_INS])
})

test('a 0.1.x pick with the scene off loads as that preset with no scene', async () => {
  const $ = memory({ current: 'christmas', scene: 'off' })

  expect(await loadCurrent($)).toEqual({ hex: '#a8232f', scene: 'none' })
  expect(await $.store.get('current')).toEqual({ hex: '#a8232f', scene: 'none' })
  expect(await $.store.get('scene')).toBeUndefined()
})

test('a 0.1.x cherry pick with the scene off loads as Cherry with no scene', async () => {
  const $ = memory({ current: 'cherry', scene: 'off' })

  expect(await loadCurrent($)).toEqual({ hex: '#c93a6b', scene: 'none' })
})

test('a 0.1.x pick with no scene choice keeps the preset scene', async () => {
  const $ = memory({ current: 'cherry' })

  expect(await loadCurrent($)).toEqual({ hex: '#c93a6b', scene: 'petals' })
})

test('a 0.1.x pick with the scene on keeps the preset scene', async () => {
  const $ = memory({ current: 'winter', scene: 'on' })

  expect(await loadCurrent($)).toEqual({ hex: '#2c6ba6', scene: 'snow' })
})

test('save, load and clear the current pick', async () => {
  const $ = memory()
  await saveCurrent($, { hex: '#336699', scene: 'snow' })

  expect(await loadCurrent($)).toEqual({ hex: '#336699', scene: 'snow' })

  await clearCurrent($)

  expect(await loadCurrent($)).toBeNull()
})

test('a corrupt stored value reads as nothing and does not throw', async () => {
  const corrupt = [42, 'plaid', { hex: 'pink', scene: 'snow' }, { hex: '#336699', scene: 'volcano' }, null, []]

  for (const current of corrupt) {
    const $ = memory({ current, presets: 'nope' })

    expect(await loadCurrent($)).toBeNull()
    expect(await listPresets($)).toEqual([...BUILT_INS])
  }
})

test('a store that fails to read reads as nothing', async () => {
  const failing = {
    store: {
      get: async () => {
        throw Error('locked')
      },
    },
  } as unknown as StoreHolder

  expect(await loadCurrent(failing)).toBeNull()
  expect(await listPresets(failing)).toEqual([...BUILT_INS])
})

test('corrupt preset entries are skipped', async () => {
  const $ = memory({
    presets: [
      { name: 'Ok', hex: '#336699', scene: 'none' },
      { name: 3 },
      'x',
      { name: 'Bad', hex: 'zz', scene: 'none' },
      { name: 'cherry', hex: '#000000', scene: 'none' },
    ],
  })

  expect((await listPresets($)).map(preset => preset.name)).toEqual(['Cherry', 'Christmas', 'Winter', 'Ok'])
})

test('save, list, find and delete a preset', async () => {
  const $ = memory()

  expect(await savePreset($, '  Ocean ', { hex: '#1F6F8B', scene: 'none' })).toBeNull()

  const saved = { name: 'Ocean', hex: '#1f6f8b', scene: 'none', builtIn: false }

  expect(await listPresets($)).toEqual([...BUILT_INS, saved])
  expect(await findPreset($, 'ocean')).toEqual(saved)
  expect(await findPreset($, 'CHERRY')).toEqual(BUILT_INS[0])
  expect(await findPreset($, 'nope')).toBeUndefined()

  expect(await savePreset($, 'OCEAN', { hex: '#0a4f66', scene: 'snow' })).toBeNull()
  expect(await listPresets($)).toEqual([...BUILT_INS, { name: 'OCEAN', hex: '#0a4f66', scene: 'snow', builtIn: false }])

  expect(await deletePreset($, 'ocean')).toBeNull()
  expect(await listPresets($)).toEqual([...BUILT_INS])
})

test('an empty name, a built-in name or off is refused with a message', async () => {
  const $ = memory()

  for (const name of ['', '   ', 'cherry', 'Winter', 'off']) {
    const error = await savePreset($, name, { hex: '#336699', scene: 'none' })

    expect(typeof error).toBe('string')
    expect(error?.length).toBeGreaterThan(0)
  }

  expect(await listPresets($)).toEqual([...BUILT_INS])
})

test('a preset with a bad color is refused', async () => {
  const $ = memory()

  expect(await savePreset($, 'Bad', { hex: 'pink', scene: 'none' })).toContain('hex')
  expect(await listPresets($)).toEqual([...BUILT_INS])
})

test('deleting a built-in or a missing preset is refused', async () => {
  const $ = memory()

  expect(await deletePreset($, 'Christmas')).toContain('built-in')
  expect(await deletePreset($, 'Nothing')).toContain('No preset')
  expect(await listPresets($)).toEqual([...BUILT_INS])
})
