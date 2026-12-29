// Node 24+. Read-only host identity and installed module paths; never import plugin code.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

if (process.argv.includes('--help')) {
  console.log('Usage: node inspect-host.mjs [HOST_DIR] (or set CHATLUNA_V2_DIR)')
  process.exit(0)
}
const input = process.argv[2] || process.env.CHATLUNA_V2_DIR
if (!input || process.argv.length > 3) throw Error('Specify the target host directory or CHATLUNA_V2_DIR')
const root = realpathSync(resolve(input))
const manifestPath = join(root, 'package.json')
if (!existsSync(manifestPath)) throw Error('Target has no package.json: ' + root)
const json = file => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const pkg = json(manifestPath)
const req = createRequire(manifestPath)
const source = ['packages/cli/launcher/package.json','packages/runtime/koishi/src','chatluna.template.yml']
const isSource = source.every(file => existsSync(join(root, file)))
const stampPath = join(root, 'release-stamp.json')
let commit, committedAt, gitCommit
if (existsSync(stampPath)) {
  const stamp = json(stampPath)
  if (typeof stamp.commit === 'string' && /^[a-f0-9]{7,64}$/i.test(stamp.commit)) commit = stamp.commit
  if (typeof stamp.committedAt === 'string' && !Number.isNaN(Date.parse(stamp.committedAt))) committedAt = stamp.committedAt
}
let gitStatus = 'unavailable-or-not-repository'
try {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf8', stdio: ['ignore','pipe','ignore'], timeout: 3000, windowsHide: true
  }).trim()
  const top = realpathSync(git('rev-parse', '--show-toplevel'))
  if (top === root) {
    const result = git('rev-parse', 'HEAD')
    if (/^[a-f0-9]{40,64}$/i.test(result)) { gitCommit = result; gitStatus = 'verified' }
  } else gitStatus = 'parent-repository-not-host'
} catch {}
function inspect(id) {
  let entry
  try { entry = req.resolve(id) } catch {}
  let file
  try { file = req.resolve(id + '/package.json') } catch {}
  if (!file && entry) {
    let dir = dirname(entry)
    while (true) {
      const candidate = join(dir, 'package.json')
      if (existsSync(candidate)) {
        try { if (json(candidate).name === id) { file = candidate; break } } catch {}
      }
      const parent = dirname(dir)
      if (dir === parent) break
      dir = parent
    }
  }
  if (!file) return { id, resolved: false, entry, note: 'require.resolve did not locate manifest; inspect exports/actual ESM loading' }
  const data = json(file)
  return { id, resolved: Boolean(entry), version: data.version, manifest: realpathSync(file), entry: entry && realpathSync(entry) }
}
const modules = ['chatluna','cordis','@chatluna/core','@chatluna/runtime-koishi','@chatluna/runtime-config','@chatluna/ui-server','@chatluna/tool','@satorijs/core','koishi','koishi-plugin-adapter-onebot'].map(inspect)
const recognized = isSource || pkg.name === '@chatluna/root' || modules.some(m => m.id === 'chatluna' && m.resolved)
if (!recognized) throw Error('Not a recognized v2 source or installed host: ' + root)
console.log(JSON.stringify({
  root, node: process.version, platform: process.platform, arch: process.arch,
  kind: isSource ? 'source-workspace' : 'installed-or-built',
  package: { name: pkg.name, version: pkg.version, packageManager: pkg.packageManager, engines: pkg.engines },
  release: { gitStatus, gitCommit, commit, committedAt, mismatch: gitCommit && commit ? !gitCommit.startsWith(commit) : undefined, identified: Boolean(gitCommit || commit) },
  presence: Object.fromEntries(['chatluna.yml','cordis.yml','packages/cli/launcher/lib/bin.js','node_modules'].map(k=>[k,existsSync(join(root,k))])),
  modules
}, null, 2))
