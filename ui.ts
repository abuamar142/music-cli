export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

let lastLineLength = 0;

function padRight(s: string, len: number) {
  if (s.length >= len) return s;
  return s + ' '.repeat(len - s.length);
}

export function drawProgressBar(current: number, total: number, status = '') {
  const barWidth = 40;
  const percentage = Math.min(current / total, 1);
  const filled = Math.floor(barWidth * percentage);
  const empty = barWidth - filled;

  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  const timeDisplay = `${formatTime(current)} / ${formatTime(total)}`;
  const percentDisplay = `${Math.floor(percentage * 100)}%`;

  const statusPart = status ? ` ${status}` : '';
  const out = `\r${bar} ${timeDisplay} ${percentDisplay}${statusPart}`;

  const padded = padRight(out, lastLineLength || out.length);
  process.stdout.write(padded);
  lastLineLength = Math.max(lastLineLength, out.length);
}
