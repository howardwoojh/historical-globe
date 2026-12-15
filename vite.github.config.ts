import path from "node:path";
import { defineConfig } from "vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "historical-globe";

export default defineConfig({
  base: `/${repositoryName}/`,
  root: path.resolve(process.cwd(), "github-pages"),
  publicDir: path.resolve(process.cwd(), "public"),
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), viteReact()],
  build: {
    outDir: path.resolve(process.cwd(), ".output/public"),
    emptyOutDir: true,
  },
});
