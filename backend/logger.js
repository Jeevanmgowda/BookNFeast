// Structured logs: one JSON object per line on stdout/stderr, which Vercel (and Render) collect
// and let you search. Fields that could carry secrets or personal data are masked before
// anything is written.
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 }
const SECRET = /pass(word)?|secret|token|cookie|authorization|otp|hash|totp|recovery|database_url|api[_-]?key|phone|email/i

function redact(value, depth = 0) {
  if (value == null || typeof value !== 'object') return typeof value === 'string' && value.length > 500 ? value.slice(0, 500) + '…' : value
  if (depth > 4) return '[…]'
  if (value instanceof Error) return { name: value.name, message: value.message, code: value.code, status: value.status, stack: value.stack?.split('\n').slice(0, 8).join('\n') }
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1))
  const out = {}
  for (const [k, v] of Object.entries(value)) out[k] = SECRET.test(k) ? '[redacted]' : redact(v, depth + 1)
  return out
}
function log(level, msg, fields = {}) {
  const limit = LEVELS[process.env.LOG_LEVEL] ?? LEVELS.info
  if (LEVELS[level] > limit) return
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...redact(fields) })
  ;(level === 'error' || level === 'warn' ? console.error : console.log)(line)
}
module.exports = {
  redact,
  error: (msg, f) => log('error', msg, f),
  warn: (msg, f) => log('warn', msg, f),
  info: (msg, f) => log('info', msg, f),
  debug: (msg, f) => log('debug', msg, f),
}
