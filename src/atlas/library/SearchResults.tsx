import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BookMarked,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GitFork,
  Landmark,
  LibraryBig,
  Map as MapIcon,
  MapPin,
  MapPinned,
  Route,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PersonLink } from "../Profiles";
import { selectionTitle, type PassageSelection } from "../catalog";
import { modern } from "../compare";
import { periodById, placeById, related, storyById, unique, type Journey, type Story } from "../data";
import type { Topic } from "../reader/themes";
import type { Shelf } from "./useLibrary";
import type { Bookmarks } from "./useBookmarks";
import type { Term } from "../study";
import { buildings, type ObjectRecord } from "../objects";
import { sceneName } from "../encyclopedia/Objects";
import { searchAtlas } from "./search";
import "./search-results.css";

type Props = {
  category: Shelf | "我的收藏";
  query: string;
  filter: string;
  bookmarks: Bookmarks;
  pagination?: Map<string, number>;
  person: (id: string) => void;
  inspect: (id: string) => void;
  showRecord: (record: ObjectRecord) => void;
  showStructure: (id?: string) => void;
  family: (id: string) => void;
  showWorld: (id: string) => void;
  explain: (term: Term) => void;
  showPassage: (p: PassageSelection) => void;
  showMap: (p: PassageSelection) => void;
  showTopic: (topic: Topic) => void;
  storyItem: (s: Story) => ReactNode;
  journeyItem: (j: Journey) => ReactNode;
};

const icons = {
  我的标记: Bookmark,
  人物: Users,
  家谱: GitFork,
  地点: MapPin,
  建筑与器物: Landmark,
  旅程: Route,
  专题: MapIcon,
  故事: BookOpen,
  图集小辞典: LibraryBig,
  世界史对照: Landmark,
  已收藏: Bookmark,
};

