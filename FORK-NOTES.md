# 洛雪音樂 iOS：Wentsy 版更新備忘

目前實機驗證版：1.0.0（build 11），[修正分支 `fix/library-removal-alert`](https://github.com/Wentsy/LXMusic-iOS/tree/fix/library-removal-alert)，[提交 `6461e33`](https://github.com/Wentsy/LXMusic-iOS/commit/6461e33c4671c992fb7d69a6fc45dc9d02825b1d)。上游基準：[作者版 `cd39cab`](https://github.com/3502408704/LXMusic-iOS/commit/cd39cabf7d65f85bcbc08a5771934cddf127de7c)。

## 改了什麼

- 原版在「資料庫 → 已下載」選「從資料庫移除」，按彈窗內的「移除」後，歌曲仍留在清單，VoiceOver 沒有報錯。原版只有一次確認，不是漏按；無反應的根因未獨立證實。
- `MusicLibraryScreen.swift`、`MusicSongActions.swift`：把資料庫歌曲的移除確認改到列表頁面頂端；用 VoiceOver 選移除後，可找到具名的確認按鈕。成功或失敗文字會留在頁面，並嘗試播報。其他歌曲列表仍可用原本的確認流程。
- `MusicLibraryStore.swift`：確認移除時先重讀磁碟上的最新索引，再走既有刪除流程；保留索引不可讀或再次發生寫入衝突時的保護，也保留下載中的歌曲不可移除的檢查。包含重讀索引、移除、保留線上歌單條目及重新下載的回歸測試程式碼。
- [完整差異](https://github.com/Wentsy/LXMusic-iOS/compare/cd39cabf7d65f85bcbc08a5771934cddf127de7c...6461e33c4671c992fb7d69a6fc45dc9d02825b1d)另含 Swift 建置相容性、CI 和版本號調整；這些不是刪歌修正本身，不要直接把整套舊改動搬到新版。

## 上游更新時

先檢查作者新版是否已修正，再在 iOS 18 開啟 VoiceOver，用一首已下載的歌走完「從資料庫移除 → 確認」，確認歌曲消失、重開 App 後仍不在清單，而且能重新下載。若作者版已通過，就不帶回本 fork 的刪歌改動；若仍失敗，再以新上游為基準，參照 `350689c` 和 `6461e33` 裡與刪歌有關的改動，適配後重測。

目前 build 11 已在 iOS 18 實機確認能移除歌曲；尚未收到重新下載的實測結果。
