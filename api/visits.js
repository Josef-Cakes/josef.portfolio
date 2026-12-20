// Server-only Vercel function. Redis credentials never enter the browser bundle.
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
const VISIT_KEY = 'portfolio:visits:v1';
const SESSION_TTL = 86400;
const RATE_WINDOW = 60;
const RATE_LIMIT = 30;
const VISIT_SCRIPT = `
  if redis.call('EXISTS', KEYS[2]) == 1 then
    return tonumber(redis.call('GET', KEYS[1]) or '0')
  end
  local attempts = redis.call('INCR', KEYS[3])
  if attempts == 1 then redis.call('EXPIRE', KEYS[3], ARGV[2]) end
  if attempts > tonumber(ARGV[3]) then return -1 end
  redis.call('SET', KEYS[2], '1', 'NX', 'EX', ARGV[1])
  return redis.call('INCR', KEYS[1])
`;
const sessionPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validSessionId(id) {
  return typeof id === 'string' && sessionPattern.test(id);
}

export async function countVisit(id, { url, token, clientIp, fetcher = fetch } = {}) {
  if (!validSessionId(id)) throw new Error('Invalid session');
  if (!url || !token) throw new Error('Counter is not configured');
  // Store only a short-lived keyed hash for rate limiting; never store a raw IP.
  if (typeof clientIp !== 'string' || !isIP(clientIp)) throw new Error('Client address unavailable');
  const bucket = createHmac('sha256', token).update('visits-rate:' + new Date().toISOString().slice(0,10) + ':' + clientIp).digest('hex');
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:') throw new Error('Invalid counter endpoint');
  const result = await fetcher(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(['EVAL', VISIT_SCRIPT, '3', VISIT_KEY, `${VISIT_KEY}:session:${id}`, `${VISIT_KEY}:rate:${bucket}`, String(SESSION_TTL), String(RATE_WINDOW), String(RATE_LIMIT)]),
    signal: AbortSignal.timeout(3500),
  });
  if (!result.ok) throw new Error('Counter service unavailable');
  const payload = await result.json();
  if (!Number.isSafeInteger(payload.result) || payload.result < -1) throw new Error('Invalid counter result');
  return payload.result;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  // Reject cross-origin traffic; still an approximate visit metric, not bot-proof analytics.
  const origin = req.headers.origin;
  const host = req.headers.host;
  try {
    if (req.headers['sec-fetch-site'] === 'cross-site' || !origin || new URL(origin).host !== host) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
  } catch {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  if (process.env.VERCEL_ENV === 'preview') return res.status(503).json({error:'Visit counter disabled in previews'});
  if (Number(req.headers['content-length']) > 256) return res.status(413).json({error:'Request too large'});
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { return res.status(400).json({ error: 'Invalid request' }); }
  if (!validSessionId(body?.sessionId)) return res.status(400).json({ error: 'Invalid session' });
  try {
    const visits = await countVisit(body.sessionId, {
      url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
      clientIp: typeof req.headers['x-vercel-forwarded-for'] === 'string' ? req.headers['x-vercel-forwarded-for'].split(',')[0].trim() : req.socket?.remoteAddress,
    });
    if (visits === -1) return res.status(429).json({error:'Too many requests'});
    return res.status(200).json({ visits });
  } catch {
    return res.status(503).json({ error: 'Visit count unavailable' });
  }
}
