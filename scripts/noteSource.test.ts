import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { sourceNotesModule, readSourceNotes } from "./noteSource";

describe("Public note content", () => {
  it("exports technical topics and redirects only to available canonical documents", () => {
    const vault = mkdtempSync(join(tmpdir(), "mhdn-technical-"));
    try {
      const put = (relative: string, content: string) => {
        const path = join(vault, "study-lab", relative);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, content);
      };
      put("README.md", "# 기술 문서 목차\n## Python\n### 자료구조\n- [Canonical](foundations/01/canonical.md)\n- [Next](01-data/next.md)");
      put("foundations/01/canonical.md", "---\nslug: canonical\ntechnology: Python\ntopic: 자료구조\ndocument_type: Knowledge\npublish: false\n---\n# Canonical\n## Lookup\nExample");
      put("foundations/01/old.md", "---\npublish: false\n---\n# Old\n[Canonical](canonical.md#Lookup)");
      put("01-data/next.md", "---\nslug: next\ntechnology: Python\ntopic: 자료구조\ndocument_type: Engineering\npublish: true\n---\n# Next\n## Related\n[Old](../foundations/01/old.md)");
      put("redirects.json", JSON.stringify({ old: { canonical: "canonical", source: "foundations/01/old.md", section: "Lookup" } }));
      const local = readSourceNotes(vault, true);
      expect(local).toHaveLength(2);
      expect(local.find((note) => note.id === "canonical")).toMatchObject({ category: "Python", topic: "자료구조", documentType: "Knowledge", studyOrder: 0, redirects: [{ id: "old", section: 1 }] });
      expect(local.find((note) => note.id === "next")?.sections[0].markdown).toContain("/notes/canonical/#section-1");
      const published = readSourceNotes(vault, false);
      expect(published).toHaveLength(1);
      expect(published[0].sections[0].markdown).not.toContain("/notes/canonical/");
    } finally {
      rmSync(vault, { recursive: true, force: true });
    }
  });
  it("exports example results and references without personal validation or evidence", () => {
    const vault = mkdtempSync(join(tmpdir(), "mhdn-notes-"));
    try {
      const folder = join(vault, "30 영구 노트");
      mkdirSync(folder);
      writeFileSync(join(folder, "Example.md"), [
        "---", "type: permanent", "slug: example", "publish: true", "---",
        "# Example", "## 핵심 개념", "Public explanation",
        "## 예제", "```text", "**검증 범위**", "**관찰할 결과**", "```",
        "", "**관찰할 결과**", "", "Output and explanation",
        "", "**검증 범위**", "", "Private test result",
        "", "**추가 예제**", "", "Public follow-up example",
        "## 확인한 근거", "Private local lecture",
        "```text", "### 공개 참고 자료", "Private example", "```",
        "### 공개 참고 자료", "- [Public reference](https://example.com/reference)",
        "### Private follow-up", "Private follow-up text",
        "## 다음 질문", "Public question",
      ].join("\n"));
      const [note] = readSourceNotes(vault, false);
      expect(note.sections).toEqual([
        { title: "핵심 개념", markdown: "Public explanation" },
        { title: "예제", markdown: "```text\n**검증 범위**\n**관찰할 결과**\n```\n\n**예제 결과**\n\nOutput and explanation\n\n**추가 예제**\n\nPublic follow-up example" },
        { title: "공개 참고 자료", markdown: "- [Public reference](https://example.com/reference)" },
        { title: "다음 질문", markdown: "Public question" },
      ]);
      expect(JSON.stringify(note)).not.toContain("Private");
    } finally {
      rmSync(vault, { recursive: true, force: true });
    }
  });

  it("reads study-lab lessons, preserves authored order and resolves local links", () => {
    const vault = mkdtempSync(join(tmpdir(), "mhdn-study-"));
    try {
      const put = (relative: string, content: string) => {
        const path = join(vault, relative);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, content);
      };
      put("private/old.md", "---\npublish: true\ntrack: private\n---\n# Private");
      put("study-lab/templates/example.md", "---\npublish: true\ntrack: template\n---\n# Template");
      put("study-lab/COURSES.md", "---\npublish: false\n---\n# Course index\n## 01 · Python\n- [Second](foundations/01/second.md)\n- [First](foundations/01/first.md)\n## 응용\n- [Other](01-data/other.md)");
      put("study-lab/APPLIED.md", "---\npublish: false\n---\n# Applied index\n## 전체 목차\n- [Case](01-data/case.md)\n- [Other](01-data/other.md)");
      put("study-lab/foundations/01/first.md", [
        "---", "title: First", "track: 수업 기초", "course: Python 기초", "publish: true", "---",
        "# First", "Intro question?", "## 직접 해 보기",
        "```text", "[literal](second.md)", "```",
        "## 수업과 다음 공부", "- 수업 근거: Private local filename.",
        "- [Next](second.md)", "- [Courses](../../COURSES.md)", "- [Setup](../../SETUP.md)",
      ].join("\n"));
      put("study-lab/foundations/01/second.md", "---\ntrack: 수업 기초\ncourse: Python 기초\npublish: false\n---\n# Second\n## 개념과 원리\nSecond explanation");
      put("study-lab/01-data/case.md", "---\ntrack: 수집과 정제\nproject: Test Project\npublish: true\n---\n# Case\nQuestion\n\n**배울 것:** Public summary\n\n## 참고 자료\n- [Project](../PROJECTS.md#test)\n- [First](../foundations/01/first.md)\n- [Private](../../private/old.md)");
      put("study-lab/01-data/other.md", "---\ntrack: 수집과 정제\npublish: false\n---\n# Other\n## 개념\nOther example");
      put("study-lab/PROJECTS.md", "---\npublish: true\n---\n# Project guide\n## test\n\n**Test Project | Example**\n\n[Case](01-data/case.md)\n\n**근거:** Private detail");
      put("study-lab/SETUP.md", "---\npublish: false\n---\n# Setup\n## Run\nSetup guide");

      const all = readSourceNotes(vault, true);
      const first = all.find((note) => note.id === "first")!;
      const second = all.find((note) => note.id === "second")!;
      const applied = all.find((note) => note.id === "case")!;
      const projectGuide = all.find((note) => note.id === "study-projects")!;
      expect(all.filter((note) => note.kind !== "guide")).toHaveLength(4);
      expect(first).toMatchObject({ category: "수업 기초", topic: "Python 기초", topicOrder: 1, summary: "Intro question?", studyOrder: 1 });
      expect(second.studyOrder).toBe(0);
      expect(first.sections[0].markdown).toContain("[literal](second.md)");
      expect(first.sections[1].title).toBe("다음 공부");
      expect(first.sections[1].markdown).toContain("[Next](/notes/second/)");
      expect(first.sections[1].markdown).toContain("/notes/study-setup/");
      expect(first.sections[1].markdown).not.toContain("Private local");
      expect(applied).toMatchObject({ category: "프로젝트 응용", topic: "수집과 정제", project: "Test Project", summary: "Public summary", intro: "Question", studyOrder: 2 });
      expect(all.find((note) => note.id === "other")?.studyOrder).toBe(3);
      expect(applied.sections[0].markdown).toContain("[Project](/notes/study-projects/#section-1)");
      expect(applied.sections[0].markdown).toContain("[First](/notes/first/)");
      expect(applied.sections[0].markdown).not.toContain("private/old.md");
      expect(projectGuide.sections[0]).toMatchObject({ title: "Test Project | Example" });
      expect(projectGuide.sections[0].markdown).not.toContain("Private detail");
      const published = readSourceNotes(vault, false);
      expect(published.map((note) => note.id)).not.toContain("second");
      expect(published.find((note) => note.id === "first")?.sections[1].markdown).not.toContain("/notes/second/");

      const sync = sourceNotesModule(vault, true);
      expect(sync.getNotes().length).toBe(6);
      put("study-lab/foundations/01/third.md", "---\ntrack: 수업 기초\ncourse: Python 기초\npublish: false\n---\n# Third\n## 개념과 원리\nNew note");
      expect(sync.getNotes().length).toBe(7);
      put("study-lab/foundations/01/second.md", "---\ntrack: 수업 기초\ncourse: Python 기초\npublish: false\n---\n# Second\n## 개념과 원리\nA changed explanation");
      expect(sync.getNotes().find((note) => note.id === "second")?.sections[0].markdown).toBe("A changed explanation");
    } finally {
      rmSync(vault, { recursive: true, force: true });
    }
  });
});
