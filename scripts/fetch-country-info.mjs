import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const codesRes = await fetch("https://raw.githubusercontent.com/lukes/ISO-3166-Countries-with-Regional-Codes/master/all/all.json");
  const codes = await codesRes.json();
  
  const curRes = await fetch("https://raw.githubusercontent.com/samayo/country-json/master/src/country-by-currency-name.json");
  const currencies = await curRes.json();
  const curMap = {};
  for (const c of currencies) curMap[c.country] = c.currency_name;

  const info = {};
  for (const row of codes) {
    const iso3 = row["alpha-3"];
    const iso2 = row["alpha-2"].toLowerCase();
    
    info[iso3] = {
      flag: `https://flagcdn.com/${iso2}.svg`,
      currency: curMap[row.name] || "Unknown",
    };
  }

  const destPath = path.join(__dirname, "../public/data/country-info.json");
  fs.writeFileSync(destPath, JSON.stringify(info));
  console.log(`Saved country info to ${destPath}`);
}

main().catch(console.error);
