import type { periods, Story } from "../data";
import { books, passages } from "../references.ts";

// Follow the atlas's editorial order, not an inferred calendar or travel order.
export function groupEvents(eras: typeof periods, events: Story[]) {
  return eras
    .map((era) => ({
      era,
      stories: events.filter((story) => story.period === era.id),
    }))
    .filter((group) => group.stories.length > 0);
}

// A citation can change books or omit a repeated book name. Each button must
// still carry a self-contained reference when opened outside this profile.
export function readingRefs(ref: string) {
  return passages(ref).map(({ book, chapter, from, to }) => {
    const name = books.find((row) => row.id === book)!.name;
    return `${name} ${chapter}:${from}${from === to ? "" : `–${to}`}`;
  });
}
