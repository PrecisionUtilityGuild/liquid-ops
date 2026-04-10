import { getShadowStats, getShadowHologram } from "../lib/shadow-service";

const repoPath = process.cwd();
console.log(`Checking shadow stats for: ${repoPath}`);

const stats = getShadowStats(repoPath);

if (stats) {
  console.log("Shadow Stats:", JSON.stringify(stats, null, 2));
} else {
  console.error(
    "Failed to get shadow stats. DB might not exist or be accessible.",
  );
}

console.log(`Checking shadow hologram for: ${repoPath}`);
const hologram = getShadowHologram(repoPath);

if (hologram) {
  console.log("Shadow Hologram:", JSON.stringify(hologram, null, 2));
} else {
  console.error("Failed to get shadow hologram.");
}
