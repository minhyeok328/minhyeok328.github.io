import { describe, expect, it } from "vitest";
import { projectAtPath, projectPath, projects } from "./projects";

describe("project URLs", () => {
  it("resolves every published project with or without a trailing slash", () => {
    for (const project of projects) {
      const path = projectPath(project.id);
      expect(projectAtPath(path)).toBe(project);
      expect(projectAtPath(path.slice(0, -1))).toBe(project);
    }
  });

  it("does not open a project for other paths", () => {
    for (const path of ["/", "/projects/", "/projects/unknown/", "/projects/migam/extra"]) {
      expect(projectAtPath(path)).toBeNull();
    }
  });

  it("uses an existing screenshot for each featured project image", () => {
    for (const project of projects) {
      expect(project.evidence?.screenshots[project.evidence.featuredScreenshotIndex ?? 0]).toBeDefined();
    }
  });
});
