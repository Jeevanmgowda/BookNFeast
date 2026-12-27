// Checks the environment once at startup. Messages name the variable and the rule, never the
// value, so a misconfigured secret does not end up in the logs.
const env = process.env

// errors: a value is set but malformed, so the server refuses API requests until it is fixed.
// warnings: something recommended is missing; the server runs and logs the warning.
function validate() {
  const errors = [],
    warnings = []
  const rule = (ok, message, list = errors) => ok || list.push(message)
  const url = env.DATABASE_URL
  if (url) {
    let parsed
    try {
      parsed = new URL(url)
    } catch {}
    rule(parsed && /^postgres(ql)?:$/.test(parsed.protocol), 'DATABASE_URL must be a postgres:// or postgresql:// URL')
    // Neon and most hosted Postgres need TLS; only a local database may go without it.
    const local = parsed && ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)
    if (parsed && !local && production()) rule(/sslmode=(require|verify-ca|verify-full)/.test(parsed.search), 'DATABASE_URL should include sslmode=require', warnings)
    // Serverless instances each open their own connections; Neon's pooler absorbs them.
    if (parsed && env.VERCEL && /\.neon\.tech$/.test(parsed.hostname)) rule(parsed.hostname.includes('-pooler'), "DATABASE_URL should use Neon's pooled address (host name with -pooler) on Vercel", warnings)
  } else rule(!production(), 'DATABASE_URL is not set: the site shows the setup screen until it is', warnings)
  if (env.BNF_ADMIN_PASSWORD) rule(env.BNF_ADMIN_PASSWORD.length >= 12, 'BNF_ADMIN_PASSWORD must be at least 12 characters')
  if (env.BNF_TOTP_KEY) rule(require('./totp').available(), 'BNF_TOTP_KEY must be 32 bytes, as 64 hex characters or base64 (generate one with: openssl rand -hex 32)')
  else if (production()) warnings.push('BNF_TOTP_KEY is not set: two-step sign-in is unavailable')
  if (env.GROQ_MODEL) rule(/^[\w.\-/:]{1,100}$/.test(env.GROQ_MODEL), 'GROQ_MODEL must be a model name')
  if (env.BNF_FLAGS) rule(/^\s*([a-z-]+=(on|off)\s*(,\s*|$))+$/.test(env.BNF_FLAGS), 'BNF_FLAGS must look like "signup=off,assistant-cloud=on"')
  if (env.LOG_LEVEL) rule(['error', 'warn', 'info', 'debug'].includes(env.LOG_LEVEL), 'LOG_LEVEL must be error, warn, info or debug')
  if (env.PORT) rule(/^\d{2,5}$/.test(env.PORT), 'PORT must be a number')
  return { errors, warnings }
}
// Vercel production, or NODE_ENV=production elsewhere (Render, a VM). Preview deployments count
// as production for these checks: they serve real traffic over the internet.
const production = () => !!env.VERCEL || env.NODE_ENV === 'production'
// Which deployment this is, for logs and /api/ready.
const stage = () => env.VERCEL_ENV || env.BNF_STAGE || (env.NODE_ENV === 'production' ? 'production' : 'development')

// Feature flags: kill switches an operator can flip with one environment variable and a
// redeploy, without a code change. Unknown names are ignored by flag().
const defaults = { signup: true, 'assistant-cloud': true, 'guest-ordering': true }
function flags() {
  const out = { ...defaults }
  for (const part of (env.BNF_FLAGS || '').split(',')) {
    const [k, v] = part.split('=').map((x) => x && x.trim())
    if (k in defaults && (v === 'on' || v === 'off')) out[k] = v === 'on'
  }
  return out
}
const flag = (name) => flags()[name] !== false

module.exports = { validate, production, stage, flags, flag }
