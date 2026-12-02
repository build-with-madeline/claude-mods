import type { ClientModule } from 'claude-code'

import type { StripCell } from '../types/index.js'

type Props = { cells: StripCell[] }

/** Which cell sits under column `x`: cells are laid out with one blank between. */
const cellAt = (cells: readonly StripCell[], x: number): StripCell | undefined => {
  let start = 0
  for (const c of cells) {
    const end = start + c.text.length
    if (x >= start && x < end) return c
    start = end + 1
  }
  return undefined
}

/** The strip beside the prompt: one cell per PR; a click opens that PR. */
const Strip: ClientModule<Props> = (props, surface) => {
  const { Box, Text } = surface.elements
  const cells = props.cells
  surface.onPointer(e => {
    if (e.type !== 'down' || (e.button !== undefined && e.button !== 'left')) return
    const hit = cellAt(cells, e.x)
    if (hit) surface.post({ open: hit.key })
  })
  return (
    <Box flexDirection="row" gap={1}>
      {cells.map(c => (
        <Text color={c.color}>{c.text}</Text>
      ))}
    </Box>
  )
}

export default Strip
