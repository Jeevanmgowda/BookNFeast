// Unit tests for pure logic: no database, no server. Run with: node --test backend/test-unit.js
const test = require('node:test')
const assert = require('node:assert/strict')
const { randomBytes } = require('crypto')
const totp = require('./totp')
const config = require('./config')
const { redact } = require('./logger')
const { where } = require('./db')
const { check, clean, number } = require('./actions')

test('TOTP matches the RFC 6238 SHA-1 test vectors (6 digits)', () => {
  const secret = totp.base32(Buffer.from('12345678901234567890'))
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']])
    assert.equal(totp.code(secret, Math.floor(seconds / 30)), code)
})
test('base32 round-trips and ignores spaces and case', () => {
  const buf = randomBytes(20)
  const s = totp.base32(buf)
  assert.match(s, /^[A-Z2-7]+$/)
  assert.deepEqual(totp.unbase32(s.toLowerCase().replace(/(.{4})/g, '$1 ')), buf)
  assert.throws(() => totp.unbase32('not base32!'))
})
test('verify accepts one step of drift, refuses replays and bad input', () => {
  const secret = totp.newSecret()
  const now = Date.now(),
    step = totp.stepAt(now)
  assert.equal(totp.verify(secret, totp.code(secret, step - 1), -1, now), step - 1)
  assert.equal(totp.verify(secret, totp.code(secret, step + 1), -1, now), step + 1)
  assert.equal(totp.verify(secret, totp.code(secret, step + 2), -1, now), null)
  assert.equal(totp.verify(secret, totp.code(secret, step), step, now), null)
  for (const bad of ['', '12345', '1234567', 'abcdef', null, undefined, {}]) assert.equal(totp.verify(secret, bad, -1, now), null)
})
test('secrets are sealed with AES-256-GCM and tampering is detected', () => {
  const saved = process.env.BNF_TOTP_KEY
  try {
    delete process.env.BNF_TOTP_KEY
    assert.equal(totp.available(), false)
    process.env.BNF_TOTP_KEY = randomBytes(32).toString('base64')
    assert.equal(totp.available(), true)
    const secret = totp.newSecret()
    const sealed = totp.seal(secret)
    assert.notEqual(sealed, totp.seal(secret), 'a fresh IV each time')
    assert.equal(totp.open(sealed), secret)
    const [iv, tag, data] = sealed.split('.')
    const flipped = Buffer.from(data, 'base64')
    flipped[0] ^= 1
    assert.throws(() => totp.open([iv, tag, flipped.toString('base64')].join('.')))
  } finally {
    if (saved === undefined) delete process.env.BNF_TOTP_KEY
    else process.env.BNF_TOTP_KEY = saved
  }
})
test('recovery codes are unique and hash the same however they are typed', () => {
  const { codes, hashes } = totp.recoveryCodes()
  assert.equal(new Set(codes).size, 8)
  assert.match(codes[0], /^[a-z2-7]{5}-[a-z2-7]{5}$/)
  assert.equal(totp.digest(codes[0].toUpperCase().replace('-', ' ')), hashes[0])
})
test('settings: malformed values are errors, missing recommended ones are warnings', () => {
  const keys = ['DATABASE_URL', 'BNF_TOTP_KEY', 'BNF_FLAGS', 'VERCEL', 'NODE_ENV', 'LOG_LEVEL', 'BNF_ADMIN_PASSWORD']
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  const set = (o) => {
    for (const k of keys) delete process.env[k]
    Object.assign(process.env, o)
  }
  try {
    set({})
    assert.deepEqual(config.validate(), { errors: [], warnings: [] })
    set({ VERCEL: '1', DATABASE_URL: 'postgresql://u:p@ep-x.us-east-1.aws.neon.tech/db' })
    const v = config.validate()
    assert.deepEqual(v.errors, [])
    assert.equal(v.warnings.length, 3, JSON.stringify(v)) // sslmode, pooler, BNF_TOTP_KEY
    set({ DATABASE_URL: 'http://x', BNF_ADMIN_PASSWORD: 'short', LOG_LEVEL: 'loud', BNF_FLAGS: 'signup' })
    assert.equal(config.validate().errors.length, 4)
  } finally {
    set(Object.fromEntries(Object.entries(saved).filter(([, v]) => v !== undefined)))
  }
})
test('feature flags default on and accept only known names', () => {
  const saved = process.env.BNF_FLAGS
  try {
    delete process.env.BNF_FLAGS
    assert.deepEqual(config.flags(), { signup: true, 'assistant-cloud': true, 'guest-ordering': true })
    process.env.BNF_FLAGS = ' signup=off , unknown=off, guest-ordering=on'
    assert.equal(config.flag('signup'), false)
    assert.equal(config.flag('guest-ordering'), true)
    assert.equal(config.flag('unknown'), true)
  } finally {
    if (saved === undefined) delete process.env.BNF_FLAGS
    else process.env.BNF_FLAGS = saved
  }
})
test('logs mask secrets and personal data, trim long text, keep error details', () => {
  const r = redact({ user: { password: 'x', recovery: ['a'], email: 'e' }, authorization: 'Bearer t', ok: 1, note: 'n'.repeat(600) })
  assert.deepEqual(r.user, { password: '[redacted]', recovery: '[redacted]', email: '[redacted]' })
  assert.equal(r.authorization, '[redacted]')
  assert.equal(r.note.length, 501)
  const e = redact(Object.assign(Error('boom'), { code: '57P01', status: 503 }))
  assert.equal(e.message, 'boom')
  assert.equal(e.code, '57P01')
})
test('where() writes field names as literals and values as parameters', () => {
  const params = []
  const sql = where({ token: 'abc', expires: { $gt: new Date(0) }, party: 2, status: { $in: ['a', 'b'] } }, params)
  assert.match(sql, /doc->>'token' = \$1/)
  assert.match(sql, /\(doc->>'expires'\)::timestamptz > \$2::timestamptz/)
  assert.match(sql, /doc->>'party' = \$3/)
  assert.match(sql, /\$4::jsonb @> jsonb_build_array\(doc->'status'\)/)
  assert.match(sql, /doc->>'status' = ANY\(\$5::text\[\]\)/)
  assert.match(sql, /doc @> \$6::jsonb/)
  assert.deepEqual(JSON.parse(params[5]), { token: 'abc', party: 2 })
  assert.ok(!sql.includes('abc'))
})
test('where() refuses field names that are not plain identifiers', () => {
  for (const bad of ["x'; DROP TABLE users; --", 'a.b', '1abc', 'a b', ''])
    assert.throws(() => where({ [bad]: 'v' }, []), /Unsupported field name/)
  assert.throws(() => where({ a: { $where: 'x' } }, []), /Unsupported filter/)
})
test('input helpers: check, clean and number', () => {
  assert.throws(() => check(false, 'no', 409), (e) => e.status === 409)
  assert.equal(clean('  hi '), 'hi')
  for (const bad of ['', '   ', 'x'.repeat(101), 5, null, {}]) assert.throws(() => clean(bad))
  assert.equal(number('7'), 7)
  for (const bad of ['0', '101', '1.5', '-2', 'abc']) assert.throws(() => number(bad))
})
