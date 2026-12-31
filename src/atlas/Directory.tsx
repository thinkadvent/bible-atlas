import { useLayoutEffect, useRef, useState, type ReactElement } from "react";
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GitFork,
  MapPin,
  MapPinned,
  Search,
  Users,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { books, parseQuery, passages, verseCount } from "./references";
import type { Bookmarks } from "./library/useBookmarks";
import { SaveNote } from "./notebook/Notebook";
import {
  bookById,
  covered,
  selectionTitle,
  storiesFor,
  type PassageSelection,
} from "./catalog";
import { unique, placeById, personById, storyById, type Story } from "./data";
import { bookGuides } from "./study";
import { mentionedPeople, mentionedPlaces } from "./compare";

type Props = {
  entry: object;
  selection: PassageSelection;
  change: (selection: PassageSelection) => void;
  bookmarks: Bookmarks;
  display: (selection: PassageSelection, story?: Story) => void;
  inspect: (id: string) => void;
  person: (id: string) => void;
  family: (id: string) => void;
};
const groups = ["旧约", "新约", "历史背景"];

const groupIcons = { 地点: MapPin, 人物: Users, 故事: BookOpen };

// History entries, not book IDs: a fresh visit to the same chapter starts folded.
const positions = new WeakMap<object, {
  onlyMapped: boolean;
  input: string;
  panel: number;
  results: number;
}>();
const expandedGroups = new WeakMap<object, Set<string>>();

function VersePicker({ selection, change }: Pick<Props, "selection" | "change">) {
  const { book, chapter, verse, through } = selection;
  if (!chapter) return null;
  const count = verseCount(book, chapter);
  return (
    <select
      className="verse-picker"
      aria-label="选择节号"
      value={through ? "range" : verse ?? ""}
      onChange={(e) => {
        const next = e.target.value;
        if (next !== "range") change(next ? { book, chapter, verse: +next } : { book, chapter });
      }}
    >
      <option value="">全章 · {count} 节</option>
      {through && <option value="range">第 {verse}–{through} 节</option>}
      {Array.from({ length: count }, (_, i) => (
        <option key={i} value={i + 1}>第 {i + 1} 节</option>
      ))}
    </select>
  );
}

function CatalogGroup({
  entry,
  title,
  children,
}: {
  entry: object;
  title: keyof typeof groupIcons;
  children: ReactElement[];
}) {
  const [expanded, setExpanded] = useState(() => expandedGroups.get(entry)?.has(title) ?? false);
  function toggle() {
    const open = expandedGroups.get(entry) ?? new Set<string>();
    if (expanded) open.delete(title);
    else open.add(title);
    expandedGroups.set(entry, open);
    setExpanded(!expanded);
  }
  if (!children.length) return null;
  const Icon = groupIcons[title];
  const action = expanded ? "收起" : "展开";
  return (
    <section className="catalog-group" aria-label={title}>
      <h4>
        <Icon size={16} aria-hidden />
        {title}
        <span>{children.length}</span>
      </h4>
      {title === "故事" ? (
        children
      ) : (
        <>
          <button
            className="catalog-toggle"
            aria-label={`${action}${title}`}
            aria-expanded={expanded}
            onClick={toggle}
          >
            {action}
            <ChevronDown aria-hidden />
          </button>
          <div className="catalog-tags">{children}</div>
        </>
      )}
    </section>
  );
}

