// Property clock is Indian Standard Time, with no daylight saving changes.
const now = () => new Date(Date.now() + 19800000).toISOString()
const today = () => now().slice(0, 10)
const add = (d, n) => new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10)
const days = (d, n) => Array.from({ length: n }, (_, i) => add(d, i))
module.exports = { now, today, add, days }
