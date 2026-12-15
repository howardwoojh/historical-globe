import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const destination = path.resolve(".output/public");
const source = path.join(destination, "index.html");
const globeDirectory = path.join(destination, "globe-prototype");

await mkdir(globeDirectory, { recursive: true });
await Promise.all([
  copyFile(source, path.join(globeDirectory, "index.html")),
  copyFile(source, path.join(destination, "404.html")),
]);
