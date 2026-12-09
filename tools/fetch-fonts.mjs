import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const cssUrl = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&family=Press+Start+2P&family=Share+Tech+Mono&display=swap";
const response = await fetch(cssUrl, {
    headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
    }
});
if (!response.ok) throw new Error(`css ${response.status}`);
const css = await response.text();
const keep = new Set(["latin", "latin-ext", "cyrillic", "cyrillic-ext"]);
const blocks = css.split(/(?=\/\*)/);
const outDir = path.resolve("assets/fonts");
await mkdir(outDir, { recursive: true });
const kept = [];

for (const block of blocks) {
    const subset = block.match(/^\/\*\s*([^*]+?)\s*\*\//)?.[1];
    if (!subset || !keep.has(subset)) continue;
    const family = block.match(/font-family:\s*'([^']+)'/)?.[1];
    const weight = block.match(/font-weight:\s*(\d+)/)?.[1];
    const src = block.match(/url\((https:[^)]+)\)/)?.[1];
    if (!family || !weight || !src) throw new Error(`bad block ${subset} ${family}`);
    const slug = `${family.toLowerCase().replace(/\s+/g, "-")}-${weight}-${subset}.woff2`;
    const font = await fetch(src);
    if (!font.ok) throw new Error(`${font.status} ${src}`);
    await writeFile(path.join(outDir, slug), Buffer.from(await font.arrayBuffer()));
    kept.push(block.replace(src, slug));
}

const notice = `/* Inter, JetBrains Mono, Press Start 2P, Share Tech Mono — SIL Open Font License 1.1. https://fonts.google.com/ */\n`;
await writeFile(path.join(outDir, "fonts.css"), notice + kept.join("\n"));
console.log(`fonts: ${kept.length} files`);
