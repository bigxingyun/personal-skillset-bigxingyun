// Node 24+. Execute a trusted native command plugin with the target host's patched runtime.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [host, entry, input, ...args] = process.argv.slice(2)
const both = args.includes('--both')
const png = args.includes('--png')
const rest = args.filter(arg => arg !== '--both' && arg !== '--png')
const expected = png ? undefined : rest.shift()
const configPath = rest.shift()
if (!host || !entry || !input?.startsWith('/') || (!png && expected === undefined) || rest.length) {
  throw Error('Usage: node smoke-command.mjs HOST_DIR ENTRY_JS "/command args" (EXPECTED_TEXT | --png) [CONFIG_JSON_FILE] [--both]')
}
const req = createRequire(resolve(host, 'package.json'))
const load = (id) => import(pathToFileURL(req.resolve(id)))
const { Context } = await load('cordis')
const { Session } = await load('@satorijs/core')
const { default: Loader } = await load('@cordisjs/plugin-loader')
const Encoder = png ? (await load('koishi-plugin-adapter-onebot')).OneBotMessageEncoder : undefined
const pluginUrl = pathToFileURL(resolve(entry)).href
const config = configPath ? JSON.parse(readFileSync(configPath, 'utf8').replace(/^\uFEFF/, '')) : {}
const ctx = new Context()
const dir = mkdtempSync(join(tmpdir(), 'v2-command-'))
ctx.baseUrl = pathToFileURL(dir).href + '/'
process.chdir(dir)
const sent = []
async function checkPng(elements) {
  assert.equal(elements.length, 1, 'Expected a single image')
  const [image] = elements
  assert.ok(image.type === 'img', 'Expected img, check if the plugin fell back to text')
  const src = image.attrs.src
  const prefix = 'data:image/png;base64,'
  assert.ok(typeof src === 'string' && src.startsWith(prefix), 'Expected inline PNG')
  const payload = src.slice(prefix.length)
  const bytes = Buffer.from(payload, 'base64')
  assert.ok(bytes.length >= 33 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
    bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.readUInt32BE(16) && bytes.readUInt32BE(20) &&
    bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082', 'Invalid PNG header, dimensions or end')
  // Exercise the installed adapter without creating a live bot or flushing its message queue.
  const encoder = Object.create(Encoder.prototype)
  encoder.children = []
  encoder.stack = [{ type: 'message', author: {}, children: [] }]
  await encoder.visit(image)
  const [segment] = encoder.children
  assert.ok(encoder.children.length === 1 && segment.type === 'image' &&
    segment.data.file === 'base64://' + bytes.toString('base64'), 'OneBot image bytes changed')
  console.log('PNG', bytes.readUInt32BE(16), 'x', bytes.readUInt32BE(20), bytes.length, 'bytes')
}
const bot = {
  ctx, platform: 'onebot', selfId: '10000',
  async sendMessage(channel, elements) {
    if (png) await checkPng(elements)
    else assert.ok(elements.map(el => el.attrs.content ?? el.toString()).join('') === expected,
      'Unexpected reply text (content omitted)')
    sent.push(channel)
    return ['m1']
  }
}
async function dispatch(direct) {
  const id = direct ? 'c1' : 'group'
  const before = sent.length
  const session = new Session(bot, {
    type: 'message', selfId: bot.selfId, platform: bot.platform, user: { id: 'u1' },
    channel: { id, type: direct ? 1 : 0 }, ...(!direct && { guild: { id } }),
    message: { id: 'test-' + sent.length }
  })
  session.content = input
  await new Promise((done, fail) => {
    const timer = setTimeout(() => { off(); fail(Error('Middleware timed out')) }, 5000)
    const off = ctx.on('middleware', current => {
      if (current.id !== session.id) return
      clearTimeout(timer)
      off()
      done()
    })
    ctx.emit('message', session)
  })
  assert.deepEqual(sent.slice(before), [id], 'Expected exactly one matching reply in ' + id)
}
try {
  await ctx.plugin((await load('@cordisjs/plugin-logger')).default)
  await ctx.plugin(Loader, { baseUrl: ctx.baseUrl })
  await ctx.plugin((await load('@cordisjs/plugin-database')).default)
  await ctx.plugin((await load('koishi')).default, { prefix: ['/'] })
  const names = () => ctx.$commander._commandList.map(item => item.name).sort()
  const baseline = names()
  for (let round = 1; round <= 2; round++) {
    await ctx.loader.root.create({ id: 'probe', name: pluginUrl, config: structuredClone(config) })
    await ctx.loader.await()
    const plugin = ctx.loader.resolve('probe')
    assert.ok(plugin?.fiber, 'Plugin did not load')
    await plugin.fiber.await()
    assert.ok(names().length > baseline.length, 'No new command. Check injection, entry and config.')
    await dispatch(true)
    if (both) await dispatch(false)
    await ctx.loader.root.remove('probe')
    await ctx.loader.await()
    assert.deepEqual(names(), baseline, 'Command registration leaked on unload')
    console.log('Pass ' + round + ': load, ' + (both ? 'private + group' : 'private') + ', unload')
  }
} finally {
  try {
    await ctx.fiber.dispose()
  } finally {
    process.chdir(tmpdir())
    rmSync(dir, { recursive: true, force: true })
  }
}
