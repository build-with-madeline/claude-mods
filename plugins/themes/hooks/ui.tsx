import type { Elements } from 'claude-code'

import type { Draft, SceneChoice, Trial } from '../types/index.js'
import type { Preset } from './presets.js'

/** The elements the pane draws with. `Svg` is missing on the terminal. */
export type UI = Pick<Elements['desktop'], 'Box' | 'Text' | 'Button' | 'Input' | 'Select'> & {
  Svg?: Elements['desktop']['Svg']
}

export type Handlers = {
  setHex: (text: string) => void
  typeHex: (text: string) => void
  setScene: (scene: string) => void
  load: (preset: Preset) => void
  tryIt: () => void
  keep: () => void
  undo: () => void
  apply: () => void
  off: () => void
  askName: () => void
  cancelName: () => void
  saveAs: (name: string) => void
  remove: (preset: Preset) => void
}

export type PaneData = {
  draft: Draft
  /** The text the color field is drawn with. */
  field: string
  trial: Trial | null
  message: string | null
  presets: readonly Preset[]
  /** The preview drawing for the draft. */
  preview: string
  /** The accent the draft's look uses; differs from `draft.hex` when nudged. */
  accent: string
  nudged: boolean
}

export const TRY_SECONDS = 20

const SCENE_OPTIONS: { value: SceneChoice; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'petals', label: 'Petals' },
  { value: 'lights', label: 'Lights' },
  { value: 'snow', label: 'Snow' },
]

/** Button keys stay to letters, digits and dashes. */
export const keyOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** Names such as "Sea Blue" and "sea-blue" share a key; later ones get a count. */
function uniqueKey(key: string, used: Set<string>): string {
  let unique = key

  for (let n = 2; used.has(unique); n += 1) {
    unique = `${key}-${n}`
  }

  used.add(unique)

  return unique
}

const Swatch = (ui: UI, preset: Preset, key: string, onPress: () => void) => (
  <ui.Button key={key} onPress={onPress}>
    <ui.Text color={preset.hex}>●</ui.Text> {preset.name}
  </ui.Button>
)

export function paneView(ui: UI, d: PaneData, hs: Handlers) {
  const { Box, Text, Button, Input, Select, Svg } = ui
  const builtIns = d.presets.filter(preset => preset.builtIn)
  const saved = d.presets.filter(preset => !preset.builtIn)
  const used = new Set<string>()

  return (
    <Box flexDirection="column" gap={1}>
      {Svg && <Svg key="preview" source={d.preview} alt="The theme in light and dark mode" />}
      {d.nudged && (
        <Text key="nudged" dimColor>
          Adjusted to {d.accent} so text stays readable.
        </Text>
      )}

      <Box flexDirection="row" gap={1}>
        {builtIns.map(preset => Swatch(ui, preset, `swatch-${keyOf(preset.name)}`, () => hs.load(preset)))}
      </Box>
      <Input
        key="hex"
        label="Color"
        value={d.field}
        placeholder="#c93a6b"
        submitLabel="preview"
        onInput={hs.typeHex}
        onSubmit={hs.setHex}
      />
      <Select key="scene" label="Scene" options={SCENE_OPTIONS} value={d.draft.scene} onSelect={hs.setScene} />

      <Box flexDirection="row" gap={1}>
        <Button key="try" label="Try" onPress={hs.tryIt} />
        <Button key="apply" label="Apply" variant="primary" onPress={hs.apply} />
        <Button key="save" label="Save preset" onPress={hs.askName} />
        <Button key="off" label="Off" onPress={hs.off} />
      </Box>

      {d.trial && (
        <Box flexDirection="column">
          <Text key="trying">Trying this look. It goes back in {TRY_SECONDS} seconds unless you keep it.</Text>
          <Box flexDirection="row" gap={1}>
            <Button key="keep" label="Keep" variant="primary" onPress={hs.keep} />
            <Button key="undo" label="Undo" onPress={hs.undo} />
          </Box>
        </Box>
      )}

      {d.draft.isNaming && (
        <Box flexDirection="row" gap={1}>
          <Input key="name" label="Preset name" autoFocus submitLabel="save" onSubmit={hs.saveAs} />
          <Button key="cancel-name" label="Cancel" onPress={hs.cancelName} />
        </Box>
      )}

      {d.message !== null && <Text key="message">{d.message}</Text>}

      <Box flexDirection="column">
        <Text bold>Saved presets</Text>
        {saved.length === 0 && <Text dimColor>None yet.</Text>}
        {saved.map(preset => {
          const id = uniqueKey(keyOf(preset.name), used)

          return (
            <Box key={`row-${id}`} flexDirection="row" gap={1}>
              {Swatch(ui, preset, `load-${id}`, () => hs.load(preset))}
              <Button key={`delete-${id}`} label="Delete" dimColor onPress={() => hs.remove(preset)} />
            </Box>
          )
        })}
      </Box>
    </Box>
  )
}
