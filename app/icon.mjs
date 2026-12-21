import sharp from "sharp";
import ico from "png-to-ico";
import fs from "node:fs";
fs.mkdirSync("build", { recursive: true });
const png = await sharp(
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" rx="58" fill="#2548cb"/><path fill="white" d="M40 56 H83 L128 128 173 56 H216 V200 H177 V119 L128 190 79 119 V200 H40Z"/></svg>',
  ),
)
  .png()
  .toBuffer();
fs.writeFileSync("build/icon.ico", await ico(png));
