import { useLayoutEffect, useRef } from "react";
import {
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  Pause,
  Play,
  Route,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { bookById, rangesByStory } from "../catalog";
import { modern } from "../compare";
import { placeById, unique } from "../data";
import { StudyPrompt } from "../StudyPanel";
import type { Bookmarks } from "../library/useBookmarks";
import caravan from "../caravan.svg";
import panorama from "../panorama.svg";
import { StoryBody, type StoryProps } from "./StoryBody";
import type { Reader } from "./useReader";

function summary({ rows, trip, collection, active, points }: Reader) {
  if (collection?.passage) return `${points.length} 个地点`;
  if (collection) return `${unique(rows.map((s) => s.period)).length} 个时期`;
  if (!trip) return active.date;
  const refs = rows.flatMap((s) => rangesByStory.get(s.id)!);
  const books = unique(refs.map((r) => r.book));
  if (books.length !== 1)
    return books.length === 2
      ? books.map((id) => bookById[id].name).join("、")
      : active.name;
  const chapters = refs.map((p) => p.chapter);
  const first = Math.min(...chapters),
    last = Math.max(...chapters);
  return `${bookById[books[0]].name} ${first}${last === first ? "" : `–${last}`} 章`;
}

function Stops({ view, library }: StoryProps) {
  const { rows, current, stops, active, collection, trip, compare, select } =
    view;
  const chosen = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (chosen.current && current === 0) chosen.current.parentElement!.scrollTop = 0;
    else chosen.current?.scrollIntoView({ block: "nearest" });
  }, [current, rows]);

  if (collection?.kind === "place" && collection.record) {
    const { item, action, summary, ref } = collection.record;
    return (
      <div className="city-record" key={collection.record.id}>
        <h3>{item.name} · {action}</h3>
        <p>{summary}</p>
        <small>{ref}</small>
        <small>地图只标城镇参考点，不标建筑或器物的具体位置。</small>
        {rows[0] && (
          <button onClick={() => select(0)}>
            相关故事 · {rows[0].title}
            <ChevronRight />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="stops" aria-label={trip ? "旅程站点" : "相关故事"}>
      {!trip && !collection && <p>{active.summary}</p>}
      {collection?.kind === "topic" && <p>{collection.summary}</p>}
      {collection?.kind === "passage" && collection.mentions.length > 0 && (
        <div className="indexed-places">
          <div className="catalog-tags">
            地名提及
            {collection.mentions.map((id) => (
              <button key={id} onClick={() => library.inspect(id)}>
                {placeById[id].name}
              </button>
            ))}
          </div>
          <small>
            {rows.length
              ? "提及不代表到访。下列故事另列关联地点。"
              : "仅有地名索引，暂无故事。时期底图参考本卷导读。"}
          </small>
        </div>
      )}
      {rows.map((story, i) => {
        const place = stops[i];
        const subtitle = place
          ? compare
            ? `${modern[place.id].name} · ${modern[place.id].region}`
            : story.title
          : collection?.passage
            ? story.places.map((id) => placeById[id].name).join("、") ||
              "未定位"
            : story.ref;
        return (
          <button
            key={`${story.id}-${i}`}
            className="stop"
            ref={i === current ? chosen : null}
            aria-current={i === current ? "step" : undefined}
            onClick={() => select(i)}
          >
            <span className="number">{i + 1}</span>
            <span className="stop-copy">
              <b>{place?.name ?? story.title}</b>
              <small title={subtitle}>{subtitle}</small>
            </span>
            <ChevronRight />
          </button>
        );
      })}
    </div>
  );
}

function Playback({ view }: { view: Reader }) {
  const { current, rows, detail, playing, trip, collection, toggle, select } =
    view;
  if (rows.length < 2) return null;
  return (
    <div className="playback">
      <Button
        variant="outline"
        aria-label={trip ? "上一站" : "上一则"}
        disabled={current === 0}
        onClick={() => select(current - 1)}
      >
        <ChevronLeft />
      </Button>
      <Button className="play" onClick={toggle}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        {playing
          ? "暂停"
          : trip
            ? "播放旅程"
            : collection?.kind === "topic"
              ? "播放专题"
              : "播放故事"}
        {detail && (
          <span>
            {current + 1} / {rows.length}
          </span>
        )}
      </Button>
      <Button
        variant="outline"
        aria-label={trip ? "下一站" : "下一则"}
        disabled={current === rows.length - 1}
        onClick={() => select(current + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

type Props = StoryProps & { bookmarks: Bookmarks };

function Intro({ view, library, bookmarks }: Props) {
  const { detail, story, trip, heading, bookId, rows } = view;
  const saved = bookId && bookmarks.saved.includes(bookId);
  const title = saved ? "取消收藏" : "收藏";
  return (
    <div className="intro">
      <div className="headline">
        <h1>{detail && story ? story.title : heading}</h1>
        {bookId && (
          <button
            className="save"
            onClick={() => bookmarks.toggle(bookId)}
            aria-label={title}
            title={title}
            aria-pressed={!!saved}
          >
            <Bookmark fill={saved ? "currentColor" : "none"} />
          </button>
        )}
      </div>
      {bookmarks.temporary && (
        <small role="status">存储不可用，收藏仅本次有效</small>
      )}
      <div className="meta">
        <BookOpen />
        {detail && story ? (
          <button
            className="ref-link"
            title="在圣经目录中打开"
            onClick={() => library.reference(story)}
          >
            {story.ref}
            <ChevronRight />
          </button>
        ) : view.collection?.kind === "place" && view.collection.record ? (
          `${view.active.name} · 建筑与器物`
        ) : (
          <>
            {summary(view)}
            <i />
            <Route />
            {rows.length} {trip ? "个站点" : "则故事"}
          </>
        )}
      </div>
    </div>
  );
}

export function Itinerary(props: Props) {
  const { view, library } = props;
  const { detail, story, heading, period, collection } = view;
  return (
    <aside className={`itinerary${detail ? " reading" : ""}`}>
      <div className="cover">
        {detail ? (
          <button className="back" onClick={view.overview}>
            <ChevronLeft />
            {heading}
          </button>
        ) : (
          <img
            src={["jesus", "church", "paul"].includes(period) ? panorama : caravan}
            alt=""
          />
        )}
        <button
          className="fold"
          aria-label="收起旅程"
          title="收起旅程"
          onClick={() => view.setHidden(true)}
        >
          <PanelLeftClose />
        </button>
      </div>
      {detail && story ? (
        <div className="story-scroll" key={story.id}>
          <Intro {...props} />
          <StoryBody {...props} />
        </div>
      ) : (
        <>
          <Intro {...props} />
          {collection && collection.kind !== "topic" && (
            <button
              className="collection-back"
              onClick={() => collection.kind === "place"
                ? library.inspect(collection.place)
                : library.directory(collection.passage)}
            >
              {collection.kind === "place" ? "查看地点档案" : "返回圣经目录"}
              <ChevronRight />
            </button>
          )}
          <Stops {...props} />
          {!collection && <StudyPrompt period={period} begin={view.begin} />}
        </>
      )}
      <Playback view={view} />
    </aside>
  );
}
