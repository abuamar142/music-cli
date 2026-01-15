# YouTube Music Player CLI

A minimal terminal music player that searches YouTube and streams audio without saving files.

## Features

- Search YouTube and select tracks interactively
- Play audio streams directly (no local storage)
- Playback controls while playing:
  - `SPACE`: pause / resume
  - `←` / `→`: seek backward/forward 10 seconds
  - `ESC`: stop current playback and return to search
- Inline progress bar with time and percentage
- Queue support:
  - Add search results to a queue
  - `:queue` command at the search prompt to view/play/remove queued items
  - Autoplay queue after the current track finishes

## Prerequisites

Install the following tools on your system:

1. Bun (JS runtime)
   ```bash
   curl -fsSL https://bun.sh/install | bash
   ```

2. mpv — used for playback and IPC control
   - Debian/Ubuntu: `sudo apt install mpv`
   - Arch: `sudo pacman -S mpv`
   - macOS (Homebrew): `brew install mpv`

3. yt-dlp — used to obtain direct audio stream URLs
   - macOS: `brew install yt-dlp`
   - Linux: `sudo apt install yt-dlp` or `pip install yt-dlp`

Optional (if not already available): `yt-search` is a project dependency and will be installed by `bun`.

## Installation

Install dependencies with Bun:

```bash
bun install
```

## Running

Start the player:

```bash
bun run index.ts
```

Or make the file executable and run directly:

```bash
chmod +x index.ts
./index.ts
```

## Usage notes

1. At the prompt type a search keyword (e.g. `lofi beats`) and press Enter.
2. Use the arrow keys to pick a track and press Enter.
3. After selecting a track you can choose `Play now` or `Add to queue`.
   - After adding to queue you'll be asked whether to stay on the same search results or enter a new search.
4. While playing:
   - Press `SPACE` to pause/resume (status updates inline without extra lines).
   - Press `→` / `←` to seek +10s / -10s.
   - Press `ESC` to stop playback and return to the search prompt (program keeps running).
5. Use `:queue` at the search prompt to open the queue menu (play or remove queued items).

## Implementation details

- Uses `yt-dlp` to resolve the best audio stream URL for a selected YouTube video.
- Uses `mpv` with an IPC socket so the CLI can send pause/seek/quit commands programmatically.
- Progress and status are rendered inline to keep the terminal clean.
- Code is split into modules: `index.ts` (CLI flow), `player.ts` (mpv control), `queue.ts` (queue logic), `youtube.ts` (search & duration parsing), `ui.ts` (progress UI), and `types.ts` (shared types).

## Troubleshooting

- If playback controls don't work, confirm `mpv` is installed and accessible in your PATH.
- If yt-dlp fails to get a stream URL, update `yt-dlp` to the latest version.

## License

This project is provided as-is.
