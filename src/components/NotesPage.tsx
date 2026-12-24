import { Fragment, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import hljs from "highlight.js/lib/core";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import xml from "highlight.js/lib/languages/xml";
import powershell from "highlight.js/lib/languages/powershell";
import sql from "highlight.js/lib/languages/sql";
import css from "highlight.js/lib/languages/css";
import "highlight.js/styles/github.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Header } from "./Header";
import { BrandWord } from "./BrandWord";
import { documentTypes, noteAtPath, notePath, noteRedirect, useNotes, type Note } from "../data/notes";
import { getNotesFilters, getNotesPage, groupNotesByCategory, notesInScope, technologyLabel, writeNotesFilters, type NoteCategory, type NotesFilters } from "../lib/noteCategories";
import { getActiveSection, getContentProgress, isNotesPath } from "../lib/navigation";
import { shouldWrapSample } from "../lib/codeLayout";
import "./NotesPage.css";

gsap.registerPlugin(ScrollTrigger);
hljs.registerLanguage("python", python);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("powershell", powershell);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("css", css);

const indexPath = "/notes/";
const allNotesPath = indexPath + "?view=all";

type NotesRoute = {
  url: URL;
  action: "initial" | "navigate" | "filter" | "history";
  restoreY?: number;
};

function categoryPath(category: string, topic: string) {
  const params = new URLSearchParams();
  writeNotesFilters(params, { category, topic, query: "", sort: "study" });
  const search = params.toString();
  return search ? indexPath + "?" + search : indexPath;
}

function NoteRows({ notes }: { notes: Note[] }) {
  return <div className="notes-rows">
    {notes.map((note) => <a className="notes-row" key={note.id} href={notePath(note.id)}>
      <div className="notes-row__main">
        <p className="notes-row__category">{technologyLabel(note.category)} <span>/</span> {note.topic}{note.documentType && <span className="notes-type">{note.documentType}</span>}{note.project && <><span>/</span> {note.project}</>}</p>
        <h3>{note.title}<span className="notes-link-arrow" aria-hidden="true">→</span></h3>
        {note.summary && <p className="notes-row__summary">{note.summary}</p>}
        {note.tags.length > 0 && <ul className="notes-tags">{note.tags.map((tag) => <li key={tag}>#{tag}</li>)}</ul>}
      </div>
      <div className="notes-row__end"><time dateTime={note.updated}>{note.updated.replaceAll("-", ".")}</time></div>
    </a>)}
  </div>;
}

function NotesHero() {
  const heroRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const letters = hero.querySelectorAll<HTMLElement>(".notes-hero__brand .letter");
      const scatter = [
        { x: -42, y: 42, rotation: 14 },
        { x: -12, y: 55, rotation: -14 },
        { x: 18, y: 38, rotation: -19 },
        { x: 28, y: 64, rotation: 16 },
      ];
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: hero,
          start: () => window.innerWidth <= 768 ? "top top+=76" : "top top+=108",
          end: () => window.innerWidth <= 768 ? "bottom top+=55" : "bottom top+=85",
          scrub: 0.65,
        },
      });
      timeline.to(letters, {
        xPercent: (index: number) => scatter[index].x,
        yPercent: (index: number) => scatter[index].y,
        rotation: (index: number) => scatter[index].rotation,
        ease: "none",
        duration: 1,
      }, 0);
      timeline.to(letters, { opacity: 0, duration: 0.6, ease: "none" }, 0.4);
    }, hero);

    let alive = true;
    void document.fonts.ready.then(() => { if (alive) ScrollTrigger.refresh(); });
    return () => {
      alive = false;
      media.revert();
    };
  }, []);

  return (
    <section ref={heroRef} className="notes-hero" id="notes" tabIndex={-1}>
      <div className="notes-hero__copy">
        <p className="eyebrow">MINHYEOK’S DEV NOTES</p>
        <h1>Dev Notes<span className="title-period">.</span></h1>
        <p className="notes-hero__description">개발하며 배우고, 탐구한 지식의 기록.</p>
      </div>
      <div className="notes-hero__art">
        <BrandWord word="MHDN" className="notes-hero__brand" />
      </div>
    </section>
  );
}

