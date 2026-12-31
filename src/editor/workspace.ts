import { useEffect, useState } from "react";
import { kinds, locate, original, pathOf, type Atlas, type Kind, type Selection, type Sheet } from "./model";
import { audit } from "./validation";

const draftKey = "bible-atlas:editor:v1";
const collections = Object.keys(kinds) as Kind[];

// Only admit the fields the form can round-trip. Derive the shape (including
// nested stops) from the bundled atlas, not from the incoming document.
function sameShape(value: unknown, sample: unknown): boolean {
  if (Array.isArray(sample)) return Array.isArray(value) && value.every((item) => sameShape(item, sample[0] ?? ""));
  if (sample && typeof sample === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    return Object.keys(value).length === Object.keys(sample).length &&
      Object.entries(sample).every(([key, child]) => Object.hasOwn(value, key) && sameShape(Reflect.get(value, key), child));
  }
  return typeof value === typeof sample;
}

function check(input: unknown): asserts input is Atlas {
  if (!sameShape(input, original.atlas))
    throw new Error("只接受完整的 atlas.json 图集。请检查字段与类型，不要导入私人经文或其他资料。");
  const data = input as Atlas;
  if (data.version !== original.atlas.version || collections.some((key) => !data[key].length))
    throw new Error("需要兼容的图集版本及五类非空资料。");
  // Existing identifiers are immutable, so they must already be usable on entry.
  const invalid = audit(data).find((issue) => issue.severity === "error" && issue.path.endsWith(".id"));
  if (invalid) throw new Error(`${invalid.path}：${invalid.message}。请先在原资料副本中修正 ID。`);
}

export async function readAtlas(file: File): Promise<Sheet> {
  if (!file.name.toLowerCase().endsWith(".json") || file.size > 4 * 1024 * 1024)
    throw new Error("请选择不超过 4 MB 的图集 JSON 文件。");
  const text = await file.text();
  let atlas: unknown;
  try {
    atlas = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("JSON 格式有误，请检查括号、引号与逗号。");
  }
  check(atlas);
  return { ...original, atlas, file: file.name };
}

function restore(): { sheet: Sheet; notice?: string } {
  try {
    const saved = localStorage.getItem(draftKey);
    if (!saved) return { sheet: original };
    // JSON has no NaN; null here represents an unfinished coordinate field.
    const { atlas, file, at } = JSON.parse(saved, (key, value) =>
      (key === "lon" || key === "lat") && value === null ? Number.NaN : value);
    check(atlas);
    const selected = locate(atlas, pathOf(at));
    if (typeof file === "string" && selected) return { sheet: { atlas, at: selected, file } };
  } catch {
    // Neither corrupted storage nor file:// restrictions should disable editing.
  }
  return { sheet: original, notice: "无法读取本机草稿，已打开内置图集。请及时导出备份。" };
}

type Change = { from: Sheet; to: Sheet };
export function useWorkspace() {
  const [initial] = useState(restore);
  const [sheet, setSheet] = useState(initial.sheet);
  const [past, setPast] = useState<Change[]>([]);
  const [future, setFuture] = useState<Change[]>([]);
  const [unsaved, setUnsaved] = useState(false);
  const changed = sheet.atlas !== original.atlas;
  function apply(next: Sheet) {
    setSheet(next);
    if (!changed && next.atlas === original.atlas) return;
    try {
      if (next.atlas !== original.atlas) localStorage.setItem(draftKey, JSON.stringify(next));
      else localStorage.removeItem(draftKey);
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }
  useEffect(() => {
    if (!unsaved) return;
    const protect = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [unsaved]);

  function edit(next: Sheet) {
    setPast([...past.slice(-59), { from: sheet, to: next }]);
    apply(next);
    setFuture([]);
  }
  function undo() {
    const change = past.at(-1);
    if (!change) return;
    apply(change.from);
    setPast(past.slice(0, -1));
    setFuture([...future, change]);
  }
  function redo() {
    const change = future.at(-1);
    if (!change) return;
    apply(change.to);
    setPast([...past, change]);
    setFuture(future.slice(0, -1));
  }
  function open(next: Sheet) {
    apply(next);
    setPast([]);
    setFuture([]);
  }
  return {
    sheet, edit, open, undo, redo, changed, unsaved, notice: initial.notice,
    canUndo: !!past.length, canRedo: !!future.length,
    select: (at: Selection) => apply({ ...sheet, at }),
  };
}
