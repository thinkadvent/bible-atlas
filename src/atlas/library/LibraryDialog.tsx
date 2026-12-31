import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  BookMarked,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  GitFork,
  Landmark,
  Map as MapIcon,
  MapPin,
  Route,
  ScrollText,
  Search,
  Users,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { PassageSelection } from "../catalog";
import { parseQuery } from "../references";
import { Notebook, SaveNote } from "../notebook/Notebook";
import type { Bookmarks } from "./useBookmarks";
import { memberById } from "../compare";
import {
  periods,
  periodById,
  personById,
  placeById,
  type Journey,
  type Story,
} from "../data";
import { Directory } from "../Directory";
import { PersonProfile, PlaceProfile } from "../Profiles";
import { StructurePage } from "../encyclopedia/Objects";
import { FamilyTree, WorldHistory } from "../ReaderTools";
import { StudyShelf } from "../StudyPanel";
import type { Study } from "../study";
import type { Reader } from "../reader/useReader";
import { Guide } from "./Guide";
import { SearchResults } from "./SearchResults";
import { categories, type Library, type Page, type Shelf } from "./useLibrary";

type Props = {
  library: Library;
  bookmarks: Bookmarks;
  view: Reader;
  study: Study;
};
const icons = {
  圣经目录: BookMarked,
  旅程与专题: MapIcon,
  地图导览: BookOpenCheck,
  人物家谱: GitFork,
  世界史对照: Landmark,
  人物档案: Users,
  地点档案: MapPin,
  会幕结构: Landmark,
  人物志: Users,
  地点志: MapPin,
  我的收藏: Bookmark,
  搜索: Search,
  使用指南: Compass,
};
const categoryIcons = {
  全部: null,
  人物: Users,
  地点: MapPin,
  故事: ScrollText,
  旅程: Route,
  专题: MapIcon,
};
const hints: Record<Shelf, string> = {
  全部: "经节、人物、地点、故事或地图",
  人物: "姓名、别名、身份或经节",
  地点: "古名、今名、地区或经节",
  旅程: "旅程、人物或站点",
  专题: "专题名称或关联地点",
  故事: "故事或经节",
};
const widths: Partial<Record<Page["tab"], string>> = {
  人物家谱: "compare-modal",
  世界史对照: "compare-modal",
  圣经目录: "catalog-modal",
  地图导览: "study-modal",
  人物档案: "profile-modal",
  地点档案: "profile-modal",
  会幕结构: "profile-modal",
};

function pageTitle(page: Page) {
  if (page.tab === "搜索" && page.fromDirectory) {
    if (page.category === "人物") return "人物志";
    if (page.category === "地点") return "地点志";
  }
  return page.tab;
}

function returnLabel(page: Page, previous?: Page) {
  if (!previous) {
    if (page.tab === "人物档案") return "全部人物";
    if (page.tab === "地点档案") return "全部地点";
    return;
  }
  switch (previous.tab) {
    case "搜索":
      return previous.category === "全部" ? "返回搜索" : `返回${previous.category}列表`;
    case "人物档案":
      return "返回" + personById[previous.id].name;
    case "地点档案":
      return "返回" + placeById[previous.id].name;
    case "人物家谱":
      return `返回${memberById[previous.id].name}的家谱`;
    default:
      return "返回" + previous.tab;
  }
}

function Query({
  page,
  library,
}: {
  page: Extract<Page, { category: Shelf }>;
  library: Library;
}) {
  const input = useRef<HTMLInputElement>(null);
  // Safari can pan and shrink only the visual viewport when the keyboard
  // opens, without changing dvh or firing a layout viewport resize.
  useLayoutEffect(() => {
    const dialog = input.current?.closest<HTMLElement>("[data-browser]");
    const viewport = window.visualViewport;
    if (!dialog || !viewport) return;
    const resize = () => {
      if (viewport.scale !== 1) return;
      dialog.style.setProperty("--visible-top", `${viewport.offsetTop}px`);
      dialog.style.setProperty("--visible-height", `${viewport.height}px`);
      dialog.toggleAttribute("data-short", viewport.height <= 280);
      dialog.toggleAttribute("data-flat", viewport.height <= 210);
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      dialog.style.removeProperty("--visible-top");
      dialog.style.removeProperty("--visible-height");
      dialog.removeAttribute("data-short");
      dialog.removeAttribute("data-flat");
    };
  }, []);
  const search = (query: string, filter = page.filter, category = page.category) =>
    library.replace({ ...page, query, filter, category, pagination: new Map() });
  return (
    <>
      <div className="query">
        <div className="query-box">
          <Search />
          <Input
            ref={input}
            aria-label="检索"
            enterKeyHint="search"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing)
                event.currentTarget.blur();
            }}
            placeholder={hints[page.category]}
            value={page.query}
            onChange={(e) => search(e.target.value)}
          />
          {page.query && (
            <button
              aria-label="清空关键词"
              onClick={() => {
                search("");
                input.current?.focus();
              }}
            >
              <X />
            </button>
          )}
        </div>
        {page.category === "故事" && (
          <select
            aria-label="筛选时期"
            value={page.filter}
            onChange={(e) => search(page.query, e.target.value)}
          >
            <option value="">全部时期</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div
        className="segments search-links"
        role="group"
        aria-label={page.tab === "搜索" ? "搜索类别" : "地图类别"}
      >
        {categories[page.tab].map((category) => {
          const Icon = categoryIcons[category];
          return (
            <button
              key={category}
              aria-pressed={page.category === category}
              onClick={() => {
                if (category !== page.category) search(page.query, "", category);
              }}
            >
              {Icon && <Icon aria-hidden />}
              {category}
            </button>
          );
        })}
      </div>
    </>
  );
}

