export default {
  commands: {
    example: {
      description: '示例指令',
      usage: '发送一段文本，机器人原样返回。',
      examples: 'example Hello World',
      messages: {
        echo: '你说了：{0}',
        disabled: '该功能已被停用。',
      },
    },
  },
}
