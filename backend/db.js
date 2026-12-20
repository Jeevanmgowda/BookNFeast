const { MongoClient } = require('mongodb')
const bcrypt = require('bcryptjs')
const { randomUUID } = require('crypto')
require('dotenv').config({ path: require('path').join(__dirname, '.env') })
let connection
async function getDb(mode) {
  if (!['live', 'demo'].includes(mode)) throw Error('Invalid mode')
  // Never default to the legacy database.
  const uri = process.env.BNF_MONGO_URI
  if (!uri) throw Error('Set BNF_MONGO_URI first')
  connection ||= new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }).connect().catch((e) => {
    connection = null
    throw e
  })
  return (await connection).db('booknfeast_' + mode)
}
async function close() {
  if (connection) await (await connection).close()
  connection = null
}
const indexes = {
  users: { username: 1 },
  sessions: { token: 1 },
  rooms: { number: 1 },
  tables: { number: 1 },
  menuItems: { name: 1 },
  bookings: { id: 1 },
  orders: { id: 1 },
  claims: { slot: 1 },
  drafts: { id: 1 },
  activity: { id: 1 },
  guests: { id: 1 },
  staff: { id: 1 },
  reservations: { id: 1 },
}
async function initialize(mode) {
  const db = await getDb(mode)
  for (const [name, keys] of Object.entries(indexes))
    await db.collection(name).createIndex(keys, { unique: true })
  for (const name of ['sessions', 'drafts'])
    await db.collection(name).createIndex({ expires: 1 }, { expireAfterSeconds: 0 })
  for (const [name, key] of [
    ['bookings', 'checkIn'],
    ['orders', 'completedAt'],
    ['reservations', 'date'],
    ['claims', 'bookingId'],
  ])
    await db.collection(name).createIndex({ [key]: 1 })
  if (mode === 'live') {
    const password = process.env.BNF_ADMIN_PASSWORD
    if (!(await db.collection('users').findOne({ username: 'admin' }))) {
      if (!password || password.length < 12)
        throw Error('Set BNF_ADMIN_PASSWORD (12+ characters) before live initialization')
      await db
        .collection('users')
        .insertOne({
          id: randomUUID(),
          username: 'admin',
          role: 'manager',
          hash: await bcrypt.hash(password, 12),
        })
    }
  } else if (!(await db.collection('rooms').countDocuments())) {
    const data = require('./demo')()
    await db.client.withSession((s) =>
      s.withTransaction(async () => {
        for (const [name, rows] of Object.entries(data))
          if (rows.length) await db.collection(name).insertMany(rows, { session: s })
      }),
    )
  }
  await db.command({ ping: 1 })
  await db.collection('rooms').findOne({}, { projection: { _id: 1 } })
}
module.exports = { getDb, initialize, close }
