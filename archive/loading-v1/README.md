# Lowtide loading song, v1

The first loading-screen song (91 s). Replaced on 2026-12-01 by the loading theme made in
`tools/music` (`lowtide/media/loading.mp3`, lossless master in `audio-src/lowtide-loading.flac`).

- `loading.flac`: the lossless master as it shipped.

To bring it back: encode it to `lowtide/media/loading.mp3` (256 kbps, 48 kHz). The game loads the
file by that name, so nothing else changes.

```bash
ffmpeg -i archive/loading-v1/loading.flac -c:a libmp3lame -b:a 256k lowtide/media/loading.mp3
```
