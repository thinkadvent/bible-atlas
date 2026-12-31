import { useRef, useState } from "react";
import { Check, Crosshair, Layers3, Minus, Mountain, Plus, Ruler, Sun, Waves } from "lucide-react";
import type { MapProps } from "../Map";
import { MeasureBar } from "./Measurement";
import type { Measurement } from "./distance";
import type { Layers } from "./geography";
import type { View } from "./projection";

type Props = Pick<MapProps, "compare" | "journey" | "locked" | "lock" | "panorama"> & {
  view: View;
  layers: Layers;
  toggle: (layer: keyof Layers) => void;
  zoom: (factor: number) => void;
  refit: () => void;
  measurement: Measurement | null;
  setMeasurement: (next: Measurement | null) => void;
};

const nature = [
  ["河流", Waves],
  ["山脉", Mountain],
  ["旷野", Sun],
] as const;

function Compass() {
  return (
    <svg className="compass" viewBox="-60 -72 120 138" aria-hidden>
      <g stroke="currentColor" fill="none">
        <circle r="37" strokeWidth=".7" />
        <circle r="33" strokeDasharray=".8 3.52" strokeWidth="4" />
        <circle r="29" strokeWidth=".8" />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`rotate(${45 * i}) scale(${i % 2 ? 0.7 : 1})`}>
            <path d="M0-51 7 0H-7Z" fill="#fff7df" />
            <path d="M0-51 7 0H0Z" fill="currentColor" />
          </g>
        ))}
        <circle r="5" fill="#fff6db" />
        <circle r="2" fill="currentColor" />
      </g>
      <text
        x="0"
        y="-55"
        textAnchor="middle"
        fill="currentColor"
        fontSize="16"
        fontFamily="Georgia"
        fontWeight="bold"
      >
        N
      </text>
    </svg>
  );
}

function Scale({ lat, scale }: View) {
  const km = (111.32 * Math.cos((lat * Math.PI) / 180)) / scale;
  const dist = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].findLast((n) => n / km < 110) ?? 1;
  return (
    <div className="scale" style={{ width: dist / km }}>
      {dist} 公里
    </div>
  );
}

export function MapControls({
  compare,
  journey,
  panorama,
  locked,
  lock,
  view,
  layers,
  toggle,
  zoom,
  refit,
  measurement,
  setMeasurement,
}: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const ruler = useRef<HTMLButtonElement>(null);
  const resetLabel = journey ? "显示完整旅程" : "重新取景";
  const options: (keyof Layers)[] = ["地名标注", compare ? "现代边界" : "历史疆域"];
  if (journey) options.unshift("人物路线");
  return (
    <>
      <Compass />
      <div
        className="map-tools"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }}
      >
        <button
          ref={trigger}
          aria-label="地图图层"
          title="地图图层"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Layers3 />
        </button>
        {open && (
          <div className="layers surface">
            <h3>地图图层</h3>
            {options.map((name) => (
              <button key={name} aria-pressed={layers[name]} onClick={() => toggle(name)}>
                {name}
                {layers[name] && <Check size={16} />}
              </button>
            ))}
            <div className="physical-tools" role="group" aria-label="自然地理">
              <h4>自然地理</h4>
              {nature.map(([name, Icon]) => (
                <button key={name} aria-pressed={layers[name]} onClick={() => toggle(name)}>
                  <Icon aria-hidden />
                  {name}
                </button>
              ))}
            </div>
            {!panorama && (
              <button aria-pressed={locked} onClick={() => lock(!locked)}>
                切换时期保留视野{locked && <Check />}
              </button>
            )}
            <p>
              强调现代河道和地貌，不还原古貌。
              {compare
                ? "古址不移动，青色为今名。绿色虚线为争议线或控制线。"
                : "彩色区域为概略疆域，非实测边界。"}
              {journey && layers.人物路线 && "红色虚线为古代行程示意。"}
            </p>
          </div>
        )}
        <button
          ref={ruler}
          aria-label="地图测距"
          title="地图测距"
          aria-pressed={measurement !== null}
          onClick={() => {
            setOpen(false);
            setMeasurement(measurement ? null : []);
          }}
        >
          <Ruler />
        </button>
        <div className="zoom">
          <button aria-label="放大" onClick={() => zoom(1.45)}>
            <Plus />
          </button>
          <button aria-label="缩小" onClick={() => zoom(1 / 1.45)}>
            <Minus />
          </button>
        </div>
        <button title={resetLabel} aria-label={resetLabel} onClick={refit}>
          <Crosshair />
        </button>
      </div>
      <Scale {...view} />
      {measurement ? (
        <MeasureBar
          points={measurement}
          clear={() => setMeasurement([])}
          exit={() => {
            setMeasurement(null);
            ruler.current?.focus();
          }}
        />
      ) : compare ? (
        <div className="map-note compare-key">
          今名标于古址 · 现代边界仅供参考，绿色虚线为争议线或控制线
        </div>
      ) : (
        layers.人物路线 &&
        journey?.note && (
          <div className="map-note">
            <span /> {journey.id === "abraham" ? "迁徙路线（示意）" : journey.note}
          </div>
        )
      )}
    </>
  );
}
