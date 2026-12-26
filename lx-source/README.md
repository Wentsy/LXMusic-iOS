# 薯条星球音樂設定

薯条星球（支援落雪音源與 MusicFree 插件的 iOS 播放器）用的音源與插件，照下面連結匯入即可。

## 一、落雪音源 MusicFree转落雪

- 平台：酷我、QQ、酷狗、網易、咪咕、汽水（不含 bilibili）
- 匯入連結：
  https://raw.githubusercontent.com/Wentsy/LXMusic-iOS/main/lx-source/musicfree-to-lx.js
- 更新方式：同一個連結在線更新，腳本內建自我更新檢查，有新版 App 會跳提示，按更新就好，不用換連結、不用刪舊版。剛推新版時 GitHub 快取要等幾分鐘才看得到。
- 已知限制：咪咕本體未修好，播咪咕的歌時自動找汽水同名同歌手的版本兜底，找不到就失敗，不拿翻唱充數。

## 二、B 站插件（412 修復版）

- 基於 hebijunge B 站插件 1.1.16 的 412 風控修復版（克勞德修復）。
- 匯入連結：
  https://raw.githubusercontent.com/Wentsy/LXMusic-iOS/main/lx-source/bilibili-412fix.plugin.js
- 更新方式：連結指向本倉庫，在線更新不會被原作者版本覆蓋掉 412 修復。版本號只用純數字。
- 原理：請求送往 B 站前先補上裝置指紋 Cookie（buvid3/buvid4，取自 finger/spi），遇到 412 換一組重試；搜尋被風控回空結果時改走非 wbi 搜尋接口。

## 三、YouTube Music 插件（原作者維護）

- 匯入連結：
  https://fastly.jsdelivr.net/gh/hebijunge/musicfree-plugins@master/plugins/ytmusic-source.plugin.js
- 注意：要用 YouTube Music 插件，不要用官方 YouTube 插件（官方的目前播不了）；需要能連上 Google 的網路。

## 維護

- 落雪音源與 B 站插件每週一、週四複測線路，失效時修復、升版本號後推到本倉庫。
- 全部線路都是第三方公開接口，隨時可能失效或限流，請勿高頻濫用。
