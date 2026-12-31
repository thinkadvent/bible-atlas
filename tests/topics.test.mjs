import test from "node:test";
import assert from "node:assert/strict";
import atlas from "../data/atlas.json" with { type: "json" };
import topics from "../data/topics.json" with { type: "json" };
import { books, passages } from "../src/atlas/references.ts";

test("每卷正篇至少两则选读，使徒行传逐章有故事，七教会专题不虚构旅程", () => {
  const chapters = new Map();
  for (const story of atlas.stories) {
    for (const ref of passages(story.ref)) {
      if (!chapters.has(ref.book)) chapters.set(ref.book, new Map());
      const volume = chapters.get(ref.book);
      if (!volume.has(ref.chapter)) volume.set(ref.chapter, new Set());
      volume.get(ref.chapter).add(story.id);
    }
  }
  const canonical = books.filter((book) => book.testament !== "历史背景");
  assert.equal(canonical.length, 66);
  for (const book of canonical) {
    const ids = [...chapters.get(book.id).values()].flatMap((set) => [...set]);
    assert.ok(new Set(ids).size >= 2, book.id);
  }
  assert.equal(chapters.get("acts").size, 28);
  const seven = topics.find((topic) => topic.id === "seven-churches");
  assert.deepEqual(
    seven.stories.flatMap(
      (id) => atlas.stories.find((s) => s.id === id).places,
    ),
    [
      "patmos",
      "ephesus",
      "smyrna",
      "pergamum",
      "thyatira",
      "sardis",
      "philadelphia",
      "laodicea",
    ],
  );
  assert.ok(
    atlas.journeys.every((j) =>
      j.stops.every((stop) => !seven.stories.includes(stop.story)),
    ),
  );
});
