# Maintaining Midnight Chess

Detailed behavior, development, hosting, engine provenance, and licensing notes.
For the player-facing overview, see [README.md](README.md).

A responsive, dark-mode chess game with no accounts, ads, or backend.

**Play:** https://upasnarayan.github.io/midnight-chess/

## Detailed behavior

- Play Stockfish or the optional experimental Lozza engine as White or Black, with **Default / Advanced** native settings for each.
- Play a friend on the same device. Remote online multiplayer is not included.
- Complete legal chess moves, including castling, en passant, and a choice of all four promotions.
  Promotion uses accessible piece-icon buttons in a 2x2 grid: Queen/Rook above Bishop/Knight.
- Check, checkmate, stalemate, insufficient material, repetition, and fifty-move draw detection.
- Finished games replace the turn status with a full-width, theme-aware result banner
  inside the Game panel, without resizing the board. Computer games say **You won!**
  or **You lost!**; local games name the winning side. Draws include their reason.
  The same polite live region announces the result and explanation once.
  Undo, a confirmed mistake rewind, or a new game restores the normal turn status
  whenever play resumes.
- Legal-move hints, last-move highlights, captured pieces, move history, undo, and board flipping.
- Six color presets: Green, Blue, Purple, Rose, Amber, and Teal, plus a **Custom** theme with a native color picker and numeric Red/Green/Blue values (0–255). Choose **Theme** in the header to change the interface, board, and highlight palette immediately. The choice is saved separately from your game on this browser.
- Animated piece movement (including castling and undo), with separate theme-aware trails for White's and Black's latest moves. Destination squares are outlined, and player labels show each move's origin and destination. Reduced-motion preferences disable animations.
- Board flips animate over 480 ms with pieces kept upright. In computer games,
  undo visibly reverses the computer reply before your move; local games undo
  one ply at a time. Animation never changes the real saved move history.
- Automatic game recovery using browser local storage and PGN downloads.
- **Suggest move:** see Stockfish's best move found for the current position, highlighted without playing it automatically.
- **Reset to last good move:** confirm a rewind to before your latest significant mistake, then play again from that position.
- Keyboard controls: Tab into the board, arrow keys to navigate, Enter/Space to select a piece or destination, and Escape to deselect.

The rules library automatically ends games on threefold repetition and the fifty-move rule, rather than requiring a tournament-style draw claim. No chess clocks are used.

Custom themes save the original RGB color and derive matching board and highlight colors. Dark colors are lightened where needed to retain readable buttons and markers; the picker and hex readout still show your original choice. Invalid RGB entries show an error without changing the active theme or saved color. Preset saves remain compatible.

Every dialog has a top-right close button. Closing game setup, promotion, reset, or suggestion settings cancels the pending action without changing the game or applying settings. Theme changes apply live and remain selected when that dialog closes.

## Difficulty and move assistance

