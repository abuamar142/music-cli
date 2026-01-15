#!/usr/bin/env bun

import { input, select } from '@inquirer/prompts';
import ytSearch from 'yt-search';
import { spawn } from 'child_process';
import * as net from 'net';
import * as fs from 'fs';
import { promisify } from 'util';
import { exec as execCallback } from 'child_process';

const exec = promisify(execCallback);

interface VideoInfo {
  title: string;
  videoId: string;
  url: string;
  duration: {
    timestamp: string;
  };
  author: {
    name: string;
  };
}

async function searchYouTube(query: string): Promise<VideoInfo[]> {
  try {
    const result = await ytSearch(query);
    return result.videos.slice(0, 10) as VideoInfo[];
  } catch (error) {
    console.error('Error searching YouTube:', error);
    return [];
  }
}

function parseDuration(timestamp: string): number {
  const parts = timestamp.split(':').map(Number);
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  } else if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function drawProgressBar(current: number, total: number) {
  const barWidth = 40;
  const percentage = Math.min(current / total, 1);
  const filled = Math.floor(barWidth * percentage);
  const empty = barWidth - filled;

  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  const timeDisplay = `${formatTime(current)} / ${formatTime(total)}`;
  const percentDisplay = `${Math.floor(percentage * 100)}%`;

  process.stdout.write(`\r${bar} ${timeDisplay} ${percentDisplay}`);
}

async function playAudio(videoUrl: string, duration: string): Promise<{ stoppedByUser: boolean }> {
  try {
    console.log('\n🎵 Getting audio stream...\n');

    const { stdout } = await exec(`yt-dlp -f bestaudio -g "${videoUrl}"`);
    const audioUrl = stdout.trim();

    if (!audioUrl) {
      throw new Error('Could not get audio stream URL');
    }

    const totalSeconds = parseDuration(duration);

    // Use mpv with IPC socket so we can control pause/seek programmatically
    const socketPath = `/tmp/music-cli-mpv-${Date.now()}.sock`;
    const mpv = spawn('mpv', [
      '--no-video',
      '--really-quiet',
      `--input-ipc-server=${socketPath}`,
      audioUrl
    ], { stdio: ['ignore', 'ignore', 'pipe'] });

    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
    }

    const waitForSocket = async (path: string, timeout = 3000) => {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        if (fs.existsSync(path)) return;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error('MPV IPC socket not available');
    };

    return new Promise<{ stoppedByUser: boolean }>(async (resolve, reject) => {
      try {
        await waitForSocket(socketPath, 5000);
      } catch (err) {
        mpv.kill();
        return reject(err);
      }

      const client = net.createConnection(socketPath);

      const sendCommand = (cmd: any[]) => {
        try {
          client.write(JSON.stringify({ command: cmd }) + '\n');
        } catch (e) {
          // ignore
        }
      };

      console.log('Press SPACE to pause/resume, ←/→ to seek 10s, ESC to stop playback\n');

      let currentTime = 0;
      let paused = false;

      const progressInterval = setInterval(() => {
        if (!paused) {
          currentTime++;
          if (currentTime <= totalSeconds) {
            drawProgressBar(currentTime, totalSeconds);
          }
        }
      }, 1000);

      const cleanup = () => {
        clearInterval(progressInterval);
        if (process.stdin.isTTY) {
          process.stdin.setRawMode(false);
          process.stdin.pause();
        }
        process.stdin.removeListener('data', keyHandler);
        process.removeListener('SIGINT', sigintHandler);
        try { client.end(); } catch (e) {}
        try { if (fs.existsSync(socketPath)) fs.unlinkSync(socketPath); } catch (e) {}
        process.stdout.write('\n');
      };

      const keyHandler = (data: Buffer) => {
        if (data.length >= 3 && data[0] === 27 && data[1] === 91) {
          const code = data[2];
          if (code === 67) {
            sendCommand(['seek', 10, 'relative']);
            currentTime = Math.min(totalSeconds, currentTime + 10);
            drawProgressBar(currentTime, totalSeconds);
            return;
          }
          if (code === 68) {
            sendCommand(['seek', -10, 'relative']);
            currentTime = Math.max(0, currentTime - 10);
            drawProgressBar(currentTime, totalSeconds);
            return;
          }
        }

        if (data[0] === 32) {
          paused = !paused;
          sendCommand(['cycle', 'pause']);
          if (paused) {
            console.log('\n⏸️  Paused\n');
          } else {
            console.log('\n▶️  Resumed\n');
          }
          drawProgressBar(currentTime, totalSeconds);
          return;
        }

        if (data[0] === 27 && data.length === 1) {
          sendCommand(['quit']);
          cleanup();
          resolve({ stoppedByUser: true });
        }
      };

      const sigintHandler = () => {
        sendCommand(['quit']);
        cleanup();
        process.exit(0);
      };

      process.stdin.on('data', keyHandler);
      process.on('SIGINT', sigintHandler);

      mpv.stderr?.on('data', () => {});

      mpv.on('close', (code) => {
        cleanup();
        if (code === 0) {
          console.log('\n✅ Playback finished\n');
          resolve({ stoppedByUser: false });
        } else if (code !== null) {
          reject(new Error(`mpv exited with code ${code}`));
        }
      });

      mpv.on('error', (error) => {
        cleanup();
        reject(error);
      });
    });
  } catch (error) {
    console.error('❌ Error playing audio:', error instanceof Error ? error.message : error);
    throw error;
  }
}

