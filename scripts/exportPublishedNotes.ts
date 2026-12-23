import { writeFileSync } from "node:fs";
import { loadEnv } from "vite";
import { readSourceNotes } from "./noteSource.ts";

const env = loadEnv("production", process.cwd(), "MHDN_");
const vault = env.MHDN_VAULT_DIR;
if (!vault) throw new Error("MHDN_VAULT_DIR is required to export notes.");
const notes = readSourceNotes(vault, false);
const destination = new URL("../src/data/published-notes.json", import.meta.url);

writeFileSync(destination, JSON.stringify(notes, null, 2) + "\n", "utf-8");
console.log(`Exported ${notes.length} published notes to src/data/published-notes.json`);
