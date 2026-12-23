import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, posix } from "node:path";
import { parse } from "yaml";
import type { Plugin, ViteDevServer } from "vite";
import type { DocumentType, Note, NoteSection } from "../src/data/notes.ts";

const moduleId = "virtual:mhdn-notes";
const endpoint = "/__mhdn/notes.json";
const legacyFolder = "30 영구 노트";
const studyFolder = "study-lab";
type NoteFile = { path: string; relative: string; kind: "legacy" | "foundation" | "applied" | "guide"; mtime: number; size: number; topicOrder?: number };
type NoteCollection = { files: NoteFile[]; indexes: { path: string; relative: string; mtime: number; size: number }[] };
type Draft = Note & { names: string[]; sourcePath: string; anchors: string[] };

function fileInfo(path: string, relative: string) {
  const info = statSync(path);
  return { path, relative, mtime: info.mtimeMs, size: info.size };
}

function collectNoteFiles(vault: string): NoteCollection {
  const files: NoteFile[] = [];
  const indexes: NoteCollection["indexes"] = [];

  const collect = (relative: string, kind: NoteFile["kind"], topicOrder?: number, recursive = false) => {
    for (const entry of readdirSync(join(vault, relative), { withFileTypes: true })) {
      const child = relative + "/" + entry.name;
      if (entry.isDirectory() && recursive) collect(child, kind, topicOrder, true);
      else if (entry.isFile() && entry.name.endsWith(".md")) {
        files.push({ ...fileInfo(join(vault, child), child), kind, topicOrder });
      }
    }
  };

  if (existsSync(join(vault, studyFolder))) {
    for (const entry of readdirSync(join(vault, studyFolder), { withFileTypes: true })) {
      const relative = studyFolder + "/" + entry.name;
      if (entry.isDirectory() && entry.name === "foundations") {
        for (const course of readdirSync(join(vault, relative), { withFileTypes: true })) {
          if (course.isDirectory() && /^\d{2}$/.test(course.name)) {
            collect(relative + "/" + course.name, "foundation", Number(course.name), true);
          }
        }
      } else if (entry.isDirectory() && /^\d{2}-[a-z0-9-]+$/.test(entry.name)) {
        collect(relative, "applied", Number(entry.name.slice(0, 2)), true);
      } else if (entry.isFile() && ["PROJECTS.md", "SETUP.md"].includes(entry.name)) {
        files.push({ ...fileInfo(join(vault, relative), relative), kind: "guide" });
      } else if (entry.isFile() && ["README.md", "COURSES.md", "APPLIED.md", "redirects.json"].includes(entry.name)) {
        indexes.push(fileInfo(join(vault, relative), relative));
      }
    }
  } else {
    collect(legacyFolder, "legacy");
  }
  return { files: files.sort((a, b) => a.relative.localeCompare(b.relative)), indexes };
}

function studyOrder(collection: NoteCollection): Map<string, number> {
  const order = new Map<string, number>();
  const technicalIndex = collection.indexes.find((item) => posix.basename(item.relative) === "README.md");
  if (technicalIndex) {
    const paths = new Set(collection.files.map((file) => file.relative));
    const markdown = readFileSync(technicalIndex.path, "utf-8");
    const start = markdown.search(/^## /m);
    if (start >= 0) {
      for (const match of markdown.slice(start).matchAll(/\]\(([^)\s]+\.md)\)/g)) {
        const relative = posix.normalize(posix.join(posix.dirname(technicalIndex.relative), match[1]));
        if (paths.has(relative) && !order.has(relative)) order.set(relative, order.size);
      }
    }
    if (order.size) return order;
  }
  for (const name of ["COURSES.md", "APPLIED.md"]) {
    const index = collection.indexes.find((item) => posix.basename(item.relative) === name);
    if (!index) continue;
    const kind = name === "COURSES.md" ? "foundation" : "applied";
    const paths = new Set(collection.files.filter((file) => file.kind === kind).map((file) => file.relative));
    const markdown = readFileSync(index.path, "utf-8");
    const start = markdown.search(name === "COURSES.md" ? /^## 01\b/m : /^## 전체 목차/m);
    if (start < 0) continue;
    for (const match of markdown.slice(start).matchAll(/\]\(([^)\s]+\.md)\)/g)) {
      const relative = posix.normalize(posix.join(posix.dirname(index.relative), match[1]));
      if (paths.has(relative) && !order.has(relative)) order.set(relative, order.size);
    }
  }
  return order;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : typeof value === "string" ? [value] : [];
}