function DisclosurePanel({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  return <div className="notes-disclosure" id={id} data-open={open} aria-hidden={!open} inert={!open}>
    <div className="notes-disclosure__inner">{children}</div>
  </div>;
}

function usePanelHeight(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const updateHeight = () => panel.style.setProperty("--notes-panel-height", `${panel.offsetHeight}px`);
    const observer = new ResizeObserver(updateHeight);
    updateHeight();
    observer.observe(panel);
    return () => observer.disconnect();
  }, [ref]);
}

function CategoryNavigation({ categories, total, filters, onFilterChange }: { categories: NoteCategory[]; total: number; filters: NotesFilters; onFilterChange: (filters: NotesFilters) => void }) {
  const { category, topic } = filters;
  const [expanded, setExpanded] = useState(() => new Set(category === "All" ? [] : [category]));
  const navId = useId();

  useEffect(() => {
    if (category !== "All") {
      setExpanded((previous) => previous.has(category) ? previous : new Set([...previous, category]));
    }
  }, [category]);

  const selectTopic = (name: string, subcategory: string) => {
    if (name !== "All") {
      setExpanded((previous) => previous.has(name) ? previous : new Set([...previous, name]));
    }
    onFilterChange({ ...filters, category: name, topic: subcategory, sort: name === "All" ? "recent" : "study" });
  };

  return <nav aria-label="기록 카테고리">
    <button type="button" className="notes-category" aria-pressed={category === "All"} onClick={() => selectTopic("All", "")}>
      <span>All notes</span><span className="notes-category__count">{total}</span>
    </button>
    {categories.map((group, index) => {
      const open = expanded.has(group.name);
      const selected = category === group.name;
      const panelId = `${navId}-topics-${index}`;
      return <div className="notes-category-group" key={group.name}>
        <button type="button" className="notes-category notes-category--branch" data-selected={selected || undefined} aria-label={`${technologyLabel(group.name)} 하위 카테고리 ${open ? "접기" : "펼치기"}`} aria-expanded={open} aria-controls={panelId} onClick={() => setExpanded((previous) => {
          const next = new Set(previous);
          if (next.has(group.name)) next.delete(group.name);
          else next.add(group.name);
          return next;
        })}>
          <span>{technologyLabel(group.name)}</span><span className="notes-category__count">{group.count}</span>
          <span className="notes-chevron" aria-hidden="true" />
        </button>
        <DisclosurePanel id={panelId} open={open}>
          <div className="notes-subcategories">
            {group.topics.map((sub) => <button key={sub.name} type="button" className="notes-subcategory" aria-pressed={selected && topic === sub.name} onClick={() => selectTopic(group.name, sub.name)}>
              <span>{sub.name}</span><span className="notes-category__count">{sub.notes.length}</span>
            </button>)}
          </div>
        </DisclosurePanel>
      </div>;
    })}
  </nav>;
}

function NotesPagination({ url, page, pageCount }: { url: URL; page: number; pageCount: number }) {
  if (pageCount <= 1) return null;
  const pageHref = (target: number) => {
    const next = new URL(url);
    if (target === 1) next.searchParams.delete("page");
    else next.searchParams.set("page", String(target));
    next.hash = "notes-list";
    return next.pathname + next.search + next.hash;
  };
  const start = Math.max(1, Math.min(page - 1, pageCount - 2));
  const pages = pageCount <= 7
    ? Array.from({ length: pageCount }, (_, index) => index + 1)
    : [...new Set([1, start, start + 1, start + 2, pageCount])];
  return <nav className="notes-pagination" aria-label="공부 기록 페이지">
    {page > 1 ? <a href={pageHref(page - 1)} aria-label="이전 페이지">‹</a> : <span aria-disabled="true" aria-label="이전 페이지">‹</span>}
    {pages.map((number, index) => <Fragment key={number}>
      {index > 0 && number - pages[index - 1] > 1 && <span className="notes-pagination__gap" aria-hidden="true">…</span>}
      {number === page ? <span aria-current="page">{number}</span> : <a href={pageHref(number)} aria-label={`${number} 페이지`}>{number}</a>}
    </Fragment>)}
    {page < pageCount ? <a href={pageHref(page + 1)} aria-label="다음 페이지">›</a> : <span aria-disabled="true" aria-label="다음 페이지">›</span>}
  </nav>;
}

