import { useState } from "react";
import relief from "/data/maps/relief.webp";
import type { MapProps } from "../Map";
import { borderPaths, captions, stopName, towns, type Layers, type Plate } from "./geography";
import { labelSpace, type Box } from "./labels";
import { activeFeatures, physicalCaption, projectFeature } from "./physical";
import { PhysicalLayer } from "./PhysicalLayer";
import type { Projection, Size } from "./projection";
import { routePath, type legs } from "./route";

type Props = Pick<
  MapProps,
  "period" | "compare" | "journey" | "points" | "current" | "select" | "inspect"
> & {
  map: Projection;
  plate: Plate;
  viewport: Size & { blocked: Box[] };
  route: ReturnType<typeof legs>;
  layers: Layers;
};

function Terrain({ image }: Pick<Projection, "image">) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="terrain">
      <img src={relief} alt="" draggable={false} onError={() => setFailed(true)} style={image} />
      {failed && <div role="alert">底图载入失败，请重新打开地图集。</div>}
    </div>
  );
}

function ModernBorders({ xy, scale, sy }: Projection) {
  const { x, y } = xy(0, 0);
  return (
    <g
      className="modern-borders"
      transform={`translate(${x} ${y}) scale(${scale} ${sy})`}
      stroke="#21605c"
      strokeOpacity=".8"
      fill="none"
    >
      {borderPaths.map(({ path, disputed }, i) => (
        <path
          key={i}
          d={path}
          vectorEffect="non-scaling-stroke"
          strokeWidth="1.4"
          strokeDasharray={disputed ? "5 4" : undefined}
        />
      ))}
    </g>
  );
}

function Route({ map, route }: Pick<Props, "map" | "route">) {
  return route.map((part, i) => {
    const { d, arrow } = routePath(part, map.xy);
    return (
      <g key={i} fill="none" strokeLinecap="round">
        <path d={d} stroke="#fff2d3" strokeWidth="6" opacity=".85" />
        <path d={d} stroke="#b44723" strokeWidth="3.4" strokeDasharray="8 6" />
        {arrow && (
          <path
            transform={arrow}
            d="M-8-6 8 0 -8 6 -5 0Z"
            fill="#aa3819"
            stroke="#fff2d3"
            strokeWidth="3"
            paintOrder="stroke"
          />
        )}
      </g>
    );
  });
}

export function MapLayers({
  period,
  compare,
  journey,
  points,
  current,
  select,
  inspect,
  map,
  plate,
  viewport,
  route,
  layers,
}: Props) {
  const history = !compare && layers.历史疆域;
  const showNames = layers.地名标注;
  const marked = journey && !layers.人物路线 ? [] : points;
  const space = labelSpace(viewport, viewport.blocked);
  const pins = space.markers(
    marked.map((p) => ({ ...map.xy(p.lon, p.lat), ...stopName(p, compare) })),
    current,
    showNames,
  );
  const physical = activeFeatures(layers).map((f) => projectFeature(f, map, viewport));
  const usedNames = new Set(
    pins.filter((p) => p.label).flatMap((p) => [p.origin.name, p.origin.extra]),
  );
  const emphasis = showNames
    ? physical.flatMap((feature) => {
        if (usedNames.has(feature.name)) return [];
        usedNames.add(feature.name);
        return physicalCaption(feature, space) ?? [];
      })
    : [];
  const names = showNames
    ? captions(plate, map, compare, history).filter(
        (item) => !usedNames.has(item.text.replaceAll(" ", "")) && space.caption(item),
      )
    : [];
  const sites = showNames
    ? towns(plate, map, compare, marked).filter((p) => space.town(p, p.name))
    : [];
  return (
    <>
      <Terrain image={map.image} />
      <svg className="overlay" width={viewport.w} height={viewport.h} aria-hidden>
        {compare && layers.现代边界 && <ModernBorders {...map} />}
        {history &&
          plate.regions.map((r) => (
            <polygon
              key={r.name}
              points={r.polygon
                .map(([lon, lat]) => {
                  const { x, y } = map.xy(lon, lat);
                  return `${x},${y}`;
                })
                .join(" ")}
              fill={r.color}
              fillOpacity={period === "patriarchs" ? 0.1 : 0.27}
              stroke={r.color}
              strokeWidth="1.6"
              strokeDasharray="6 4"
            />
          ))}
        {physical.map((feature) => (
          <PhysicalLayer key={feature.id} feature={feature} />
        ))}
        {layers.人物路线 && <Route map={map} route={route} />}
        {pins.map(
          ({ origin, dot, i }) =>
            (origin.x !== dot.x || origin.y !== dot.y) && (
              <line
                key={i}
                x1={origin.x}
                y1={origin.y}
                x2={dot.x}
                y2={dot.y}
                stroke="#983d1d"
                strokeWidth={1.5}
              />
            ),
        )}
      </svg>
      {[...emphasis, ...names].map(({ kind, text, x, y, angle }) => (
        <span
          key={`${kind}:${text}`}
          className={`caption ${kind}`}
          style={{ left: x, top: y, transform: `translate(-50%,-50%) rotate(${angle}deg)` }}
        >
          {text}
        </span>
      ))}
      {pins.map(({ origin, dot, i, label, visible }) => (
        <button
          key={i}
          className={i === current ? "marker active" : "marker"}
          title={origin.title}
          hidden={!visible && i !== current}
          tabIndex={visible ? 0 : -1}
          style={{ left: dot.x, top: dot.y, zIndex: i === current ? 4 : 3 }}
          aria-label={journey ? `第${i + 1}站 ${origin.name}` : `查看${origin.name}地点档案`}
          onClick={() => select(i)}
        >
          <span>{journey ? i + 1 : "•"}</span>
          {label && (
            <strong style={{ left: `calc(50% + ${label.x}px)`, top: `calc(50% + ${label.y}px)` }}>
              {origin.name}
              {compare && <small>{origin.extra}</small>}
            </strong>
          )}
        </button>
      ))}
      {sites.map(({ id, name, title, x, y }) => (
        <button
          key={id}
          className="town"
          title={title}
          style={{ left: x, top: y }}
          onClick={() => inspect(id)}
        >
          {name}
        </button>
      ))}
    </>
  );
}
