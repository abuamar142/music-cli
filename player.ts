import { promisify } from 'util';
import { exec as execCallback, spawn } from 'child_process';
import * as net from 'net';
import * as fs from 'fs';
import { drawProgressBar } from './ui';
import { parseDuration } from './youtube';

const exec = promisify(execCallback);

export async function playAudio(videoUrl: string, duration: string): Promise<{ stoppedByUser: boolean }> {
  try {
    console.log('\n🎵 Getting audio stream...\n');

    const { stdout } = await exec(`yt-dlp -f bestaudio -g "${videoUrl}"`);
    const audioUrl = stdout.trim();

    if (!audioUrl) {
      throw new Error('Could not get audio stream URL');
    }

    const totalSeconds = parseDuration(duration);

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

      console.log('Press SPACE to pause/resume, ←/→ to seek 10s, ESC to return to search\n');

      let currentTime = 0;
      let paused = false;

      const progressInterval = setInterval(() => {
        if (!paused) {
          currentTime++;
        }
        if (currentTime <= totalSeconds) {
          drawProgressBar(currentTime, totalSeconds, paused ? '⏸️ Paused' : '');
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
            drawProgressBar(currentTime, totalSeconds, paused ? '⏸️ Paused' : '');
            return;
          }
          if (code === 68) {
            sendCommand(['seek', -10, 'relative']);
            currentTime = Math.max(0, currentTime - 10);
            drawProgressBar(currentTime, totalSeconds, paused ? '⏸️ Paused' : '');
            return;
          }
        }

        if (data[0] === 32) {
          paused = !paused;
          sendCommand(['cycle', 'pause']);
          const status = paused ? '⏸️ Paused' : '';
          drawProgressBar(currentTime, totalSeconds, status);
          return;
        }

        if (data[0] === 27 && data.length === 1) {
          // Quit playback and return to the main search prompt (do not exit the program)
          sendCommand(['quit']);
          cleanup();
          setTimeout(() => resolve({ stoppedByUser: false }), 120);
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