function BrowseNotes({ notes, noteCategories, filters, pagination, url, onFilterChange }: {
  notes: Note[]; noteCategories: NoteCategory[]; filters: NotesFilters; pagination: ReturnType<typeof getNotesPage>; url: URL; onFilterChange: (filters: NotesFilters) => void;
}) {
  const { category, topic, query, sort } = filters;
  const sidebarRef = useRef<HTMLElement>(null);
  usePanelHeight(sidebarRef);

  return <>
    <NotesHero />
    <div className="notes-search" id="search" tabIndex={-1}>
      <label htmlFor="note-query">Search notes</label>
      <div className="notes-search__field"><span className="notes-search__icon" aria-hidden="true" /><input id="note-query" type="search" placeholder="제목, 기술명, 함수명, 본문으로 검색" value={query} onChange={(event) => onFilterChange({ ...filters, query: event.target.value })} /></div>
    </div>
    <div className="notes-browser" id="categories" tabIndex={-1}>
      <aside className="notes-sidebar" ref={sidebarRef}>
        <h2>Technologies</h2>
        <CategoryNavigation categories={noteCategories} total={notes.length} filters={filters} onFilterChange={onFilterChange} />
      </aside>
      <section id="notes-list" className="notes-list" tabIndex={-1} aria-labelledby="notes-list-title" data-progress-region={pagination.total ? "" : undefined}>
        <div className="notes-list__heading"><div>{topic && <p className="notes-list__parent">{technologyLabel(category)} <span aria-hidden="true">/</span></p>}<h2 id="notes-list-title">{topic || "All notes"}</h2><p aria-live="polite">{pagination.total}개의 기록</p></div><label className="notes-sort"><span className="mhdl-header__sr-only">정렬</span><select value={sort} onChange={(event) => onFilterChange({ ...filters, sort: event.target.value === "title" ? "title" : event.target.value === "study" ? "study" : "recent" })}><option value="recent">최근 수정순</option><option value="study">목차 순서</option><option value="title">제목순</option></select></label></div>
        <div className="notes-types" role="group" aria-label="문서 유형">
          <button type="button" aria-pressed={!filters.documentType} onClick={() => onFilterChange({ ...filters, documentType: undefined })}>All types</button>
          {documentTypes.map((type) => <button key={type} type="button" aria-pressed={filters.documentType === type} onClick={() => onFilterChange({ ...filters, documentType: type })}>{type}</button>)}
        </div>
        {pagination.total ? <>
          <NoteRows notes={pagination.notes} />
          <NotesPagination url={url} page={pagination.page} pageCount={pagination.pageCount} />
        </> : <div className="notes-empty"><h3>검색 결과가 없습니다.</h3><p>다른 키워드 또는 카테고리로 찾아보세요.</p><button type="button" onClick={() => onFilterChange({ query: "", category: "All", topic: "", sort: "recent" })}>모든 기록 보기 →</button></div>}
      </section>
    </div>
  </>;
}

function TreeBranch({ label, count, current, open, onToggle, children }: {
  label: string; count: number; current: boolean; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  const panelId = useId();
  return <div>
    <button type="button" className="notes-category notes-category--branch" data-selected={current || undefined} aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
      <span>{label}</span><span className="notes-category__count">{count}</span><span className="notes-chevron" aria-hidden="true" />
    </button>
    <DisclosurePanel id={panelId} open={open}>{children}</DisclosurePanel>
  </div>;
}

function DocumentTree({ current, noteCategories }: { current: Note; noteCategories: NoteCategory[] }) {
  const category = noteCategories.find((group) => group.name === current.category);
  const [expandedTopic, setExpandedTopic] = useState(current.topic);
  useLayoutEffect(() => {
    setExpandedTopic(current.topic);
  }, [current.id, current.category, current.topic]);

  return <nav className="notes-tree" aria-label="문서 탐색">
    {category?.topics.map((topic) => (
      <TreeBranch key={topic.name} label={topic.name} count={topic.notes.length} current={topic.name === current.topic}
        open={expandedTopic === topic.name}
        onToggle={() => setExpandedTopic((previous) => previous === topic.name ? "" : topic.name)}>
        <div className="notes-tree__documents">{topic.notes.map((note) => <a key={note.id} href={notePath(note.id)} aria-current={current.id === note.id ? "page" : undefined}>{note.title}</a>)}</div>
      </TreeBranch>
    ))}
  </nav>;
}

function useHorizontalOverflow<T extends HTMLElement>(ref: RefObject<T | null>, dependency?: unknown) {
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setOverflow(element.scrollWidth > element.clientWidth + 1);
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    let mounted = true;
    void document.fonts.ready.then(() => { if (mounted) update(); });
    update();
    return () => { mounted = false; observer.disconnect(); };
  }, [ref, dependency]);
  return overflow;
}

