// Pine cone app: holder + FIFO queue + SSE + auto-timeout + multi-session
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const Fastify = require('fastify');
const fastifyStatic = require('@fastify/static');
const fastifyCors = require('@fastify/cors');
const Redis = require('ioredis');

const PORT = parseInt(process.env.PORT || '8080', 10);
const DEFAULT_SESSION = process.env.DEFAULT_SESSION || 'default';
const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const HOLD_TTL = parseInt(process.env.HOLD_TTL || '60', 10); // seconds
const WATCH_INTERVAL_MS = parseInt(process.env.WATCH_INTERVAL_MS || '3000', 10);

const app = Fastify({ logger: true });
app.register(fastifyCors, { origin: true });
app.register(fastifyStatic, {
    root: path.join(__dirname, 'public'),
    prefix: '/',
});

const redis = new Redis(REDIS_URL);

// --- Keys & helpers ---
const sessionsSetKey = 'sessions'; // set of known session ids
const key = (session, name) => `session:${session}:${name}`;
const holderKey = (s) => key(s, 'holder');         // string: current holder name (with TTL)
const queueKey = (s) => key(s, 'queue');           // list: waiting names
const waitersKey = (s) => key(s, 'waiters');       // set: dedupe who’s queued
const iconKey = (s) => key(s, 'icon');             // string: session icon

async function markSession(session, icon = '🌲') {
    await redis
        .multi()
        .sadd(sessionsSetKey, session)
        .set(iconKey(session), icon)
        .exec();
}

async function sessionExists(session) {
    return (await redis.sismember(sessionsSetKey, session)) === 1;
}

// ensure default session exists
markSession(DEFAULT_SESSION).catch(() => {});

async function getState(session) {
    const [[, holder], [, queue], [, ttl], [, icon]] = await redis
        .multi()
        .get(holderKey(session))
        .lrange(queueKey(session), 0, -1)
        .ttl(holderKey(session))
        .get(iconKey(session))
        .exec();
    // ttl: -2 (no key), -1 (no expire), >=0 seconds left
    const ttlSeconds = typeof ttl === 'number' && ttl >= 0 ? ttl : null;
    const participants = Array.from(
        new Set(clients.get(session)?.values() || [])
    );
    return { session, holder, queue, ttlSeconds, holdTtl: HOLD_TTL, participants, icon: icon || '🌲' };
}

// SSE clients + participants (in-memory)
// Map of session -> Map(res -> name)
const clients = new Map();
function addClient(session, name, res) {
    if (!clients.has(session)) clients.set(session, new Map());
    clients.get(session).set(res, name);
}
function removeClient(session, res) {
    clients.get(session)?.delete(res);
    if (clients.get(session)?.size === 0) clients.delete(session);
}
async function broadcastState(session) {
    const state = await getState(session);
    const payload = `event: state\ndata: ${JSON.stringify(state)}\n\n`;
    const sessionClients = clients.get(session);
    if (sessionClients) {
        for (const res of sessionClients.keys()) res.write(payload);
    }
}

// keep-alive for SSE
setInterval(() => {
    for (const sessionMap of clients.values()) {
        for (const res of sessionMap.keys()) res.write(': ping\n\n');
    }
}, 15000);

// --- Reusable Lua scripts ---
// Release to next (only current holder can release). Sets TTL on new holder.
const releaseScript = `
local holderKey = KEYS[1]
local queueKey = KEYS[2]
local waitersKey = KEYS[3]
local requester = ARGV[1]
local ttl = tonumber(ARGV[2])

local current = redis.call('GET', holderKey)
if not current or current ~= requester then
  return {err="NOT_HOLDER"}
end

local nxt = redis.call('LPOP', queueKey)
if nxt then
  redis.call('SET', holderKey, nxt, 'EX', ttl)
  redis.call('SREM', waitersKey, nxt)
  return nxt
else
  redis.call('DEL', holderKey)
  return ""
end
`;

