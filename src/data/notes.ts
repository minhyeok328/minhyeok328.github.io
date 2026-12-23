import { useEffect, useState } from "react";
import initialNotes from "virtual:mhdn-notes";

export type NoteSection = { title: string; markdown: string };
export const documentTypes = ["Knowledge", "Troubleshooting", "Engineering"] as const;
export type DocumentType = typeof documentTypes[number];
export type Note = {
  id: string;
  title: string;
  summary: string;
  category: string;
  topic: string;
  updated: string;
  tags: string[];
  project?: string;
  documentType?: DocumentType;
  redirects?: { id: string; section: number }[];
  topicOrder?: number;
  studyOrder?: number;
  kind?: "guide";
  intro: string;
  sections: NoteSection[];
  relatedIds: string[];
};

export const notePath = (id: string) => "/notes/" + id + "/";
export const noteAtPath = (notes: Note[], pathname: string) => notes.find((note) => notePath(note.id) === pathname.replace(/\/$/, "") + "/");
export function noteRedirect(notes: Note[], pathname: string) {
  const path = pathname.replace(/\/$/, "") + "/";
  for (const note of notes) {
    const redirect = note.redirects?.find((item) => notePath(item.id) === path);
    if (redirect) return notePath(note.id) + "#section-" + redirect.section;
  }
}

let latestNotes = initialNotes;

export function useNotes() {
  const [notes, setNotes] = useState<Note[]>(() => latestNotes);
  const [syncError, setSyncError] = useState(false);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let etag = "";
    let snapshot = JSON.stringify(latestNotes);

    const refresh = async () => {
      try {
        const response = await fetch("/__mhdn/notes.json", {
          cache: "no-store",
          headers: etag ? { "If-None-Match": etag } : {},
          signal: controller.signal,
        });
        if (response.status !== 304) {
          if (!response.ok) throw new Error("Note sync failed");
          const next: Note[] = await response.json();
          if (controller.signal.aborted) return;
          const serialized = JSON.stringify(next);
          if (serialized !== snapshot) {
            snapshot = serialized;
            latestNotes = next;
            setNotes(next);
          }
          etag = response.headers.get("ETag") ?? "";
        }
        if (!controller.signal.aborted) setSyncError(false);
      } catch {
        if (!controller.signal.aborted) setSyncError(true);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 1500);
      }
    };
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  return { notes, syncError };
}
