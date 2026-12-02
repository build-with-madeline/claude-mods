# Theme pack mod: design

## What it is
- One mod holding several themes for the Claude desktop and mobile apps.
- `/themes` picks one: `/themes cherry`, `/themes christmas`, `/themes winter`, `/themes off`.
- `/themes scene off` keeps the colors and drops the moving scene; `/themes scene on` brings it back.
- The pick is remembered across sessions on that machine.
- Lives in the same GitHub repository as the PR tracker. Installs the same way on every Mac.

## Each theme
- Colors for light and dark mode: page, cards, panels, text, and accent colors.
- An optional slow-moving background scene, drawn as vector art. Can be turned off with `/themes scene off`.

## Themes

### Cherry blossom
- Light: pale baby-pink page, blush cards, deep rose text.
- Dark: plum-brown page, dusty rose panels, petal-pink text.
- Accent: cherry pink. Success: soft leaf green.
- Scene: petals drifting down, slow.

### Christmas
- Light: cream page, pine-green and berry-red accents, gold highlights.
- Dark: deep pine page, red and gold accents.
- Scene: string of softly twinkling lights along the top edge.

### Winter
- Light: icy white-blue page, slate text, frost-blue accent.
- Dark: midnight navy page, pale ice text.
- Scene: light snowfall.

## Limits
- Themes show in the desktop and mobile apps, not the terminal.
- Permission prompts keep the app's own look.
- Scenes stay slow and light so they don't stutter or get paused by the app.

## Non-goals
- Copying art, textures or blocks from any game. Colors are inspired by cherry blossoms, not taken from a game.
