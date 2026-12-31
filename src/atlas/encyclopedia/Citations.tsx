import { BookOpen } from "lucide-react";
import { readingRefs } from "./events";

export type Reference = (ref: string) => void;

export function Citations({
  text,
  reference,
  compact,
}: {
  text: string;
  reference?: Reference;
  compact?: boolean;
}) {
  const refs = reference && readingRefs(text);
  if (!reference || !refs?.length) return <span>{text}</span>;
  return (
    <span className="profile-citations">
      {refs.map((ref) => {
        const action = ref.startsWith("马加比一书 ") ? "历史背景" : "查目录";
        return (
          <button
            type="button"
            key={ref}
            aria-label={`${action} · ${ref}`}
            onClick={() => reference(ref)}
          >
            <BookOpen aria-hidden />
            {compact && refs.length === 1 ? action : `${action} · ${ref}`}
          </button>
        );
      })}
    </span>
  );
}
