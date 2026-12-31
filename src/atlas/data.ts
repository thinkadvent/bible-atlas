import atlas from "../../data/atlas.json";
import descriptions from "../../data/place-notes.json";

export const { periods, people, places, stories, journeys } = atlas;
export const placeNotes: Record<
  string,
  { aliases: string[]; summary: string; ref: string }
> = descriptions;
export type Story = (typeof stories)[number];
export type Journey = (typeof journeys)[number];
export type Place = (typeof places)[number];
const index = <T extends { id: string }>(rows: T[]): Record<string, T> =>
  Object.fromEntries(rows.map((row) => [row.id, row]));
export const placeById = index(places);
export const personById = index(people);
export const periodById = index(periods);
export const storyById = index(stories);
export const journeyById = index(journeys);
function groupBy<T>(rows: T[], keys: (row: T) => string[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows)
    for (const key of new Set(keys(row))) {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    }
  return (key: string) => groups.get(key) ?? [];
}
// Index by identity, not display name: names can be shared or change over time.
export const related = groupBy(stories, (s) => s.places);
export const storiesForPerson = groupBy(stories, (s) => s.people);
export const journeysForPlace = groupBy(journeys, (j) =>
  j.stops.map((stop) => stop.place),
);
export const journeysForPerson = groupBy(journeys, (j) => [j.person]);
export const journeysForStory = groupBy(journeys, (j) =>
  j.stops.map((stop) => stop.story),
);
export const namesFor = (id: string) => [
  personById[id].name,
  ...personById[id].aliases,
];
export const peopleNamed = groupBy(people, (p) => namesFor(p.id));
export function sameNames(id: string) {
  return [...new Set(namesFor(id).flatMap(peopleNamed))].filter(
    (p) => p.id !== id,
  );
}
export const unique = (values: string[]) => [...new Set(values)];
