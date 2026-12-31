import { mkdir, copyFile } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'android-privacy.html', 'styles.css', 'app.js', 'game.js', 'pieces.js', 'engine.js', 'analysis.js', 'theme.js', 'engine-source.txt', 'chessicon.png']) {
  await copyFile(`src/${file}`, `dist/${file}`);
}
await copyFile('node_modules/chess.js/dist/esm/chess.js', 'dist/chess.js');
await copyFile('node_modules/chess.js/LICENSE', 'dist/chess-LICENSE.txt');
await mkdir('dist/stockfish', { recursive: true });
for (const extension of ['js', 'wasm']) {
  const file = `stockfish-19-lite-single.${extension}`;
  await copyFile(`node_modules/stockfish/bin/${file}`, `dist/stockfish/${file}`);
}
await copyFile('node_modules/stockfish/Copying.txt', 'dist/stockfish/COPYING.txt');
await mkdir('dist/lozza', { recursive: true });
await copyFile('vendor/lozza/lozza12_256.cjs', 'dist/lozza/lozza12_256.js');
await copyFile('vendor/lozza/LICENCE', 'dist/lozza/LICENCE');
