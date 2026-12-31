import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Landmark,
  X,
} from "lucide-react";
import "./history.css";
import type { Library } from "../library/useLibrary";
import type { Reader } from "./useReader";

export function HistoryPanel({
  view,
  library,
}: {
  view: Reader;
  library: Library;
}) {
  const { active, story, current, rows, select } = view;
  if (!story) return null;
  return (
    <aside className="itinerary era-panel" aria-label="历史演变">
      <header>
        <Landmark />
        <h1>{active.name}</h1>
        <button aria-label="退出历史演变" onClick={view.overview}>
          <X />
        </button>
      </header>
      <article key={active.id} aria-live="polite">
        <span className="era-date">{active.date}</span>
        <p>{active.summary}</p>
        <small>
          按叙事次序切换，年代可能重叠。色区表示历史截面，不是逐年疆界。
        </small>
        <button onClick={() => library.showWorld(active.id)}>
          <Landmark />
          同期世界与史料
          <ChevronRight />
        </button>
        <div className="era-story">
          <small>地图故事 · {story.ref}</small>
          <strong>{story.title}</strong>
          <p>{story.summary}</p>
        </div>
        <button onClick={() => library.cite(story.ref)}>
          <BookOpen />
          查看圣经目录
          <ChevronRight />
        </button>
      </article>
      <div className="playback">
        <button disabled={!current} onClick={() => select(current - 1)}>
          <ChevronLeft />
          前一幅
        </button>
        <span>
          {view.playing ? "播放中" : "已停"} · {current + 1}/{rows.length}
        </span>
        <button
          disabled={current === rows.length - 1}
          onClick={() => select(current + 1)}
        >
          下一幅
          <ChevronRight />
        </button>
      </div>
    </aside>
  );
}
