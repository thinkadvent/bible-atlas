import source from "../../data/objects.json" with { type: "json" };
import { passages } from "./references.ts";

const items = new Map(source.items.map((item) => [item.id, item]));
export const objectNames = Object.fromEntries(source.items.map(({ id, name }) => [id, name]));

// A record describes one subject on one occasion. Its ancestors give context,
// not extra occurrences of the subject or permanent contents of a building.
export const objectRecords = source.rows.map((row) => ({
  ...row,
  item: items.get(row.path.at(-1)!)!,
  ranges: passages(row.ref),
}));
export type ObjectRecord = (typeof objectRecords)[number];

export const buildings = new Map<string, ObjectRecord[]>();
export const structure = new Map<string, ObjectRecord>();
for (const record of objectRecords) {
  if (record.place === null) {
    structure.set(record.item.id, record);
  } else {
    if (!buildings.has(record.place)) buildings.set(record.place, []);
    buildings.get(record.place)!.push(record);
  }
}

export function otherAccounts(record: ObjectRecord) {
  return objectRecords.filter((row) => row !== record && row.item.id === record.item.id);
}
