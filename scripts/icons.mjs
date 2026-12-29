/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import sharp from "sharp";
await Promise.all([
  [192, "icon-192.png"], [512, "icon-512.png"], [180, "apple-touch-icon.png"]
].map(([size, name]) => sharp("public/icon.svg").resize(size, size).png().toFile(`public/${name}`)));
