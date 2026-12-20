// Local preview: throwaway Postgres with the sample property, on http://localhost:3000.
// Sign in to /admin/ as "admin" with the local-only password below. Data is gone when it stops.
const sandbox = require('./sandbox')
async function dev() {
  require('./build-ui').build() // rebuild css/guest.css; restart after editing a guest stylesheet
  const pg = await sandbox()
  process.env.BNF_ADMIN_PASSWORD ||= 'local-only-admin-pass'
  const { initialize, getDb } = require('./db')
  await initialize()
  const db = await getDb()
  for (const [name, rows] of Object.entries(require('./fixtures')())) await db.collection(name).insertMany(rows)
  const port = process.env.PORT || 3000
  require('./server').listen(port, () => console.log(`BookNFeast preview on http://localhost:${port}`))
  process.on('SIGINT', () => pg.stop().then(() => process.exit()))
}
dev().catch((e) => {
  console.error(e)
  process.exit(1)
})