// Assign next if free (used by watchdog). Sets TTL on new holder.
const assignIfFreeScript = `
local holderKey = KEYS[1]
local queueKey = KEYS[2]
local waitersKey = KEYS[3]
local ttl = tonumber(ARGV[1])

if redis.call('EXISTS', holderKey) == 0 then
  local nxt = redis.call('LPOP', queueKey)
  if nxt then
    redis.call('SET', holderKey, nxt, 'EX', ttl)
    redis.call('SREM', waitersKey, nxt)
    return nxt
  end
end
return ""
`;

// --- Routes ---
// SSE stream
app.get('/events', async (req, reply) => {
    const session = (req.query.session || DEFAULT_SESSION).toString();
    const name = (req.query.name || '').toString();
    if (!(await sessionExists(session))) return reply.code(404).send();
    reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
    });
    reply.raw.flushHeaders();

    addClient(session, name, reply.raw);
    await broadcastState(session);
    req.raw.on('close', async () => {
        removeClient(session, reply.raw);
        try {
            if (name) {
                await Promise.all([
                    redis.srem(waitersKey(session), name),
                    redis.lrem(queueKey(session), 0, name),
                ]);
                const current = await redis.get(holderKey(session));
                if (current === name) {
                    await redis.eval(
                        releaseScript,
                        3,
                        holderKey(session),
                        queueKey(session),
                        waitersKey(session),
                        name,
                        HOLD_TTL
                    );
                }
            }
        } catch (e) {
            req.log.error(e);
        }
        await broadcastState(session);
    });
});

// State (debug)
app.get('/state', async (req, reply) => {
    const session = (req.query.session || DEFAULT_SESSION).toString();
    if (!(await sessionExists(session))) return reply.code(404).send({ error: 'no_session' });
    reply.send(await getState(session));
});

// List sessions
app.get('/sessions', async (_req, reply) => {
    const sessions = await redis.smembers(sessionsSetKey);
    reply.send({ sessions: sessions.sort() });
});

// Create (register) a session id
app.post('/sessions', async (req, reply) => {
    const { session, icon } = req.body || {};
    if (!session) return reply.code(400).send({ error: 'session required' });
    await markSession(session, icon || '🌲');
    await broadcastState(session); // make it visible to any listeners
    reply.send({ ok: true });
});

// Delete a session
app.delete('/sessions/:session', async (req, reply) => {
    const session = req.params.session.toString();
    if (!(await sessionExists(session))) return reply.code(404).send({ error: 'no_session' });
    await redis.del(holderKey(session), queueKey(session), waitersKey(session), iconKey(session));
    await redis.srem(sessionsSetKey, session);
    const sessionClients = clients.get(session);
    if (sessionClients) {
        for (const res of sessionClients.keys()) res.end();
        clients.delete(session);
    }
    reply.send({ ok: true });
});

// Claim if free (sets TTL)
app.post('/claim', async (req, reply) => {
    const { name, session = DEFAULT_SESSION } = req.body || {};
    if (!name) return reply.code(400).send({ error: 'name required' });
    if (!(await sessionExists(session))) return reply.code(404).send({ error: 'no_session' });

    const ok = await redis.set(holderKey(session), name, 'NX', 'EX', HOLD_TTL);
    if (ok === 'OK') {
        await broadcastState(session);
        return reply.send({ status: 'acquired', holder: name });
    }
    return reply
        .code(409)
        .send({ status: 'occupied', holder: await redis.get(holderKey(session)) });
});

// Join the queue
app.post('/join-queue', async (req, reply) => {
    const { name, session = DEFAULT_SESSION } = req.body || {};
    if (!name) return reply.code(400).send({ error: 'name required' });
    if (!(await sessionExists(session))) return reply.code(404).send({ error: 'no_session' });

    const current = await redis.get(holderKey(session));
    if (current === name) return reply.code(400).send({ error: 'already_holder' });

    const added = await redis.sadd(waitersKey(session), name);
    if (added === 1) {
        await redis.rpush(queueKey(session), name);
        await broadcastState(session);
        return reply.send({ status: 'queued' });
    }
    return reply.send({ status: 'already_queued' });
});

