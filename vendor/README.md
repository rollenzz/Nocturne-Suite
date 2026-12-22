# Chess dependencies

These unmodified third-party files run locally. No client-side package installation is required.

## chess.js 1.4.0

- Rules, move validation and notation
- [Source and build scripts](https://github.com/jhlywa/chess.js/tree/v1.4.0) · [npm archive](https://registry.npmjs.org/chess.js/-/chess.js-1.4.0.tgz)
- Package files `dist/esm/chess.js` and `LICENSE` in [chess](chess/). See the [BSD-2-Clause license](chess/LICENSE).

## Stockfish.js 19.0.2

- Stockfish 19 Lite single-threaded engine running in its own Web Worker, communicating through UCI commands
- [Corresponding source and build scripts](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) · [Download the source archive](https://github.com/nmrugg/stockfish.js/archive/refs/tags/v19.0.2.zip) · [Lite network](https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d)
- [Upstream build instructions](https://github.com/nmrugg/stockfish.js/blob/v19.0.2/README.md) for Emscripten 6.0.9 and `npm run build-single-lite`. See [the upstream release](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2).
- [npm archive](https://registry.npmjs.org/stockfish/-/stockfish-19.0.2.tgz) files `bin/stockfish-19-lite-single.js`, `bin/stockfish-19-lite-single.wasm` and `Copying.txt` in [stockfish](stockfish/). See the [GPLv3 license](stockfish/Copying.txt).

Board artwork and interface icons are original SVG drawings in the extension.
