import { useState } from "react";
import lessons from "../../data/lessons.json";
import glossary from "../../data/glossary.json";
import guides from "../../data/book-guides.json";
import { unique, type Story } from "./data";

export { lessons, glossary };
export type Lesson = (typeof lessons)[number];
export type Term = (typeof glossary)[number];
export const bookGuides: Record<string, (typeof guides)[keyof typeof guides]> =
  guides;
export const lessonById: Record<string, Lesson> = Object.fromEntries(
  lessons.map((l) => [l.id, l]),
);

export function suggestedTerms(story: Story, focus = "") {
  const passage = story.title + story.summary + focus;
  // 「约」 alone is not enough: 约旦河 and 约翰 are not mentions of a covenant.
  const direct = glossary.filter(
    (entry) =>
      entry.story === story.id ||
      (entry.id === "covenant"
        ? /立约|盟约|守约|约柜/.test(passage)
        : passage.includes(entry.term)),
  );
  const context = glossary.filter((entry) =>
    entry.periods.includes(story.period),
  );
  return [...new Set([...direct, ...context])].slice(0, 3);
}

// Keep the reading position and completed questions separate from the user's bookmarks.
type Progress = { done: string[]; last?: { id: string; step: number } };
const key = "atlas:study:v1";
function load(): Progress {
  const progress: Progress = { done: [] };
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (Array.isArray(data.done))
      progress.done = lessons
        .filter((l) => data.done.includes(l.id))
        .map((l) => l.id);
    const last = data.last;
    const lesson = lessons.find((l) => l.id === last?.id);
    if (
      lesson &&
      Number.isInteger(last.step) &&
      last.step >= 0 &&
      last.step <= lesson.steps.length
    ) {
      progress.last = { id: lesson.id, step: last.step };
    }
  } catch {
    /* A portable file can be opened with browser storage disabled. */
  }
  return progress;
}

export function useStudy() {
  const [progress, setProgress] = useState(load);
  const [temporary, setTemporary] = useState(false);
  function record(next: Progress) {
    setProgress(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setTemporary(true);
    }
  }
  return {
    progress,
    temporary,
    read: (id: string, step: number) =>
      record({ ...progress, last: { id, step } }),
    finish: (id: string) => record({ done: unique([...progress.done, id]) }),
  };
}
export type Study = ReturnType<typeof useStudy>;