function scrollWideContent(event: KeyboardEvent<HTMLElement>) {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const element = event.currentTarget;
  if (element.scrollWidth <= element.clientWidth) return;
  event.preventDefault();
  element.scrollLeft += event.key === "ArrowRight" ? 40 : -40;
}

function CodeSample({ code, language, output = false }: { code: string; language?: string; output?: boolean }) {
  const [status, setStatus] = useState("Copy");
  const [wrap, setWrap] = useState(() => shouldWrapSample(code, language));
  const pre = useRef<HTMLPreElement>(null);
  const hint = useId();
  const overflow = useHorizontalOverflow(pre, wrap);
  const highlighted = useMemo(() => !output && language && hljs.getLanguage(language) ? hljs.highlight(code, { language }).value : undefined, [code, language, output]);
  return <div className={`notes-code${output ? " notes-code--output" : ""}`} data-wrap={wrap}>
    <div className="notes-code__toolbar">
      <span className="notes-code__language">{output ? "출력" : language || "text"}</span>
      <div className="notes-code__actions">
        <button type="button" aria-pressed={wrap} aria-label="코드 줄바꿈" title={wrap ? "원본 줄 너비로 보기" : "너비에 맞춰 줄바꿈"} onClick={() => setWrap((previous) => !previous)}>Wrap</button>
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(code); setStatus("Copied!"); }
          catch { setStatus("복사 실패"); }
        }} aria-live="polite">{status}</button>
      </div>
    </div>
    <pre ref={pre} onKeyDown={scrollWideContent} tabIndex={overflow ? 0 : undefined} aria-label={overflow ? "가로 스크롤로 전체 코드를 읽을 수 있습니다" : undefined} aria-describedby={overflow ? hint : undefined}>{highlighted !== undefined ? <code dangerouslySetInnerHTML={{ __html: highlighted }} /> : <code>{code}</code>}</pre>
    {overflow && <p className="notes-overflow-hint" id={hint}>← 가로로 스크롤하면 전체 내용을 볼 수 있습니다 →</p>}
  </div>;
}

function NoteTable({ children }: { children: ReactNode }) {
  const scroll = useRef<HTMLDivElement>(null);
  const hint = useId();
  const overflow = useHorizontalOverflow(scroll);
  return <div className="notes-table">
    <div className="notes-table-scroll" ref={scroll} onKeyDown={scrollWideContent} tabIndex={overflow ? 0 : undefined} role={overflow ? "region" : undefined} aria-label={overflow ? "가로로 스크롤 가능한 표" : undefined} aria-describedby={overflow ? hint : undefined}><table>{children}</table></div>
    {overflow && <p className="notes-overflow-hint" id={hint}>← 가로로 스크롤하면 전체 표를 볼 수 있습니다 →</p>}
  </div>;
}

