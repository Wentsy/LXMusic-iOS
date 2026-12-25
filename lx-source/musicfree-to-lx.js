/**
* @name MusicFree转落雪
* @description 六平台 kw/tx/kg/wy/mg/qs：公開解析接口多線備援，含汽水(qs)與跨平台同名兜底
* @author 木木（依公開音源專案揭露的接口重新實作，見說明.md 出處）
* @version 3.2.2
* @homepage https://github.com/Wentsy/LXMusic-iOS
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
case 'qs': return [
{ key: 'qs', run: () => qsResolve(info, quality)},
]
default: return []
}
}

on(EVENT_NAMES.request, ({ action, source, info}) => {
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
},
})

// 自我更新檢查：抓倉庫最新版比對版本號，有新版就發 updateAlert 提示
;(function checkUpdate() {
try {
const CURRENT = '3.2.2'
const UPDATE_URL = 'https://raw.githubusercontent.com/Wentsy/LXMusic-iOS/main/lx-source/musicfree-to-lx.js'
httpGet(UPDATE_URL, {}, 9000).then(resp => {
const text = typeof resp.body === 'string' ? resp.body : ''
const m = text.match(/@version\s+([0-9]+(?:\.[0-9]+)*)/)
if (!m) return
const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d } return 0 }
if (cmp(m[1], CURRENT) > 0) {
send(EVENT_NAMES.updateAlert, { log: 'MusicFree转落雪 有新版本 ' + m[1] + '（目前 ' + CURRENT + '），請更新音源。', updateUrl: UPDATE_URL })
}
}).catch(() => {})
} catch (e) {}
})()