The separate native Android app's public privacy policy is hosted at
[`android-privacy.html`](https://upasnarayan.github.io/midnight-chess/android-privacy.html).
That policy does not describe this browser game's data handling.

Choose **New game → Chess engine**. Stockfish provides a native **Skill level 0–20** slider, starting at level 0, with a 600 ms per-move budget. Levels do not claim calibrated Elo ratings. **Default / Advanced** controls the additional options; Advanced initially uses Skill Level, with **Use Elo instead of skill level** unchecked. Checking it enables the precise Elo field and disables Skill Level. Existing games retain their actual saved engine and settings until you start a new game; Advanced retains their search-time and Elo field values.

Select **Advanced · Stockfish options** to configure the engine directly:

- **Skill Level:** Stockfish's native 0–20 setting.
- **Use Elo instead of skill level (UCI_LimitStrength):** enable Stockfish's rating-target mode, which overrides Skill Level.
- **UCI_Elo:** the native rating target, 1320–3190 in this engine build; active only with UCI_LimitStrength.
- **Search time (ms):** per-move search budget, 100–5000 milliseconds, independent of the strength setting.

The old 1–100 scale is removed. Existing saves migrate to the same skill and search time they previously used. Even Skill Level 0 can be challenging, and Elo targets are approximate rather than guaranteed ratings. These are Stockfish's strength controls, not a bespoke beginner mode.

The computer calculates in the background but waits for current move/flip
animations before displaying its reply. Dialogs use 90% of available width
(up to 600px) and smaller vertical margins; short dialogs remain content-sized.

Select **Lozza · Experimental** to try the unmodified Lozza 12.0, 256-wide JavaScript engine. Its **Default** sends native depth 2 and a 600 ms limit. **Advanced · Lozza options** exposes depth 1–127 and search time 100–5000 ms, passed directly as UCI `go depth` and `movetime` limits. Search stops when either limit is reached. The shallow default is an experiment, not a calibrated beginner rating.

Lozza's development documentation mentions `Temperature`, but the pinned v12.0 release does not implement it. The app exposes only supported search controls and does not inject blunders, select alternative moves, or add custom weakening. Move suggestions and mistake analysis always use full-strength Stockfish, regardless of the opponent engine.

Use **Suggest move** on your turn. By default, it searches at full skill, up to 600 ms and depth 20, independently of opponent difficulty. Open **Training tools → Suggestion settings → Advanced** to set a search time of 100–5000 ms and a depth limit of 1–64 plies (one player's move per ply). These are direct Stockfish search limits, within the app's supported ranges; the search stops at whichever limit is reached first. Lower limits return sooner but may miss tactics. Engine worker startup adds to the total wait time. Skill Level stays at 20 with UCI_LimitStrength off.

Suggestion settings apply only after confirmation and are saved separately on this browser. Cancel keeps the current settings; **Default** restores 600 ms and depth 20. The active limits appear in Training tools. They do not change opponent settings or the analysis used for mistake rewinds.

The suggested origin and destination have a solid, two-tone outline; selected pieces have a dashed border. A persistent board legend identifies White's last move, Black's last move, and suggested moves using the active theme's colors. The default Green theme uses gold, blue, and purple respectively. Coordinates maintain at least 4.5:1 contrast on all square states; destination outlines and the edges of selection/suggestion markers maintain at least 3:1. The game is unchanged; play that move yourself or choose another. Suggestions clear when the position changes. A finite engine search finds a strong move, not a mathematically proven optimal move.

Use **Reset to last good move** during your turn or after a game ends. It checks your moves from latest to earliest, looking for a move that lost at least one pawn (100 centipawns) of engine evaluation relative to the engine's preferred move. Changes in mate distance alone do not count as a pawn loss. Each position search uses full skill, up to 300 ms and depth 18. In local two-player games, the visible **Reset for** selector chooses the side; computer games use your color.

Reset asks for confirmation before replacing later moves and the saved game. Download the PGN first if you want to keep the original. The restored position retains full move history, castling rights, en passant, and repetition information. You can play immediately, including after a defeat. If no qualifying mistake is found, the game stays unchanged. Reset does not guarantee a winning position.

Move assistance replaces the old post-game learning/replay mode. Searches can be cancelled, and making a move, undoing, or starting a new game cancels stale assistance. The desktop layout keeps the board and player labels aligned, with one site header and no promotional intro. The board fits the available screen height; move history scrolls independently. Footer credits are grouped on the left, aligned with the header brand.

## Development

Requires Node.js 22 or later.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:4173. `npm run build` generates the self-contained static site in `dist/`; the deployed game makes no third-party asset requests.

## Hosting

The static page includes Open Graph and Twitter/X card metadata with a local
512x512 icon PNG at `chessicon.png`, so link previews do not depend on running
JavaScript. After deploying preview changes, use
[LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) to refresh a
previously cached card. External platforms control their own preview caches.

GitHub Pages can publicly serve this static game for free from this public repository. The Pages workflow builds and tests changes pushed to `main`, and publishes them once Pages has been enabled. Until then, deployment is explicitly skipped.

Initial activation requires a repository administrator:

1. Open **Settings → Pages**, set the build source to **GitHub Actions**, and save if prompted.
2. Open **Actions → Deploy to GitHub Pages → Run workflow** on `main`.
3. After deployment succeeds, visit the public site URL above.

Games run entirely in each visitor's browser. No server, API key, or login is required. Saved games stay in that browser; they do not sync across devices.

## Credits

Rules and notation use [chess.js](https://github.com/jhlywa/chess.js), distributed under its BSD-2-Clause license. The build includes that library's license as `chess-LICENSE.txt`. Board-piece SVG illustrations and the interface are authored for this project.

Stockfish computer play and all move assistance use the unmodified Stockfish.js 19.0.2 lite single-threaded WebAssembly engine, distributed under GPL v3. See [`src/engine-source.txt`](src/engine-source.txt) for the corresponding source and build instructions. The deployed site includes `stockfish/COPYING.txt` and a visible source/license link. The worker runs entirely in the browser without special cross-origin headers, so it works on GitHub Pages. A modern WebAssembly-capable browser is required.

Optional computer play uses the unmodified [Lozza 12.0](https://github.com/op12no2/lozza/releases/tag/v12.0) `lozza12_256.js` release, vendored with its upstream permission notice. The build includes it and `lozza/LICENCE` locally; no external engine requests or server are needed. Source provenance is recorded in `src/engine-source.txt`.
