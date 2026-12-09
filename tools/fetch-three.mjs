import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const version = "0.160.0";
const origin = `https://unpkg.com/three@${version}/`;
const destRoot = path.resolve("assets/vendor/three", version);
const seeds = [
    "build/three.module.js",
    "examples/jsm/controls/PointerLockControls.js",
    "examples/jsm/postprocessing/EffectComposer.js",
    "examples/jsm/postprocessing/RenderPass.js",
    "examples/jsm/postprocessing/UnrealBloomPass.js",
    "examples/jsm/postprocessing/OutputPass.js",
    "LICENSE"
];

const seen = new Set();
const queue = [...seeds];

while (queue.length) {
    const rel = queue.pop();
    if (seen.has(rel)) continue;
    seen.add(rel);
    const response = await fetch(origin + rel);
    if (!response.ok) throw new Error(`${response.status} ${rel}`);
    const text = rel.endsWith(".js") ? await response.text() : Buffer.from(await response.arrayBuffer());
    const file = path.join(destRoot, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    if (typeof text !== "string") continue;
    for (const match of text.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
        let next = path.posix.normalize(path.posix.join(path.posix.dirname(rel), match[1]));
        if (!next.endsWith(".js")) next += ".js";
        queue.push(next);
    }
}

console.log(`three@${version}: ${seen.size} files`);
