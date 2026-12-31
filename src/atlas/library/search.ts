import { selectionTitle, storiesFor, type PassageSelection } from "../catalog";
import { familyOnly, mentionedPeople, mentionedPlaces, modern, world } from "../compare";
import {
  journeyById,
  journeys,
  namesFor,
  people,
  periods,
  personById,
  placeById,
  placeNotes,
  places,
  stories,
  storyById,
  unique,
  type Journey,
  type Story,
} from "../data";
import type { Shelf } from "./useLibrary";
import type { Entry } from "../notebook/model";
import { topics } from "../reader/themes";
import { overlaps, matchesRef, parseQuery } from "../references";
import { objectRecords, type ObjectRecord } from "../objects";
import { glossary } from "../study";

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

// Build each category only on its first non-empty lookup. Index every character
// so an arbitrary substring (not just a prefix) can narrow the candidate set.
function searchable<T>(
  rows: T[],
  labels: (row: T) => string[],
  context: (row: T) => string[] = () => [],
) {
  type Entry = { row: T; names: string[]; details: string[] };
  let index: Map<string, Entry[]> | undefined;
  return (text: string) => {
    if (!text) return rows;
    if (!index) {
      index = new Map();
      for (const row of rows) {
        const names = labels(row).map(normalize);
        const details = context(row).map(normalize);
        const entry = { row, names, details };
        for (const char of new Set(names.join("") + details.join(""))) {
          const bucket = index.get(char);
          if (bucket) bucket.push(entry);
          else index.set(char, [entry]);
        }
      }
    }

    // Keep source order within a rank. A name can identify several people,
    // and characters from adjacent fields must never form a spurious hit.
    const exact: T[] = [],
      partial: T[] = [],
      related: T[] = [];
    const [first] = text;
    const matches = (field: string) => field.includes(text);
    for (const { row, names, details } of index.get(first) ?? []) {
      if (names.includes(text)) exact.push(row);
      else if (names.some(matches)) partial.push(row);
      else if (details.some(matches)) related.push(row);
    }
    return exact.concat(partial, related);
  };
}

const findPeople = searchable(
  people,
  (p) => namesFor(p.id),
  (p) => [p.identity, p.identity.split(" · ")[0] + p.name],
);
const findFamily = searchable(familyOnly, (p) => [p.name, ...(p.aliases ?? [])]);
const placeNames = (id: string) => [
  placeById[id].name, ...(placeNotes[id]?.aliases ?? []), modern[id].name,
];
const findPlaces = searchable(places, (p) => placeNames(p.id), (p) => [modern[p.id].region]);
const findJourneys = searchable(
  journeys,
  (j) => [j.title],
  (j) => [...namesFor(j.person), ...j.stops.flatMap((s) => placeNames(s.place))],
);
const findTopics = searchable(
  topics,
  (t) => [t.title],
  (t) => [t.summary, ...t.stories.flatMap((id) => storyById[id].places.flatMap(placeNames))],
);
const findStories = searchable(
  stories,
  (s) => [s.title],
  (s) => [
    s.ref,
    s.summary,
    ...s.people.flatMap(namesFor),
    ...s.places.map((id) => placeById[id].name),
  ],
);
const findTerms = searchable(glossary, (t) => [t.term]);
const findObjects = searchable(
  objectRecords,
  (row) => [row.item.name, ...row.item.aliases, `${row.item.name} · ${row.place ? placeById[row.place].name : "会幕结构"}`],
  (row) => [
    row.action,
    row.ref,
    ...row.path.map((id) => objectRecords.find((item) => item.path.at(-1) === id)?.item.name ?? id),
  ],
);
function objectsFor(query: string, passage?: ReturnType<typeof parseQuery>): ObjectRecord[] {
  if (!query) return [];
  if (passage?.chapter) return objectRecords.filter((row) => matchesRef(row.ref, query));
  if (passage) return [];
  return findObjects(query);
}
const findHistory = searchable(
  periods.flatMap((period) =>
    world[period.id].events.map(({ story, title, date }) => ({
      id: `${period.id}:${story}`,
      period,
      title,
      date,
    })),
  ),
  (event) => [event.title, event.date],
);

function bookmarks(ids: string[]) {
  const rows: (Story | Journey)[] = [];
  for (const id of new Set(ids)) {
    if (Object.hasOwn(journeyById, id)) rows.push(journeyById[id]);
    else if (Object.hasOwn(storyById, id)) rows.push(storyById[id]);
  }
  return rows;
}

// Search the complete local index, not just the visible page of bookmarks.
// Only references appear in global search; personal notes stay in the notebook.
function matchingMarks(query: PassageSelection, entries: Entry[]) {
  return entries.flatMap(({ target, saved }) => {
    if (!saved || target.kind !== "passage") return [];
    const { book, chapter, verse, through } = target.selection;
    if (book !== query.book || (query.chapter && chapter !== query.chapter)) return [];
    if (query.verse && (!chapter || !verse ||
      !overlaps({ book, chapter, from: verse, to: through ?? verse }, query))) return [];
    return [{ id: selectionTitle(target.selection), selection: target.selection }];
  });
}

export function searchAtlas(
  category: Shelf | "我的收藏",
  query: string,
  filter: string,
  saved: string[],
  entries: Entry[] = [],
) {
  const text = normalize(query);
  const all = category === "全部" && !!text;
  const profiles = all || category === "人物";
  const locations = all || category === "地点";
  const narrative = all || category === "故事";
  const passage = text && (profiles || locations || narrative) ? parseQuery(text) : undefined;
  // A chapter has its own name index. A book alone (e.g. 约翰) can still
  // be a name search, independent of the people in its mapped stories.
  const mentions = profiles && passage?.chapter ? mentionedPeople(passage) : undefined;
  // A partial or invalid citation like 使徒行传16:11–1 must not match the
  // raw text of a longer source reference (使徒行传16:11–12).
  const matches = passage && (narrative || locations)
    ? storiesFor(passage)
    : narrative && !/\d:/.test(text) ? findStories(text) : [];
  const indexedPlaces = locations && passage?.chapter ? mentionedPlaces(passage) : undefined;
  const matchedPlaces = indexedPlaces
    ? unique([...indexedPlaces, ...matches.flatMap((story) => story.places)]).map((id) => placeById[id])
    : locations ? findPlaces(text) : [];
  // Don't bury an exact city name below people whose biographies mention it.
  const placeFirst = all && !passage && !!matchedPlaces.length &&
    placeNames(matchedPlaces[0].id).some((name) => normalize(name) === text);
  return {
    text,
    placeFirst,
    passage: all ? passage : undefined,
    indexedPlaces,
    groups: {
      marks: all && passage ? matchingMarks(passage, entries) : [],
      people: mentions
        ? mentions.flatMap((p) => Object.hasOwn(personById, p.id) ? [personById[p.id]] : [])
        : profiles ? findPeople(text) : [],
      family: mentions
        ? mentions.filter((p) => !Object.hasOwn(personById, p.id))
        : profiles && text ? findFamily(text) : [],
      places: matchedPlaces,
      objects: locations ? objectsFor(text, passage) : [],
      journeys: all || category === "旅程" ? findJourneys(text) : [],
      topics: all || category === "专题" ? findTopics(text) : [],
      stories: !narrative ? [] : filter ? matches.filter((s) => s.period === filter) : matches,
      terms: all && !passage?.chapter ? findTerms(text) : [],
      history: all && !passage?.chapter ? findHistory(text) : [],
      bookmarks: category === "我的收藏" ? bookmarks(saved) : [],
    },
  };
}
