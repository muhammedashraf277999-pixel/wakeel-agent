// Test only: names under .test are served by the local fakes. Everything else keeps the real network guard.
const undici = require('undici')
const real = undici.fetch
undici.fetch = (url, init = {}) => {
  const u = new URL(url)
  if (!u.hostname.endsWith('.test')) return real(url, init)
  const { dispatcher, ...rest } = init
  return real(`http://127.0.0.1:${process.env.FAKE_PORT}/${u.hostname}${u.pathname}${u.search}`, rest)
}
