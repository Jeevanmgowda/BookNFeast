// Launch a throwaway local Postgres for demos and integration tests only.
const fs = require('fs')
const os = require('os')
const path = require('path')
async function sandbox() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bnf-pg-'))
  const port = 20000 + Math.floor(Math.random() * 20000)
  const pg = new EmbeddedPostgres({ databaseDir: dir, port, user: 'postgres', password: 'sandbox', persistent: false, onLog: () => {} })
  await pg.initialise()
  await pg.start()
  process.env.DATABASE_URL = `postgres://postgres:sandbox@127.0.0.1:${port}/postgres`
  process.env.BNF_SANDBOX = 'true'
  process.env.GROQ_API_KEY = ''
  return { stop: () => pg.stop() }
}
module.exports = sandbox
if (require.main === module)
  sandbox().then(async (pg) => {
    const { initialize } = require('./db')
    await initialize('demo')
    require('./server').listen(3100, '127.0.0.1', () => console.log('Demo http://127.0.0.1:3100'))
    process.on('SIGINT', async () => {
      await pg.stop()
      process.exit()
    })
  })
