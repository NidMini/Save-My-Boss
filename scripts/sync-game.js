// Keep the single-file game as the source of truth and copy it into Vite's public folder.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const src = path.join(root, "Save My Boss (2).html");
const dstDir = path.join(root, "public");
const dst = path.join(dstDir, "game.html");

fs.mkdirSync(dstDir, { recursive: true });
fs.copyFileSync(src, dst);

// Static-host fallback: upload this folder as-is if you only need the playable game.
const webDir = path.join(root, "web");
fs.mkdirSync(webDir, { recursive: true });
fs.copyFileSync(src, path.join(webDir, "index.html"));
console.log(`Synced ${path.basename(src)} -> public/game.html + web/index.html`);
