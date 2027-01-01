# Midnight Chess

A dark-themed chess game you can play in your browser. Play the computer or
a friend beside you, get move suggestions, and revisit mistakes.
No account, ads, or game server required.

## Play now

**[Open Midnight Chess](https://upasnarayan.github.io/midnight-chess/)**

Use a modern browser with JavaScript and WebAssembly enabled. The computer
calculates on your device; an internet connection is needed to load the site.
Remote online multiplayer is not included.

Prefer a native, offline Android app? See the
[Android app README](https://github.com/upasnarayan/midnight-chess-android/blob/main/README.md)
for installation, requirements, and Android features.

## Get started

1. Choose **New game**, then select computer play or two players on one device.
2. Choose your color and difficulty, then start the game.
3. Select a piece and one of its highlighted destinations to move.

When a pawn reaches the opposite end of the board, choose its new piece from
the 2x2 icon grid: Queen and Rook on top, Bishop and Knight below.

## What you can do

- **Play the computer:** Stockfish is the default opponent, with a Skill 0-20
  slider and optional advanced settings. An experimental Lozza opponent is
  also available.
- **Get help:** **Suggest move** highlights a full-strength Stockfish
  recommendation without playing it. **Reset to last good move** offers a
  rewind before a recent significant mistake. Neither guarantees a win.
- **Review your game:** undo moves, flip the board, browse history, and
  download a PGN game file.
- **Make it yours:** choose one of six themes or a custom RGB color.
- **Use the keyboard:** Tab into the board, use arrow keys to navigate,
  Enter or Space to select, and Escape to deselect.

The layout adapts to phones, tablets, and desktops, with legal-move hints,
captured pieces, move highlights, and support for reduced-motion preferences.

## Your saved game

Your game, theme, and settings are saved in this browser on this device.
They do not sync between devices. Clearing browser data or using private
browsing can remove them; download a PGN if you want to keep a game.

The app does not send your moves to a game server or require a login.
The separate Android app has its own privacy policy, linked from its README.

## Help and development

Found a problem? [Open an issue](https://github.com/upasnarayan/midnight-chess/issues)
with your browser, device, and steps to reproduce it. Do not include private data.

For local setup, tests, GitHub Pages publishing, and detailed behavior, see
[MAINTAINING.md](MAINTAINING.md). Engine source and license information is in
[engine-source.txt](src/engine-source.txt).
