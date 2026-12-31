import { useId } from "react";
import type { ProjectedFeature } from "./physical";

// Texture, not a stroked boundary: the source regions are approximate landforms.
function Texture({ kind }: { kind: string }) {
  if (kind === "range")
    return (
      <g strokeLinejoin="round">
        <rect width="26" height="18" fill="#ad7345" fillOpacity=".18" />
        <path d="M2 15 10 2 14 8 17 5 24 15Z" fill="#f7e6bf" stroke="#725033" strokeWidth="1.3" />
        <path d="M10 2 18 15 10 15 12 11ZM17 5 24 15 19 15Z" fill="#90653f" />
      </g>
    );
  if (kind === "delta")
    return (
      <>
        <rect width="26" height="18" fill="#3b9879" fillOpacity=".32" />
        <path
          d="M1 6q6-4 12 0t12 0M5 13q4-3 8 0t8 0"
          stroke="#16685d"
          strokeWidth="1.5"
          fill="none"
        />
      </>
    );
  return (
    <g fill="#985614">
      <rect width="26" height="18" fill="#eca43d" fillOpacity=".23" />
      <path d="M1 12 Q6 6 14 7L24 12Q13 8 1 12Z" />
      <circle cx="5" cy="3" r="1.1" />
      <circle cx="20" cy="15" r=".85" />
    </g>
  );
}

export function PhysicalLayer({ feature }: { feature: ProjectedFeature }) {
  const { id, kind, name, lines, anchor } = feature;
  const pattern = useId();
  const parts = lines.map((line) =>
    line.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" "),
  );
  return (
    <g className={`physical-${kind}`} data-feature={id}>
      <title>{name}</title>
      {kind === "river" ? (
        parts.map((points, i) => (
          <g key={i} fill="none" strokeLinejoin="round" strokeLinecap="round">
            <polyline points={points} stroke="#eef7e6" strokeOpacity=".78" strokeWidth="4" />
            <polyline points={points} stroke="#1c7198" strokeWidth="2" />
          </g>
        ))
      ) : (
        <>
          <defs>
            <pattern
              id={pattern}
              x={anchor.x - 13}
              y={anchor.y - 9}
              width="26"
              height="18"
              patternUnits="userSpaceOnUse"
            >
              <Texture kind={kind} />
            </pattern>
          </defs>
          <path
            d={parts.map((p) => `M${p}Z`).join(" ")}
            fill={`url(#${pattern})`}
            fillRule="evenodd"
          />
        </>
      )}
    </g>
  );
}