function ResultGroup<T extends { id: string }>({
  title,
  rows,
  pageSize,
  pagination,
  children,
}: {
  title: keyof typeof icons;
  rows: T[];
  pageSize: number;
  pagination?: Map<string, number>;
  children: (row: T) => ReactNode;
}) {
  const pages = Math.ceil(rows.length / pageSize);
  const [page, setPage] = useState(() =>
    Math.max(0, Math.min(pagination?.get(title) ?? 0, pages - 1)),
  );
  const heading = useRef<HTMLHeadingElement>(null);
  if (!rows.length) return null;
  const Icon = icons[title];
  const start = page * pageSize;
  function turn(next: number) {
    pagination?.set(title, next);
    setPage(next);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }
  return (
    <section className="search-group" aria-label={title}>
      <h3 ref={heading} tabIndex={-1}>
        <Icon size={17} aria-hidden />
        {title}
        <span>{rows.length}</span>
        {title === "专题" && <small>地点对照，不表示行程</small>}
        {title === "旅程" && <small>按站点顺序看路线</small>}
      </h3>
      {rows.slice(start, start + pageSize).map((row) => (
        <Fragment key={row.id}>{children(row)}</Fragment>
      ))}
      {pages > 1 && (
        <div className="search-pages">
          {page > 0 && (
            <Button
              variant="ghost"
              aria-label={`${title}上一页`}
              onClick={() => turn(page - 1)}
            >
              <ChevronLeft aria-hidden />
              上一页
            </Button>
          )}
          <span aria-live="polite" aria-atomic="true">
            {page + 1} / {pages}
          </span>
          {page + 1 < pages && (
            <Button
              variant="ghost"
              aria-label={`${title}下一页`}
              onClick={() => turn(page + 1)}
            >
              下一页
              <ChevronRight aria-hidden />
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function Result({
  icon: Icon,
  onClick,
  children,
}: {
  icon: LucideIcon;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="result" onClick={onClick}>
      <Icon aria-hidden />
      <span>{children}</span>
      <ChevronRight aria-hidden />
    </button>
  );
}

export function SearchResults({
  category,
  query,
  filter,
  bookmarks: { saved, entries },
  pagination,
  person,
  inspect,
  showRecord,
  showStructure,
  family,
  showWorld,
  explain,
  showPassage,
  showMap,
  showTopic,
  storyItem,
  journeyItem,
}: Props) {
  const { text, passage, placeFirst, indexedPlaces, groups } = useMemo(
    () => searchAtlas(category, query, filter, saved, entries),
    [category, query, filter, saved, entries],
  );
  const count = Object.values(groups).filter((rows) => rows.length).length;
  const paging = { pageSize: count > 1 ? 5 : 20, pagination };
  if (category === "全部" && !text) {
    return (
      <p className="empty search-hint">
        输入「徒16:11–15」查地图，或试试人物别名「矶法」、古地名「路斯」。
      </p>
    );
  }
  if (!count && !passage)
    return (
      <p className="empty search-hint" role="status">
        {category === "我的收藏"
          ? "还没有收藏。点击旅程或故事标题旁的书签即可保存。"
          : "未找到相关内容，请尝试其他名称或章节。"}
      </p>
    );

  const placeResults = (
    <ResultGroup title="地点" rows={groups.places} {...paging}>
      {(p) => (
        <Result icon={MapPin} onClick={() => inspect(p.id)}>
          {p.name}
          <small>
            {indexedPlaces && (indexedPlaces.includes(p.id) ? "地名提及 · " : "故事关联 · ")}
            {modern[p.id].name} · {modern[p.id].region} ·{" "}
            {related(p.id).length} 则故事 · 定位{p.certainty}
          </small>
        </Result>
      )}
    </ResultGroup>
  );
  return (
    <div className="indexed-results">
      {category === "人物" && !text && (
        <button className="jump-book" onClick={() => family("abraham")}>
          <GitFork aria-hidden />
          浏览人物家谱
          <ChevronRight aria-hidden />
        </button>
      )}
      {category === "地点" && !text && (
        <div className="object-shortcuts" aria-label="建筑与器物入口">
          {[...buildings.keys()].map((id) => (
            <button key={id} type="button" onClick={() => inspect(id)}>
              {placeById[id].name}
            </button>
          ))}
          <button type="button" onClick={() => showStructure()}>
            会幕结构
          </button>
        </div>
      )}
      {passage && (
        <>
          {(!!indexedPlaces?.length || groups.stories.some((s) => s.places.length > 0)) && (
            <button className="jump-book jump-map" onClick={() => showMap(passage)}>
              <MapPinned aria-hidden />
              在地图中查看 · {selectionTitle(passage)}
              <ChevronRight aria-hidden />
            </button>
          )}
          <button className="jump-book" onClick={() => showPassage(passage)}>
            <BookMarked aria-hidden />
            打开圣经目录 · {selectionTitle(passage)}
            <ChevronRight aria-hidden />
          </button>
        </>
      )}
      <ResultGroup title="我的标记" rows={groups.marks} {...paging}>
        {({ id, selection }) => (
          <Result icon={Bookmark} onClick={() => showPassage(selection)}>
            {id}
          </Result>
        )}
      </ResultGroup>
      {placeFirst && placeResults}
      <ResultGroup title="人物" rows={groups.people} {...paging}>
        {(p) => <PersonLink id={p.id} onClick={person} />}
      </ResultGroup>
      <ResultGroup title="家谱" rows={groups.family} {...paging}>
        {(p) => (
          <Result icon={GitFork} onClick={() => family(p.id)}>
            {p.name}
            {!!p.aliases?.length && <em>又名 {p.aliases.join("、")}</em>}
            <small>家谱 · {p.identity}</small>
          </Result>
        )}
      </ResultGroup>
      {!placeFirst && placeResults}
      <ResultGroup title="建筑与器物" rows={groups.objects} {...paging}>
        {(row) => (
          <Result icon={Landmark} onClick={() => showRecord(row)}>
            {row.item.name} · {sceneName(row)}
            <small>
              {row.action} · {row.ref}
            </small>
          </Result>
        )}
      </ResultGroup>
      <ResultGroup title="旅程" rows={groups.journeys} {...paging}>
        {journeyItem}
      </ResultGroup>
      <ResultGroup title="专题" rows={groups.topics} {...paging}>
        {(topic) => {
          const stories = topic.stories.map((id) => storyById[id]);
          const places = unique(stories.flatMap((s) => s.places));
          return (
            <Result icon={MapIcon} onClick={() => showTopic(topic)}>
              {topic.title}
              <small>
                {periodById[stories[0].period].name}起 · {places.length} 个地点
                · {stories.length} 则故事
              </small>
            </Result>
          );
        }}
      </ResultGroup>
      <ResultGroup title="故事" rows={groups.stories} {...paging}>
        {storyItem}
      </ResultGroup>
      <ResultGroup title="图集小辞典" rows={groups.terms} {...paging}>
        {(term) => (
          <Result icon={LibraryBig} onClick={() => explain(term)}>
            {term.term}
            <small>图集小辞典 · {term.group}</small>
          </Result>
        )}
      </ResultGroup>
      <ResultGroup title="世界史对照" rows={groups.history} {...paging}>
        {(event) => (
          <Result icon={Landmark} onClick={() => showWorld(event.period.id)}>
            {event.title}
            <small>
              世界史对照 · {event.period.name} · {event.date}
            </small>
          </Result>
        )}
      </ResultGroup>
      <ResultGroup title="已收藏" rows={groups.bookmarks} {...paging}>
        {(item) => ("stops" in item ? journeyItem(item) : storyItem(item))}
      </ResultGroup>
    </div>
  );
}
