import { Context, Schema } from 'koishi'

import enUS from './locales/en-US'
import zhCN from './locales/zh-CN'

export const name = 'example'

export const usage = '这是一个示例插件，演示 Koishi 插件的标准写法。'

// 需要数据库时取消注释（并要求用户安装数据库插件）：
// export const inject = ['database']

export interface Config {
  enabled: boolean
  limit: number
}

export const Config: Schema<Config> = Schema.object({
  enabled: Schema.boolean().default(true).description('是否启用该插件'),
  limit: Schema.natural().default(5).description('单次最多处理的条数'),
})

export function apply(ctx: Context, config: Config) {
  // 1. 注册本地化文本
  ctx.i18n.define('zh-CN', zhCN)
  ctx.i18n.define('en-US', enUS)

  // 2. 注册指令（所有副作用都挂在 ctx 上，插件卸载时自动回收）
  ctx.command('example <text:text>', '示例指令')
    .action(({ session }, text) => {
      // Argv.session 在类型上是可选的（指令也可以被 API 直接执行）
      if (!session) return
      if (!config.enabled) return session.text('.disabled')
      return session.text('.echo', [text])
    })

  // 3. 异步初始化放进 ready 事件
  ctx.on('ready', () => {
    ctx.logger('example').info('plugin ready')
  })

  // 4. 需要后台任务时使用 ctx.setInterval（卸载时自动清理）
  // ctx.setInterval(() => ctx.logger('example').debug('tick'), 60_000)
}
