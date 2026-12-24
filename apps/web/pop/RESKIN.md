# Re-skin the Pop reel (about a minute of editing)

Edit ONLY `config.js`. Timing, music and layout are locked, so changing text never breaks the sync.

| field | limit | notes |
|---|---|---|
| brand | 18 | notification title, marquee, recap, end-card lockup |
| hook | 28 | 1-4 words works best; split over two shots, last word on a slab |
| subline | 50 | shown in the first notification |
| benefits | 3 x 24 | settings-list rows, then sticker cards |
| listTitle / listDone | 18 / 12 | list header and the pill under it |
| statValue / statLabel | 6 / 28 | digits roll up; e.g. 120+  48h  $5K |
| badge | 10 | starburst sticker |
| modalTitle / modalBody / modalButton / modalDismiss | 24 / 80 / 20 / 14 | the bottom-sheet modal |
| cta / handle | 24 / 28 | end card |
| stickers | any of fire, heart, sparkle, star | which graphics fly around |
| logo / image | file path or null | logo = notification + modal icon + lockup; image = phone wallpaper + polaroid |
| theme | cobalt / blush / sunset, or { bg, ink, accent } | |

Over-limit text is shrunk to fit and a warning is printed to the console.

## Re-render
From the folder that contains `pop/`:

    MOTION_REEL=<path to the motion-reel skill> node pop/rerender.mjs

Needs node 22+, ffmpeg, uv and playwright with Chromium. About 8 minutes on a CPU-only machine.
Output: out/pop/final.mp4
