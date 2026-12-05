'use strict';
const periods = { daily: 86400000, weekly: 604800000 };
const offset = 8 * 3600000;
const localDate = time => new Date(time + offset).toISOString().slice(0, 16);
const normalize = value => String(value || '').trim().normalize('NFKC').toLowerCase();
const digits = '零一二三四五六七八九';
function readNumber(value) {
  if (/^\d+$/.test(value)) return Number(value);
  if (value === '两') return 2;
  if (!value.includes('十')) return digits.indexOf(value);
  const [tens, ones] = value.split('十');
  return 10 * (tens ? digits.indexOf(tens) : 1) + (ones ? digits.indexOf(ones) : 0);
}
function periodFor(cadence, days) {
  if (cadence === 'custom') return Number.isSafeInteger(days) && days >= 2 && days <= 90 ? days * periods.daily : null;
  return Object.hasOwn(periods, cadence) ? periods[cadence] : null;
}
function nextOccurrence(start, cadence, now, days) {
  const period = periodFor(cadence, days);
  return new Date(start > now ? start : start + (Math.floor((now - start) / period) + 1) * period).toISOString();
}
function parseTime(text, now, cadence) {
  const day = periods.daily;
  const date = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/)?.slice(1);
  const pattern = /(?:(上午|下午|晚上|早上|中午)\s*)?(\d{1,2}):(\d{2})\b|(?:(上午|下午|晚上|早上|中午)\s*)?([零一二两三四五六七八九十\d]{1,3})\s*点(?:(半)|(一刻|三刻)|([零一二两三四五六七八九十\d]{1,3})分)?/g;
  const clock = [...text.matchAll(pattern)].find(match => match[1] || match[0].trim() !== '9:16' ||
    /(?:执行|定时|排期)\s*[:：]?\s*$/.test(text.slice(0, match.index)));
  if (!clock) return date || cadence !== 'once' || /今晚|今天|明天|后天|定时|上午|下午|晚上/.test(text) ? '' : localDate(now + 60000);
  const hour = readNumber(clock[2] || clock[5]);
  const minute = clock[7] ? (clock[7] === '一刻' ? 15 : 45) : readNumber(clock[3] || clock[8] || (clock[6] ? '30' : '0'));
  const localHour = hour + (/下午|晚上|中午/.test(clock[1] || clock[4] || (text.includes('今晚') ? '晚上' : '')) && hour < 12 ? 12 : 0);
  if (hour < 0 || localHour > 23 || minute < 0 || minute > 59) return '';
  const weekday = text.match(/每(?:周|星期)([一二三四五六日天])/);
  let shift = text.includes('后天') ? 2 : text.includes('明天') ? 1 : 0;
  if (weekday) shift = ('日一二三四五六'.indexOf(weekday[1].replace('天','日')) - new Date(now + offset).getUTCDay() + 7) % 7;
  const dateText = date ? date.map(part => part.padStart(2,'0')).join('-') : localDate(now + shift * day).slice(0,10);
  const value = dateText + 'T' + [localHour, minute].map(part => String(part).padStart(2,'0')).join(':');
  const time = Date.parse(value + ':00+08:00');
  if (!Number.isFinite(time) || localDate(time) !== value) return '';
  if (time > now) return value;
  if (date || /今天|今晚|明天|后天/.test(text)) return '';
  return localDate(time + (weekday ? periods.weekly : day));
}
function parsePrompt(raw, accounts, specs, now = Date.now()) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 1200) throw Object.assign(new Error('请输入 1–1200 字的任务指令'), {status:400});
  const text = raw.trim().normalize('NFKC');
  const lower = normalize(text);
  const found = accounts.filter(row => row.name && lower.includes(normalize(row.name)));
  const specific = found.filter(row => !found.some(other => other.name !== row.name && normalize(other.name).includes(normalize(row.name))));
  const platform = specific.filter(row => row.platform && lower.includes(normalize(row.platform)));
  const matches = platform.length ? platform : specific;
  const matchingSpecs = specs.filter(spec => [spec.name, spec.title].some(value => value.length > 3 && lower.includes(normalize(value))));
  const scheduled = /(?:每天|每日|每周|每星期|\bdaily\b|\bweekly\b).*(?:生成|制作|发布|执行|排期|任务)|(?:生成|制作|发布|执行|排期|任务).*(?:每天|每日|每周|每星期|\bdaily\b|\bweekly\b)/.test(lower);
  const every = /每\s*([1-9]\d?)\s*天/.exec(text);
  const repeatDays = every ? Number(every[1]) : undefined;
  const cadence = periodFor('custom', repeatDays) ? 'custom' : scheduled && /每天|每日|\bdaily\b/.test(lower) ? 'daily' :
    scheduled && /每周|每星期|\bweekly\b/.test(lower) ? 'weekly' : 'once';
  const runAt = parseTime(text.split(/审核通过后|审核后/, 1)[0], now, cadence);
  const topic = text.match(/(?:选题|主题|标题)\s*:\s*([^，,。；;\n]+)/)?.[1]?.trim()
    || text.match(/关于\s*[「“"]?([^」”"，,。；;\n]{2,120}?)(?:的(?:英文|中文|英语)?(?:竖屏|横屏)?(?:短?视频)|[」”"，,。；;\n]|$)/)?.[1]?.trim() || '';
  const explicitTime = /今天|今晚|明天|后天|定时|排期|上午|下午|晚上|早上|中午|\d{1,2}点|[一二两三四五六七八九十]点|20\d\d[-/]|\b(?!9:16\b)\d{1,2}:[0-5]\d\b/.test(text);
  const publishClause = text.match(/(?:审核通过后|审核后)([^；。\n]{1,100})/)?.[1] || '';
  const publishTime = /发布|上传/.test(publishClause) ? parseTime(publishClause, now, 'daily') : '';
  const autoTopic = /自动选题|每天新选题|从今日素材/.test(text);
  const direction = /宠物|猫咪|狗狗/.test(text) ? 'AI宠物' : /期权|金融|交易|投资/.test(text) ? '期权' :
    /娱乐|搞笑/.test(text) ? '娱乐搞笑' : /\bAI\b|人工智能|大模型/i.test(text) ? 'AI' : 'auto';
  const amount = text.match(/(?:制作|生成)\s*([2-9]\d*|[两二三四五六七八九十])\s*(?:条|个)/);
  const length = text.match(/(?:时长\s*)?(\d{1,3})\s*(秒|分钟)/);
  const seconds = length ? Number(length[1]) * (length[2] === '分钟' ? 60 : 1) : null;
  const duration = seconds ? [30,60,120,240].reduce((closest, value) =>
    Math.abs(value-seconds) < Math.abs(closest-seconds) ? value : closest) : '';
  return { text, topic, cadence, repeatDays, runAt, explicitTime, autoTopic, publishClock: publishTime.slice(11,16),
    accountId: matches.length === 1 ? matches[0].id : null, direction, duration,
    spec: matchingSpecs.length === 1 ? matchingSpecs[0].name : '',
    language: /英文|英语|\benglish\b/.test(lower) ? 'en-US' : /中文|汉语|普通话|\bchinese\b/.test(lower) ? 'zh-CN' : '',
    ratio: /竖屏|\bportrait\b|(?<!\d)9\s*:\s*16\b/.test(lower) ? '9:16' : /横屏|\blandscape\b|16\s*:\s*9\b/.test(lower) ? '16:9' : '',
    warnings: [matches.length !== 1 && '请确认目标账号。', !runAt && '请填写准确的执行时间。',
      /发布|上传|\bpublish\b/.test(lower) && '生成后进入人工审核。请在确认页核对平台、可见性及排期。',
      amount && '当前每轮制作一条成片。需要多条时请分别确认任务。',
      /UTC|GMT|纽约时间|洛杉矶时间|北京时间以外|伦敦时间/i.test(text) && '确认页使用北京时间，请核对换算后的时间。',
      /男声|女声|配音|\d\s*秒|voice/i.test(lower) && '声线由脚本或本地英文配音决定，时长取决于实际旁白。'].filter(Boolean) };
}
module.exports = { periods, periodFor, nextOccurrence, parsePrompt };
