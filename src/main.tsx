import { createRoot } from "react-dom/client";
import "./index.css";
import "./atlas/atlas.css";
import { Atlas } from "./atlas/Atlas";

// Use system Chinese fonts on Pages; keep embedded fonts in offline builds.
if (import.meta.env.MODE !== "pages") {
  void import("@fontsource-variable/noto-serif-sc");
  void import("@fontsource-variable/noto-sans-sc");
}

createRoot(document.getElementById("root")!).render(<Atlas />);
