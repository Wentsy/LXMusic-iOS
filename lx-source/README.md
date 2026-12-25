# 落雪音源 v3（薯条星球用，含 bilibili 實驗平台）

## 檔案
- `musicfree-to-lx-v3.js`：七平台 kw/tx/kg/wy/mg/qs/bili，單檔約 23KB。
- v2 在 `~/workspace/proactivity/lx-source-v2/`，未覆蓋；v3 不合用可隨時換回 v2。

## 匯入方法
薯条星球 → 設定 → 自定義音源 → 本地匯入 → 選擇 `musicfree-to-lx-v3.js` → 啟用。
建議先停用/移除 v2 再匯入 v3，避免兩個同名音源互相干擾。

## v3 與 v2 差異
1. 新增 `bili`（bilibili）平台宣告，actions 含 `musicUrl` 與 `search`，
   音質 128k/320k（取 DASH 音訊軌最低/最高碼率）。
2. bili musicUrl 處理順序：
   - musicInfo 有 bvid/aid/cid/id（含 BV 號）→ 直接用它取流；
   - 只有歌名歌手 → 先搜 B 站，標題須含歌名、且標題或 UP 主含歌手才採用
     （嚴格核對，不拿翻唱/錯歌充數），再取流。
3. bili 取流線路（依序備援，單線逾時 9 秒）：
   - 官方 `x/player/wbi/playurl`：buvid3/buvid4 cookie + WBI 簽名（內建 MD5）+ Referer；
   - injahow 公開解析 `api.injahow.cn/bparse`（出處見下）；
   - 汽水同名同歌手兜底（與其他平台相同）。
4. 修 v2 一個 bug：v2 呼叫了未定義的 `qsLunaByTrackId`，汽水 Luna 直連其實
   從未執行、一直靠星海 qs 取鏈；v3 補上該函數（含一次重試）。

## 實測結果（2026-12-25，Node 模擬落雪環境，雲端 IP）
- bili search「晴天 周杰伦」：✅ 通，1.7 秒回 20 筆，格式含 name/singer/bvid/interval/img。
- bili musicUrl（BV1BZbSzZEGT《晴天》）：❌ 官方線 412、injahow 回「请求异常」、
  汽水搜不到周杰倫原版 → 誠實失敗。另試過帶 bili_ticket、dm_img 參數、
  html5 platform、App/TV playurl，雲端全數 412/404/-400。
- bili musicUrl（只有歌名歌手《成都》赵雷）：⚠️ B 站兩線同樣失敗，
  最後由汽水兜底拿到連結（13.5 秒）——這是汽水的歌，不是 B 站取流成功。
- tx《晴天》320k：✅ 1.6 秒拿到 QQ CDN 連結（六平台未改壞）。
- qs《成都》320k：✅ 6.6 秒拿到連結。

結論：**bili 取流在雲端未測通**，412 是 B 站對未登入/機房 IP 的風控。
使用者手機 IP 環境不同（且薯条星球作者說 B 站插件在他那邊能播），
v3 的 bili 邏輯完整，值得在薯条星球實機試一次；不要預期一定能播。

## 使用者需回報
1. 匯入 v3 後，音源列表/站點有沒有出現 bilibili？
2. 若有出現，搜尋和播放是否真的被呼叫（搜得到歌嗎）？
3. 播放時是否仍報 412 或其他錯誤？錯誤原文是什麼？
4. 原六平台（尤其汽水、QQ）是否仍正常？
若站點沒出現 bilibili，代表薯条星球不接受自定義音源宣告新平台，
那 B 站就只能走 MusicFree 插件那條路，v3 其餘平台照常使用即可。

## 已知限制
- bili 搜尋格式為盡量相容的猜測格式（落雪自定義音源無標準 search 規格），
  薯条星球是否呼叫、格式是否對得上，需實機驗證。
- B 站 DASH 音訊連結通常需要 Referer 才能播；落雪 musicUrl 只回傳 URL、
  不能附帶請求頭，若薯条星球播放時不帶 Referer，可能 403。
- 全部線路都是第三方公開接口，隨時可能失效或限流，請勿高頻濫用。

## 出處
- B 站官方接口與 WBI 簽名/buvid 做法：公開文件整理
  （docs.chcat1320.top 哔哩哔哩 Web API 文档，資料源自 bilibili-api-python）。
- injahow/bilibili-parse（MIT）：公開 demo 接口 api.injahow.cn/bparse。
- 其餘六平台線路出處同 v2 說明.md。

## 2026-12-25 更新 v3.1.0
- 移除 bilibili 平台宣告：薯条星球收不到 B 站連結，實機驗證行不通，B 站改走 MusicFree 插件。
- B 站與 YouTube Music 走 MusicFree 插件，用原作者 hebijunge 的連結匯入並定期更新（本倉庫只維護自製落雪音源）：
  - B站：https://fastly.jsdelivr.net/gh/hebijunge/musicfree-plugins@master/plugins/bilibili-source.plugin.js
  - YouTube Music：https://fastly.jsdelivr.net/gh/hebijunge/musicfree-plugins@master/plugins/ytmusic-source.plugin.js

## bilibili MusicFree 插件（412 修復版）
- `bilibili-412fix.plugin.js`：基於 hebijunge B 站插件 1.1.16 的 412 風控修復版（克勞德修復，2026-12-25 雲端實測搜尋+取流均通）。
- 匯入連結（srcUrl 已指向此連結，可在線更新）：
  https://raw.githubusercontent.com/Wentsy/LXMusic-iOS/main/lx-source/bilibili-412fix.plugin.js
