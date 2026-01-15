import { input, select } from "@inquirer/prompts";
import { searchYouTube } from "./youtube";
import { showQueue, queue } from "./queue";
import { playAudio } from "./player";
import type { VideoInfo } from "./types";

async function main() {
  console.log("🎵 YouTube Music Player\n");

  while (true) {
    try {
      const query = await input({
        message: "Search for music (type :queue to view queue):",
      });

      if (!query.trim()) {
        console.log("Please enter a search query\n");
        continue;
      }

      if (query.trim() === ":queue") {
        await showQueue();
        continue;
      }

      console.log("\n🔍 Searching...\n");

      const results = await searchYouTube(query);

      if (results.length === 0) {
        console.log("No results found\n");
        continue;
      }

      let continueWithSameResults = true;
      while (continueWithSameResults) {
        const choices = results.map((video) => ({
          name: `${video.title} - ${video.author.name} [${video.duration.timestamp}]`,
          value: video as VideoInfo,
        }));

        const selectedVideo = await select({
          message: "Select a track:",
          choices,
        });

        const postAction = await select({
          message: `Selected: ${selectedVideo.title}`,
          choices: [
            { name: "Play now", value: "play" },
            { name: "Add to queue", value: "queue" },
            { name: "Back", value: "back" },
          ],
        });

        if (postAction === "queue") {
          queue.push(selectedVideo);
          console.log(`\n➕ Added to queue: ${selectedVideo.title}\n`);
          const whereNext = await select({
            message: "After adding to queue, where next?",
            choices: [
              { name: "Back to same results", value: "results" },
              { name: "Search new keyword", value: "search" },
            ],
          });
          continueWithSameResults = whereNext === "results";
          continue;
        }

        if (postAction === "back") {
          continueWithSameResults = true;
          continue;
        }

        console.log(`\n▶️  Now playing: ${selectedVideo.title}\n`);

        const { stoppedByUser } = await playAudio(
          selectedVideo.url,
          selectedVideo.duration.timestamp
        );

        if (!stoppedByUser && queue.length > 0) {
          while (queue.length > 0) {
            const next = queue.shift()!;
            console.log(`\n▶️  Now playing from queue: ${next.title}\n`);
            const res = await playAudio(next.url, next.duration.timestamp);
            if (res.stoppedByUser) break;
          }
          continueWithSameResults = false;
        } else {
          continueWithSameResults = stoppedByUser;
        }
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("User force closed")
      ) {
        console.log("\n👋 Goodbye!\n");
        process.exit(0);
      }
      console.error("Error:", error);
      console.log("\n");
    }
  }
}

main();
