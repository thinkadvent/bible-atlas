import { useRef, useState } from "react";
import type { PassageSelection } from "../catalog";
import { passages } from "../references";
import type { Story } from "../data";
import type { ObjectRecord } from "../objects";
import type { Term } from "../study";

export const categories = {
  搜索: ["全部", "人物", "地点", "故事"],
  旅程与专题: ["旅程", "专题"],
} as const;
type Browser = keyof typeof categories;
export type Shelf = (typeof categories)[Browser][number];
export type Menu = Browser | "人物志" | "地点志" | "我的收藏" | "使用指南" | "圣经目录" | "地图导览";
export type Page =
  | {
      tab: Browser;
      category: Shelf;
      fromDirectory?: boolean;
      query: string;
      filter: string;
      pagination: Map<string, number>;
    }
  | { tab: "我的收藏" }
  | { tab: "使用指南" }
  | { tab: "人物档案" | "人物家谱" | "世界史对照"; id: string }
  | {
      tab: "地点档案";
      id: string;
      section: string;
      era: string;
      sourceOpen?: boolean;
      objectsOpen?: boolean;
      objectEra?: string;
      objectId?: string;
    }
  | { tab: "会幕结构"; id: string }
  | { tab: "地图导览"; term: string }
  | { tab: "圣经目录"; selection: PassageSelection };

function listing(category: "人物" | "地点"): Page {
  return { tab: "搜索", category, fromDirectory: true, query: "", filter: "", pagination: new Map() };
}

// Store the actual previous page, not just its tab. A citation opened via a
// family tree must not overwrite the original directory's verse on return.
export function useLibrary(pause: () => void, mapCategory: "旅程" | "专题") {
  const [stack, setStack] = useState<Page[]>([]);
  const mapOrigin = useRef<Page[]>([]);
  const [lastSelection, remember] = useState<PassageSelection>({
    book: "genesis",
    chapter: 12,
  });
  const page = stack.at(-1);
  const previous = stack.at(-2);
  const close = () => setStack([]);
  // A map result is a detour. Reuse the original page objects (pagination,
  // scroll and filters) on the next matching visit, but never after dismissal.
  function showOnMap() {
    mapOrigin.current = stack;
    close();
  }
  function push(next: Page) {
    pause();
    if (!page) {
      const origin = mapOrigin.current;
      mapOrigin.current = [];
      const last = origin.at(-1);
      if (next.tab === "搜索" && !next.fromDirectory && origin[0]?.tab === "搜索")
        return setStack([origin[0]]);
      if (next.tab === "地点档案" && last?.tab === "地点档案" && next.id === last.id)
        return setStack(origin);
      if (next.tab === "圣经目录" && last?.tab === "圣经目录" && next.selection === last.selection)
        return setStack(origin);
    }
    setStack((pages) => [...pages, next]);
  }
  function replace(next: Page) {
    setStack((pages) => [...pages.slice(0, -1), next]);
  }
  function back() {
    if (!previous && (page?.tab === "人物档案" || page?.tab === "地点档案" || page?.tab === "会幕结构")) {
      replace(listing(page.tab === "人物档案" ? "人物" : "地点"));
    } else {
      if (previous?.tab === "圣经目录") remember(previous.selection);
      setStack((pages) => pages.slice(0, -1));
    }
  }
  function directory(selection: PassageSelection) {
    remember(selection);
    push({ tab: "圣经目录", selection });
  }
  function cite(ref: string) {
    const start = passages(ref)[0];
    if (!start) return;
    const { book, chapter, from, to } = start;
    directory({ book, chapter, verse: from, ...(to !== from && { through: to }) });
  }
  function open(tab: Menu) {
    switch (tab) {
      case "人物志":
      case "地点志":
        return push(listing(tab === "人物志" ? "人物" : "地点"));
      case "圣经目录":
        return directory(lastSelection);
      case "地图导览":
        return push({ tab, term: "" });
      case "我的收藏":
      case "使用指南":
        return push({ tab });
      default:
        return push({
          tab,
          category: tab === "搜索" ? "全部" : mapCategory,
          query: "",
          filter: "",
          pagination: new Map(),
        });
    }
  }

  return {
    page,
    previous,
    open,
    close,
    showOnMap,
    back,
    replace,
    remember,
    directory,
    changeChapter(selection: PassageSelection) {
      remember(selection);
      replace({ tab: "圣经目录", selection });
    },
    reference: (story: Story) => cite(story.ref),
    cite,
    inspect: (id: string) => push({ tab: "地点档案", id, section: "故事", era: "" }),
    showRecord(record: ObjectRecord) {
      if (!record.place) return push({ tab: "会幕结构", id: record.item.id });
      push({
        tab: "地点档案",
        id: record.place,
        section: "故事",
        era: "",
        objectsOpen: true,
        objectEra: record.period,
        objectId: record.id,
      });
    },
    showStructure: (id = "ark") => push({ tab: "会幕结构", id }),
    person: (id: string) => push({ tab: "人物档案", id }),
    family: (id: string) => push({ tab: "人物家谱", id }),
    showWorld: (id: string) => push({ tab: "世界史对照", id }),
    explain: (term: Term) => push({ tab: "地图导览", term: term.term }),
  };
}

export type Library = ReturnType<typeof useLibrary>;
