import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const historicalPath = path.join(directory, "../public/data/historical.json");
const historical = JSON.parse(fs.readFileSync(historicalPath, "utf8"));

if (historical.schemaVersion !== "2.0.0") {
  throw new Error(
    "The verified historical data derivative is missing. Run scripts/data/build_dataset.py from the project root.",
  );
}

console.log(
  "Historical network fetching is retired. The verified local pipeline already generated public/data/historical.json.",
);
