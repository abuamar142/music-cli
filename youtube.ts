import ytSearch from 'yt-search';
import type { VideoInfo } from './types';

export async function searchYouTube(query: string): Promise<VideoInfo[]> {
  try {
    const result = await ytSearch(query);
    return result.videos.slice(0, 10) as VideoInfo[];
  } catch (error) {
    console.error('Error searching YouTube:', error);
    return [];
  }
}

export function parseDuration(timestamp: string): number {
  const parts = timestamp.split(':').map(Number);
  if (parts.length === 2) {
    return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
  } else if (parts.length === 3) {
    return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
  }
  return 0;
}
