# Midnight Chess

A quiet corner of the chess world: a responsive, dark-mode chess game with no accounts, ads, or backend.

**Public site once Pages is enabled:** https://upasnarayan.github.io/midnight-chess/

## Features

- Play Stockfish as White or Black, with computer difficulty from **1 to 100**.
- Play a friend on the same device. Remote online multiplayer is not included.
- Complete legal chess moves, including castling, en passant, and a choice of all four promotions.
- Check, checkmate, stalemate, insufficient material, repetition, and fifty-move draw detection.
- Legal-move hints, last-move highlights, captured pieces, move history, undo, and board flipping.
- Animated piece movement (including castling and replay), with separate gold/blue trails for White's and Black's latest moves. Destination squares are outlined, and player labels show each move's origin and destination. Reduced-motion preferences disable animations.
- Automatic game recovery using browser local storage and PGN downloads.
- Post-game learning: find a missed winning chance or a useful improvement, then explore actual and suggested moves using first/back/forward/last buttons or clickable move labels.
- Keyboard controls: Tab into the board, arrow keys to navigate, Enter/Space to select a piece or destination, and Escape to deselect.

The rules library automatically ends games on threefold repetition and the fifty-move rule, rather than requiring a tournament-style draw claim. No chess clocks are used.

## Difficulty and learning

Choose **New game** to set difficulty. The 100 levels map to Stockfish skill 0–20 and distinct thinking budgets of 100–1500 milliseconds per move. These are relative settings, not Elo ratings or a promise that every adjacent level is measurably stronger.

After a game ends, select **Learn from this game**. In a computer game, analysis uses your color; in a local game, choose which side to learn as. The reviewer searches your turns from latest to earliest. A missed winning chance means an engine estimate of at least +2 pawns before your move, below +2 afterward, with at least a one-pawn loss. If none qualifies, it shows the largest improvement of at least one pawn, or explicitly reports that none was found.

The learning menu switches between **Game as played** and **Suggested continuation**. Back/forward controls update the board, move history, and captured pieces without changing your actual game or saved result. Suggestions contain up to 16 half-moves, stopping earlier if the game ends. Scores are from the selected learner's perspective.

The desktop page allocates the screen height between the header, game workspace, and footer, with the board sized to the workspace that remains. On wide screens, review reflows into three columns: board, game/history, and learning. Smaller screens prioritize the board and learning panel instead of stacking review below history. Replay controls stay outside the scrolling explanation so you can navigate while keeping the board in view. Move history and long analysis remain independently scrollable.

Analysis uses full skill, up to 250 ms and depth 18 per search, independently of opponent difficulty. It can take longer for long games; leaving review or starting a new game cancels it. Limited-depth evaluation is not proof of a forced win, and a suggested continuation is not the only possible sequence. A positive evaluation indicates an estimated advantage; only an explicit mate score reports an engine-found mating line.

## Development

Requires Node.js 22 or later.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:4173. `npm run build` generates the self-contained static site in `dist/`; the deployed game makes no third-party asset requests.

## Hosting

GitHub Pages can publicly serve this static game for free from this public repository. The Pages workflow builds and tests changes pushed to `main`, and publishes them once Pages has been enabled. Until then, deployment is explicitly skipped.

Initial activation requires a repository administrator:

1. Open **Settings → Pages**, set the build source to **GitHub Actions**, and save if prompted.
2. Open **Actions → Deploy to GitHub Pages → Run workflow** on `main`.
3. After deployment succeeds, visit the public site URL above.

The session token used to create the repository could write repository contents but could not enable Pages (GitHub returned HTTP 403). The site is not live until the activation above is completed.

Games run entirely in each visitor's browser. No server, API key, or login is required. Saved games stay in that browser; they do not sync across devices.

## Credits

Rules and notation use [chess.js](https://github.com/jhlywa/chess.js), distributed under its BSD-2-Clause license. The build includes that library's license as `chess-LICENSE.txt`. Board-piece SVG illustrations and the interface are authored for this project.

Computer play and analysis use the unmodified Stockfish.js 19.0.2 lite single-threaded WebAssembly engine, distributed under GPL v3. See [`src/engine-source.txt`](src/engine-source.txt) for the corresponding source and build instructions. The deployed site includes `stockfish/COPYING.txt` and a visible source/license link. The worker runs entirely in the browser without special cross-origin headers, so it works on GitHub Pages. A modern WebAssembly-capable browser is required.
