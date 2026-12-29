/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
const files = await readdir(".next/static", { recursive: true, withFileTypes: true });
const assets = files.filter(file => file.isFile() && /\.(js|css|woff2?)$/.test(file.name)).map(file =>
  `/_next/static/${file.parentPath.replaceAll("\\", "/").split(".next/static/")[1] ?? ""}/${file.name}`.replace("/static//", "/static/")
);
const build = (await readFile(".next/BUILD_ID", "utf8")).trim();
const template = await readFile("scripts/service-worker.js", "utf8");
await writeFile("public/offline-assets.json", JSON.stringify(assets));
await writeFile("public/sw.js", template.replace("BUILD_ID", build));
console.log(`Offline shell prepared: ${assets.length} static assets, build ${build}`);
