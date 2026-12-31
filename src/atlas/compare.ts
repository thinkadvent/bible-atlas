import families from "../../data/family.json";
import placeMentions from "../../data/place-mentions.json";
import modernPlaces from "../../data/modern.json";
import history from "../../data/world.json";
import { people, unique } from "./data";
import type { PassageSelection } from "./catalog";
import { validSelection } from "./references";

export const modern: Record<string, (typeof modernPlaces)["ur"]> = modernPlaces;
export const world: Record<string, (typeof history)["patriarchs"]> = history;
type Link = (typeof families.links)[number];

type Member = {
  id: string;
  name: string;
  identity: string;
  aliases?: string[];
};
export const familyOnly: Member[] = families.extra;
export const members = [...people, ...familyOnly];
export const memberById = Object.fromEntries(members.map((p) => [p.id, p]));
type Mentions = Record<string, Record<string, string[]>>;

// Mentions are reference metadata, independent of the stories and routes.
function mentionedIds(index: Mentions, selection: PassageSelection) {
  const { book, chapter, verse, through } = selection;
  if (!chapter || !validSelection(selection)) return [];
  const verses = index[`${book}:${chapter}`] ?? {};
  return unique(
    Object.entries(verses).flatMap(([number, ids]) => {
      const n = Number(number);
      return verse === undefined || (verse <= n && n <= (through ?? verse))
        ? ids
        : [];
    }),
  );
}

export function mentionedPeople(selection: PassageSelection) {
  return mentionedIds(families.mentions, selection).map((id) => memberById[id]);
}

export function mentionedPlaces(selection: PassageSelection) {
  return mentionedIds(placeMentions, selection);
}

export const kin = new Map<string, Link[]>();
for (const link of families.links) {
  for (const id of [link.from, link.to]) {
    if (!kin.has(id)) kin.set(id, []);
    kin.get(id)!.push(link);
  }
}

export function familyMatches(text: string) {
  const query = text.trim();
  const ranked: Member[][] = [[], [], []];
  for (const person of members) {
    const names = [person.name, ...(person.aliases ?? [])];
    if (names.includes(query)) ranked[0].push(person);
    else if (names.some((name) => name.includes(query))) ranked[1].push(person);
    else if (person.identity.includes(query)) ranked[2].push(person);
  }
  return ranked.flat();
}

// Keep the direction of a recorded genealogy distinct from immediate parenthood.
export function relatives(id: string) {
  return (kin.get(id) ?? []).map((link) => {
    const forward = id === link.from;
    const peer = link.kind === "spouse" || link.kind === "sibling";
    return {
      ...link,
      member: memberById[forward ? link.to : link.from],
      label: forward ? link.inverse : link.role,
      row: peer ? "同辈" : forward ? "晚辈" : "长辈",
    };
  });
}
