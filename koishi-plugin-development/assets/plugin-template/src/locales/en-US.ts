export default {
  commands: {
    example: {
      description: 'Example command',
      usage: 'Send a text and the bot echoes it back.',
      examples: 'example Hello World',
      messages: {
        echo: 'You said: {0}',
        disabled: 'This feature is disabled.',
      },
    },
  },
}
