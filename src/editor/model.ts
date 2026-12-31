import source from "../../data/atlas.json";
import { matchesRef } from "../atlas/references";
import { audit } from "./validation";

export type Atlas = typeof source;
export type Kind = Exclude<keyof Atlas, "version">;
export type Row = Atlas[Kind][number];
export type Selection = { kind: Kind; index: number };
export type Sheet = { atlas: Atlas; at: Selection; file: string };
export type Issue = ReturnType<typeof audit>[number];
export const kinds: Record<Kind, string> = {
  stories: "故事", people: "人物", places: "地点", journeys: "旅程", periods: "时期",
};
export const original: Sheet = { atlas: source, at: { kind: "stories", index: 0 }, file: "内置图集" };
export const pathOf = ({ kind, index }: Selection) => `${kind}[${index}]`;
export const rowAt = ({ atlas, at }: Sheet) => atlas[at.kind][at.index];
export const title = (row: Row) => ("title" in row ? row.title : row.name) || "未命名";
export const byId = <T extends { id: string }>(rows: T[], id: string) => rows.find((row) => row.id === id);
export const describe = (row: Row) =>
  "ref" in row ? row.ref : "identity" in row ? row.identity : "certainty" in row ? row.certainty :
    "date" in row ? row.date : `${row.stops.length} 站`;

export function locate(atlas: Atlas, path: string): Selection | undefined {
  const match = /^(\w+)\[(\d+)\]/.exec(path);
  if (!match || !Object.hasOwn(kinds, match[1])) return;
  const kind = match[1] as Kind;
  const index = Number(match[2]);
  if (atlas[kind][index]) return { kind, index };
}

const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s/g, "");
export function matches(row: Row, query: string, atlas: Atlas) {
  const term = normalize(query);
  if (!term) return true;
  const values = [title(row), row.id, describe(row)];
  if ("summary" in row) values.push(row.summary);
  if ("aliases" in row) values.push(...row.aliases);
  if ("period" in row) values.push(byId(atlas.periods, row.period)?.name ?? row.period);
  if ("ref" in row) {
    if (matchesRef(row.ref, query)) return true;
    for (const key of ["people", "places"] as const)
      for (const id of row[key]) values.push(id, byId<{ id: string; name: string }>(atlas[key], id)?.name ?? id);
  }
  if ("stops" in row) values.push(byId(atlas.people, row.person)?.name ?? row.person);
  return values.some((s) => normalize(s).includes(term));
}

export function replace(sheet: Sheet, row: Row): Sheet {
  const { atlas, at: { kind, index } } = sheet;
  const rows: Row[] = atlas[kind].slice();
  rows[index] = row;
  return { ...sheet, atlas: { ...atlas, [kind]: rows } };
}

export function addStory(sheet: Sheet, id: string): Sheet {
  const { atlas } = sheet;
  const row = rowAt(sheet);
  const period = "period" in row ? row.period : "date" in row ? row.id : atlas.periods[0].id;
  const story = { id, title: "", summary: "", ref: "", period, people: [], places: [] };
  return {
    ...sheet,
    at: { kind: "stories", index: atlas.stories.length },
    atlas: { ...atlas, stories: [...atlas.stories, story] },
  };
}

export function download(atlas: Atlas) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(atlas, null, 2) + "\n"], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "atlas-edited.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
