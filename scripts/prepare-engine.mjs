import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const packageRoot = dirname(require.resolve('stockfish/package.json'))
const destination = fileURLToPath(new URL('../public/engine/', import.meta.url))
const { version } = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'))
if (version !== '19.0.0') throw new Error('Revisa los archivos y la fuente correspondiente antes de actualizar Stockfish.')
await mkdir(destination, { recursive: true })
for (const filename of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  await copyFile(join(packageRoot, 'bin', filename), join(destination, filename))
}
await copyFile(join(packageRoot, 'Copying.txt'), join(destination, 'COPYING.txt'))
await writeFile(join(destination, 'SOURCE.txt'), [
  'Stockfish.js 19.0.0 — unmodified lite single-threaded build.',
  'Copyright Stockfish developers, Nathan Rugg and contributors. GPL-3.0.',
  'Corresponding npm gitHead source and build instructions: https://github.com/nmrugg/stockfish.js/tree/54fde71d90c7c403964f6cacef48f7bbec495df1',
  'Source archive: https://github.com/nmrugg/stockfish.js/archive/54fde71d90c7c403964f6cacef48f7bbec495df1.tar.gz',
  'Build: node build.js --single-threaded --lite',
  'License: COPYING.txt',
  '',
].join('\n'))
console.log('Stockfish 19 Lite preparado (JS + WASM: 1.81 MB).')
