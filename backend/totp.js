// Two-step sign-in with authenticator-app codes (TOTP, RFC 6238: HMAC-SHA1, 30-second steps,
// 6 digits), built on Node's crypto so no dependency is added.
// Secrets are stored encrypted (AES-256-GCM) under BNF_TOTP_KEY; without that key the server
// does not offer two-step sign-in at all, so a secret is never stored in plain text.
const { createHmac, createCipheriv, createDecipheriv, randomBytes, createHash, timingSafeEqual } = require('crypto')

const STEP = 30
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function base32(buf) {
  let bits = 0,
    value = 0,
    out = ''
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits) out += ALPHABET[(value << (5 - bits)) & 31]
  return out
}
function unbase32(s) {
  let bits = 0,
    value = 0
  const out = []
  for (const c of s.replace(/[\s=]/g, '').toUpperCase()) {
    const i = ALPHABET.indexOf(c)
    if (i < 0) throw Error('Bad base32')
    value = (value << 5) | i
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}
// The code for one 30-second step.
function code(secret, step) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const h = createHmac('sha1', unbase32(secret)).update(counter).digest()
  const o = h[h.length - 1] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}
const stepAt = (ms = Date.now()) => Math.floor(ms / 1000 / STEP)
// Accepts the current step and one either side (clock drift). Returns the matching step, so the
// caller can refuse any step at or before the last one used (no replay of a seen code).
function verify(secret, input, lastStep = -1, ms = Date.now()) {
  const given = String(input || '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(given)) return null
  const now = stepAt(ms)
  for (const s of [now - 1, now, now + 1])
    if (s > lastStep && timingSafeEqual(Buffer.from(code(secret, s)), Buffer.from(given))) return s
  return null
}
const newSecret = () => base32(randomBytes(20))

function key() {
  const raw = process.env.BNF_TOTP_KEY || ''
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64')
  return buf.length === 32 ? buf : null
}
const available = () => !!key()
function seal(secret) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([c.update(secret, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.')
}
function open(sealed) {
  const [iv, tag, data] = sealed.split('.').map((s) => Buffer.from(s, 'base64'))
  const d = createDecipheriv('aes-256-gcm', key(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(data), d.final()]).toString('utf8')
}
// Recovery codes: shown once, stored as SHA-256 hashes, each usable once.
const digest = (s) => createHash('sha256').update(String(s).replace(/[\s-]/g, '').toLowerCase()).digest('hex')
function recoveryCodes(n = 8) {
  const codes = Array.from({ length: n }, () => {
    const s = base32(randomBytes(7)).slice(0, 10).toLowerCase()
    return s.slice(0, 5) + '-' + s.slice(5)
  })
  return { codes, hashes: codes.map(digest) }
}
const uri = (username, secret) =>
  `otpauth://totp/${encodeURIComponent('BookNFeast:' + username)}?secret=${secret}&issuer=BookNFeast&algorithm=SHA1&digits=6&period=${STEP}`

module.exports = { code, verify, stepAt, newSecret, available, seal, open, recoveryCodes, digest, uri, base32, unbase32 }
