'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');

test('YouTube input stays offline until free-tier verification, then uses the normal quota gateway', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'orin-youtube-gateway-test-'));
  const old = { key: process.env.GEMINI_API_KEY, usage: process.env.WORKBENCH_AI_USAGE,
    verified: process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_VERIFIED,
    hash: process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_KEY_SHA256, fetch: global.fetch };
  process.env.GEMINI_API_KEY = 'mock-only';
  process.env.WORKBENCH_AI_USAGE = path.join(folder, 'usage.json');
  delete process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_VERIFIED;
  delete process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_KEY_SHA256;
  const ai = require('./ai-gateway');
  let calls = 0, request;
  global.fetch = async (_url, options) => {
    calls++;
    request = options;
    return { status: 200, ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP',
      content: { parts: [{ text: '{"summary":"mock analysis"}' }] } }] }) };
  };
  try {
    const input = { prompt: 'Summarize the video', system: 'Return JSON', model: 'gemini',
      videoUrl: 'https://youtu.be/MiybniIIvx0?t=3' };
    assert.equal((await ai.status()).gemini.youtubeUrlAnalysisAvailable, false);
    await assert.rejects(ai.generate(input), /免费额度核验/);
    assert.equal(calls, 0);
    process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_VERIFIED = '1';
    await assert.rejects(ai.generate(input), /免费额度核验/);
    assert.equal(calls, 0);
    process.env.WORKBENCH_GEMINI_VIDEO_URL_FREE_KEY_SHA256 = createHash('sha256').update('mock-only').digest('hex');
    await assert.rejects(ai.generate({ ...input, videoUrl: 'https://127.0.0.1/watch?v=MiybniIIvx0' }), /YouTube/);
    await assert.rejects(ai.generate({ ...input, model: 'groq' }), /仅支持 Gemini/);
    assert.equal(calls, 0);
    const result = await ai.generate(input);
    assert.equal(result.value.summary, 'mock analysis');
    assert.equal(request.headers['x-goog-api-key'], 'mock-only');
    const parts = JSON.parse(request.body).contents[0].parts;
    assert.deepEqual(parts[1], { fileData: { fileUri: 'https://www.youtube.com/watch?v=MiybniIIvx0' } });
    assert.equal((await ai.status()).gemini.remaining, 199);
    assert.equal(calls, 1);
  } finally {
    global.fetch = old.fetch;
    for (const [name, value] of [['GEMINI_API_KEY',old.key],['WORKBENCH_AI_USAGE',old.usage],
      ['WORKBENCH_GEMINI_VIDEO_URL_FREE_VERIFIED',old.verified],
      ['WORKBENCH_GEMINI_VIDEO_URL_FREE_KEY_SHA256',old.hash]]) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    if (!path.resolve(folder).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error('Unexpected cleanup target');
    await fs.rm(folder, { recursive: true, force: true });
  }
});