function NoteMarkdown({ markdown, resultSection = false }: { markdown: string; resultSection?: boolean }) {
  const content = resultSection ? markdown.replace(/^\*\*출력\*\*\s*\n(?=\x60{3}text\s)/gm, "") : markdown;
  return <div className="notes-markdown">
    <Markdown remarkPlugins={[remarkGfm]} skipHtml
      urlTransform={(url) => /^(https?:\/\/|#|\/notes\/)/i.test(url) ? url : ""}
      components={{
        a: ({ href, children }) => href ? <a href={href} {...(/^https?:\/\//i.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{children}</a> : <span>{children}</span>,
        pre: ({ children }) => {
          if (isValidElement<{ children?: string; className?: string }>(children)) {
            const code = String(children.props.children ?? "").replace(/\n$/, "");
            const language = children.props.className?.replace(/^language-/, "");
            return <CodeSample code={code} language={language} output={resultSection && language === "text"} />;
          }
          return <pre>{children}</pre>;
        },
        table: ({ children }) => <NoteTable>{children}</NoteTable>,
        img: ({ src, alt }) => src ? <img src={src} alt={alt ?? ""} loading="lazy" /> : <span>{alt}</span>,
      }}
    >{content}</Markdown>
  </div>;
}

function NoteToc({ note, active, className = "" }: { note: Note; active: string; className?: string }) {
  return (
    <nav className={`notes-toc ${className}`} aria-label="문서 목차">
      <h2>On this page</h2>
      {note.sections.map((section, i) => {
        const id = `section-${i + 1}`;
        return <a key={id} href={`#${id}`} aria-current={active === id ? "location" : undefined}>{section.title}</a>;
      })}
    </nav>
  );
}

function NoteBackLink({ href, className = "" }: { href: string; className?: string }) {
  return <a className={`notes-document__back ${className}`} href={href} aria-label="기술 목차로 돌아가기" title="기술 목차로 돌아가기"><span aria-hidden="true">←</span></a>;
}

function NoteDetail({ note, notes, noteCategories, backHref }: { note: Note; notes: Note[]; noteCategories: NoteCategory[]; backHref: string }) {
  const related = notes.filter((item) => item.id !== note.id && (note.relatedIds.includes(item.id) || item.relatedIds.includes(note.id))).sort((a, b) => {
    const linked = Number(note.relatedIds.includes(b.id)) - Number(note.relatedIds.includes(a.id));
    const categoryMatch = Number(b.category === note.category) - Number(a.category === note.category);
    const sameProject = note.project ? Number(b.project === note.project) - Number(a.project === note.project) : 0;
    return linked || sameProject || categoryMatch || Number(b.topic === note.topic) - Number(a.topic === note.topic);
  });
  const ordered = noteCategories.find((category) => category.name === note.category)?.topics.flatMap((topic) => topic.notes) ?? [];
  const currentIndex = ordered.findIndex((item) => item.id === note.id);
  const previous = currentIndex > 0 ? ordered[currentIndex - 1] : undefined;
  const next = currentIndex >= 0 ? ordered[currentIndex + 1] : undefined;
  const [activeSection, setActiveSection] = useState("section-1");
  const sidebarRef = useRef<HTMLElement>(null);
  const tocRef = useRef<HTMLElement>(null);
  usePanelHeight(sidebarRef);
  usePanelHeight(tocRef);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const sections = note.sections.flatMap((_, index) => {
        const id = `section-${index + 1}`;
        const section = document.getElementById(id);
        return section ? [{ id, top: section.getBoundingClientRect().top }] : [];
      });
      const offset = window.innerWidth <= 768 ? 100 : 140;
      setActiveSection(getActiveSection(sections, offset));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [note]);

  return (
    <div className="notes-document">
      <aside className="notes-document__sidebar" ref={sidebarRef}>
        <div className="notes-document__sidebar-heading"><h2>{technologyLabel(note.category)}</h2><NoteBackLink href={backHref} /></div>
        <DocumentTree current={note} noteCategories={noteCategories} />
      </aside>
      <div className="notes-document__mobile-tree">
        <details><summary>{technologyLabel(note.category)} <span aria-hidden="true">＋</span></summary><DocumentTree current={note} noteCategories={noteCategories} /></details>
        <NoteBackLink href={backHref} className="notes-document__back--mobile" />
      </div>
      <article key={note.id} className="notes-article" id="notes" tabIndex={-1}>
        <div data-progress-region>
        <header className="notes-article__heading"><p className="eyebrow">{technologyLabel(note.category)}{note.kind !== "guide" && ` / ${note.topic}`}</p><h1>{note.title}{!/[.!?。？！]$/.test(note.title) && <span className="title-period">.</span>}</h1>{note.summary && <p className="notes-article__summary">{note.summary}</p>}{(note.updated || note.project || note.documentType) && <div className="notes-article__meta">{note.documentType && <span className="notes-type">{note.documentType}</span>}{note.project && <span>{note.project}</span>}{note.updated && <time dateTime={note.updated}>Updated {note.updated.replaceAll("-", ".")}</time>}</div>}{note.tags.length > 0 && <ul className="notes-tags">{note.tags.map((tag) => <li key={tag}>#{tag}</li>)}</ul>}</header>
        <details className="notes-toc--mobile"><summary>이 문서의 목차 <span aria-hidden="true">＋</span></summary><NoteToc note={note} active={activeSection} /></details>
        {note.intro && <div className="notes-article__section"><NoteMarkdown markdown={note.intro} /></div>}
        {note.sections.map((section, i) => <section className="notes-article__section" key={`section-${i + 1}`} id={`section-${i + 1}`} tabIndex={-1}><h2>{section.title}</h2><NoteMarkdown markdown={section.markdown} resultSection={/예제|결과|독립 실행/.test(section.title)} /></section>)}
        </div>
        {note.kind !== "guide" && related.length > 0 && <section className="notes-related">
          <h2>Related notes</h2>
          {related.map((item) => <a href={notePath(item.id)} key={item.id}>
            <p>{technologyLabel(item.category)} / {item.topic}</p>
            <h3>{item.title}<span className="notes-link-arrow" aria-hidden="true">→</span></h3>
          </a>)}
        </section>}
        {(previous || next) && <nav className="notes-neighbors" aria-label="이전 및 다음 문서">
          {previous && <a className="notes-neighbor--previous" href={notePath(previous.id)}>
            <span className="notes-neighbor__label"><span className="notes-neighbor__arrow" aria-hidden="true">←</span> 이전 문서</span>
            <span className="notes-neighbor__title">{previous.title}</span>
          </a>}
          {next && <a className="notes-neighbor--next" href={notePath(next.id)}>
            <span className="notes-neighbor__label">다음 문서 <span className="notes-neighbor__arrow" aria-hidden="true">→</span></span>
            <span className="notes-neighbor__title">{next.title}</span>
          </a>}
        </nav>}
      </article>
      <aside className="notes-toc--desktop" ref={tocRef}><NoteToc note={note} active={activeSection} /></aside>
    </div>
  );
}

export default function NotesPage({ entryAction = "initial", restoreY }: { entryAction?: Exclude<NotesRoute["action"], "filter">; restoreY?: number }) {
  const { notes: documents, syncError } = useNotes();
  const notes = useMemo(() => documents.filter((item) => item.kind !== "guide"), [documents]);
  const noteCategories = useMemo(() => groupNotesByCategory(notes), [notes]);
  const [route, setRoute] = useState<NotesRoute>(() => ({ url: new URL(location.href), action: entryAction, restoreY }));
  const redirect = noteRedirect(documents, route.url.pathname);
  useLayoutEffect(() => {
    if (!redirect) return;
    const url = new URL(redirect, location.origin);
    history.replaceState(history.state, "", url.href);
    setRoute({ url, action: "navigate" });
  }, [redirect]);
  const note = noteAtPath(documents, route.url.pathname);
  const isIndex = route.url.pathname === indexPath || route.url.pathname === "/notes";
  const home = isIndex && !route.url.search;
  const filters = getNotesFilters(route.url.search, noteCategories);
  const pagination = getNotesPage(isIndex ? notesInScope(notes, filters) : [], route.url.searchParams.get("page"));
  const notesListHref = isIndex
    ? `${route.url.pathname}${route.url.search}`
    : note && note.kind !== "guide" ? categoryPath(note.category, note.topic) : allNotesPath;
  useLayoutEffect(() => {
    if (!isIndex) return;
    const url = new URL(route.url);
    if (filters.topic) url.searchParams.set("topic", filters.topic);
    if (url.searchParams.has("page")) {
      if (pagination.page === 1) url.searchParams.delete("page");
      else url.searchParams.set("page", String(pagination.page));
    }
    if (url.search === route.url.search) return;
    history.replaceState(history.state, "", url.href);
    setRoute({ ...route, url });
  }, [isIndex, filters.topic, pagination.page, route]);
  const lenis = useRef<Lenis | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState("notes");
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useLayoutEffect(() => {
    const media = gsap.matchMedia();
    media.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const smooth = new Lenis({
        duration: 1.2,
        smoothWheel: true,
        anchors: false,
        allowNestedScroll: true,
        stopInertiaOnNavigate: true,
      });
      lenis.current = smooth;
      const tick = (time: number) => smooth.raf(time * 1000);
      smooth.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      return () => {
        gsap.ticker.remove(tick);
        smooth.destroy();
        lenis.current = null;
      };
    });
    return () => media.revert();
  }, []);

  const scrollTo = useCallback((target: number | HTMLElement, immediate = false) => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = immediate || reduced ? "instant" : "smooth";
    if (lenis.current) {
      lenis.current.scrollTo(target, { immediate: immediate || reduced, force: true });
    } else if (typeof target === "number") {
      window.scrollTo({ top: target, behavior });
    } else {
      target.scrollIntoView({ block: "start", behavior });
    }
  }, []);

  const updateProgress = useCallback(() => {
    const y = window.scrollY;
    const region = document.querySelector<HTMLElement>("[data-progress-region]");
    const rect = region?.getBoundingClientRect();
    const offset = window.innerWidth <= 768 ? 72 : 110;
    setProgress(rect ? getContentProgress(y, rect.top + y, rect.bottom + y, window.innerHeight, offset) : 0);
    setScrolled(y > 40);
  }, []);

  const savePosition = useCallback(() => {
    if (!isNotesPath(location.pathname)) return;
    history.replaceState({ ...history.state, notesScrollY: window.scrollY }, "", location.href);
  }, []);

  const navigate = useCallback((id: string) => {
    if (id === "home") {
      setActive("notes");
      scrollTo(0);
      document.getElementById("main")?.focus({ preventScroll: true });
      history.replaceState(history.state, "", `${location.pathname}${location.search}`);
      return;
    }
    const target = document.getElementById(id);
    if (!target) return;
    setActive(id);
    scrollTo(target);
    if (id === "search") document.getElementById("note-query")?.focus({ preventScroll: true });
    else target.focus({ preventScroll: true });
    history.replaceState(history.state, "", `#${id}`);
  }, [scrollTo]);

  const handleAnchor = (event: MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    const nextUrl = new URL(link.href);
    if (nextUrl.origin !== location.origin || !isNotesPath(nextUrl.pathname)) return;

    event.preventDefault();
    const samePage = nextUrl.pathname === location.pathname && nextUrl.search === location.search;
    if (samePage) {
      if (!nextUrl.hash) {
        navigate("home");
        return;
      }
      const target = document.getElementById(nextUrl.hash.slice(1));
      if (!target) return;
      if (location.hash !== nextUrl.hash) {
        savePosition();
        history.pushState({}, "", nextUrl.href);
      }
      const mobileToc = link.closest<HTMLDetailsElement>(".notes-toc--mobile");
      if (mobileToc?.open) {
        // Collapse before calculating the anchor position; otherwise the open menu
        // adds height ahead of the destination and remains open after navigation.
        mobileToc.open = false;
        lenis.current?.resize();
      }
      scrollTo(target, Boolean(mobileToc));
      target.focus({ preventScroll: true });
      if (nextUrl.hash === "#categories" || nextUrl.hash === "#search") setActive(nextUrl.hash.slice(1));
      return;
    }

    savePosition();
    history.pushState({}, "", nextUrl.href);
    setMenuOpen(false);
    setRoute({ url: nextUrl, action: "navigate" });
  };

  const updateFilters = (next: NotesFilters) => {
    const url = new URL(location.href);
    writeNotesFilters(url.searchParams, next);
    if (url.search === location.search) return;
    url.searchParams.delete("page");
    if (home && !url.search) return;
    url.searchParams.set("view", "all");
    url.hash = "";
    if (url.href === location.href) return;

    if (home) {
      savePosition();
      history.pushState({}, "", url.href);
    } else {
      history.replaceState(history.state, "", url.href);
    }
    setRoute({ url, action: "filter" });
  };

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (!isNotesPath(location.pathname)) return;
      setMenuOpen(false);
      setRoute({
        url: new URL(location.href),
        action: "history",
        restoreY: typeof event.state?.notesScrollY === "number" ? event.state.notesScrollY : undefined,
      });
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("scrollend", savePosition);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("scrollend", savePosition);
    };
  }, [savePosition]);

  useLayoutEffect(() => {
    document.title = note ? `${note.title} — MHDN` : "MHDN — Minhyeok’s Dev Notes";
  }, [note?.title]);

  useLayoutEffect(() => {
    const commitRoute = () => {
      lenis.current?.resize();
      ScrollTrigger.refresh();
      if (route.action === "filter") {
        const list = document.getElementById("notes-list");
        const offset = window.innerWidth <= 768 ? 72 : 110;
        if (list && list.getBoundingClientRect().top < offset) scrollTo(list, true);
      } else {
        const id = route.url.hash.slice(1);
        const target = id ? document.getElementById(id) : null;
        if (route.action === "history" && route.restoreY !== undefined) scrollTo(route.restoreY, true);
        else if (target) scrollTo(target, route.action !== "navigate" || (id !== "categories" && id !== "search" && id !== "notes-list"));
        else if (route.action !== "initial") scrollTo(0, true);

        setActive(id === "search" ? "search" : id === "categories" || id === "notes-list" || (isIndex && !home) ? "categories" : "notes");
        if (route.action === "navigate") {
          if (id === "search") document.getElementById("note-query")?.focus({ preventScroll: true });
          else (target ?? document.getElementById("main"))?.focus({ preventScroll: true });
        }
      }
      updateProgress();
    };
    // Wait for the replaced document layout and any mobile scroll lock to settle.
    if (document.querySelector(".mhdl-menu[open]") || (route.action === "navigate" && !route.url.hash)) {
      const frame = requestAnimationFrame(commitRoute);
      return () => cancelAnimationFrame(frame);
    }
    commitRoute();
    // Font metrics can change the height of tables and prose above an initially
    // requested anchor. Correct it once when fonts settle, unless the reader
    // has already interacted with the page or navigated somewhere else.
    if (route.action === "initial" && route.url.hash) {
      const originalUrl = route.url.href;
      let cancelled = false;
      let frame = 0;
      const cancel = () => { cancelled = true; cancelAnimationFrame(frame); };
      const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
      for (const name of events) window.addEventListener(name, cancel, { passive: true });
      void document.fonts.ready.then(() => {
        if (cancelled || location.href !== originalUrl) return;
        frame = requestAnimationFrame(() => {
          if (cancelled || location.href !== originalUrl) return;
          const target = document.getElementById(route.url.hash.slice(1));
          if (target) {
            lenis.current?.resize();
            scrollTo(target, true);
          }
        });
      });
      return () => {
        cancel();
        for (const name of events) window.removeEventListener(name, cancel);
      };
    }
  }, [route, isIndex, home, scrollTo, updateProgress]);

  useLayoutEffect(() => {
    lenis.current?.resize();
    ScrollTrigger.refresh();
    updateProgress();
  }, [notes, updateProgress]);

  useEffect(() => {
    const observer = new ResizeObserver(updateProgress);
    observer.observe(document.body);
    const region = document.querySelector("[data-progress-region]");
    if (region) observer.observe(region);
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, [route, note?.id, updateProgress]);
  useEffect(() => {
    if (!menuOpen) return;
    lenis.current?.stop();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      lenis.current?.start();
    };
  }, [menuOpen]);

  return <div className="notes-site" onClick={handleAnchor}>
    <a className="skip-link" href="#main">본문으로 바로 가기</a>
    <Header mode="notes" noteDetail={!isIndex} notesListHref={notesListHref} active={active} progress={progress} scrolled={scrolled} menuOpen={menuOpen} onMenuChange={setMenuOpen} onNavigate={navigate} />
    <main id="main" className="section-shell notes-shell" tabIndex={-1}>{syncError && <p className="notes-sync-error" role="status">학습 기록 동기화가 지연되고 있습니다. 잠시 후 다시 시도합니다.</p>}{note ? <NoteDetail note={note} notes={notes} noteCategories={noteCategories} backHref={notesListHref + "#categories"} /> : isIndex ? <BrowseNotes notes={notes} noteCategories={noteCategories} filters={filters} pagination={pagination} url={route.url} onFilterChange={updateFilters} /> : <div className="notes-empty"><h1>기록을 찾을 수 없습니다.</h1><a href={allNotesPath}>전체 기록으로 돌아가기 →</a></div>}</main>
    <footer className="footer-bottom">
      <span>© {new Date().getFullYear()} SEO MINHYEOK</span>
      <span>MINHYEOK’S DEV NOTES</span>
    </footer>
  </div>;
}