// Markdown headings and wiki links inside fenced code are literal example text.
function visitLines(markdown: string, visit: (line: string, fenced: boolean) => void) {
  let fence: string | undefined;
  for (const line of markdown.split("\n")) {
    const marker = line.match(/^ {0,3}(\x60{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !line.slice(marker[0].length).trim()) fence = undefined;
      visit(line, true);
    } else visit(line, !!fence);
  }
}

function splitSections(body: string): { intro: string; sections: NoteSection[] } {
  const intro: string[] = [];
  const sections: NoteSection[] = [];
  let current: string[] = intro;
  let title: string | undefined;

  visitLines(body, (line, fenced) => {
    const heading = !fenced && line.match(/^ {0,3}##\s+(.+?)\s*#*\s*$/);
    if (heading) {
      if (title !== undefined) sections.push({ title, markdown: current.join("\n").trim() });
      title = heading[1];
      current = [];
    } else current.push(line);
  });
  if (title !== undefined) sections.push({ title, markdown: current.join("\n").trim() });
  return { intro: intro.join("\n").trim(), sections: sections.flatMap(publicSections) };
}

function publicExample(markdown: string): string {
  const lines: string[] = [];
  let skippingValidation = false;
  visitLines(markdown, (line, fenced) => {
    if (!fenced) {
      const label = line.match(/^\s*\*\*([^*]+)\*\*\s*$/);
      if (label) {
        skippingValidation = label[1] === "검증 범위";
        if (skippingValidation) return;
        if (/^관찰(?:할|한) 결과$/.test(label[1])) {
          lines.push("**예제 결과**");
          return;
        }
      } else if (/^ {0,3}#{3,6}\s/.test(line)) {
        skippingValidation = false;
      }
    }
    if (!skippingValidation) lines.push(line);
  });
  return lines.join("\n").trim();
}

// Keep private evidence in the source files while exporting only public references.
function publicSections(section: NoteSection): NoteSection[] {
  if (["예제", "직접 해 보기", "직접 구현하기", "결과와 해석", "실행 결과 읽기"].includes(section.title)) return [{ ...section, markdown: publicExample(section.markdown) }];
  if (section.title === "수업과 다음 공부") {
    return [{ title: "다음 공부", markdown: section.markdown.split("\n").filter((line) => !/^\s*-\s*수업 근거:/.test(line)).join("\n").trim() }];
  }
  if (section.title === "검증 범위") return [];
  if (section.title !== "확인한 근거") return [section];

  const references: string[] = [];
  let collecting = false;
  visitLines(section.markdown, (line, fenced) => {
    const heading = !fenced && line.match(/^ {0,3}###\s+(.+?)\s*#*\s*$/);
    if (heading) {
      collecting = heading[1] === "공개 참고 자료";
    } else if (collecting) {
      references.push(line);
    }
  });
  const markdown = references.join("\n").trim();
  return markdown ? [{ title: "공개 참고 자료", markdown }] : [];
}

function localDate(timestamp: number) {
  const date = new Date(timestamp);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function readDraft(file: NoteFile, includeDrafts: boolean, order: Map<string, number>): Draft | undefined {
  const text = readFileSync(file.path, "utf-8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  if (!match) {
    if (text.startsWith("---\n")) throw new Error("Incomplete note properties: " + basename(file.path));
    return undefined;
  }
  const properties = parse(match[1]) as Record<string, unknown> | null;
  if (!properties || (!includeDrafts && properties.publish !== true)) return undefined;
  if (file.kind === "legacy" && properties.type !== "permanent") return undefined;
  const track = typeof properties.track === "string" ? properties.track.trim() : "";
  const technology = typeof properties.technology === "string" ? properties.technology.trim() : "";
  const documentType = properties.document_type as DocumentType | undefined;
  if ((file.kind === "foundation" || file.kind === "applied") && !technology && !track) return undefined;
  if (technology && !["Knowledge", "Troubleshooting", "Engineering"].includes(documentType ?? "")) {
    throw new Error("Invalid document type: " + basename(file.path));
  }

  const filename = basename(file.path, ".md");
  const heading = match[2].match(/^\s*#\s+([^\n]+)\n?/);
  const title = heading?.[1].trim() || (typeof properties.title === "string" ? properties.title : filename);
  const validSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const slug = typeof properties.slug === "string" ? properties.slug
    : file.kind === "guide" ? "study-" + filename.toLowerCase()
    : file.kind !== "legacy" && validSlug.test(filename) ? filename
    : typeof properties.id === "string" ? "note-" + properties.id
    : "note-" + createHash("sha256").update(file.relative).digest("hex").slice(0, 12);
  if (!validSlug.test(slug)) throw new Error("Invalid note slug: " + filename);

  let body = heading ? match[2].slice(heading[0].length).trim() : match[2].trim();
  const quote = body.match(/^>\s*\*\*핵심 정리\*\*\s*([^\n]+)(?:\n|$)/);
  let summary = typeof properties.summary === "string" ? properties.summary : quote?.[1] ?? "";
  if (quote && quote[1].trim() === summary.trim()) body = body.slice(quote[0].length).trim();
  const content = splitSections(body);
  const anchors = content.sections.map((section) => section.title);
  if (file.kind !== "legacy" && file.kind !== "guide" && !summary) {
    const paragraphs = content.intro.split(/\n\s*\n/).filter(Boolean);
    const summaryIndex = paragraphs.findIndex((paragraph) => /^\*\*(?:배울 것|한 줄 요약):\*\*/.test(paragraph));
    const index = summaryIndex >= 0 ? summaryIndex : 0;
    summary = (paragraphs[index] ?? "").replace(/^\*\*(?:배울 것|한 줄 요약|질문):\*\*\s*/, "");
    paragraphs.splice(index, 1);
    content.intro = paragraphs.join("\n\n");
  }

  const course = typeof properties.course === "string" ? properties.course.trim() : "";
  const topic = typeof properties.topic === "string" ? properties.topic.trim() : "";
  const isProjectGuide = file.kind === "guide" && filename === "PROJECTS";
  const category = file.kind === "foundation" || (file.kind === "guide" && !isProjectGuide) ? "수업 기초"
    : file.kind === "applied" || isProjectGuide ? "프로젝트 응용"
    : typeof properties.category === "string" ? properties.category : "Uncategorized";

  if (isProjectGuide) {
    content.sections = content.sections.map((section) => {
      const displayTitle = section.markdown.match(/^\*\*(.+?)\*\*\s*\n/);
      const markdown = (displayTitle ? section.markdown.slice(displayTitle[0].length) : section.markdown)
        .split("\n").filter((line) => !/^\*\*근거:\*\*/.test(line)).join("\n").trim();
      return { title: displayTitle?.[1] ?? section.title, markdown };
    });
  }

  return {
    id: slug,
    title,
    summary,
    category: technology || category,
    topic: technology ? topic || "General" : file.kind === "foundation" ? course || topic || "기타"
      : file.kind === "applied" ? topic || track
      : file.kind === "guide" ? title : topic || "General",
    updated: typeof properties.updated === "string" ? properties.updated : file.kind === "legacy" ? "" : localDate(file.mtime),
    tags: [...new Set(strings(properties.tags))],
    project: typeof properties.project === "string" ? properties.project : undefined,
    documentType: technology ? documentType : undefined,
    topicOrder: technology ? undefined : file.topicOrder,
    studyOrder: order.get(file.relative),
    kind: file.kind === "guide" ? "guide" : undefined,
    ...content,
    relatedIds: [],
    names: [filename, title, ...strings(properties.aliases), file.relative.replace(/\.md$/, "")],
    sourcePath: file.relative,
    anchors,
  };
}

function markdownText(text: string) {
  return text.replace(/[\\\x60*_{}\[\]<>]/g, "\\$&");
}

function resolveLinks(note: Draft, lookup: Map<string, Draft | null>, merged: Map<string, { note: Draft; section: string }>): Note {
  const { names: _names, sourcePath, anchors: _anchors, ...result } = note;
  const related = new Set<string>();
  const destinationPath = (destination: Draft, anchor?: string) => {
    if (destination.id !== note.id && destination.kind !== "guide") related.add(destination.id);
    const section = anchor ? destination.anchors.findIndex((title) => title === anchor) : -1;
    return "/notes/" + destination.id + "/" + (section >= 0 ? "#section-" + (section + 1) : "");
  };
  const decodeLink = (value: string) => {
    try { return decodeURIComponent(value); } catch { return value; }
  };
  const indexRoutes: Record<string, string> = {
    [studyFolder + "/README.md"]: "/notes/",
    [studyFolder + "/COURSES.md"]: "/notes/?" + new URLSearchParams({ category: "수업 기초", sort: "study" }),
    [studyFolder + "/APPLIED.md"]: "/notes/?" + new URLSearchParams({ category: "프로젝트 응용", sort: "study" }),
  };

  function localMarkdownLink(original: string, embed: string, label: string, target: string) {
    if (/^(?:https?:\/\/|\/notes\/)/i.test(target)) return original;
    const [rawPath, rawAnchor] = target.split("#", 2);
    const anchor = rawAnchor ? decodeLink(rawAnchor) : undefined;
    if (!rawPath) {
      const section = anchor ? note.anchors.indexOf(anchor) : -1;
      return section >= 0 ? "[" + label + "](#section-" + (section + 1) + ")" : original;
    }
    if (!/\.md$/i.test(rawPath)) return original;
    const relative = posix.normalize(posix.join(posix.dirname(sourcePath), decodeLink(rawPath)));
    const index = indexRoutes[relative];
    if (index && !embed) return "[" + label + "](" + index + ")";
    const redirect = merged.get(relative.replace(/\.md$/i, ""));
    if (redirect && !embed) return "[" + label + "](" + destinationPath(redirect.note, redirect.section) + ")";
    const destination = lookup.get(relative.replace(/\.md$/i, ""));
    if (!destination || embed) return label;
    return "[" + label + "](" + destinationPath(destination, anchor) + ")";
  }

  const convert = (markdown: string) => {
    const lines: string[] = [];
    visitLines(markdown, (line, fenced) => {
      if (fenced) {
        lines.push(line);
        return;
      }
      // Leave inline code alone, including wiki syntax used in examples.
      lines.push(line.split(/(\x60+[^\x60]*\x60+)/g).map((part, index) => {
        if (index % 2) return part;
        return part.replace(/(?<!\\)(!?)\[([^\]\n]+)\]\(([^)\s]+)\)/g, localMarkdownLink)
          .replace(/(?<!\\)(!?)\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, embed: string, target: string, alias?: string) => {
          const [name, anchor] = target.split("#", 2);
          const normalizedName = name.trim().replace(/\\/g, "/").replace(/\.md$/i, "");
          const redirect = merged.get(normalizedName);
          if (redirect && !embed) return "[" + markdownText(alias ?? name) + "](" + destinationPath(redirect.note, redirect.section) + ")";
          const destination = name ? lookup.get(normalizedName) : note;
          const label = markdownText(alias ?? (name || anchor || target));
          if (!destination || embed) return label;
          return "[" + label + "](" + destinationPath(destination, anchor) + ")";
        });
      }).join(""));
    });
    return lines.join("\n");
  };
  result.intro = convert(note.intro);
  result.sections = note.sections.map((section) => ({ ...section, markdown: convert(section.markdown) }));
  result.relatedIds = [...related];
  return result;
}

function readCollection(collection: NoteCollection, includeDrafts: boolean): Note[] {
  const order = studyOrder(collection);
  const drafts = collection.files
    .map((file) => readDraft(file, includeDrafts, order))
    .filter((note): note is Draft => !!note);
  const ids = new Set<string>();
  const lookup = new Map<string, Draft | null>();
  for (const draft of drafts) {
    if (ids.has(draft.id)) throw new Error("Duplicate note slug: " + draft.id);
    ids.add(draft.id);
    for (const name of new Set(draft.names)) {
      lookup.set(name, lookup.has(name) ? null : draft);
    }
  }
  const merged = new Map<string, { note: Draft; section: string }>();
  const redirectFile = collection.indexes.find((item) => posix.basename(item.relative) === "redirects.json");
  if (redirectFile) {
    const redirects = JSON.parse(readFileSync(redirectFile.path, "utf-8")) as Record<string, { canonical: string; source: string; section: string }>;
    for (const [id, redirect] of Object.entries(redirects)) {
      const target = drafts.find((note) => note.id === redirect.canonical);
      if (!target) continue; // Unpublished destinations must not appear in production.
      const section = target.anchors.indexOf(redirect.section) + 1;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id) || !section) throw new Error("Invalid note redirect: " + id);
      (target.redirects ??= []).push({ id, section });
      const entry = { note: target, section: redirect.section };
      merged.set(id, entry);
      merged.set(studyFolder + "/" + redirect.source.replace(/\.md$/, ""), entry);
    }
  }
  const notes = drafts.map((note) => resolveLinks(note, lookup, merged));
  return notes.sort((a, b) => b.updated.localeCompare(a.updated) || (a.studyOrder ?? Infinity) - (b.studyOrder ?? Infinity) || a.title.localeCompare(b.title, "ko"));
}

