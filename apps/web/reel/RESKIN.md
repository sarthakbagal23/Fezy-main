# Re-skin the reel (about a minute of editing)

Edit ONLY `config.js`. Timing, music and layout are locked, so changing text never breaks the sync.

| field | limit | notes |
|---|---|---|
| brand | 18 chars | shown as pill, marquee, recap chip, end-card lockup |
| hook | 28 chars | 1-4 words works best; splits into two shots, last word is highlighted |
| subline | 50 chars | sentence case, wraps to 4 lines max |
| benefits | 3 x 24 chars | exactly three |
| statValue | 6 chars | digits roll up; e.g. 120+  48h  $5K  3x |
| statLabel | 28 chars | |
| cta | 24 chars | |
| handle | 28 chars | URL or @handle |
| logo / image | file path or null | null = type-only version of those shots |
| theme | signal / orchid / citrus, or { bg, ink, accent } | |

Over-limit text is shrunk to fit and a warning is printed to the console.

## Re-render
From the folder that contains `reel/`:

    MOTION_REEL=<path to the motion-reel skill> node reel/rerender.mjs

Needs node 22+, ffmpeg, uv and playwright with Chromium. About 9 minutes on a CPU-only machine.
Output: out/reel/final.mp4
