import { stories, type Story } from "./data";
import { books, overlaps, passages, validSelection, type Book, type Query } from "./references";

export type PassageSelection = Query;
export const bookById = Object.fromEntries(
  books.map((b) => [b.id, b]),
) as Record<string, Book>;
export const rangesByStory = new Map(
  stories.map((s) => [s.id, passages(s.ref)]),
);
const byBook = new Map<string, Map<number, Set<Story>>>();
for (const story of stories) {
  for (const { book, chapter } of rangesByStory.get(story.id)!) {
    if (!byBook.has(book)) byBook.set(book, new Map());
    const chapters = byBook.get(book)!;
    if (!chapters.has(chapter)) chapters.set(chapter, new Set());
    chapters.get(chapter)!.add(story);
  }
}
export function covered(book: string) {
  return [...(byBook.get(book)?.keys() ?? [])].sort((a, b) => a - b);
}
export function selectionTitle({ book, chapter, verse, through }: PassageSelection) {
  const title = bookById[book].name;
  if (!chapter) return title;
  if (!verse) return `${title} ${chapter} 章`;
  return `${title} ${chapter}:${verse}${through ? `–${through}` : ""}`;
}
export function storiesFor(selection: PassageSelection) {
  if (!validSelection(selection)) return [];
  const { book, chapter, verse } = selection;
  const selected = new Set<Story>();
  for (const n of chapter === undefined ? covered(book) : [chapter]) {
    const first = (s: Story) =>
      Math.min(
        ...rangesByStory
          .get(s.id)!
          .filter((p) => p.book === book && p.chapter === n)
          .map((p) => p.from),
      );
    const rows = Array.from(byBook.get(book)?.get(n) ?? []).sort(
      (a, b) => first(a) - first(b),
    );
    for (const row of rows) {
      if (verse === undefined || rangesByStory.get(row.id)!.some((p) => overlaps(p, selection)))
        selected.add(row);
    }
  }
  return [...selected];
}