function Content({
  page,
  library,
  bookmarks,
  view,
  study,
}: Props & { page: Page }) {
  const { showOnMap, inspect, person, family, explain, showWorld, showRecord, showStructure } = library;
  const { saved } = bookmarks;
  function display(selection: PassageSelection, story?: Story) {
    library.remember(selection);
    view.viewPassage(selection, story);
    showOnMap();
  }
  function story(item: Story) {
    view.chooseStory(item);
    showOnMap();
  }
  function locate(id: string, record?: Parameters<typeof view.locate>[1]) {
    view.locate(id, record);
    showOnMap();
  }
  function visit(trip: Journey, i?: number) {
    view.chooseJourney(trip, i, i !== undefined);
    showOnMap();
  }
  const links = {
    inspect,
    person,
    family,
    showRecord,
    showStructure,
    reference: library.cite,
    journeyItem: (j: Journey) => (
      <button className="result" key={j.id} onClick={() => visit(j)}>
        <Route />
        <span>
          {j.title}
          <small>
            {periodById[j.period].name} · {j.stops.length} 个站点
          </small>
        </span>
        <ChevronRight />
      </button>
    ),
    storyItem: (s: Story) => (
      <button
        className="result"
        key={s.id}
        onClick={() => {
          const target = page.tab === "搜索" ? parseQuery(page.query) : undefined;
          if (target?.chapter) display(target, s);
          else story(s);
        }}
      >
        <BookOpen />
        <span>
          {s.title}
          <small>
            {periodById[s.period].name} · {s.ref}
          </small>
        </span>
        <ChevronRight />
      </button>
    ),
  };
  switch (page.tab) {
    case "人物家谱":
      return (
        <FamilyTree
          id={page.id}
          select={family}
          profile={person}
          reference={library.cite}
          note={
            <SaveNote
              bookmarks={bookmarks}
              target={{ kind: "family", id: page.id }}
            />
          }
        />
      );
    case "世界史对照":
      return (
        <WorldHistory
          id={page.id}
          select={(id) => library.replace({ ...page, id })}
          viewMap={(id) => {
            view.choosePeriod(id);
            showOnMap();
          }}
          story={story}
        />
      );
    case "地图导览":
      return (
        <StudyShelf
          study={study}
          period={view.period}
          begin={view.begin}
          view={story}
          initialTerm={page.term}
        />
      );
    case "圣经目录":
      return (
        <Directory
          entry={page}
          selection={page.selection}
          change={library.changeChapter}
          display={display}
          bookmarks={bookmarks}
          inspect={inspect}
          person={person}
          family={family}
        />
      );
    case "人物档案":
      return (
        <PersonProfile
          {...links}
          id={page.id}
          entry={page}
          note={
            <SaveNote
              bookmarks={bookmarks}
              target={{ kind: "person", id: page.id }}
            />
          }
        />
      );
    case "地点档案":
      return (
        <PlaceProfile
          {...links}
          {...page}
          note={
            <SaveNote
              bookmarks={bookmarks}
              target={{ kind: "place", id: page.id }}
            />
          }
          change={(filters) => library.replace({ ...page, ...filters })}
          locate={locate}
          showRecord={showRecord}
          showStructure={showStructure}
          compare={(id) => {
            view.setCompare(true);
            locate(id);
          }}
          visit={visit}
        />
      );
    case "会幕结构":
      return (
        <StructurePage
          id={page.id}
          select={(id) => library.replace({ tab: "会幕结构", id })}
          reference={library.cite}
          person={person}
          openRecord={showRecord}
          openStructure={showStructure}
        />
      );
    case "使用指南":
      return <Guide {...view} />;
    default:
      return (
        <>
          {page.tab === "我的收藏" && (
            <Notebook bookmarks={bookmarks} library={library} />
          )}
          {(page.tab !== "我的收藏" ||
            saved.length > 0 ||
            !bookmarks.entries.length) && (
            <SearchResults
              {...links}
              {...(page.tab === "我的收藏"
                ? { category: page.tab, query: "", filter: "" }
                : page)}
              bookmarks={bookmarks}
              explain={explain}
              showWorld={showWorld}
              showPassage={library.directory}
              showMap={display}
              showTopic={(topic) => {
                view.chooseTopic(topic);
                showOnMap();
              }}
            />
          )}
        </>
      );
  }
}