export function Directory({
  entry,
  selection,
  change,
  bookmarks,
  display,
  inspect,
  person,
  family,
}: Props) {
  const [input, setInput] = useState(() => positions.get(entry)?.input ?? "");
  const [showList, setShowList] = useState(false);
  const [onlyMapped, setOnlyMapped] = useState(() => positions.get(entry)?.onlyMapped ?? false);
  const panel = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const selected = bookById[selection.book];
  const guide = bookGuides[selected.id];
  const reading = storyById[guide.story];
  const selectedRow = useRef<HTMLButtonElement>(null);
  const chapterRow = useRef<HTMLButtonElement>(null);
  const search = input.trim().toLowerCase();
  const parsed = parseQuery(search);
  const visible = books.filter((b) =>
    !search
      ? b.testament === selected.testament
      : parsed
        ? b.id === parsed.book
        : [b.name, b.short, ...b.aliases].some((n) =>
            n.toLowerCase().includes(search),
          ),
  );
  const chapters = covered(selected.id);
  const invalid = !!search && !parsed;
  const rows = invalid ? [] : storiesFor(selection);
  const mentions = invalid ? [] : mentionedPlaces(selection);
  const placeIds = unique([...mentions, ...rows.flatMap((s) => s.places)]);
  const peopleIds = unique(rows.flatMap((s) => s.people));
  const names = invalid ? [] : mentionedPeople(selection);
  const marks = bookmarks.entries.flatMap(({ target, saved }) =>
    saved && target.kind === "passage" ? [target.selection] : [],
  );
  const markedBooks = new Set(marks.map((item) => item.book));
  const inBook = marks.filter((item) => item.book === selected.id);
  const markedChapters = new Set(inBook.map((item) => item.chapter));
  const inChapter = inBook.filter((item) => item.chapter === selection.chapter && item.verse);
  const familyIndex = names.length > 0 && (
    <details className="chapter-family" open={!rows.length}>
      <summary>
        <GitFork size={16} />
        查家谱 · 本{selection.through ? "段" : selection.verse ? "节" : "章"}
        经文提及 {names.length} 人
        <ChevronDown size={16} />
      </summary>
      <div className="catalog-tags">
        {names.map((p) => (
          <button key={p.id} title={p.identity} onClick={() => family(p.id)}>
            {p.name}
            {names.some(
              (other) => other.id !== p.id && other.name === p.name,
            ) && ` · ${p.identity.split(" · ")[0]}`}
          </button>
        ))}
      </div>
    </details>
  );
  function select(next: PassageSelection) {
    if (onlyMapped && next.chapter && !covered(next.book).includes(next.chapter))
      setOnlyMapped(false);
    change(next);
  }
  function pick(next: PassageSelection) {
    select(next);
    setInput("");
    setShowList(false);
  }
  useLayoutEffect(() => {
    selectedRow.current?.scrollIntoView({ block: "nearest" });
    chapterRow.current?.scrollIntoView({ block: "nearest" });
  }, [selected.id, selection.chapter, showList, onlyMapped]);
  useLayoutEffect(() => {
    const previous = positions.get(entry);
    if (previous) {
      panel.current!.scrollTop = previous.panel;
      results.current!.scrollTop = previous.results;
    }
  }, [entry]);
  useLayoutEffect(() => {
    const body = panel.current!;
    const list = results.current!;
    return () => {
      positions.set(entry, { input, onlyMapped, panel: body.scrollTop, results: list.scrollTop });
    };
  }, [entry, input, onlyMapped]);
  const numbers = onlyMapped
    ? chapters
    : Array.from({ length: selected.chapters }, (_, i) => i + 1);
  return (
    <div className={"directory " + (showList ? "book-list-open" : "")}>
      <div className="book-shelf">
        <div className="book-query">
          <Search size={17} />
          <Input
            aria-label="查找书卷或章节"
            enterKeyHint="search"
            value={input}
            placeholder="书卷、章节或 徒16:11–15"
            onChange={(e) => {
              const next = e.target.value;
              setInput(next);
              const target = parseQuery(next.trim());
              if (target) select(target);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                if (parsed) pick(parsed);
                else if (visible.length === 1) pick({ book: visible[0].id });
                e.currentTarget.blur();
              }
            }}
          />
          {input && (
            <button aria-label="清空书卷搜索" onClick={() => setInput("")}>
              <X />
            </button>
          )}
        </div>
        <div className="segments">
          {groups.map((name) => (
            <button
              key={name}
              aria-pressed={!input && selected.testament === name}
              onClick={() => {
                setInput("");
                if (name !== selected.testament)
                  change({ book: books.find((b) => b.testament === name)!.id });
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="scroll-books">
          {!visible.length && (
            <p className="empty">
              未找到书卷或章节。请核对起止节号，例如「徒16:11–15」。
            </p>
          )}
          {visible.map((b, i) => (
            <div key={b.id}>
              {b.group !== visible[i - 1]?.group && <h4>{b.group}</h4>}
              <button
                className="book-choice"
                aria-pressed={selected === b}
                ref={selected === b ? selectedRow : null}
                onClick={() =>
                  pick(parsed?.book === b.id ? parsed : { book: b.id })
                }
              >
                <span>{b.short}</span>
                {b.name}
                {markedBooks.has(b.id) && <Bookmark className="index-mark" aria-hidden />}
                <small>{b.chapters} 章</small>
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="book-panel" ref={panel}>
        <button className="mobile-index back" onClick={() => setShowList(true)}>
          <ChevronLeft />
          全部书卷 · 搜索章节
        </button>
        <div className="book-heading">
          <div>
            <h3>{selected.name}</h3>
            <small>
              {selected.testament} · {selected.group} · 共 {selected.chapters}{" "}
              章
            </small>
          </div>
          <button
            className="index-toggle"
            aria-pressed={onlyMapped}
            onClick={() => {
              if (!onlyMapped && selection.chapter && !chapters.includes(selection.chapter))
                pick({ book: selected.id });
              setOnlyMapped(!onlyMapped);
            }}
          >
            {onlyMapped ? "显示全部章" : "仅看有故事的章"}
          </button>
        </div>
        <div className="chapter-grid">
          <button
            aria-pressed={selection.chapter === undefined}
            onClick={() => pick({ book: selected.id })}
          >
            全卷
            {markedChapters.has(undefined) && <Bookmark className="index-mark" aria-hidden />}
          </button>
          {numbers.map((n) => (
            <button
              key={n}
              aria-label={`${selected.name}第${n}章`}
              className={chapters.includes(n) ? "covered" : ""}
              ref={n === selection.chapter ? chapterRow : null}
              aria-pressed={n === selection.chapter}
              onClick={() => pick({ book: selected.id, chapter: n })}
            >
              {n}
              {markedChapters.has(n) && <Bookmark className="index-mark" aria-hidden />}
            </button>
          ))}
        </div>
        <div className="catalog-heading">
          <span>{invalid ? (visible.length ? "请选择书卷" : "请核对经节") : selectionTitle(selection)}</span>
          {(rows.length > 0 || placeIds.length > 0) && (
            <Button className="catalog-map" onClick={() => display(selection)}>
              <MapPinned />
              {placeIds.length ? "在地图中查看" : "查看时期背景"}
            </Button>
          )}
        </div>
        <div className="catalog-results" key={selectionTitle(selection)} ref={results}>
          {!invalid && (
            <div className={selection.chapter ? undefined : "volume-tools"}>
              <div className="reference-actions">
                <VersePicker selection={selection} change={pick} />
                <SaveNote bookmarks={bookmarks} target={{ kind: "passage", selection }} />
              </div>
              <details className="book-guide" open={!rows.length && !placeIds.length}>
                <summary>
                  <BookOpen />
                  本卷导读{selection.chapter && ` · ${selected.name}`}
                  <ChevronDown />
                </summary>
                <p>{guide.overview}</p>
                <button
                  onClick={() => {
                    const { chapter } = passages(reading.ref).find(
                      (p) => p.book === selected.id,
                    )!;
                    display({ book: selected.id, chapter }, reading);
                  }}
                >
                  <span>
                    {guide.question}
                    <small>本卷故事 · {reading.ref}</small>
                  </span>
                  <ChevronRight />
                </button>
              </details>
            </div>
          )}
          {!invalid && inChapter.length > 0 && (
            <div className="catalog-tags chapter-marks" aria-label="本章标记">
              本章标记
              {inChapter.map((item) => (
                <button
                  key={selectionTitle(item)}
                  aria-pressed={selectionTitle(item) === selectionTitle(selection)}
                  onClick={() => pick(item)}
                >
                  第 {item.verse}{item.through ? `–${item.through}` : ""} 节
                </button>
              ))}
            </div>
          )}
          {selection.chapter && (placeIds.length > 0 || peopleIds.length > 0) && (
            <div className="scope-note">
              {mentions.length > 0 && "「提及」来自地名索引，不代表到访。"}
              {rows.length > 0 && "故事关联的人物和地点不一定出现在所选经节。"}
            </div>
          )}
          <CatalogGroup entry={entry} title="地点">
            {placeIds.map((id) => (
              <button onClick={() => inspect(id)} key={id}>
                {placeById[id].name}
                {mentions.includes(id) && <small>提及</small>}
              </button>
            ))}
          </CatalogGroup>
          {!rows.length && familyIndex}
          {invalid ? (
            <p className="empty">
              {visible.length ? "请在搜索结果中选择书卷。" : "请核对书名、章号或经节格式。"}
            </p>
          ) : (
            !rows.length && (
              <div className="no-mapping">
                <BookOpen />
                <h4>此处暂无地图故事</h4>
                <p>目录包含全部章节，带圆点的章节已有地图故事。</p>
                {chapters.length > 0 && (
                  <button
                    onClick={() =>
                      pick({
                        book: selected.id,
                        chapter:
                          chapters.find((n) => n > (selection.chapter ?? 0)) ??
                          chapters[0],
                      })
                    }
                  >
                    跳至已收录章节 <ChevronRight />
                  </button>
                )}
              </div>
            )
          )}
          {rows.length > 0 && (
            <>
              <CatalogGroup entry={entry} title="人物">
                {peopleIds.map((id) => {
                  const { name, identity } = personById[id];
                  const ambiguous = peopleIds.some(
                    (other) => other !== id && personById[other].name === name,
                  );
                  return (
                    <button
                      className="person-chip"
                      title={identity}
                      onClick={() => person(id)}
                      key={id}
                    >
                      {name}
                      {ambiguous && ` · ${identity.split(" · ")[0]}`}
                    </button>
                  );
                })}
              </CatalogGroup>
              {familyIndex}
              <CatalogGroup entry={entry} title="故事">
                {rows.map((s) => (
                  <button
                    className="result catalog-story"
                    key={s.id}
                    onClick={() => display(selection, s)}
                  >
                    <BookOpen />
                    <span>
                      {s.title}
                      <small>
                        {s.ref} ·{" "}
                        {s.places.map((id) => placeById[id].name).join("、") ||
                          "未定位"}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </CatalogGroup>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
