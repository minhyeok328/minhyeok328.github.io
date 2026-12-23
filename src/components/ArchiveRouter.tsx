import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import App from "../App";
import { projectAtPath } from "../data/projects";
import { isArchiveSwitch, isNotesPath } from "../lib/navigation";
import NotesPage from "./NotesPage";

type ArchiveEntry = {
  notes: boolean;
  action: "initial" | "navigate" | "history";
  restoreY?: number;
};

export function ArchiveRouter() {
  const [entry, setEntry] = useState<ArchiveEntry>(() => ({
    notes: isNotesPath(location.pathname),
    action: "initial",
  }));
  const currentNotes = useRef(entry.notes);
  const transition = useRef<ViewTransition | null>(null);
  const navigationId = useRef(0);

  const savePosition = useCallback(() => {
    if (currentNotes.current !== isNotesPath(location.pathname)) return;
    const y = window.scrollY;
    const state = { ...history.state, archiveScrollY: y };
    if (currentNotes.current) state.notesScrollY = y;
    history.replaceState(state, "", location.href);
  }, []);

  const switchArchive = useCallback((url: URL, action: "navigate" | "history", restoreY?: number) => {
    const requestId = ++navigationId.current;
    const nextNotes = isNotesPath(url.pathname);
    transition.current?.skipTransition();

    const commit = () => {
      if (requestId !== navigationId.current) return;
      if (action === "navigate") {
        savePosition();
        history.pushState({}, "", url.href);
      }

      // Reset the old viewport before the new archive initializes its scroll engine.
      window.scrollTo({ top: 0, behavior: "instant" });
      currentNotes.current = nextNotes;
      flushSync(() => setEntry({ notes: nextNotes, action, restoreY }));
      if (action === "navigate" && !nextNotes && url.pathname === "/") {
        document.getElementById("home")?.focus({ preventScroll: true });
      }
    };

    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      commit();
      return;
    }

    const activeTransition = document.startViewTransition(commit);
    transition.current = activeTransition;
    const clear = () => {
      if (transition.current === activeTransition) transition.current = null;
    };
    void activeTransition.ready.catch(() => {});
    void activeTransition.finished.then(clear, clear);
  }, [savePosition]);

  useEffect(() => {
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";

    const onPopState = (event: PopStateEvent) => {
      const url = new URL(location.href);
      const nextNotes = isNotesPath(url.pathname);
      if (nextNotes === currentNotes.current) {
        ++navigationId.current;
        transition.current?.skipTransition();
        return;
      }

      const saved = nextNotes ? event.state?.notesScrollY ?? event.state?.archiveScrollY : event.state?.archiveScrollY;
      switchArchive(url, "history", typeof saved === "number" && Number.isFinite(saved) ? saved : undefined);
    };
    const onScrollEnd = () => {
      if (!currentNotes.current) savePosition();
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("scrollend", onScrollEnd);
    return () => {
      ++navigationId.current;
      transition.current?.skipTransition();
      history.scrollRestoration = previousRestoration;
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("scrollend", onScrollEnd);
    };
  }, [savePosition, switchArchive]);

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    const url = new URL(link.href);
    if (!isArchiveSwitch(location.href, url.href)) return;
    if (!isNotesPath(url.pathname) && url.pathname !== "/" && !projectAtPath(url.pathname)) return;

    event.preventDefault();
    switchArchive(url, "navigate");
  };

  return (
    <div onClick={handleClick}>
      {entry.notes ? (
        <NotesPage entryAction={entry.action} restoreY={entry.restoreY} />
      ) : (
        <App skipIntro={entry.action !== "initial"} restoreY={entry.action === "navigate" ? 0 : entry.restoreY} />
      )}
    </div>
  );
}
