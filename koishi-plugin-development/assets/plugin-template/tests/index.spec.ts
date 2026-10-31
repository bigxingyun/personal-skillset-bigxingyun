import { Context } from 'koishi'
import mock from '@koishijs/plugin-mock'

// 安装测试依赖：
// npm i mocha chai @koishijs/plugin-mock @koishijs/plugin-database-memory @types/mocha @types/chai -D
import * as plugin from '../src'

const app = new Context()
app.plugin(mock)
app.plugin(plugin)

const client = app.mock.client('123')

before(() => app.start())
after(() => app.stop())

it('echo', async () => {
  await client.shouldReply('example Hello World', '你说了：Hello World')
})

it('unknown command replies nothing', async () => {
  await client.shouldNotReply('not-a-command')
})