// Cancel waiting
app.post('/cancel-wait', async (req, reply) => {
    const { name, session = DEFAULT_SESSION } = req.body || {};
    if (!name) return reply.code(400).send({ error: 'name required' });
    if (!(await sessionExists(session))) return reply.code(404).send({ error: 'no_session' });

    await Promise.all([
        redis.srem(waitersKey(session), name),
        redis.lrem(queueKey(session), 0, name),
    ]);
    await broadcastState(session);
    reply.send({ status: 'canceled' });
});

// Heartbeat: only current holder may refresh TTL
app.post('/heartbeat', async (req, reply) => {
    const { name, session = DEFAULT_SESSION } = req.body || {};
    if (!name) return reply.code(400).send({ error: 'name required' });
    if (!(await sessionExists(session))) return reply.code(404).send({ error: 'no_session' });

    const current = await redis.get(holderKey(session));
    if (current !== name) return reply.code(403).send({ error: 'not_holder' });

    await redis.expire(holderKey(session), HOLD_TTL);
    // optional: push a fresh state so clients see TTL jump
    await broadcastState(session);
    reply.send({ ok: true, ttl: HOLD_TTL });
});

// Release (atomic) -> hands to next with TTL
app.post('/release', async (req, reply) => {
    const { name, session = DEFAULT_SESSION } = req.body || {};
    if (!name) return reply.code(400).send({ error: 'name required' });
    if (!(await sessionExists(session))) return reply.code(404).send({ error: 'no_session' });

    try {
        const result = await redis.eval(
            releaseScript,
            3,
            holderKey(session),
            queueKey(session),
            waitersKey(session),
            name,
            HOLD_TTL
        );
        if (result && result.err === 'NOT_HOLDER') {
            return reply.code(403).send({ error: 'not_holder' });
        }
        await broadcastState(session);
        return reply.send({ status: 'released', nextHolder: result || '' });
    } catch (e) {
        req.log.error(e);
        return reply.code(500).send({ error: 'server_error' });
    }
});

// Serve UI
app.get('/', async (_req, reply) => {
    reply.type('text/html').send(
        fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8')
    );
});

// Liveness: process is up; Readiness: Redis reachable
app.get('/healthz', async (_req, reply) => reply.send({ ok: true }));
app.get('/readyz', async (_req, reply) => {
    try { await redis.ping(); reply.send({ ok: true }); }
    catch { reply.code(500).send({ ok: false }); }
});


// --- Watchdog: handles auto-assign on expiry and broadcasts empties ---
async function watchOnce() {
    try {
        const sessions = await redis.smembers(sessionsSetKey);
        for (const s of sessions) {
            // Try to assign next if free
            const result = await redis.eval(
                assignIfFreeScript,
                3,
                holderKey(s),
                queueKey(s),
                waitersKey(s),
                HOLD_TTL
            );
            if (result && typeof result === 'string' && result.length > 0) {
                await broadcastState(s);
                continue;
            }
            // If no holder and no assignment happened, still broadcast to clear UI
            const [[, exists], [, qlen]] = await redis
                .multi()
                .exists(holderKey(s))
                .llen(queueKey(s))
                .exec();
            if (exists === 0) {
                // If queue also empty, this ensures UI sees "no holder"
                await broadcastState(s);
            }
        }
    } catch (e) {
        app.log.error({ err: e }, 'watchOnce failed');
    }
}
setInterval(watchOnce, WATCH_INTERVAL_MS);

const close = async () => {
    try { await app.close(); await redis.quit(); }
    finally { process.exit(0); }
};
process.on('SIGTERM', close);
process.on('SIGINT', close);

app.listen({ port: PORT, host: '0.0.0.0' })
    .then(() => app.log.info(`pinecone running on http://localhost:${PORT}`))
    .catch((e) => { app.log.error(e); process.exit(1); });
