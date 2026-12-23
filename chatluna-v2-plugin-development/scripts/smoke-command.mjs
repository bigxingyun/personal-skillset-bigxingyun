// Node 24+. Execute a trusted native command plugin with the target host's patched runtime.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [host, entry, input, expected, configPath] = process.argv.slice(2)
if (!host || !entry || !input?.startsWith('/') || expected === undefined) {
  throw Error('Usage: node smoke-command.mjs HOST_DIR ENTRY_JS /command EXPECTED_TEXT [CONFIG_JSON_FILE]')
}
const req = createRequire(resolve(host, 'package.json'))
const load = (id) => import(pathToFileURL(req.resolve(id)))
const { Context } = await load('cordis')
const { Session } = await load('@satorijs/core')
const { default: Loader } = await load('@cordisjs/plugin-loader')
const pluginUrl = pathToFileURL(resolve(entry)).href
const config = configPath ? JSON.parse(readFileSync(configPath, 'utf8').replace(/^\uFEFF/, '')) : {}
const ctx = new Context()
const dir = mkdtempSync(join(tmpdir(), 'v2-command-'))
ctx.baseUrl = pathToFileURL(dir).href + '/'
process.chdir(dir)
const sent = []
const bot = {
  ctx, platform: 'onebot', selfId: '10000',
  async sendMessage(channel, elements) {
    assert.equal(channel, 'c1')
    sent.push(elements.map(el => el.attrs.content ?? el.toString()).join(''))
    return ['m1']
  }
}
async function dispatch() {
  const session = new Session(bot, {
    type: 'message', selfId: bot.selfId, platform: bot.platform, user: { id: 'u1' },
    channel: { id: 'c1', type: 1 }, message: { id: 'test-' + sent.length }
  })
  session.content = input
  await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(Error('Middleware timed out')), 5000)
    const off = ctx.on('middleware', current => {
      if (current.id !== session.id) return
      clearTimeout(timer)
      off()
      done()
    })
    ctx.emit('message', session)
  })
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
    sent.length = 0
    await dispatch()
    assert.deepEqual(sent, [expected], 'Expected exactly one matching text response')
    await ctx.loader.root.remove('probe')
    await ctx.loader.await()
    assert.deepEqual(names(), baseline, 'Command registration leaked on unload')
    console.log('Pass ' + round + ': load, reply, unload')
  }
} finally {
  try {
    await ctx.fiber.dispose()
  } finally {
    process.chdir(tmpdir())
    rmSync(dir, { recursive: true, force: true })
  }
}