export function readSourceNotes(vault: string, includeDrafts: boolean): Note[] {
  return readCollection(collectNoteFiles(vault), includeDrafts);
}

type NotesPlugin = { plugin: Plugin; getNotes: () => Note[] };

function virtualNotesModule(getJson: () => string): Pick<Plugin, "resolveId" | "load"> {
  return {
    resolveId: (id) => id === moduleId ? "\0" + moduleId : undefined,
    load: (id) => id === "\0" + moduleId ? "export default " + getJson() + ";" : undefined,
  };
}

type NotesSnapshot = { signature: string; notes: Note[]; json: string; etag: string };

function createNotesSnapshot(signature: string, notes: Note[]): NotesSnapshot {
  const json = JSON.stringify(notes);
  return { signature, notes, json, etag: '"' + createHash("sha256").update(json).digest("hex") + '"' };
}

function serveNotes(server: ViteDevServer, getSnapshot: () => NotesSnapshot) {
  server.middlewares.use(endpoint, (request, response) => {
    if (request.method !== "GET") {
      response.statusCode = 405;
      response.end();
      return;
    }
    response.setHeader("Cache-Control", "no-store");
    try {
      const { etag, json } = getSnapshot();
      response.setHeader("ETag", etag);
      if (request.headers["if-none-match"] === etag) {
        response.statusCode = 304;
        response.end();
        return;
      }
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.end(json);
    } catch (error) {
      server.config.logger.warn("Note sync: " + (error instanceof Error ? error.message : String(error)));
      response.statusCode = 503;
      response.end("Note sync unavailable");
    }
  });
}

export function publishedNotesModule(notes: Note[]): NotesPlugin {
  const snapshot = createNotesSnapshot("published", notes);
  return {
    getNotes: () => notes,
    plugin: {
      name: "published-notes",
      ...virtualNotesModule(() => snapshot.json),
      configureServer(server) {
        serveNotes(server, () => snapshot);
      },
    },
  };
}

export function sourceNotesModule(vault: string, includeDrafts: boolean): NotesPlugin {
  let snapshot: NotesSnapshot | undefined;
  let building = false;

  function getSnapshot() {
    if (building && snapshot) return snapshot;
    const collection = collectNoteFiles(vault);
    const signature = JSON.stringify([...collection.files, ...collection.indexes].map((entry) => [entry.relative, entry.mtime, entry.size]));
    if (snapshot?.signature === signature) return snapshot;
    snapshot = createNotesSnapshot(signature, readCollection(collection, includeDrafts));
    return snapshot;
  }

  return {
    getNotes: () => getSnapshot().notes,
    plugin: {
      name: "note-source",
      configResolved(config) {
        building = config.command === "build";
      },
      ...virtualNotesModule(() => getSnapshot().json),
      configureServer(server) {
        serveNotes(server, getSnapshot);
      },
    },
  };
}
