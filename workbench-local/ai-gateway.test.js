'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

test('Gemini HTTP 503 retries twice and counts each request', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-ai-retry-'));
  const old = { key: process.env.GEMINI_API_KEY, usage: process.env.WORKBENCH_AI_USAGE, fetch: global.fetch };
  process.env.GEMINI_API_KEY = 'test-only';
  process.env.WORKBENCH_AI_USAGE = path.join(folder, 'usage.json');
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return calls < 3 ? { status: 503, ok: false } : {
      status: 200, ok: true,
      json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"ok":true}' }] } }] })
    };
  };
  try {
    const ai = require('./ai-gateway');
    const result = await ai.generate({ prompt: 'test', system: 'Return JSON', model: 'gemini' });
    assert.equal(result.value.ok, true);
    assert.equal(calls, 3);
    assert.equal((await ai.status()).gemini.remaining, 197);
  } finally {
    global.fetch = old.fetch;
    if (old.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = old.key;
    if (old.usage === undefined) delete process.env.WORKBENCH_AI_USAGE; else process.env.WORKBENCH_AI_USAGE = old.usage;
    await fs.rm(folder, { recursive: true, force: true });
  }
});
