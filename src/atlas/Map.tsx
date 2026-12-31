import { useMemo, useState } from "react";
import { placeById, type Journey, type Place } from "./data";
import { MapControls } from "./map/Controls";
import { addPoint, type Measurement, type MeasurePoint } from "./map/distance";
import { defaultLayers, periodPlate } from "./map/geography";
import { useGestures } from "./map/gestures";
import { MapLayers } from "./map/Layers";
import { MeasureOverlay } from "./map/Measurement";
import { fit, projection, reconcile, transform, zoomAnchor, type Motion } from "./map/projection";
import { legs } from "./map/route";
import { useViewport } from "./map/viewport";

export type MapProps = {
  period: string;
  compare: boolean;
  journey?: Journey;
  points: Place[];
  current: number;
  select: (n: number) => void;
  inspect: (id: string) => void;
  expanded: boolean;
  reset: number;
  follow: boolean;
  panorama?: boolean;
  studying: boolean;
  locked: boolean;
  lock: (state: boolean) => void;
};

export function AtlasMap(props: MapProps) {
  const { period, compare, journey, points, current, expanded, reset, studying, panorama } = props;
  const [layers, setLayers] = useState(defaultLayers);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const measuring = measurement !== null;
  const { box, viewport } = useViewport(
    expanded,
    compare,
    measuring,
    layers.人物路线 ? journey?.note : undefined,
  );
  const { w, h } = viewport;
  const plate = useMemo(() => periodPlate(period, studying), [period, studying]);
  // Related places in a passage are not stops on a route.
  const route = useMemo(() => (journey ? legs(points) : []), [journey, points]);
  const frame =
    panorama || !points.length
      ? fit(plate.fallback, viewport, studying, period)
      : fit(journey ? route.flat() : [...points, ...plate.studyBounds], viewport, studying);

  // Move the camera and the content together, without deferred recenter jobs
  // racing with a drag, a quick lesson change or a locked period switch.
  const focus = panorama
    ? `panorama:${period}`
    : (journey?.id ?? points.map((p) => p.id).join(","));
  const follow = props.follow && !panorama ? current : undefined;
  const locked = props.locked && !panorama;
  const target = useMemo(
    () => ({ w, h, period, reset, focus, follow, locked }),
    [w, h, period, reset, focus, follow, locked],
  );
  const [previous, setPrevious] = useState(target);
  const [view, setView] = useState(frame);
  if (previous !== target) {
    if (previous.period !== period || previous.reset !== reset) setMeasurement(null);
    setView(reconcile(view, previous, target, frame, points[current]));
    setPrevious(target);
  }
  const move = (motion: Motion) => setView((old) => transform(old, viewport, motion));
  const map = projection(view, viewport);
  const pick = (point: MeasurePoint) => setMeasurement((old) => old && addPoint(old, point));
  const gestures = useGestures(box, move, measuring ? (p) => pick(map.position(p)) : undefined);
  const anchor = zoomAnchor(
    map,
    viewport,
    !panorama && (props.follow || studying) ? points[current] : undefined,
  );

  return (
    <>
      <div
        ref={box}
        className={expanded ? "map-window wide" : "map-window"}
        data-measuring={measuring}
        {...gestures}
      >
        <MapLayers
          {...props}
          select={measuring ? (i) => pick(points[i]) : props.select}
          inspect={measuring ? (id) => pick(placeById[id]) : props.inspect}
          map={map}
          plate={plate}
          route={route}
          layers={layers}
          viewport={viewport}
        />
        {measurement && <MeasureOverlay points={measurement} map={map} />}
      </div>
      <MapControls
        {...props}
        measurement={measurement}
        setMeasurement={setMeasurement}
        view={view}
        layers={layers}
        toggle={(name) => setLayers((old) => ({ ...old, [name]: !old[name] }))}
        zoom={(factor) => move({ from: anchor, to: anchor, factor })}
        refit={() => setView(frame)}
      />
    </>
  );
}
