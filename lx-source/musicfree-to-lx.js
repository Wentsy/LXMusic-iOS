/**
* @name MusicFree转落雪 v3
* @description 七平台 kw/tx/kg/wy/mg/qs/bili：公開解析接口多線備援，含汽水(qs)、bilibili(bili，實驗)與跨平台同名兜底
* @author 木木（依公開音源專案揭露的接口重新實作，見說明.md 出處）
* @version 3.0.0
*/

const { EVENT_NAMES, request, on, send} = globalThis.lx

function httpGet(url, headers, timeout) {
return new Promise((resolve, reject) => {
let done = false
const ms = timeout || 9000
const timer = setTimeout(() => { if (!done) { done = true; reject(new Error('request timeout'))}}, ms)
try {
request(url, { method: 'GET', headers: headers || {}, timeout: ms}, (err, resp) => {
if (done) return
done = true
clearTimeout(timer)
if (err) return reject(err instanceof Error? err: new Error(String((err && err.message) || err)))
let body = resp.body
if (typeof body === 'string' && body) {
const t = body.trim()
if (t.startsWith('{') || t.startsWith('[')) { try { body = JSON.parse(t)} catch (e) {}}
}
resolve({ statusCode: resp.statusCode || resp.status || 200, headers: resp.headers || {}, body})
})
} catch (e) {
if (!done) { done = true; clearTimeout(timer); reject(e)}
}
})
}
const enc = encodeURIComponent
function validUrl(u) { return typeof u === 'string' && /^https?:\/\//.test(u) && u!== 'None'}
function norm(s) {
return String(s || '').replace(/[\s()\[\]（）·\-_.,!！，。、'"“”‘’~～:：;；/\\|&]/g, '').toLowerCase()
}
function nameOf(info) { return String(info.name || info.title || '').trim()}
function singerOf(info) { return String(info.singer || info.artist || '').trim()}
function durationSec(info) {
const v = Number(info.interval || info.duration || 0)
return v > 10000? v / 1000: v
}
async function firstOk(lines) {
const errors = []
for (const line of lines) {
try {
const url = await line.run()
if (validUrl(url)) return url
errors.push(line.key + ': no url')
} catch (e) {
errors.push(line.key + ': ' + String((e && e.message) || e))
}
}
throw new Error(errors.join(' | '))
}

// ---------- 汽水 qs：星海 qs.php 搜歌（歌名+歌手嚴格核對）→ Luna 直連 ----------
async function qsLunaOnce(trackId, info, quality) {
const page = await httpGet('https://beta-luna.douyin.com/luna/h5/seo_track?track_id=' + enc(String(trackId)) + '&device_platform=web', {}, 9000)
const track = page.body && page.body.seo_track && page.body.seo_track.track
if (page.statusCode!== 200 ||!track ||!track.vid) throw new Error('qs luna: no vid')
const ticket = await httpGet('https://api-vehicle.volcengine.com/v1/video/url?video_id=' + enc(track.vid) + '&codec_type=3&format_type=0',
{ 'User-Agent': 'okhttp/3.12.13', Accept: 'application/json'}, 9000)
const data = ticket.body && ticket.body.data
if (ticket.statusCode!== 200 ||!data ||!data.video_model) throw new Error('qs luna: no ticket')
const model = typeof data.video_model === 'string'? JSON.parse(data.video_model): data.video_model
let tracks = model.video_list || []
let urls = data.video_list || []
if (!Array.isArray(tracks)) tracks = Object.values(tracks)
if (!Array.isArray(urls)) urls = Object.values(urls)
const sec = durationSec(info)
const usable = tracks
.map((t, i) => ({ t, url: urls[i] && (urls[i].main_url || urls[i].backup_url)}))
.filter(x => x.url &&!x.t.encryption_method)
.filter(x =>!sec ||!x.t.size || x.t.size >= Math.max(128000, sec * 3000))
if (!usable.length) throw new Error('qs luna: only preview/encrypted')
usable.sort((a, b) => (Number(b.t.bitrate) || 0) - (Number(a.t.bitrate) || 0))
if (quality === '128k') {
const m4a = usable.filter(x => x.t.vtype === 'm4a')
if (m4a.length) return m4a[m4a.length - 1].url
return usable[usable.length - 1].url
}
return usable[0].url
}
async function qsLunaByTrackId(trackId, info, quality) {
try { return await qsLunaOnce(trackId, info, quality) } catch (e) { return qsLunaOnce(trackId, info, quality) }
}
async function qsSearchHit(info) {
const name = nameOf(info)
const singer = singerOf(info)
if (!name) throw new Error('qs: missing name')
const resp = await httpGet('https://yy.kxwa.top/lx/api/qs.php?action=search&keywords=' + enc(name) + '&page=1', {}, 9000)
const list = resp.body && resp.body.list
if (resp.statusCode!== 200 ||!resp.body || resp.body.code!== 200 ||!Array.isArray(list)) throw new Error('qs search failed')
const wantName = norm(name)
const wantSinger = norm(singer)
const wantSec = durationSec(info)
const matched = list.filter(it => {
if (norm(it.name)!== wantName) return false
if (wantSinger && norm(it.artist).indexOf(wantSinger) < 0 && wantSinger.indexOf(norm(it.artist)) < 0) return false
return true
})
if (!matched.length) throw new Error('qs: no exact name+singer hit')
const byDuration = matched.filter(it => {
const sec = Number(it.duration) / 1000
return!wantSec ||!sec || Math.abs(sec - wantSec) <= 30
})
return (byDuration[0] || matched[0])
}
async function qsByName(info, quality) {
const hit = await qsSearchHit(info)
const hitInfo = Object.assign({}, info, { interval: Number(hit.duration) / 1000 || info.interval})
try {
return await qsLunaByTrackId(hit.id, hitInfo, quality)
} catch (e) {
const q = quality === '128k'? 'higher': 'highest'
const resp = await httpGet('https://yy.kxwa.top/lx/api/?source=qs&quality=' + q + '&songmid=' + enc(String(hit.id)) +
'&name=' + enc(nameOf(info)) + '&singer=' + enc(singerOf(info)), { 'User-Agent': 'lx-music'}, 9000)
const d = resp.body
const url = d && ((d.data && (d.data.source_url || d.data.url)) || d.url)
if (resp.statusCode!== 200 ||!d || d.code!== 200 ||!validUrl(url)) throw new Error('qs xinghai: no url')
return url
}
}
async function qsResolve(info, quality) {
const id = String(info.songmid || info.id || info.mid || '')
if (/^\d{15,}$/.test(id)) {
try { return await qsLunaByTrackId(id, info, quality)} catch (e) { /* fall through to name search */}
}
return qsByName(info, quality)
}

// ---------- 各平台線路 ----------
const TX_VKEYS_Q = { '128k': 6, '320k': 8, flac: 10, flac24bit: 14}
async function txVkeys(info, quality) {
const mid = info.songmid || info.id
const resp = await httpGet('https://api.vkeys.cn/music/tencent/song/link?mid=' + enc(mid) + '&quality=' + (TX_VKEYS_Q[quality] || 8), {}, 9000)
const d = resp.body
if (!d || d.code!== 0 ||!d.data ||!validUrl(d.data.url)) throw new Error('vkeys: no url')
return d.data.url
}
async function txXunhuisi(info) {
const mid = info.songmid || info.id
const resp = await httpGet('https://api.xunhuisi.store/API/QQMusic/Song.php?mid=' + enc(mid) + '&type=json', {}, 9000)
const d = resp.body
if (!d || d.code!== 200 ||!validUrl(d.music_url)) throw new Error('xunhuisi: no url')
return d.music_url
}
function kgHash(info, quality) {
if (info.types && info.types[quality] && info.types[quality].hash) return info.types[quality].hash
if (quality === '320k' && info['320hash']) return info['320hash']
if ((quality === 'flac' || quality === 'flac24bit') && info.sqhash) return info.sqhash
return info.hash || info.id
}
async function kgXinghai(info, quality) {
const q = quality === 'flac24bit'? 'flac': quality
const resp = await httpGet('https://yy.kxwa.top/lx/api/?source=kg&quality=' + enc(q) + '&mainHash=' + enc(kgHash(info, q)), {}, 9000)
const d = resp.body
if (!d || d.code!== 200 ||!validUrl(d.url)) throw new Error('xinghai kg: ' + ((d && d.msg) || 'no url'))
return d.url
}
async function kgOfficial(info) {
const resp = await httpGet('https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=' + enc(info.hash || info.id),
{ 'User-Agent': 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/90.0 Mobile Safari/537.36', Referer: 'https://m.kugou.com/'}, 9000)
const d = resp.body
if (!d ||!validUrl(d.url)) throw new Error('kugou official: ' + ((d && d.error) || 'no url'))
return d.url
}
async function mgOiapi(info) {
const keyword = (nameOf(info) + ' ' + singerOf(info)).trim()
const resp = await httpGet('https://oiapi.net/api/MiGu_Music?msg=' + enc(keyword) + '&n=1&type=json', {}, 9000)
const d = resp.body
if (!d || d.code!== 1 ||!d.data ||!validUrl(d.data.url)) throw new Error('oiapi mg: ' + ((d && d.message) || 'no url'))
const gotSinger = norm(d.data.singer || d.data.singers || d.data.artist || '')
const wantSinger = norm(singerOf(info))
if (wantSinger && gotSinger && gotSinger.indexOf(wantSinger) < 0 && wantSinger.indexOf(gotSinger) < 0) {
throw new Error('oiapi mg: singer mismatch')
}
return d.data.url
}
async function mgXinghai(info, quality) {
const id = info.songmid || info.copyrightId || info.id
const resp = await httpGet('https://yy.kxwa.top/lx/api/?source=mg&quality=' + enc(quality) + '&songmid=' + enc(id), {}, 9000)
const d = resp.body
if (!d || d.code!== 200 ||!validUrl(d.url)) throw new Error('xinghai mg: ' + ((d && d.msg) || 'no url'))
return d.url
}
async function kwHaitang(info, quality) {
const level = quality === '128k'? '128': '320'
// 該接口直接 302 到音訊串流；先探活確認不是錯誤頁，再回傳接口地址讓播放器跟隨跳轉
const resp = await httpGet('https://musicapi.haitangw.net/music/kw.php?type=mp3&id=' + enc(info.songmid || info.id) + '&level=' + level, {}, 9000)
const ct = String((resp.headers && (resp.headers['content-type'] || resp.headers['Content-Type'])) || '')
if (resp.statusCode >= 400 || ct.indexOf('json') >= 0 || ct.indexOf('html') >= 0) throw new Error('haitang kw: status ' + resp.statusCode)
return 'https://musicapi.haitangw.net/music/kw.php?type=mp3&id=' + enc(info.songmid || info.id) + '&level=' + level
}
async function kwXinghai(info, quality) {
const resp = await httpGet('https://yy.kxwa.top/lx/api/?source=kw&quality=' + enc(quality) + '&songmid=' + enc(info.songmid || info.id), {}, 9000)
const d = resp.body
if (!d || d.code!== 200 ||!validUrl(d.url)) throw new Error('xinghai kw: ' + ((d && d.msg) || 'no url'))
return d.url
}
const WY_GD_BR = { '128k': '128', '320k': '320', flac: '999', flac24bit: '999'}
async function wyGd(info, quality) {
const resp = await httpGet('https://music-api.gdstudio.xyz/api.php?use_xbridge3=true&loader_name=forest&need_sec_link=1&sec_link_scene=im&theme=light&types=url&source=netease&id=' +
enc(info.songmid || info.id) + '&br=' + (WY_GD_BR[quality] || '320'), { 'User-Agent': 'LX-Music-Mobile'}, 9000)
const d = resp.body
if (!d ||!validUrl(d.url)) throw new Error('gd wy: no url')
return d.url
}
async function wyHaitang(info, quality) {
const level = quality === '128k'? 'standard': quality === '320k'? 'exhigh': 'lossless'
const resp = await httpGet('https://music.haitangw.cc/music/wy.php?id=' + enc(info.songmid || info.id) + '&level=' + level, {}, 9000)
const d = resp.body
const url = d && d.data && d.data.url
if (!d || d.code!== 200 ||!validUrl(url)) throw new Error('haitang wy: no url')
return url
}
async function wyXinghai(info, quality) {
const resp = await httpGet('https://yy.kxwa.top/lx/api/?source=wy&quality=' + enc(quality) + '&songmid=' + enc(info.songmid || info.id), {}, 9000)
const d = resp.body
if (!d || d.code!== 200 ||!validUrl(d.url)) throw new Error('xinghai wy: ' + ((d && d.msg) || 'no url'))
return d.url
}

// ---------- bilibili bili：官方 WBI playurl（buvid cookie+簽名）→ injahow 公開解析 → 汽水兜底 ----------
// 注意：2026-12-25 雲端實測搜尋通、取流全線 412（B 站風控），需在薯条星球實機驗證。
const BILI_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
function md5cycle(x, k) {
let a = x[0], b = x[1], c = x[2], d = x[3]
a = ff(a, b, c, d, k[0], 7, -680876936); d = ff(d, a, b, c, k[1], 12, -389564586); c = ff(c, d, a, b, k[2], 17, 606105819); b = ff(b, c, d, a, k[3], 22, -1044525330)
a = ff(a, b, c, d, k[4], 7, -176418897); d = ff(d, a, b, c, k[5], 12, 1200080426); c = ff(c, d, a, b, k[6], 17, -1473231341); b = ff(b, c, d, a, k[7], 22, -45705983)
a = ff(a, b, c, d, k[8], 7, 1770035416); d = ff(d, a, b, c, k[9], 12, -1958414417); c = ff(c, d, a, b, k[10], 17, -42063); b = ff(b, c, d, a, k[11], 22, -1990404162)
a = ff(a, b, c, d, k[12], 7, 1804603682); d = ff(d, a, b, c, k[13], 12, -40341101); c = ff(c, d, a, b, k[14], 17, -1502002290); b = ff(b, c, d, a, k[15], 22, 1236535329)
a = gg(a, b, c, d, k[1], 5, -165796510); d = gg(d, a, b, c, k[6], 9, -1069501632); c = gg(c, d, a, b, k[11], 14, 643717713); b = gg(b, c, d, a, k[0], 20, -373897302)
a = gg(a, b, c, d, k[5], 5, -701558691); d = gg(d, a, b, c, k[10], 9, 38016083); c = gg(c, d, a, b, k[15], 14, -660478335); b = gg(b, c, d, a, k[4], 20, -405537848)
a = gg(a, b, c, d, k[9], 5, 568446438); d = gg(d, a, b, c, k[14], 9, -1019803690); c = gg(c, d, a, b, k[3], 14, -187363961); b = gg(b, c, d, a, k[8], 20, 1163531501)
a = gg(a, b, c, d, k[13], 5, -1444681467); d = gg(d, a, b, c, k[2], 9, -51403784); c = gg(c, d, a, b, k[7], 14, 1735328473); b = gg(b, c, d, a, k[12], 20, -1926607734)
a = hh(a, b, c, d, k[5], 4, -378558); d = hh(d, a, b, c, k[8], 11, -2022574463); c = hh(c, d, a, b, k[11], 16, 1839030562); b = hh(b, c, d, a, k[14], 23, -35309556)
a = hh(a, b, c, d, k[1], 4, -1530992060); d = hh(d, a, b, c, k[4], 11, 1272893353); c = hh(c, d, a, b, k[7], 16, -155497632); b = hh(b, c, d, a, k[10], 23, -1094730640)
a = hh(a, b, c, d, k[13], 4, 681279174); d = hh(d, a, b, c, k[0], 11, -358537222); c = hh(c, d, a, b, k[3], 16, -722521979); b = hh(b, c, d, a, k[6], 23, 76029189)
a = hh(a, b, c, d, k[9], 4, -640364487); d = hh(d, a, b, c, k[12], 11, -421815835); c = hh(c, d, a, b, k[15], 16, 530742520); b = hh(b, c, d, a, k[2], 23, -995338651)
a = ii(a, b, c, d, k[0], 6, -198630844); d = ii(d, a, b, c, k[7], 10, 1126891415); c = ii(c, d, a, b, k[14], 15, -1416354905); b = ii(b, c, d, a, k[5], 21, -57434055)
a = ii(a, b, c, d, k[12], 6, 1700485571); d = ii(d, a, b, c, k[3], 10, -1894986606); c = ii(c, d, a, b, k[10], 15, -1051523); b = ii(b, c, d, a, k[1], 21, -2054922799)
a = ii(a, b, c, d, k[8], 6, 1873313359); d = ii(d, a, b, c, k[15], 10, -30611744); c = ii(c, d, a, b, k[6], 15, -1560198380); b = ii(b, c, d, a, k[13], 21, 1309151649)
a = ii(a, b, c, d, k[4], 6, -145523070); d = ii(d, a, b, c, k[11], 10, -1120210379); c = ii(c, d, a, b, k[2], 15, 718787259); b = ii(b, c, d, a, k[9], 21, -343485551)
x[0] = add32(a, x[0]); x[1] = add32(b, x[1]); x[2] = add32(c, x[2]); x[3] = add32(d, x[3])
}
function add32(a, b) { return (a + b) & 0xFFFFFFFF }
function rol(n, c) { return (n << c) | (n >>> (32 - c)) }
function ff(a, b, c, d, x, s, t) { return add32(rol(add32(add32(a, (b & c) | (~b & d)), add32(x, t)), s), b) }
function gg(a, b, c, d, x, s, t) { return add32(rol(add32(add32(a, (b & d) | (c & ~d)), add32(x, t)), s), b) }
function hh(a, b, c, d, x, s, t) { return add32(rol(add32(add32(a, b ^ c ^ d), add32(x, t)), s), b) }
function ii(a, b, c, d, x, s, t) { return add32(rol(add32(add32(a, c ^ (b | ~d)), add32(x, t)), s), b) }
function md5blk(s) {
const md5blks = []
for (let i = 0; i < 64; i += 4) md5blks[i >> 2] = s.charCodeAt(i) + (s.charCodeAt(i + 1) << 8) + (s.charCodeAt(i + 2) << 16) + (s.charCodeAt(i + 3) << 24)
return md5blks
}
function md5(s) {
s = unescape(encodeURIComponent(s))
let n = s.length
let state = [1732584193, -271733879, -1732584194, 271733878]
let i
for (i = 64; i <= n; i += 64) md5cycle(state, md5blk(s.substring(i - 64, i)))
s = s.substring(i - 64)
const tail = new Array(16).fill(0)
for (i = 0; i < s.length; i++) tail[i >> 2] |= s.charCodeAt(i) << ((i % 4) << 3)
tail[i >> 2] |= 0x80 << ((i % 4) << 3)
if (i > 55) { md5cycle(state, tail); tail.fill(0) }
tail[14] = n * 8
md5cycle(state, tail)
return state.map(v => {
let out = ''
for (let j = 0; j < 4; j++) out += ('0' + ((v >> (j * 8)) & 0xFF).toString(16)).slice(-2)
return out
}).join('')
}
let biliCookie = ''
let biliMixinKey = ''
async function biliInit() {
if (biliCookie && biliMixinKey) return
const spi = await httpGet('https://api.bilibili.com/x/frontend/finger/spi', { 'User-Agent': BILI_UA, Referer: 'https://www.bilibili.com/' }, 9000)
const d = spi.body && spi.body.data
if (d && d.b_3) biliCookie = 'buvid3=' + d.b_3 + ';buvid4=' + (d.b_4 || '')
const nav = await httpGet('https://api.bilibili.com/x/web-interface/nav', { 'User-Agent': BILI_UA, Referer: 'https://www.bilibili.com/', Cookie: biliCookie }, 9000)
const wbi = nav.body && nav.body.data && nav.body.data.wbi_img
if (!wbi) throw new Error('bili nav: no wbi keys')
const img = wbi.img_url.split('/').pop().split('.')[0]
const sub = wbi.sub_url.split('/').pop().split('.')[0]
const table = [46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52]
const raw = img + sub
biliMixinKey = table.map(i => raw.charAt(i)).join('').slice(0, 32)
}
function biliHeaders(referer) {
return { 'User-Agent': BILI_UA, Referer: referer || 'https://www.bilibili.com/', Cookie: biliCookie }
}
function stripTags(s) { return String(s || '').replace(/<[^>]+>/g, '') }
async function biliSearch(keyword, page) {
await biliInit()
const resp = await httpGet('https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=' + enc(keyword) + '&page=' + (page || 1),
{ 'User-Agent': BILI_UA, Referer: 'https://search.bilibili.com/', Origin: 'https://search.bilibili.com', Cookie: biliCookie }, 9000)
const result = resp.body && resp.body.data && resp.body.data.result
if (resp.statusCode !== 200 || !Array.isArray(result)) throw new Error('bili search: status ' + resp.statusCode)
return result.map(it => ({
name: stripTags(it.title),
singer: it.author || '',
songmid: it.bvid,
bvid: it.bvid,
aid: it.aid,
albumName: 'bilibili',
interval: it.duration ? it.duration.split(':').reduce((a, b) => a * 60 + Number(b), 0) : 0,
img: it.pic ? (String(it.pic).startsWith('//') ? 'https:' + it.pic : it.pic) : '',
source: 'bili',
types: [{ type: '128k' }, { type: '320k' }],
}))
}
async function biliResolveItem(info) {
const idStr = String(info.bvid || info.songmid || info.id || '')
const bvMatch = idStr.match(/BV[0-9A-Za-z]{10}/)
if (bvMatch) return { bvid: bvMatch[0], aid: info.aid, cid: info.cid }
if (info.aid || /^\d+$/.test(idStr)) return { aid: info.aid || idStr, cid: info.cid }
const name = nameOf(info)
const singer = singerOf(info)
if (!name) throw new Error('bili: missing bvid/name')
const hits = await biliSearch((name + ' ' + singer).trim(), 1)
const wantName = norm(name)
const wantSinger = norm(singer)
const wantSec = durationSec(info)
const matched = hits.filter(h => {
if (norm(h.name).indexOf(wantName) < 0) return false
if (wantSinger && norm(h.name).indexOf(wantSinger) < 0 && norm(h.singer).indexOf(wantSinger) < 0) return false
return true
})
if (!matched.length) throw new Error('bili: no exact name+singer hit')
matched.sort((a, b) => Math.abs((a.interval || 0) - wantSec) - Math.abs((b.interval || 0) - wantSec))
return { bvid: matched[0].bvid, aid: matched[0].aid }
}
async function biliCid(item) {
if (item.cid) return item.cid
const q = item.bvid ? 'bvid=' + enc(item.bvid) : 'aid=' + enc(item.aid)
const resp = await httpGet('https://api.bilibili.com/x/web-interface/view?' + q, biliHeaders(), 9000)
const cid = resp.body && resp.body.data && resp.body.data.cid
if (!cid) throw new Error('bili view: status ' + resp.statusCode)
return cid
}
async function biliOfficial(info, quality) {
await biliInit()
const item = await biliResolveItem(info)
const cid = await biliCid(item)
const params = { cid: cid, fnval: 4048, fnver: 0, fourk: 1, web_location: 1315873, wts: Math.round(Date.now() / 1000) }
if (item.bvid) params.bvid = item.bvid; else params.avid = item.aid
const qs = Object.keys(params).sort().map(k => enc(k) + '=' + enc(params[k])).join('&')
params.w_rid = md5(qs + biliMixinKey)
const url = 'https://api.bilibili.com/x/player/wbi/playurl?' + Object.keys(params).map(k => enc(k) + '=' + enc(params[k])).join('&')
const resp = await httpGet(url, biliHeaders(item.bvid ? 'https://www.bilibili.com/video/' + item.bvid : undefined), 9000)
const data = resp.body && resp.body.data
if (resp.statusCode !== 200 || !data) throw new Error('bili playurl: status ' + resp.statusCode + ' code ' + (resp.body && resp.body.code))
if (data.dash && Array.isArray(data.dash.audio) && data.dash.audio.length) {
const audios = data.dash.audio.slice().sort((a, b) => (a.bandwidth || 0) - (b.bandwidth || 0))
const pick = quality === '128k' ? audios[0] : audios[audios.length - 1]
return pick.baseUrl || pick.base_url
}
if (data.durl && data.durl[0]) return data.durl[0].url
throw new Error('bili playurl: no stream')
}
async function biliInjahow(info) {
const item = await biliResolveItem(info)
const q = item.bvid ? 'bv=' + enc(item.bvid) : 'av=' + enc(item.aid)
const resp = await httpGet('https://api.injahow.cn/bparse/?' + q + '&p=1&q=64&format=dash&otype=json', {}, 9000)
const d = resp.body
const url = d && ((d.data && (d.data.url || (d.data.audio && d.data.audio[0]))) || d.url)
if (!validUrl(url)) throw new Error('injahow bili: ' + ((d && d.message) || 'no url'))
return url
}

function buildLines(source, info, quality) {
const qsLine = { key: 'qs-fallback', run: () => qsByName(info, quality)}
switch (source) {
case 'tx': return [
{ key: 'vkeys', run: () => txVkeys(info, quality)},
{ key: 'xunhuisi', run: () => txXunhuisi(info)},
qsLine,
]
case 'kg': return [
{ key: 'xinghai-kg', run: () => kgXinghai(info, quality)},
{ key: 'kugou-official', run: () => kgOfficial(info)},
qsLine,
]
case 'mg': return [
{ key: 'oiapi-mg', run: () => mgOiapi(info)},
{ key: 'xinghai-mg', run: () => mgXinghai(info, quality)},
qsLine,
]
case 'kw': return [
{ key: 'haitang-kw', run: () => kwHaitang(info, quality)},
{ key: 'xinghai-kw', run: () => kwXinghai(info, quality)},
qsLine,
]
case 'wy': return [
{ key: 'gd-wy', run: () => wyGd(info, quality)},
{ key: 'haitang-wy', run: () => wyHaitang(info, quality)},
{ key: 'xinghai-wy', run: () => wyXinghai(info, quality)},
qsLine,
]
case 'bili': return [
{ key: 'bili-official', run: () => biliOfficial(info, quality)},
{ key: 'bili-injahow', run: () => biliInjahow(info)},
qsLine,
]
case 'qs': return [
{ key: 'qs', run: () => qsResolve(info, quality)},
]
default: return []
}
}

on(EVENT_NAMES.request, ({ action, source, info}) => {
if (action === 'search' && source === 'bili') {
info = info || {}
const keyword = info.keyword || info.key || info.name || ''
return biliSearch(keyword, info.page || 1)
}
if (action!== 'musicUrl') return Promise.reject(new Error('action not support: ' + action))
info = info || {}
const musicInfo = info.musicInfo || info
const quality = info.type || '320k'
const lines = buildLines(source, musicInfo, quality)
if (!lines.length) return Promise.reject(new Error('source not support: ' + source))
return firstOk(lines)
})

send(EVENT_NAMES.inited, {
status: true,
openDevTools: false,
sources: {
kw: { name: '酷我', type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac']},
tx: { name: 'QQ', type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac', 'flac24bit']},
kg: { name: '酷狗', type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac']},
wy: { name: '网易', type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac', 'flac24bit']},
mg: { name: '咪咕', type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k']},
qs: { name: '汽水', type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac']},
bili: { name: 'bilibili', type: 'music', actions: ['musicUrl', 'search'], qualitys: ['128k', '320k']},
},
})
