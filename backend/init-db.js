const { initialize, close } = require('./db')
;(async () => {
  for (const mode of ['live', 'demo']) {
    await initialize(mode)
    console.log(mode, 'ready')
  }
})()
  .catch((e) => {
    console.error(
      'Initialization failed',
      e.name,
      e.code || 'Check BNF_MONGO_URI, BNF_ADMIN_PASSWORD and Atlas access',
    )
    process.exitCode = 1
  })
  .finally(close)