// A page can contain repeated citations. Remember which occurrence opened the
// next page, not a DOM node (the entire results pane is replaced on return).
type Activation = { label: string; occurrence: number };
const labelOf = (button: HTMLElement) => button.getAttribute("aria-label") ?? button.innerText;
const matchingButtons = (el: HTMLElement, label: string) =>
  Array.from(el.querySelectorAll("button")).filter((button) => labelOf(button) === label);

export function LibraryDialog(props: Props) {
  const { library } = props;
  const { page, previous, close } = library;
  const heading = useRef<HTMLHeadingElement>(null);
  const [positions] = useState(() => new WeakMap<Page, number>());
  const [activations] = useState(() => new WeakMap<Page, Activation>());
  const restored = useRef<HTMLElement | null>(null);
  // The dialog portal can mount after this component's layout effects. Restore
  // when its scroller is attached, including after a detour to the map.
  const restore = useCallback((el: HTMLDivElement | null) => {
    restored.current = null;
    if (!page || !el) return;
    // A new page key creates a fresh scroller. Switching sections on the
    // same place reuses it: inherit that offset instead of jumping to the top.
    const offset = positions.get(page);
    if (offset === undefined) {
      positions.set(page, el.scrollTop);
      return;
    }
    const activation = activations.get(page);
    const apply = () => {
      if (!el.isConnected) return;
      el.scrollTop = offset;
      if (activation) {
        restored.current = matchingButtons(el, activation.label)[activation.occurrence];
        restored.current?.focus({ preventScroll: true });
      }
    };
    apply();
    // Remounted profile text can wrap again after the first paint. Reapply the
    // saved offset until that height stops changing, or the citation drifts.
    let last = -1;
    let stable = 0;
    const tick = () => {
      if (!el.isConnected) return;
      apply();
      if (el.scrollHeight === last) stable += 1;
      else {
        last = el.scrollHeight;
        stable = 0;
      }
      if (stable < 3) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [page, positions, activations]);
  if (!page) return null;
  const title = pageTitle(page);
  const Icon = icons[title];
  const back = returnLabel(page, previous);
  const content = <Content {...props} page={page} />;
  const width = widths[page.tab];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className={`library ${width ?? ""}`}
        data-browser={"query" in page || undefined}
        initialFocus={() => restored.current ?? (
          "query" in page && window.matchMedia("(pointer: coarse)").matches
            ? heading.current
            : true
        )}
      >
        <DialogTitle ref={heading} tabIndex={-1}>
          <Icon />
          {page.tab === "人物档案" ? personById[page.id].name : title}
        </DialogTitle>
        {back && (
          <button className="back" onClick={library.back}>
            <ChevronLeft />
            {back}
          </button>
        )}
        {"query" in page && <Query page={page} library={library} />}
        {!width || width === "profile-modal" ? (
          <div
            ref={restore}
            className="results"
            onClickCapture={(event) => {
              const button = (event.target as Element).closest("button");
              if (!button) return;
              const el = event.currentTarget;
              const label = labelOf(button);
              positions.set(page, el.scrollTop);
              activations.set(page, { label, occurrence: matchingButtons(el, label).indexOf(button) });
            }}
            onScroll={(event) =>
              positions.set(page, event.currentTarget.scrollTop)
            }
            key={
              "query" in page
                ? JSON.stringify([page.category, page.query, page.filter])
                : "id" in page
                  ? page.id
                  : page.tab
            }
          >
            {content}
          </div>
        ) : (
          content
        )}
      </DialogContent>
    </Dialog>
  );
}
