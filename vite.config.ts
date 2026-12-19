import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { projects, projectPath } from "./src/data/projects.ts";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "project-entry-pages",
      apply: "build",
      async writeBundle({ dir }) {
        if (!dir) return;
        await Promise.all(projects.map(async (project) => {
          const folder = join(dir, projectPath(project.id));
          await mkdir(folder, { recursive: true });
          await copyFile(join(dir, "index.html"), join(folder, "index.html"));
        }));
      },
    },
  ],
  base: "/",
});
