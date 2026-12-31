import type { ReactNode } from "react";
import "./tabernacle.css";

// Keyboard order follows the diagram from the inner room out to the court.
const sites = [
  "tent-inner", "mercy-seat", "ark", "veil",
  "tent-holy", "incense-altar", "bread-table", "lampstand",
  "court", "basin", "burnt-altar",
] as const;

// Each engraving shares a 64 × 52 plate. Keep the gold lid separate from
// the chest so selecting the mercy seat can pick it out on the same plate.
const plates: Partial<Record<(typeof sites)[number], ReactNode>> = {
  ark: (
    <>
      <path fill="#edc477" d="M12 25h40v19H12z" />
      <path fill="#ffebaf" d="M17 29h30v11H17zM10 43h44v3H10z" />
      <path d="M3 35h14m30 0h14M7 31h5m40 0h5M23 33h18m-18 4h18" />
      <circle cx="16" cy="35" r="2" fill="#edc477" />
      <circle cx="48" cy="35" r="2" fill="#edc477" />
      <g className="ark-lid" fill="#f4d28a">
        {["translate(0 0)", "translate(64 0) scale(-1 1)"].map((transform) => (
          <g key={transform} transform={transform}>
            <path d="M12 22q7-1 7-7L15 9l7 2 3 6 3 5z" />
            <path d="M19 19Q8 17 6 4q5 5 11 5l7 7M17 16l-6-5" />
            <path d="M20 12Q19 4 31 3l-7 10" />
            <circle cx="24" cy="12" r="2.8" />
          </g>
        ))}
        <path d="M9 22h46v4H9z" />
      </g>
    </>
  ),
  "incense-altar": (
    <>
      <path stroke="#996635" d="M26 16c-7-7 6-6 2-13m6 12c-4-4 6-6 3-13m3 14q4-3 2-7" />
      <path fill="#eabc67" d="M19 21h26v24H19z" />
      <path fill="#ffebad" d="M23 25h18v16H23zM16 44h32v4H16z" />
      <path fill="#eabc67" d="M15 14l6 4h22l6-4-1 8H16z" />
      <path d="M12 30h8m24 0h8m-20-2 5 5-5 5-5-5z" />
    </>
  ),
  "bread-table": (
    <>
      <path fill="#eac37e" d="M12 26h40v6H12zM14 32h5v15h-5zM45 32h5v15h-5z" />
      <path fill="#ffebac" d="M7 22l6-6h38l6 6v5H7z" />
      <path d="M7 22h50M19 37h26M12 47h9m22 0h9" />
      {[13, 34].map((x) => (
        <g key={x} transform={`translate(${x} 0)`} fill="#f6daa1">
          <path d="M0 18q0-4 8.5-4T17 18v1Q8.5 22 0 19z" />
          <path d="M0 14q0-4 8.5-4T17 14v1Q8.5 18 0 15z" />
          <path d="M0 10q0-5 8.5-5T17 10v1Q8.5 14 0 11z" />
        </g>
      ))}
    </>
  ),
  lampstand: (
    <>
      <path strokeWidth="2.8" d="M32 12v31M8 12q0 25 24 25t24-25M16 12q0 18 16 18t16-18M24 12q0 11 8 11t8-11" />
      {[8, 16, 24, 32, 40, 48, 56].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path fill="#b95024" stroke="none" d="M0 1q-5 7 0 7t0-7" />
          <path fill="#f1cc7d" d="M-3 10h6q-3 7-6 0z" />
        </g>
      ))}
      <path fill="#f1cc7d" d="M28 40h8l2 4H26zM23 44h18l3 4H20z" />
    </>
  ),
  basin: (
    <>
      <path fill="#c88956" d="M28 29h8q-1 10 8 12l3 4H17l3-4q9-2 8-12z" />
      <path fill="#f2c28d" d="M8 14q3 19 24 19t24-19z" />
      <path d="M16 21q5 7 16 8m-10-7 3 3m2-3 2 3m-9 16h24" />
      <ellipse cx="32" cy="14" rx="25" ry="7.5" fill="#f2c28d" />
      <ellipse cx="32" cy="14" rx="20" ry="4.5" fill="#a8cbc1" />
      <path stroke="#fffcdd" d="M19 14h9m4-2h9" />
    </>
  ),
  "burnt-altar": (
    <>
      <path fill="#d89865" d="M9 26l6-10v-6l6 5h22l6-5v6l6 10v19H9z" />
      <path fill="#693f2a" d="M13 26l5-7h28l5 7z" />
      <path fill="#c85c2e" d="M22 27q-5-6 0-15l5 6q-1-8 7-15-1 8 4 12l4-6q6 12-1 18z" />
      <path fill="#ffd38a" d="M29 26q-1-6 4-11l4 11" />
      <path fill="#efb27b" d="M8 20l7 6h34l7-6v10H8zM9 41h46v4H9z" />
      <path d="M3 35h12m34 0h12M20 31l10 9m-2-9 10 9m-2-9 9 8M20 39l9-8m-1 9 10-9m-2 9 9-9" />
    </>
  ),
};

type Props = {
  selected: string;
  select: (id: string) => void;
  names: Record<string, string>;
};

export function Tabernacle({ selected, select, names }: Props) {
  return (
    <figure className="tabernacle" aria-label="会幕相对位置示意，非实测">
      <figcaption className="sr-only">
        {names.veil}分隔{names["tent-inner"]}和{names["tent-holy"]}。
        幔内的{names.ark}上有{names["mercy-seat"]}。幔外，{names["incense-altar"]}在幔前，
        北侧的{names["bread-table"]}与南侧的{names.lampstand}相对。
        {names.basin}在帐幕与{names["burnt-altar"]}之间。
      </figcaption>
      <div className="tabernacle-plan" data-selected={selected}>
        <div className="tent-outline" aria-hidden="true" />
        <div className="tent-partition" aria-hidden="true" />
        {sites.map((id) => (
          <button
            key={id}
            type="button"
            style={{ gridArea: id }}
            data-site={id}
            aria-label={`查看${names[id]}`}
            aria-pressed={selected === id}
            onClick={() => select(id)}
          >
            {plates[id] && (
              <svg aria-hidden="true" viewBox="0 0 64 52" fill="none" stroke="currentColor">
                {plates[id]}
              </svg>
            )}
            <span>{names[id]}</span>
          </button>
        ))}
        <div className="tent-north" aria-hidden="true">
          北
          <svg viewBox="0 0 40 40" fill="none" stroke="currentColor">
            <circle cx="20" cy="20" r="11" />
            <path d="M4 20h32M20 3l5 17-5 17-5-17z" fill="#fff8eb" />
            <path d="M20 3l5 17-5 17z" fill="currentColor" />
            <path d="M20 3l5 17-5-3-5 3z" fill="#b34c28" stroke="#b34c28" />
          </svg>
        </div>
      </div>
    </figure>
  );
}
