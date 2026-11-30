# 洛雪音樂 iOS：Wentsy 版更新備忘

目前實機驗證版：1.0.0（build 11），[修正分支 `fix/library-removal-alert`](https://github.com/Wentsy/LXMusic-iOS/tree/fix/library-removal-alert)，[提交 `6461e33`](https://github.com/Wentsy/LXMusic-iOS/commit/6461e33c4671c992fb7d69a6fc45dc9d02825b1d)。上游基準：[作者版 `cd39cab`](https://github.com/3502408704/LXMusic-iOS/commit/cd39cabf7d65f85bcbc08a5771934cddf127de7c)。

## 改了什麼

- 原版在「資料庫 → 已下載」選「從資料庫移除」，按彈窗內的「移除」後，歌曲仍留在清單，VoiceOver 沒有報錯。原版只有一次確認，不是漏按；無反應的根因未獨立證實。
- `MusicLibraryScreen.swift`、`MusicSongActions.swift`：把資料庫歌曲的移除確認改到列表頁面頂端；用 VoiceOver 選移除後，可找到具名的確認按鈕。成功或失敗文字會留在頁面，並嘗試播報。其他歌曲列表仍可用原本的確認流程。
- `MusicLibraryStore.swift`：確認移除時先重讀磁碟上的最新索引，再走既有刪除流程；保留索引不可讀或再次發生寫入衝突時的保護，也保留下載中的歌曲不可移除的檢查。包含重讀索引、移除、保留線上歌單條目及重新下載的回歸測試程式碼。
- [完整差異](https://github.com/Wentsy/LXMusic-iOS/compare/cd39cabf7d65f85bcbc08a5771934cddf127de7c...6461e33c4671c992fb7d69a6fc45dc9d02825b1d)另含 Swift 建置相容性、CI 和版本號調整；這些不是刪歌修正本身，不要直接把整套舊改動搬到新版。

## 上游更新時

先查作者新版的更新日誌（GitHub Release 說明、CHANGELOG 或版本說明），看是否明確提到已修正「資料庫 → 已下載」確認移除後歌曲仍留在清單的問題。若明確提到已修，就不帶回我們的補丁；若沒提到、沒寫清楚或沒有更新日誌，就以新版為基準，參照 `350689c` 和 `6461e33` 先套用我們已驗證的刪歌修正，不必等希希先裝未加補丁的作者版測試。整合後再驗證移除與重新下載。

目前 build 11 已在 iOS 18 實機確認能移除歌曲；尚未收到重新下載的實測結果。