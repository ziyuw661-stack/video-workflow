'use strict';

const videoIdPattern = /^[\w-]{11}$/;
const batchSize = 25;
const cacheLifetime = 30 * 60_000;
const retryDelay = 5 * 60_000;
const cache = new Map();
const inFlight = new Map();

function embeddedJson(html, name) {
  const match = html.match(new RegExp('\\b' + name + '\\s*=\\s*({[^]*?});\\s*</script>'));
  if (!match) return null;
  try { return JSON.parse(match[1]); } catch { return null; }
}

function publishedDay(value) {
  if (typeof value !== 'string') return null;
  const iso = /^(\d{4}-\d{2}-\d{2})(?:T|$)/.exec(value);
  if (iso && Number.isFinite(Date.parse(value))) return iso[1];
  if (!/^(?:[A-Za-z]{3,9} \d{1,2}, \d{4}|\d{1,2} [A-Za-z]{3,9} \d{4})$/.test(value)) return null;
  const parsed = Date.parse(value + ' UTC');
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

function readYoutubeMaterialMetrics(html, videoId) {
  const player = embeddedJson(html, 'ytInitialPlayerResponse');
  const details = player?.videoDetails;
  const page = embeddedJson(html, 'ytInitialData');
  const watch = page?.contents?.twoColumnWatchNextResults;
  const endpoint = page?.currentVideoEndpoint || watch?.currentVideoEndpoint;
  const pageId = endpoint?.watchEndpoint?.videoId ||
    /^\/watch\?v=([\w-]{11})(?:&|$)/.exec(endpoint?.commandMetadata?.webCommandMetadata?.url || '')?.[1];
  if (details?.videoId !== videoId && pageId !== videoId) return null;
  const primary = pageId === videoId
    ? watch?.results?.results?.contents?.find(row => row.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer : null;
  const microformat = details?.videoId === videoId ? player?.microformat?.playerMicroformatRenderer : null;
  const publishedAt = publishedDay(microformat?.publishDate) || publishedDay(primary?.dateText?.simpleText);
  const count = (details?.videoId === videoId ? details.viewCount : null) ??
    primary?.viewCount?.videoViewCountRenderer?.originalViewCount;
  const views = /^\d+$/.test(count ?? '') && Number.isSafeInteger(Number(count)) ? Number(count) : null;
  const duration = details?.videoId === videoId ? Number(details.lengthSeconds) : 0;
  const hasDuration = Number.isSafeInteger(duration) && duration > 0;
  return publishedAt || views !== null || hasDuration ? { publishedAt, views, ...(hasDuration ? { duration } : {}) } : null;
}

async function fetchYoutubeMaterialMetrics(videoId) {
  const url = new URL('https://www.youtube.com/watch');
  url.searchParams.set('v', videoId);
  url.searchParams.set('hl', 'en');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(6500) });
  if (!response.ok) return null;
  return readYoutubeMaterialMetrics(await response.text(), videoId);
}

async function cachedMetrics(videoId, force) {
  const previous = cache.get(videoId);
  if (inFlight.has(videoId)) return inFlight.get(videoId);
  if (previous && (!force || Date.now() - previous.checkedAt < 30_000) && previous.nextCheck > Date.now())
    return previous.metrics;
  if (inFlight.size >= 12) return previous?.metrics || null;

  const job = (async () => {
    const fresh = await fetchYoutubeMaterialMetrics(videoId).catch(() => null);
    const publishedAt = fresh?.publishedAt ?? previous?.metrics?.publishedAt ?? null;
    const views = fresh?.views ?? previous?.metrics?.views ?? null;
    const duration = fresh?.duration ?? previous?.metrics?.duration;
    const metrics = publishedAt || views !== null || duration ? { publishedAt, views, ...(duration ? { duration } : {}) } : null;
    const checkedAt = Date.now();
    cache.delete(videoId);
    cache.set(videoId, { metrics, checkedAt, nextCheck: checkedAt + (fresh ? cacheLifetime : retryDelay) });
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    return metrics;
  })().finally(() => inFlight.delete(videoId));
  inFlight.set(videoId, job);
  return job;
}

async function youtubeMaterialMetrics(ids, force) {
  const remaining = [...new Set(ids.filter(id => videoIdPattern.test(id)))].slice(0, batchSize);
  const entries = [];
  await Promise.all(Array.from({ length: Math.min(4, remaining.length) }, async () => {
    while (remaining.length) {
      const id = remaining.shift();
      entries.push([id, await cachedMetrics(id, force)]);
    }
  }));
  return Object.fromEntries(entries);
}

module.exports = { youtubeMaterialMetrics, readYoutubeMaterialMetrics };
