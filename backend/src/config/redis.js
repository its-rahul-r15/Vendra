'use strict';

/**
 * In-memory key-value store (replaces Redis / ioredis).
 * Supports TTL via setTimeout so OTP expiry still works.
 * No external dependency required.
 */

const logger = require('./logger');

const store = new Map();      // key → value
const ttlMap = new Map();     // key → timeout handle

function _clearTtl(key) {
  if (ttlMap.has(key)) {
    clearTimeout(ttlMap.get(key));
    ttlMap.delete(key);
  }
}

function _setTtl(key, seconds) {
  _clearTtl(key);
  const handle = setTimeout(() => {
    store.delete(key);
    ttlMap.delete(key);
  }, seconds * 1000);
  // Don't block process exit
  if (handle.unref) handle.unref();
  ttlMap.set(key, handle);
}

const redis = {
  _isMock: true,

  async get(key) {
    return store.has(key) ? store.get(key) : null;
  },

  async set(key, value, ...args) {
    store.set(key, String(value));
    // Support: set(key, val, 'EX', seconds)
    const exIdx = args.findIndex(a => typeof a === 'string' && a.toUpperCase() === 'EX');
    if (exIdx !== -1 && args[exIdx + 1]) {
      _setTtl(key, Number(args[exIdx + 1]));
    }
    return 'OK';
  },

  async del(...keys) {
    keys.forEach(k => { store.delete(k); _clearTtl(k); });
    return keys.length;
  },

  async incr(key) {
    const val = (Number(store.get(key)) || 0) + 1;
    store.set(key, String(val));
    return val;
  },

  async expire(key, seconds) {
    if (store.has(key)) _setTtl(key, seconds);
    return store.has(key) ? 1 : 0;
  },

  async ttl(key) {
    return ttlMap.has(key) ? -2 : (store.has(key) ? -1 : -2);
  },

  async keys(pattern) {
    const p = pattern.replace(/\*/g, '');
    return [...store.keys()].filter(k => k.includes(p));
  },

  // Pipeline/multi — returns a chainable object that runs all commands
  multi() {
    const cmds = [];
    const chain = {
      incr(key)         { cmds.push(['incr', key]);         return chain; },
      expire(key, sec)  { cmds.push(['expire', key, sec]);  return chain; },
      del(...keys)      { cmds.push(['del', ...keys]);       return chain; },
      set(k, v, ...a)   { cmds.push(['set', k, v, ...a]);   return chain; },
      async exec() {
        const results = [];
        for (const [cmd, ...args] of cmds) {
          results.push(await redis[cmd](...args));
        }
        return results;
      },
    };
    return chain;
  },

  // Stubs for unused queue/socket methods
  async hset()     { return 1; },
  async hget()     { return null; },
  async hdel()     { return 1; },
  async hgetall()  { return null; },
  async lpush()    { return 1; },
  async lrange()   { return []; },
  async sadd()     { return 1; },
  async smembers() { return []; },
  async publish()  { return 0; },
  async subscribe(){ return; },
  on()             { return this; },
  once()           { return this; },
  emit()           { return this; },
  status: 'ready',
  async disconnect() {},
  async quit()     { return 'OK'; },
  duplicate()      { return this; },
};

logger.info('[Redis] Using in-memory store (no external Redis required)');

module.exports = redis;
