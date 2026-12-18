import { describe, expect, it } from "vitest";
import { pathOptions, tagCursors } from "../convex/lib/taggedCursor";

describe("tagged pagination cursors", () => {
  it("strips the tag on the tagged path and restarts on a foreign cursor", () => {
    expect(pathOptions({ numItems: 5, cursor: "txt:abc" }, "txt:", true).cursor).toBe("abc");
    expect(pathOptions({ numItems: 5, cursor: "abc" }, "txt:", true).cursor).toBeNull();
    expect(pathOptions({ numItems: 5, cursor: "txt:abc" }, "txt:", false).cursor).toBeNull();
    expect(pathOptions({ numItems: 5, cursor: "abc" }, "txt:", false).cursor).toBe("abc");
  });

  it("never passes a tagged or foreign endCursor to paginate", () => {
    // The second half of a split page: cursor = splitCursor, endCursor = continueCursor.
    const split = pathOptions(
      { numItems: 5, cursor: "txt:mid", endCursor: "txt:end" },
      "txt:",
      true,
    );
    expect(split).toEqual({ numItems: 5, cursor: "mid", endCursor: "end" });
    const foreign = pathOptions(
      { numItems: 5, cursor: "raw", endCursor: "txt:end" },
      "txt:",
      false,
    );
    expect(foreign).toEqual({ numItems: 5, cursor: "raw" });
    expect(
      pathOptions({ numItems: 5, cursor: null, endCursor: "raw" }, "ppl:", true),
    ).toEqual({ numItems: 5, cursor: null });
  });

  it("tags continue and split cursors of a page", () => {
    const tagged = tagCursors(
      {
        page: [1],
        isDone: false,
        continueCursor: "end",
        splitCursor: "mid",
        pageStatus: "SplitRecommended",
      },
      "ppl:",
    );
    expect(tagged.continueCursor).toBe("ppl:end");
    expect(tagged.splitCursor).toBe("ppl:mid");
    expect(tagCursors({ page: [], isDone: true, continueCursor: "" }, "ppl:")).toEqual({
      page: [],
      isDone: true,
      continueCursor: "",
    });
  });
});
