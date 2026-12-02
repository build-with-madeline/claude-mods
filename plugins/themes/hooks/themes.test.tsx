import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { LOOKS } from './looks.js'
import { SCENES } from './scenes.js'

// The test engine has no theme noun, so a stub plugin stands in for the app's.
const stub = {
  name: 'theme-stub',
  register(on: any) {
    on('engine.create', async ($: any, e: any, next: any) => {
      const beneath = await next(e)

      return {
        ...beneath,
        theme: {
          set: async () => ({ isDrawn: true, requestId: 'r' }),
          clear: async () => ({ isDrawn: false, reason: 'cleared' }),
        },
      }
    })
  },
}

async function start($: Engine, on: On, stored: Record<string, string> = {}) {
  const sets: unknown[] = []
  const writes: Record<string, unknown> = {}
  let clears = 0
  on('command.register', () => ({ value: { command: 'themes' } }))
  on('theme.set', (_, e) => {
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'r1' } }
  })
  on('theme.clear', () => {
    clears += 1

    return { value: { isDrawn: false, reason: 'cleared' } }
  })
  on('store.get', (_, e) => ({ value: writes[e.key] ?? stored[e.key] }))
  on('store.set', (_, e) => {
    writes[e.key] = e.value

    return { value: undefined }
  })
  on('store.delete', (_, e) => {
    delete writes[e.key]
    writes[`deleted:${e.key}`] = true

    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  return { sets, writes, clears: () => clears }
}

const run = ($: Engine, args: string) =>
  $.command.run({ command: 'themes', args } as never)

test('/themes cherry sets the cherry look and stores it', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on)
  await run($, 'cherry')

  expect(seen.sets.at(-1)).toEqual(LOOKS.cherry)
  expect(seen.writes.current).toBe('cherry')
})

test('/themes off clears', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on)
  await run($, 'off')

  expect(seen.clears()).toBe(1)
  expect(seen.writes['deleted:current']).toBe(true)
})

test('unknown name lists the choices', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on)
  const out = (await run($, 'plaid')) as { text?: string }

  expect(out.text).toContain('cherry, christmas, winter, off')
  expect(seen.sets).toEqual([])
})

test('session.start reapplies the stored look', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on, { current: 'winter' })

  expect(seen.sets.at(-1)).toEqual(LOOKS.winter)
})

test('every look names a scene and each scene stays small and vector-only', () => {
  for (const look of Object.values(LOOKS)) {
    const scene = (look.backdrop as { scene: string }).scene

    expect(Object.keys(SCENES)).toContain(scene)
  }

  for (const source of Object.values(SCENES)) {
    expect(source.length).toBeLessThan(40000)
    expect(source).not.toMatch(/<image|href|<script|&/)
  }
})

test('/themes scene off keeps the colors and drops the scene', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on, { current: 'cherry' })
  await run($, 'scene off')

  expect(seen.sets.at(-1)).toEqual({ colors: LOOKS.cherry.colors })
  expect(seen.writes.scene).toBe('off')
})

test('/themes scene on restores the scene', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on, { current: 'cherry', scene: 'off' })
  await run($, 'scene on')

  expect(seen.sets.at(-1)).toEqual(LOOKS.cherry)
  expect(seen.writes.scene).toBe('on')
})

test('a saved scene-off choice holds when a look is picked and at session start', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on, { current: 'winter', scene: 'off' })

  expect(seen.sets.at(-1)).toEqual({ colors: LOOKS.winter.colors })

  await run($, 'christmas')

  expect(seen.sets.at(-1)).toEqual({ colors: LOOKS.christmas.colors })
})

test('/themes scene off with no look picked only remembers the choice', { plugins: [stub] }, async ($, on) => {
  const seen = await start($, on)
  const out = (await run($, 'scene off')) as { text?: string }

  expect(seen.sets).toEqual([])
  expect(seen.writes.scene).toBe('off')
  expect(out.text).toContain('Scene off')
})
