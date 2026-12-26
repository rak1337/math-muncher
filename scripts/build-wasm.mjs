// Compiles the Rust engine to WebAssembly and places it beside the TypeScript wrapper.
import { execFileSync } from 'node:child_process'
import { copyFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
execFileSync(
  'cargo',
  ['build', '-p', 'omd-wasm', '--release', '--target', 'wasm32-unknown-unknown', '--locked'],
  { cwd: root, stdio: 'inherit' },
)
const out = `${root}packages/math-core/omd.wasm`
copyFileSync(`${root}target/wasm32-unknown-unknown/release/omd_wasm.wasm`, out)
console.log(`omd.wasm ${(statSync(out).size / 1024).toFixed(0)} KiB`)
