import Schema from 'schemastery'

export const name = 'chatluna-v2-greet'
export const Config = Schema.object({
  greeting: Schema.string().default('你好').description('问候语')
})
export const inject = ['koishi']

export function apply(ctx, config) {
  ctx.command('v2-greet', '发送问候语', { owner: name }).action(() => config.greeting)
}
