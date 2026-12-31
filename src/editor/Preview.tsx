import { useRef, useState } from "react";
import { BookOpen, Crosshair, MapPin, Minus, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import relief from "/data/maps/relief.webp";
import panorama from "../atlas/panorama.svg";
import { useGestures } from "../atlas/map/gestures";
import { constrain, projection, transform, type Motion, type Point, type Position, type View } from "../atlas/map/projection";
import { legs, routePath } from "../atlas/map/route";
import { useViewport } from "../atlas/map/viewport";
import { byId, rowAt, title, type Atlas, type Kind, type Selection, type Sheet } from "./model";

type Place = Atlas["places"][number];
type Pick = (point: Position) => void;

function PickSurface({ move, mark }: { move: (motion: Motion) => void; mark: (point: Point) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const gestures = useGestures(ref, move, mark);
  return <div ref={ref} className="pick-surface" {...gestures} role="img" aria-label="点图选坐标" />;
}

function MapImage({ places, journey, pick }: { places: Place[]; journey?: boolean; pick?: Pick }) {
  const { box, viewport } = useViewport(false, false, false);
  const { w, h } = viewport;
  const points = places.filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat));
  const route = journey && points.length === places.length ? legs(points) : [];
  const frame = [...points, ...route.flat()];
  const lons = frame.map((p) => p.lon), lats = frame.map((p) => p.lat);
  const east = Math.max(...lons), west = Math.min(...lons);
  const north = Math.max(...lats), south = Math.min(...lats);
  const [camera, setCamera] = useState<View>();
  const [failed, setFailed] = useState(false);
  const view = constrain(camera ?? (frame.length ? {
    lon: (east + west) / 2, lat: (north + south) / 2,
    scale: Math.min((w - 60) / Math.max(7, east - west), (h - 70) / Math.max(4, (north - south) * 1.2)),
  } : { lon: 37, lat: 34, scale: w / 30 }), viewport);
  const map = projection(view, viewport);
  const center = { x: w / 2, y: h / 2 };
  const zoom = (factor: number) => setCamera(transform(view, viewport, { from: center, to: center, factor }));
  const marks = points.map((p) => ({ ...p, ...map.xy(p.lon, p.lat) }));
  const inView = marks.some(({ x, y }) => x >= 0 && y >= 0 && x <= w && y <= h);

  return <div className={pick ? "map-box picker" : "map-box"}>
    <div ref={box} className="terrain" aria-label="关联地点示意图" role="img">
      <img src={relief} style={map.image} alt="" draggable={false} onError={() => setFailed(true)} />
      <svg width={w} height={h} aria-hidden="true">
        {route.map((leg, i) => <path key={i} d={routePath(leg, map.xy).d} fill="none"
          stroke="#983b20" strokeWidth="2.5" strokeDasharray="6 4" />)}
        {marks.map(({ x, y }, i) => <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="12" fill="#a74523" opacity=".18" />
          <circle r="6" fill="#ae4526" stroke="#fff9df" strokeWidth="2.5" />
        </g>)}
      </svg>
      {marks.length === 1 && inView && <span className="pin-label"
        style={{ left: marks[0].x, top: marks[0].y }}>{marks[0].name}</span>}
      {failed || (!inView && points.length > 0) ?
        <span className="map-message">{failed ? "底图载入失败" : "坐标在当前图幅外"}</span> : null}
    </div>
    {pick && !failed && <PickSurface
      move={(motion) => setCamera((old) => transform(old ?? view, viewport, motion))}
      mark={(pixel) => {
        const point = map.position(pixel);
        setCamera(view);
        pick({ lon: +point.lon.toFixed(3), lat: +point.lat.toFixed(3) });
      }} />}
    {pick && <div className="zoom-tools">
      <Button variant="outline" size="icon" aria-label="放大" onClick={() => zoom(1.8)}><Plus /></Button>
      <Button variant="outline" size="icon" aria-label="缩小" onClick={() => zoom(1 / 1.8)}><Minus /></Button>
      <Button variant="outline" size="icon" aria-label="重新定位" onClick={() => setCamera(undefined)}><Crosshair /></Button>
    </div>}
  </div>;
}

export function CoordinatePicker({ place, pick }: { place: Place; pick: Pick }) {
  return <div>
    <MapImage places={[place]} pick={pick} />
    <p className="hint">点击底图选取经纬度，拖动或缩放以调整视野。示意点不代表考古定址。</p>
  </div>;
}

export function Preview({ sheet, go }: { sheet: Sheet; go: (at: Selection) => void }) {
  const { atlas } = sheet;
  const row = rowAt(sheet);
  const ids = "places" in row ? row.places : "stops" in row ? row.stops.map((s) => s.place) :
    "lon" in row ? [row.id] : [];
  const places = ids.map((id) => byId(atlas.places, id)).filter((p) => p !== undefined);
  const period = "period" in row ? byId(atlas.periods, row.period) : undefined;
  const stories = atlas.stories.filter((story) => "identity" in row ? story.people.includes(row.id) :
    "lon" in row ? story.places.includes(row.id) : "date" in row && story.period === row.id);
  function link(kind: Kind, id: string) {
    const index = atlas[kind].findIndex((r) => r.id === id);
    if (index === -1) return <span className="missing">{id || "未指定"}</span>;
    return <button type="button" title={id} onClick={() => go({ kind, index })}>
      {title(atlas[kind][index])}
    </button>;
  }
  return <article className="proof">
    {places.length ? <MapImage places={places} journey={"stops" in row && places.length === ids.length} /> :
      <img className="landscape" src={panorama} alt="" />}
    <div className="proof-body">
      <p className="caption">{period ? `${period.name} · ${period.date}` :
        "date" in row ? row.date : "identity" in row ? row.identity :
          "certainty" in row ? `地点辨认 · ${row.certainty}` : "时期未指定"}</p>
      <h2>{title(row)}</h2>
      {"ref" in row && <div className="reference"><BookOpen />{row.ref || "待补出处"}</div>}
      {"summary" in row && <p className="prose">{row.summary || "待补摘要"}</p>}
      {"people" in row && <div className="proof-links">
        <p><Users />{row.people.length ? row.people.map((id, i) => <span key={i}>{link("people", id)}</span>) : "未关联人物"}</p>
        <p><MapPin />{row.places.length ? row.places.map((id, i) => <span key={i}>{link("places", id)}</span>) : "未关联地点"}</p>
      </div>}
      {"lon" in row && <><p>经度 {Number.isFinite(row.lon) ? row.lon : "—"} · 纬度 {Number.isFinite(row.lat) ? row.lat : "—"}</p>
        <p className="hint">{row.source}</p></>}
      {"identity" in row && row.aliases.length > 0 && <p>别名：{row.aliases.join("、")}<br />{row.aliasRef}</p>}
      {"stops" in row && <>
        <div className="reference"><Users />{link("people", row.person)} · {row.stops.length} 站</div>
        <ol>{row.stops.map(({ place, story }, i) => <li key={i}>
          {link("places", place)} · {link("stories", story)}
        </li>)}</ol>
        <p className="hint">{row.note}</p>
      </>}
      {!("title" in row) && <div className="proof-links">关联故事 · {stories.length}
        <ol>{stories.map((s) => <li key={s.id}>{link("stories", s.id)}</li>)}</ol>
      </div>}
    </div>
  </article>;
}
