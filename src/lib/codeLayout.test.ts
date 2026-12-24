import { describe, expect, it } from "vitest";
import { shouldWrapSample } from "./codeLayout";

describe("responsive code sample layout", () => {
  it("wraps source and long unbroken addresses by default", () => {
    expect(shouldWrapSample("const value = 'x'.repeat(100);", "javascript")).toBe(true);
    expect(shouldWrapSample("https://example.com/" + "x".repeat(120), "text")).toBe(true);
    expect(shouldWrapSample("alpha\nbeta", "text")).toBe(true);
    expect(shouldWrapSample("  line 1\n  line 2", "text")).toBe(true);
  });
  it("preserves the original aligned columns of diagrams and text output", () => {
    const diagram = "https://api.example.com:8443/posts/42?sort=latest&page=2#comments\n└─┬─┘  └──────┬──────┘\n scheme       host";
    expect(shouldWrapSample(diagram, "text")).toBe(false);
    expect(shouldWrapSample("users      posts\n1|name     10|title", "plaintext")).toBe(false);
    expect(shouldWrapSample("A\n├─ B\n└─ C")).toBe(false);
    expect(shouldWrapSample(diagram, "python")).toBe(true);
  });
});
