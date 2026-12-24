import type { DocumentType, Note } from "../data/notes";

const technologyLabels = new Map([
  ["웹 개발", "Web Development"],
  ["데이터베이스", "Database"],
  ["백엔드", "Backend"],
  ["컴퓨터 과학", "Computer Science"],
  ["데이터 엔지니어링", "Data Engineering"],
  ["HTML·CSS", "HTML & CSS"],
  ["데이터 수집", "Data Collection"],
  ["데이터 분석", "Data Analysis"],
  ["머신러닝", "Machine Learning"],
  ["딥러닝", "Deep Learning"],
  ["검색·LLM", "Search & LLM"],
  ["프런트엔드", "Frontend"],
  ["프론트엔드", "Frontend"],
  ["서버·인프라", "Server & Infrastructure"],
]);

export function technologyLabel(category: string) {
  return technologyLabels.get(category) ?? category;
}

export type NoteCategory = {
  name: string;
  count: number;
  topics: { name: string; notes: Note[] }[];
};

export type NotesFilters = {
  category: string;
  topic: string;
  query: string;
  documentType?: DocumentType;
  sort: "recent" | "title" | "study";
};

function compareStudyOrder(a: Note, b: Note) {
  return (a.studyOrder ?? Infinity) - (b.studyOrder ?? Infinity) || 0;
}

function firstDocumentOrder(notes: Note[]) {
  return Math.min(...notes.filter((note) => note.documentType).map((note) => note.studyOrder ?? Infinity));
}

export function groupNotesByCategory(notes: Note[]): NoteCategory[] {
  const categories = new Map<string, Map<string, Note[]>>();
  for (const note of notes) {
    if (note.kind === "guide") continue;
    let topics = categories.get(note.category);
    if (!topics) {
      topics = new Map();
      categories.set(note.category, topics);
    }
    const group = topics.get(note.topic);
    if (group) group.push(note);
    else topics.set(note.topic, [note]);
  }

  return [...categories.entries()].sort(([a, left], [b, right]) =>
    firstDocumentOrder([...left.values()].flat()) - firstDocumentOrder([...right.values()].flat()) || a.localeCompare(b)).map(([name, topics]) => ({
    name,
    count: [...topics.values()].reduce((total, group) => total + group.length, 0),
    topics: [...topics.entries()].sort(([a, left], [b, right]) =>
      firstDocumentOrder(left) - firstDocumentOrder(right) ||
      (left[0].topicOrder ?? Infinity) - (right[0].topicOrder ?? Infinity) || a.localeCompare(b, "ko"))
      .map(([topic, group]) => ({ name: topic, notes: [...group].sort(compareStudyOrder) })),
  }));
}

export function getNotesFilters(search: string, categories: NoteCategory[]): NotesFilters {
  const params = new URLSearchParams(search);
  const requested = params.get("category");
  const category = categories.find((group) => group.name === requested)
    ?? (requested ? categories.find((group) => technologyLabel(group.name) === technologyLabel(requested)) : undefined);
  const topic = category?.topics.find((group) => group.name === params.get("topic")) ?? category?.topics[0];
  const type = params.get("type");
  return {
    category: category?.name ?? "All",
    topic: topic?.name ?? "",
    query: params.get("q") ?? "",
    documentType: type === "Knowledge" || type === "Troubleshooting" || type === "Engineering" ? type : undefined,
    sort: params.get("sort") === "title" ? "title" : params.get("sort") === "recent" ? "recent" : params.get("sort") === "study" || category?.topics.some((group) => group.notes.some((note) => note.documentType)) ? "study" : "recent",
  };
}

export function writeNotesFilters(params: URLSearchParams, filters: NotesFilters) {
  if (filters.category === "All") params.delete("category");
  else params.set("category", filters.category);
  if (filters.category !== "All" && filters.topic) params.set("topic", filters.topic);
  else params.delete("topic");
  if (filters.query) params.set("q", filters.query);
  else params.delete("q");
  if (filters.documentType) params.set("type", filters.documentType);
  else params.delete("type");
  if (filters.sort === "recent" && filters.category === "All") params.delete("sort");
  else params.set("sort", filters.sort);
}

export function notesInScope(notes: Note[], filters: NotesFilters) {
  const words = filters.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const filtered = notes.filter((note) => {
    if (note.kind === "guide") return false;
    if (filters.documentType && note.documentType !== filters.documentType) return false;
    if (filters.category !== "All" && (note.category !== filters.category || note.topic !== filters.topic)) return false;
    const haystack = [note.title, note.summary, note.category, technologyLabel(note.category), note.topic, note.documentType ?? "", note.project ?? "", ...note.tags, note.intro, ...note.sections.flatMap((section) => [section.title, section.markdown])].join(" ").toLocaleLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  if (filters.sort === "title") filtered.sort((a, b) => a.title.localeCompare(b.title, "ko"));
  if (filters.sort === "study") filtered.sort(compareStudyOrder);
  return filtered;
}

export function getNotesPage(notes: Note[], requestedPage: string | null) {
  const pageSize = 4;
  const pageCount = Math.max(1, Math.ceil(notes.length / pageSize));
  const parsed = Number(requestedPage);
  const page = Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, pageCount) : 1;
  const start = (page - 1) * pageSize;
  return { page, pageCount, total: notes.length, notes: notes.slice(start, start + pageSize) };
}
