import { select } from "@inquirer/prompts";
import type { VideoInfo } from "./types";
import { playAudio } from "./player";

export const queue: VideoInfo[] = [];

export async function showQueue(): Promise<void> {
  if (queue.length === 0) {
    console.log("\nNo items in queue\n");
    return;
  }

  const choices = queue.map((v, i) => ({
    name: `${i + 1}. ${v.title} - ${v.author.name} [${v.duration.timestamp}]`,
    value: i,
  }));
  choices.push({ name: "Back", value: -1 });

  const idx = await select({ message: "Queue:", choices });
  if (idx === -1) return;

  const video = queue[idx];
  if (!video) return;

  const action = await select({
    message: `Selected: ${video.title}`,
    choices: [
      { name: "Play now", value: "play" },
      { name: "Remove from queue", value: "remove" },
      { name: "Back", value: "back" },
    ],
  });

  if (action === "play") {
    queue.splice(idx, 1);
    await playAudio(video.url, video.duration.timestamp);
    // autoplay remaining queue
    while (queue.length > 0) {
      const next = queue.shift()!;
      await playAudio(next.url, next.duration.timestamp);
    }
  } else if (action === "remove") {
    queue.splice(idx, 1);
    console.log("\nRemoved from queue\n");
  }
}
