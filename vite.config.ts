import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { projects, projectPath } from "./src/data/projects.ts";
import type { Note } from "./src/data/notes.ts";
import publishedNotes from "./src/data/published-notes.json" with { type: "json" };
import { sourceNotesModule, publishedNotesModule } from "./scripts/noteSource.ts";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "MHDN_");
  const vault = env.MHDN_VAULT_DIR;
  const notes = vault && (command === "serve" || mode === "local-notes")
    ? sourceNotesModule(vault, true)
    : publishedNotesModule(publishedNotes as Note[]);

  return {
    plugins: [
      react(),
      notes.plugin,
      {
        name: "archive-entry-pages",
        apply: "build",
        transformIndexHtml: {
          order: "post",
          handler(html) {
            return html.replace('<script type="module" crossorigin', '<script type="module" blocking="render" crossorigin');
          },
        },
        async writeBundle({ dir }) {
          if (!dir) return;
          const paths = [
            ...projects.map((project) => projectPath(project.id)),
            "/notes/",
            ...notes.getNotes().flatMap((note) => [
              `/notes/${note.id}/`,
              ...(note.redirects ?? []).map((redirect) => `/notes/${redirect.id}/`),
            ]),
          ];
          await Promise.all(paths.map(async (path) => {
            const folder = join(dir, path);
            await mkdir(folder, { recursive: true });
            await copyFile(join(dir, "index.html"), join(folder, "index.html"));
          }));
        },
      },
    ],
    base: "/",
  };
});
