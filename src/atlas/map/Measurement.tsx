import { useEffect, useEffectEvent } from "react";
import { Ruler, X } from "lucide-react";
import { distanceText, type Measurement } from "./distance";
import type { Projection } from "./projection";

export function MeasureOverlay({ map, points }: { map: Projection; points: Measurement }) {
  const dots = points.map(({ lon, lat }) => map.xy(lon, lat));
  const [a, b] = dots;
  const close = b && Math.hypot(b.x - a.x, b.y - a.y) < 28;
  return (
    <svg className="measure-overlay" aria-hidden>
      {b && (
        <g strokeLinecap="round">
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fffdf7" strokeWidth={6} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeWidth={3} />
        </g>
      )}
      {dots.map(({ x, y }, i) => {
        const dy = close ? (i === Number(b.y < a.y) ? -16 : 16) : 0;
        return (
          <g key={i} transform={`translate(${x},${y})`}>
            {dy !== 0 && <line y2={dy} stroke="currentColor" strokeWidth={3} />}
            <circle cy={dy} r={12} fill="currentColor" stroke="#fffdf7" strokeWidth={2} />
            <text y={dy} dy=".35em" textAnchor="middle" fill="white">
              {i ? "B" : "A"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

type Props = { points: Measurement; clear: () => void; exit: () => void };

export function MeasureBar({ points, clear, exit }: Props) {
  const [a, b] = points;
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("[role=dialog]"))
      return;
    event.preventDefault();
    exit();
  });
  useEffect(() => {
    // A focused layer menu has first refusal. Otherwise exit before reader shortcuts.
    const listener = (event: KeyboardEvent) => escape(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="measure-bar surface" role="group" aria-label="两点测距">
      <Ruler aria-hidden />
      <div role="status" aria-atomic="true">
        <strong>
          {a && b ? `直线${distanceText(a, b)}` : a ? "请选择终点 B" : "请选择起点 A"}
        </strong>
        <small>
          {b
            ? "估算距离，非实际路程"
            : a
              ? `A · ${a.name ?? `${a.lon.toFixed(2)}°E, ${a.lat.toFixed(2)}°N`}`
              : "点地图、站号或地名"}
        </small>
      </div>
      <button disabled={!a} onClick={clear}>
        清空
      </button>
      <button aria-label="退出测距" title="退出测距 (Esc)" onClick={exit}>
        <X />
      </button>
    </div>
  );
}
