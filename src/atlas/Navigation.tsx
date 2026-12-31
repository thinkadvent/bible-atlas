import { useLayoutEffect, useRef } from "react";
import {
  BookMarked,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Compass,
  Map,
  MapPin,
  Pause,
  Play,
  Search,
  Users,
} from "lucide-react";
import { periods } from "./data";
import type { Menu } from "./library/useLibrary";

const menu = [
  ["圣经目录", BookMarked],
  ["人物志", Users],
  ["地点志", MapPin],
  ["旅程与专题", Map],
  ["地图导览", Compass],
] as const;

function Emblem() {
  return (
    <svg
      viewBox="0 0 48 46"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path d="M24 38Q17 31 6 32V11Q14 11 21 17L24 20L27 17Q34 11 42 11V32Q31 31 24 38Z" />
      <path d="M2 16V36Q13 35 22 41H26Q35 35 46 36V16M24 18V38" />
      <path strokeWidth="2.7" d="M24 1V19M17 7H31" />
      <path
        strokeWidth="1.4"
        d="M11 18Q16 19 20 22M11 23Q16 24 20 27M28 28L32 23L35 25L38 20"
      />
    </svg>
  );
}

export function Header({
  open,
  active,
  home,
}: {
  open: (tab: Menu) => void;
  active?: Menu;
  home: () => void;
}) {
  return (
    <header className="masthead">
      <button className="brand" onClick={home} title="返回起始旅程">
        <Emblem />
        <span>圣经历史地图集</span>
      </button>
      <nav aria-label="图集导航">
        {menu.map(([name, Icon]) => (
          <button
            key={name}
            title={name}
            aria-current={active === name ? "page" : undefined}
            onClick={() => open(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
      </nav>
      <div className="actions">
        <button
          className="search"
          aria-label="搜索"
          title="搜索 (/)"
          onClick={() => open("搜索")}
        >
          <Search />
          <span>搜索<span className="search-detail">经节、地点、器物</span></span>
          <kbd>/</kbd>
        </button>
        <button
          title="我的收藏"
          aria-label="我的收藏"
          onClick={() => open("我的收藏")}
        >
          <Bookmark />
        </button>
        <button
          title="使用指南"
          aria-label="使用指南"
          onClick={() => open("使用指南")}
        >
          <CircleHelp />
        </button>
      </div>
    </header>
  );
}

function shortDate(period: (typeof periods)[number]) {
  if (period.id === "jesus") return "约前6–公元30年代";
  return period.date
    .replace("传统置于", "约")
    .replace("公元前", "前")
    .replace(/年$/, "");
}

export function Timeline({
  period,
  choosePeriod,
  playing,
  toggle,
}: {
  period: string;
  choosePeriod: (id: string) => void;
  playing: boolean;
  toggle: () => void;
}) {
  const index = periods.findIndex((p) => p.id === period);
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const item = selected.current;
    const track = item?.parentElement;
    if (!item || !track) return;
    // Rotate or exit focus mode without scrolling the whole page.
    const center = () => {
      const frame = track.getBoundingClientRect();
      const label = item.getBoundingClientRect();
      track.scrollLeft += label.left - frame.left + (label.width - frame.width) / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(track);
    return () => observer.disconnect();
  }, [index]);

  return (
    <footer className="chronology" aria-label="历史时期">
      <button
        className="era-play"
        aria-label={playing ? "暂停历史演变" : "播放历史演变"}
        title={playing ? "暂停历史演变" : "播放历史演变"}
        onClick={toggle}
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        <span>{playing ? "暂停" : "演变"}</span>
      </button>
      <button
        className="era-arrow"
        aria-label="上一时期"
        disabled={index === 0}
        onClick={() => choosePeriod(periods[index - 1].id)}
      >
        <ChevronLeft />
      </button>
      <div className="timeline">
        {periods.map((p, i) => (
          <button
            key={p.id}
            ref={i === index ? selected : null}
            aria-pressed={i === index}
            onClick={() => choosePeriod(p.id)}
            title={p.date}
          >
            <span className="peg" />
            <b>{p.name}</b>
            <small>{shortDate(p)}</small>
          </button>
        ))}
      </div>
      <button
        className="era-arrow"
        aria-label="下一时期"
        disabled={index === periods.length - 1}
        onClick={() => choosePeriod(periods[index + 1].id)}
      >
        <ChevronRight />
      </button>
    </footer>
  );
}
