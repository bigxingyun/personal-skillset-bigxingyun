// Node 24+, system tar. Read trusted local npm archives without executing package code.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    source: { type: 'string' }, installed: { type: 'string' },
    check: { type: 'string', multiple: true }, absent: { type: 'string', multiple: true },
    download: { type: 'string' }, integrity: { type: 'string' }
  }
})
if (positionals.length !== 1 || (values.absent && !values.installed)) {
  throw Error('Usage: node verify-package.mjs ARCHIVE [--source DIR] [--installed DIR [--absent MODULE]] [--check FILE] [--download TGZ] [--integrity SHA512_SRI]')
}

const archive = resolve(positionals[0])
const tar = (...args) => execFileSync('tar', args, { maxBuffer: 32 * 1024 * 1024, windowsHide: true })
const listing = tar('-tf', archive).toString().trimEnd().split(/\r?\n/)
const files = new Set(listing)
if (files.size !== listing.length || listing.some(p => !p.startsWith('package/') || p.includes('\\') || p.split('/').includes('..')))
  throw Error('Unexpected or duplicate npm archive paths')
const read = file => {
  const path = 'package/' + file
  if (!files.has(path)) throw Error('Missing archive file: ' + file)
  return tar('-xOf', archive, path)
}
const parse = bytes => JSON.parse(bytes.toString().replace(/^\uFEFF/, ''))
const pkg = parse(read('package.json'))
if (!pkg.name || !pkg.version) throw Error('Missing package name or version')
const rootExport = pkg.exports?.['.'] ?? pkg.exports
const entry = pkg.main ?? (typeof rootExport === 'string' ? rootExport : rootExport?.import ?? rootExport?.default)
if (typeof entry !== 'string') throw Error('Expected main or a simple ESM root export')
const normalize = name => name.replace(/^\.\//, '')
const checks = new Set([entry, pkg.types, rootExport?.types, rootExport?.default, rootExport?.import,
  typeof rootExport === 'string' ? rootExport : undefined, ...(values.check ?? [])]
  .filter(value => typeof value === 'string').map(normalize))
const dirs = [values.source, values.installed].filter(Boolean).map(dir => realpathSync(dir))
function local(dir, file) {
  const path = realpathSync(join(dir, file))
  const rel = relative(dir, path)
  if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) throw Error('File outside package: ' + file)
  return readFileSync(path)
}
function identity(other, where) {
  if (other.name !== pkg.name || other.version !== pkg.version)
    throw Error('Package name/version mismatch in ' + where)
}
for (const dir of dirs) {
  const manifest = parse(local(dir, 'package.json'))
  identity(manifest, dir)
  for (const field of ['type', 'main', 'types', 'exports']) {
    // Order matters for conditional exports.
    if (JSON.stringify(manifest[field]) !== JSON.stringify(pkg[field])) throw Error('Manifest differs: ' + field + ' in ' + dir)
  }
}
if (values.source && existsSync(join(values.source, 'package-lock.json'))) {
  const lock = parse(local(dirs[0], 'package-lock.json'))
  identity(lock, 'package-lock.json')
  if (lock.packages?.['']) identity(lock.packages[''], 'lockfile root')
}
for (const file of checks) {
  const content = read(file)
  for (const dir of dirs) {
    if (!content.equals(local(dir, file))) throw Error('Bytes differ: ' + join(dir, file))
  }
  console.log(file, createHash('sha256').update(content).digest('hex'))
}
if (values.absent) {
  const req = createRequire(realpathSync(join(values.installed, normalize(entry))))
  for (const name of values.absent) {
    try {
      const hit = req.resolve(name)
      throw Error('Expected absent module ' + name + ', resolved to ' + hit)
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error
    }
  }
}
async function digest(path) {
  const sha256 = createHash('sha256'), sha512 = createHash('sha512')
  for await (const chunk of createReadStream(path)) {
    sha256.update(chunk)
    sha512.update(chunk)
  }
  return { sha256: sha256.digest('hex'), integrity: 'sha512-' + sha512.digest('base64') }
}
const hash = await digest(archive)
if (values.integrity !== undefined && values.integrity !== hash.integrity) throw Error('Registry integrity mismatch')
if (values.download) {
  if (realpathSync(values.download) === realpathSync(archive)) throw Error('Use a separate downloaded file')
  if ((await digest(values.download)).sha256 !== hash.sha256) throw Error('Downloaded archive differs')
}
console.log(JSON.stringify({ name: pkg.name, version: pkg.version, files: files.size, ...hash }, null, 2))
