import type { PassageSelection } from "../catalog";
import { validSelection } from "../references.ts";

export type Target =
  | { kind: "person" | "family" | "place"; id: string }
  | { kind: "passage"; selection: PassageSelection };
export type Entry = { target: Target; saved: boolean; note: string };
export type Backup = { saved: string[]; entries: Entry[] };
type State = Backup & { temporary: boolean; notesTemporary: boolean };
type Index = {
  person: object;
  family: object;
  place: object;
  journeys: object;
  stories: object;
};

const savedKey = "atlas:saved";
const notebookKey = "atlas:notebook:v1";
const format = "atlas:notebook";
export const noteLimit = 4000;

export function targetKey(target: Target) {
  if (target.kind !== "passage") return `${target.kind}:${target.id}`;
  const { book, chapter, verse, through } = target.selection;
  return `passage:${book}:${chapter ?? ""}:${verse ?? ""}:${through ?? verse ?? ""}`;
}

// Never pass an entire reader selection or profile through to storage. A caller
// can carry additional fields even when its TypeScript type is just Target.
function reference(target: Target): Target {
  if (target.kind !== "passage") return { kind: target.kind, id: target.id };
  const { book, chapter, verse, through } = target.selection;
  const selection: PassageSelection = { book };
  if (chapter !== undefined) selection.chapter = chapter;
  if (verse !== undefined) selection.verse = verse;
  if (through !== undefined && through !== verse) selection.through = through;
  return { kind: "passage", selection };
}

function fields(value: unknown, ...allowed: string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).every((key) => allowed.includes(key));
}

export function exportBackup({ saved, entries }: Backup) {
  return JSON.stringify({
    format, version: 1, saved,
    entries: entries.map(({ target, saved, note }) => ({ target: reference(target), saved, note })),
  });
}

export function createNotebook(index: Index, storage = () => localStorage) {
  function known(id: unknown): id is string {
    return typeof id === "string" &&
      (Object.hasOwn(index.journeys, id) || Object.hasOwn(index.stories, id));
  }

  function valid(target: unknown): target is Target {
    if (fields(target, "kind", "id")) {
      const { kind, id } = target;
      return (kind === "person" || kind === "place" || kind === "family") &&
        typeof id === "string" && Object.hasOwn(index[kind], id);
    }
    if (!fields(target, "kind", "selection") || target.kind !== "passage") return false;
    if (!fields(target.selection, "book", "chapter", "verse", "through")) return false;
    const { book, chapter, verse, through } = target.selection;
    return typeof book === "string" &&
      (chapter === undefined || typeof chapter === "number") &&
      (verse === undefined || typeof verse === "number") &&
      (through === undefined || typeof through === "number") &&
      validSelection({ book, chapter, verse, through });
  }

  // Local storage may contain a mix of usable and broken rows. Backups must
  // pass the same checks in full before either storage key can be changed.
  function recover(saved: unknown[], entries: unknown[]): Backup {
    const rows = new Map<string, Entry>();
    for (const item of entries) {
      if (!fields(item, "target", "saved", "note")) continue;
      const { target, saved, note } = item;
      if (!valid(target) || typeof saved !== "boolean" || typeof note !== "string" ||
        note.length > noteLimit || (!saved && !note.trim())) continue;
      const key = targetKey(target);
      if (!rows.has(key)) rows.set(key, { target: reference(target), saved, note: note.trim() });
    }
    return { saved: [...new Set(saved.filter(known))], entries: [...rows.values()] };
  }

  function readBackup(text: string): Backup | undefined {
    try {
      const data: unknown = JSON.parse(text);
      if (!fields(data, "format", "version", "saved", "entries") ||
        data.format !== format || data.version !== 1 ||
        !Array.isArray(data.saved) || !Array.isArray(data.entries)) return;
      const clean = recover(data.saved, data.entries);
      if (clean.saved.length === data.saved.length && clean.entries.length === data.entries.length)
        return clean;
    } catch {
      // Do not include any part of an unrecognized file in the error message.
    }
  }

  function read(key: string) {
    try {
      const value: unknown = JSON.parse(storage().getItem(key) ?? "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) {
      return error instanceof SyntaxError ? [] : undefined;
    }
  }

  function load(): State {
    const saved = read(savedKey);
    const entries = read(notebookKey);
    return {
      ...recover(saved ?? [], entries ?? []),
      temporary: !saved,
      notesTemporary: !entries,
    };
  }

  function write(key: string, value: unknown[]) {
    try {
      storage().setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function toggle(state: State, id: string): State {
    if (!known(id)) return state;
    const saved = state.saved.includes(id)
      ? state.saved.filter((item) => item !== id)
      : [id, ...state.saved];
    return { ...state, saved, temporary: !write(savedKey, saved) };
  }

  function update(state: State, target: Target, edit: { saved: boolean } | { note: string }): State {
    const ref = reference(target);
    if (!valid(ref)) return state;
    const key = targetKey(ref);
    const current = state.entries.find((row) => targetKey(row.target) === key);
    const saved = "saved" in edit ? edit.saved : current?.saved ?? false;
    const note = "note" in edit ? edit.note.trim() : current?.note ?? "";
    if (note.length > noteLimit) return state;
    const entries = state.entries.filter((row) => targetKey(row.target) !== key);
    if (saved || note) entries.unshift({ target: ref, saved, note });
    return { ...state, entries, notesTemporary: !write(notebookKey, entries) };
  }

  function merge(state: State, backup: Backup): State {
    const saved = [...new Set([...state.saved, ...backup.saved])];
    const rows = new Map(state.entries.map((row) => [targetKey(row.target), row]));
    for (const entry of backup.entries) {
      const key = targetKey(entry.target);
      const local = rows.get(key);
      rows.set(key, {
        target: entry.target,
        saved: local?.saved || entry.saved,
        note: local?.note || entry.note,
      });
    }
    const entries = [...rows.values()];
    return {
      saved, entries,
      temporary: backup.saved.length ? !write(savedKey, saved) : state.temporary,
      notesTemporary: backup.entries.length ? !write(notebookKey, entries) : state.notesTemporary,
    };
  }

  return { load, toggle, update, readBackup, merge };
}
