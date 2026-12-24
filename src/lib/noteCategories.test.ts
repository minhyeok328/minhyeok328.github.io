import { describe, expect, it } from "vitest";
import type { Note } from "../data/notes";
import { getNotesFilters, getNotesPage, groupNotesByCategory, notesInScope, technologyLabel, writeNotesFilters } from "./noteCategories";

function note(id: string, category: string, topic: string, title: string): Note {
  return { id, category, topic, title, summary: "", updated: "2026-12-22", tags: [], intro: "", sections: [], relatedIds: [] };
}

const notes = [
  note("b", "Web", "JavaScript", "Promise"),
  note("a", "Web", "JavaScript", "Array"),
  note("c", "Web", "HTML", "Forms"),
  note("d", "Programming", "JavaScript", "Functions"),
];
const categories = groupNotesByCategory(notes);

describe("hierarchical note categories", () => {
  it("shows four notes per page and clamps the last page after filtering", () => {
    const records = Array.from({ length: 9 }, (_, index) => note(String(index), "Python", "Values", String(index)));
    expect(getNotesPage(records, null)).toMatchObject({ page: 1, pageCount: 3, total: 9, notes: records.slice(0, 4) });
    expect(getNotesPage(records, "2").notes).toEqual(records.slice(4, 8));
    expect(getNotesPage(records, "99")).toMatchObject({ page: 3, notes: records.slice(8) });
    expect(getNotesPage(records.slice(0, 2), "3")).toMatchObject({ page: 1, pageCount: 1, notes: records.slice(0, 2) });
    expect(getNotesPage([], "invalid")).toEqual({ page: 1, pageCount: 1, total: 0, notes: [] });
  });
  it("groups topics within their parent and keeps the total count", () => {
    expect(categories.map((category) => [category.name, category.count])).toEqual([
      ["Programming", 1], ["Web", 3],
    ]);
    expect(categories[1].topics.map((topic) => [topic.name, topic.notes.length])).toEqual([
      ["HTML", 1], ["JavaScript", 2],
    ]);
  });

  it("filters a topic within its parent, combining search and title sort", () => {
    const filters = getNotesFilters("?category=Web&topic=JavaScript&sort=title", categories);
    expect(notesInScope(notes, filters).map((item) => item.id)).toEqual(["a", "b"]);
    expect(notesInScope(notes, { ...filters, query: "Promise" }).map((item) => item.id)).toEqual(["b"]);
    expect(notesInScope(notes, getNotesFilters("?category=Web", categories)).map((item) => item.id)).toEqual(["c"]);
  });

  it("defaults to the first topic when the selected category has no valid topic", () => {
    expect(getNotesFilters("?category=Programming&topic=HTML", categories).topic).toBe("JavaScript");
    expect(getNotesFilters("?topic=JavaScript", categories)).toMatchObject({ category: "All", topic: "" });
    expect(getNotesFilters("?category=Removed&topic=JavaScript&q=Array", categories)).toMatchObject({ category: "All", topic: "", query: "Array" });
  });

  it("removes a stale topic when navigating to another parent or all notes", () => {
    const params = new URLSearchParams("category=Web&topic=JavaScript&q=Array&sort=title");
    writeNotesFilters(params, { category: "Programming", topic: "", query: "Array", sort: "title" });
    expect(params.get("category")).toBe("Programming");
    expect(params.has("topic")).toBe(false);
    expect(params.get("q")).toBe("Array");
    writeNotesFilters(params, { category: "All", topic: "JavaScript", query: "", sort: "recent" });
    expect(params.toString()).toBe("");
  });

  it("follows the study-lab course and reading order, excluding guides from counts", () => {
    const records: Note[] = [
      { ...note("later", "수업 기초", "Django", "Django URLs"), topicOrder: 11, studyOrder: 2 },
      { ...note("second", "수업 기초", "Python", "Functions"), topicOrder: 1, studyOrder: 1 },
      { ...note("first", "수업 기초", "Python", "Variables"), topicOrder: 1, studyOrder: 0 },
      { ...note("case", "프로젝트 응용", "검색과 AI", "RAG example"), project: "PICKLE", topicOrder: 4, studyOrder: 3 },
      { ...note("guide", "수업 기초", "안내", "Setup"), kind: "guide" },
    ];
    const grouped = groupNotesByCategory(records);
    const foundation = grouped.find((category) => category.name === "수업 기초")!;
    expect(foundation.count).toBe(3);
    expect(foundation.topics.map((topic) => topic.name)).toEqual(["Python", "Django"]);
    expect(foundation.topics[0].notes.map((item) => item.id)).toEqual(["first", "second"]);
    const filters = getNotesFilters("?sort=study", grouped);
    expect(notesInScope(records, filters).map((item) => item.id)).toEqual(["first", "second", "later", "case"]);
    expect(notesInScope(records, { ...filters, query: "PICKLE" }).map((item) => item.id)).toEqual(["case"]);
  });

  it("combines document type with the authored technical hierarchy and body search", () => {
    const technical: Note[] = [
      { ...note("js", "JavaScript", "Values", "Arrays"), documentType: "Engineering", studyOrder: 2 },
      { ...note("dict", "Python", "Collections", "Dictionary"), documentType: "Knowledge", studyOrder: 1, sections: [{ title: "Methods", markdown: "dict.get(key)" }] },
      { ...note("values", "Python", "Values", "Expressions"), documentType: "Knowledge", studyOrder: 0 },
    ];
    const grouped = groupNotesByCategory(technical);
    expect(grouped.map((group) => group.name)).toEqual(["Python", "JavaScript"]);
    expect(grouped[0].topics.map((topic) => topic.name)).toEqual(["Values", "Collections"]);
    const filters = getNotesFilters("?category=Python&topic=Collections&type=Knowledge&q=dict.get", grouped);
    expect(notesInScope(technical, filters).map((item) => item.id)).toEqual(["dict"]);
    const parameters = new URLSearchParams();
    writeNotesFilters(parameters, filters);
    expect(parameters.get("type")).toBe("Knowledge");
  });

  it("localizes known technology names and keeps Korean category links and English search working", () => {
    const records = [
      note("ui", "프론트엔드", "상태", "State"),
      note("data", "데이터 수집", "API", "Requests"),
    ];
    const groups = groupNotesByCategory(records);
    expect(technologyLabel("Rust")).toBe("Rust");
    expect(technologyLabel("프론트엔드")).toBe("Frontend");
    expect(technologyLabel("프런트엔드")).toBe("Frontend");
    expect(technologyLabel("데이터 수집")).toBe("Data Collection");
    expect(getNotesFilters("?category=프런트엔드", groups).category).toBe("프론트엔드");
    expect(getNotesFilters("?category=Frontend", groups).category).toBe("프론트엔드");
    const filters = getNotesFilters("?q=Data+Collection", groups);
    expect(notesInScope(records, filters).map((item) => item.id)).toEqual(["data"]);
  });

  it.each([
    ["웹 개발", "Web Development"],
    ["데이터베이스", "Database"],
    ["백엔드", "Backend"],
    ["컴퓨터 과학", "Computer Science"],
    ["DevOps", "DevOps"],
    ["데이터 엔지니어링", "Data Engineering"],
    ["Python", "Python"],
    ["머신러닝", "Machine Learning"],
    ["딥러닝", "Deep Learning"],
    ["검색·LLM", "Search & LLM"],
  ])("displays %s as %s without changing the underlying category, topic, or note title", (original, english) => {
    const records = [note("example", original, "핵심 개념", "한국어 문서 제목")];
    const groups = groupNotesByCategory(records);
    expect(groups[0]).toMatchObject({ name: original, count: 1 });
    expect(technologyLabel(groups[0].name)).toBe(english);
    for (const category of [original, english]) {
      const params = new URLSearchParams({ category, topic: "핵심 개념" });
      const filters = getNotesFilters(params.toString(), groups);
      expect(filters).toMatchObject({ category: original, topic: "핵심 개념" });
      expect(notesInScope(records, filters)).toEqual(records);
    }
    const search = new URLSearchParams({ q: english });
    expect(notesInScope(records, getNotesFilters(search.toString(), groups))).toEqual(records);
    expect(records[0].title).toBe("한국어 문서 제목");
  });
});
