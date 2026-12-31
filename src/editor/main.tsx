import { createRoot } from "react-dom/client";
import "../index.css";
import "./editor.css";
import { Editor } from "./Editor";

if (import.meta.env.MODE !== "pages") void import("@fontsource-variable/noto-sans-sc");

createRoot(document.getElementById("root")!).render(<Editor />);
