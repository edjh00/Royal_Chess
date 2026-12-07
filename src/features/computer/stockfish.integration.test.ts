import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { difficulties, type Difficulty } from './difficulty'
import { searchPosition, type EngineMove, type EngineWorker } from './stockfish'

const require = createRequire(import.meta.url)
const enginePath = join(dirname(require.resolve('stockfish/package.json')), 'bin/stockfish-19-lite-single.js')

it.each(Object.keys(difficulties) as Difficulty[])('real Stockfish returns a legal reply at %s', async difficulty => {
  const game = new Chess()
  game.move('e4')
  const move = await new Promise<EngineMove>((resolve, reject) => {
    searchPosition({ game, difficulty, onThinking: () => {}, onMove: resolve, onError: message => reject(new Error(message)) }, () => {
      const process = spawn(globalThis.process.execPath, [enginePath], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
      const lines = createInterface({ input: process.stdout })
      const worker: EngineWorker = {
        onmessage: null, onerror: null, onmessageerror: null,
        postMessage: command => { process.stdin.write(`${command}\n`) },
        terminate: () => { lines.close(); process.kill() },
      }
      lines.on('line', data => worker.onmessage?.call(worker as Worker, { data } as MessageEvent))
      process.on('error', () => worker.onerror?.call(worker as Worker, {} as ErrorEvent))
      process.stdin.on('error', () => worker.onerror?.call(worker as Worker, {} as ErrorEvent))
      return worker
    })
  })
  expect(game.move(move)).toBeTruthy()
  expect(game.turn()).toBe('w')
}, 40000)
