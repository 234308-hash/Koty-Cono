let runtime;

module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  try {
    const query = new URL(req.url,'https://arcade.invalid').searchParams;
    const action = query.get('action') ?? 'status';
    const expectedMethod = ['status','leaderboard','admin'].includes(action) ? 'GET' : 'POST';
    if (req.method !== expectedMethod) {
      res.setHeader('Allow',expectedMethod);
      return res.status(405).json({ error:'Method not allowed.' });
    }
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (req.method === 'POST' && origin && origin !== 'https://' + host && origin !== 'http://' + host) {
      return res.status(403).json({ error:'Unexpected request origin.' });
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error:'Arcade storage is unavailable.' });
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    if (Buffer.byteLength(raw) > 16_000) return res.status(413).json({ error:'Request is too large.' });
    let body;
    try { body = JSON.parse(raw); } catch { return res.status(400).json({ error:'Invalid JSON.' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error:'Invalid request.' });

    runtime ??= createRuntime();
    const service = await runtime;
    const ip = String(req.headers['x-vercel-forwarded-for'] ?? req.socket?.remoteAddress ?? 'unknown').split(',')[0].trim();
    const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
    return res.status(200).json(await service.handle(action,body,{ ip,bearer }));
  } catch (error) {
    if (!error.status || error.status >= 500) console.error('Scoop Quest API:', error.name);
    return res.status(error.status ?? 503).json({ error:error.status ? error.message : 'Arcade service temporarily unavailable.' });
  }
};

async function createRuntime() {
  const { blobDatabase } = await import('../scoop-server/database.mjs');
  const { service, GameError } = await import('../scoop-server/service.mjs');
  const store = require('../store.js');
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const sandbox = process.env.SCOOP_REWARD_SANDBOX === '1' && process.env.VERCEL_ENV !== 'production';
  return service({
    database:blobDatabase(token,sandbox), secret:process.env.SCOOP_SESSION_SECRET ?? token,
    adminSecret:process.env.SCOOP_ADMIN_KEY, sandbox,
    priceCart(items,city) {
      if (!Array.isArray(items) || items.length === 0 || items.length > 40 || !Object.hasOwn(store.cities,city)) throw new GameError(400,'Invalid basket.');
      const clean = store.normalize(items);
      if (!clean.length || items.some(line => !line || !store.find(line.id) || !Number.isInteger(line.qty) || line.qty < 1 || line.qty > 12)) throw new GameError(400,'Invalid basket item.');
      return store.calculate(clean,{ city });
    }
  });
}
