// Launch an isolated replica set for local demos and integration tests only.
const { MongoMemoryReplSet } = require('mongodb-memory-server-core')
async function sandbox() {
  const rs = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } })
  process.env.BNF_MONGO_URI = rs.getUri()
  process.env.BNF_SANDBOX = 'true'
  process.env.GROQ_API_KEY = ''
  return rs
}
module.exports = sandbox
if (require.main === module)
  sandbox().then(async (rs) => {
    const { initialize } = require('./db')
    await initialize('demo')
    require('./server').listen(3100, '127.0.0.1', () => console.log('Demo http://127.0.0.1:3100'))
    process.on('SIGINT', async () => {
      await rs.stop()
      process.exit()
    })
  })