async function main() {
  console.log('🎵 YouTube Music Player\n');

  while (true) {
    try {
      const query = await input({ message: 'Search for music:' });

      if (!query.trim()) {
        console.log('Please enter a search query\n');
        continue;
      }

      console.log('\n🔍 Searching...\n');

      const results = await searchYouTube(query);

      if (results.length === 0) {
        console.log('No results found\n');
        continue;
      }

      let continueWithSameResults = true;
      while (continueWithSameResults) {
        const choices = results.map((video) => ({
          name: `${video.title} - ${video.author.name} [${video.duration.timestamp}]`,
          value: video,
        }));

        const selectedVideo = await select({ message: 'Select a track:', choices });

        console.log(`\n▶️  Now playing: ${selectedVideo.title}\n`);

        const { stoppedByUser } = await playAudio(selectedVideo.url, selectedVideo.duration.timestamp);

        continueWithSameResults = stoppedByUser;
      }

    } catch (error) {
      if (error instanceof Error && error.message.includes('User force closed')) {
        console.log('\n👋 Goodbye!\n');
        process.exit(0);
      }
      console.error('Error:', error);
      console.log('\n');
    }
  }
}

async function main() {
  console.log('🎵 YouTube Music Player\n');

  while (true) {
    try {
      // Get search query from user
      const query = await input({
        message: 'Search for music:',
      });

      if (!query.trim()) {
        console.log('Please enter a search query\n');
        continue;
      }

      console.log('\n🔍 Searching...\n');

      // Search YouTube
      const results = await searchYouTube(query);

      if (results.length === 0) {
        console.log('No results found\n');
        continue;
      }

      // Keep showing the same results until user finishes a song naturally
      let continueWithSameResults = true;
      while (continueWithSameResults) {
        // Let user select a video
        const choices = results.map((video) => ({
          name: `${video.title} - ${video.author.name} [${video.duration.timestamp}]`,
          value: video,
        }));

        const selectedVideo = await select({
          message: 'Select a track:',
          choices,
        });

        console.log(`\n▶️  Now playing: ${selectedVideo.title}\n`);

        // Play the selected video
        const { stoppedByUser } = await playAudio(selectedVideo.url, selectedVideo.duration.timestamp);

        // If stopped by user (Esc), show the same results again
        // If finished naturally, exit loop and ask for new search
        continueWithSameResults = stoppedByUser;
      }

    } catch (error) {
      if (error instanceof Error && error.message.includes('User force closed')) {
        console.log('\n👋 Goodbye!\n');
        process.exit(0);
      }
      console.error('Error:', error);
      console.log('\n');
    }
  }
}

main();
