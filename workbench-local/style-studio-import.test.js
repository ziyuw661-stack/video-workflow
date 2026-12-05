'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pageImportFailure } = require('./style-studio');

test('web video import reports the actual failure class without claiming the video is restricted', () => {
  const proxy = pageImportFailure("Unable to connect to proxy: Tunnel connection failed: 502 Bad Gateway");
  assert.match(proxy, /网络代理失败/);
  assert.doesNotMatch(proxy, /该视频需要登录/);

  const bot = pageImportFailure('Sign in to confirm you’re not a bot. Use --cookies-from-browser');
  assert.match(bot, /人机验证/);
  assert.match(pageImportFailure('Sign in to confirm you��re not a bot'), /人机验证/);

  const rateLimit = pageImportFailure('HTTP Error 429: Too Many Requests');
  assert.match(rateLimit, /访问频率/);

  assert.match(pageImportFailure("An extractor error has occurred. (caused by KeyError('bvid'))"), /元数据缺少 bvid.*KeyError/);
  assert.match(pageImportFailure('HTTP Error 412: Precondition Failed'), /HTTP 412.*请求被平台拒绝/);
  assert.match(pageImportFailure('Fresh cookies (not necessarily logged in) are needed'), /新的访问 Cookie/);

  const unknown = pageImportFailure('Unexpected extraction failure');
  assert.match(unknown, /无法确认具体原因/);
});
