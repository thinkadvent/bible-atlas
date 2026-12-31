import { useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  Download,
  GitFork,
  MapPin,
  NotebookPen,
  PenLine,
  Upload,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { selectionTitle } from "../catalog";
import { memberById, modern } from "../compare";
import { personById, placeById } from "../data";
import type { Bookmarks } from "../library/useBookmarks";
import type { Library } from "../library/useLibrary";
import { exportBackup, noteLimit, targetKey, type Backup, type Entry, type Target } from "./model";
import "./notebook.css";

function describe(target: Target) {
  switch (target.kind) {
    case "passage":
      return { icon: BookOpen, label: "经节", title: selectionTitle(target.selection) };
    case "place":
      return {
        icon: MapPin, label: "地点", title: placeById[target.id].name,
        detail: modern[target.id].region,
      };
    case "family":
    case "person": {
      const family = target.kind === "family";
      const person = (family ? memberById : personById)[target.id];
      return {
        icon: family ? GitFork : UserRound, label: family ? "家谱" : "人物",
        title: person.name, detail: person.identity,
      };
    }
  }
}

function visit(library: Library, target: Target) {
  if (target.kind === "passage") return library.directory(target.selection);
  if (target.kind === "place") return library.inspect(target.id);
  library[target.kind](target.id);
}

function Editor({
  note, draft, setDraft, close, save,
}: {
  note: string;
  draft: string;
  setDraft: (text: string) => void;
  close: () => void;
  save: (text: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  return (
    <div
      className="note-editor"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (deleting) setDeleting(false);
          else close();
        }
      }}
    >
      <textarea
        autoFocus
        aria-label="研读笔记"
        placeholder="写下你的观察或问题…"
        rows={3}
        maxLength={noteLimit}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setDeleting(false);
        }}
      />
      <div className="note-buttons">
        {deleting ? (
          <>
            <span role="alert">删除这条笔记？</span>
            <Button variant="ghost" onClick={() => setDeleting(false)}>取消</Button>
            <Button variant="destructive" onClick={() => save("")}>确认删除</Button>
          </>
        ) : (
          <>
            {note && (
              <Button variant="ghost" className="note-delete" onClick={() => setDeleting(true)}>
                删除笔记
              </Button>
            )}
            {draft.length >= noteLimit - 100 && <span>{draft.length}/{noteLimit}</span>}
            <Button variant="ghost" onClick={close}>取消</Button>
            <Button disabled={!draft.trim()} onClick={() => save(draft)}>保存笔记</Button>
          </>
        )}
      </div>
    </div>
  );
}

const temporaryHint = "本机存储不可用，改动仅本次有效。请及时导出备份。";

function NoteRow({
  bookmarks, entry: { target, saved, note }, library,
}: {
  bookmarks: Bookmarks;
  entry: Entry;
  library?: Library;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>();
  const edit = useRef<HTMLButtonElement>(null);
  const { icon: Icon, label, title, detail } = describe(target);
  const name = `${label} · ${title}`;
  const isPassage = target.kind === "passage";
  const verb = isPassage ? "标记" : "收藏";
  const toggle = saved ? `取消${verb}` : verb;
  const action = open ? "收起笔记" : draft !== undefined ? "继续编辑" : note ? "编辑笔记" : "写笔记";
  function close() {
    setOpen(false);
    setDraft(undefined);
    edit.current?.focus();
  }
  return (
    <div className={library ? "notebook-entry" : "save-note"} role="group" aria-label={name}>
      <div className="note-actions">
        {library && (
          <button
            className="note-link"
            type="button"
            aria-label={`打开${name}${detail ? ` · ${detail}` : ""}`}
            onClick={() => visit(library, target)}
          >
            <Icon aria-hidden />
            <span>
              <strong>{title}</strong>
              <small>{label}{detail && ` · ${detail}`}</small>
              {note && !open && <span className="note-excerpt">{note}</span>}
            </span>
          </button>
        )}
        <Button
          variant="ghost"
          title={toggle}
          aria-label={isPassage ? `${toggle} · ${title}` : `${toggle}${name}`}
          aria-pressed={saved}
          onClick={() => bookmarks.update(target, { saved: !saved })}
        >
          <Bookmark aria-hidden fill={saved ? "currentColor" : "none"} />
          {!library && (saved ? `已${verb}` : verb)}
        </Button>
        <Button
          ref={edit}
          variant="ghost"
          title={action}
          aria-label={`${action} · ${name}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <PenLine aria-hidden />
          {!library && action}
        </Button>
      </div>
      {open && (
        <Editor
          note={note}
          draft={draft ?? note}
          setDraft={setDraft}
          close={close}
          save={(text) => {
            bookmarks.update(target, { note: text });
            close();
          }}
        />
      )}
      {!library && bookmarks.notesTemporary && (
        <div role="status" className="note-warning">{temporaryHint}</div>
      )}
    </div>
  );
}

export function SaveNote({ bookmarks, target }: { bookmarks: Bookmarks; target: Target }) {
  const key = targetKey(target);
  const entry = bookmarks.entries.find((row) => targetKey(row.target) === key);
  // Switching targets in a reused reader must never carry a draft to the next one.
  return (
    <NoteRow key={key} bookmarks={bookmarks} entry={entry ?? { target, saved: false, note: "" }} />
  );
}

function BackupTools({ bookmarks }: { bookmarks: Bookmarks }) {
  const picker = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Backup>();
  const [reading, setReading] = useState(false);
  const [feedback, setFeedback] = useState("");

  function download() {
    try {
      const link = document.createElement("a");
      const blob = new Blob([exportBackup(bookmarks)], { type: "application/json" });
      link.href = URL.createObjectURL(blob);
      link.download = "atlas-notebook.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      setFeedback("已发起下载，请妥善保管包含个人笔记的文件。");
    } catch {
      setFeedback("无法下载备份，请检查本机下载权限。");
    }
  }

  async function read(file: File) {
    setPending(undefined);
    setFeedback("");
    if (file.size > 16 * 1024 * 1024) {
      setFeedback("文件超过 16 MB，请选择图集导出的 JSON 备份。");
      return;
    }
    setReading(true);
    try {
      const data = bookmarks.readBackup(await file.text());
      if (!data) setFeedback("备份格式或内容无效，原有收藏和笔记未更改。");
      else if (!data.saved.length && !data.entries.length) setFeedback("这份备份里没有收藏或笔记。");
      else setPending(data);
    } catch {
      setFeedback("无法读取文件，请重新选择备份。");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="notebook-backup">
      <div className="note-buttons">
        <Button
          variant="ghost"
          disabled={!bookmarks.saved.length && !bookmarks.entries.length}
          onClick={download}
        >
          <Download aria-hidden />导出备份
        </Button>
        <Button variant="ghost" disabled={reading} onClick={() => picker.current?.click()}>
          <Upload aria-hidden />{reading ? "正在读取…" : "导入备份"}
        </Button>
        <input
          hidden
          ref={picker}
          type="file"
          accept=".json,application/json"
          aria-label="选择研读备份"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void read(file);
          }}
        />
      </div>
      {pending && (
        <div className="note-confirm">
          <div role="status">
            备份含 {pending.saved.length} 条故事与旅程收藏、{pending.entries.length} 条研读记录。
            合并收藏，笔记重复时保留本机版本。
          </div>
          <div className="note-buttons">
            <Button variant="ghost" onClick={() => setPending(undefined)}>取消</Button>
            <Button onClick={() => {
              bookmarks.merge(pending);
              setPending(undefined);
              setFeedback("已导入备份，原有笔记已保留。");
            }}>
              确认导入
            </Button>
          </div>
        </div>
      )}
      <div role="status">{feedback}</div>
    </div>
  );
}

export function Notebook({ bookmarks, library }: { bookmarks: Bookmarks; library: Library }) {
  const [limit, setLimit] = useState(20);
  const { entries } = bookmarks;
  return (
    <section className="notebook search-group" aria-label="研读收藏与笔记">
      <h3><NotebookPen aria-hidden size={17} />研读收藏与笔记<span>{entries.length}</span></h3>
      {bookmarks.temporary || bookmarks.notesTemporary ? (
        <div role="status" className="note-warning">{temporaryHint}</div>
      ) : (
        <p>仅保存在本机。备份包含全部目录标记、收藏与个人笔记。</p>
      )}
      <BackupTools bookmarks={bookmarks} />
      {!entries.length && (
        <p className="note-empty">
          可在圣经目录标记书卷、章或节，也可收藏人物、家谱和地点。
        </p>
      )}
      {entries.slice(0, limit).map((entry) => (
        <NoteRow key={targetKey(entry.target)} entry={entry} bookmarks={bookmarks} library={library} />
      ))}
      {limit < entries.length && (
        <Button variant="ghost" className="note-more" onClick={() => setLimit(limit + 20)}>
          查看更多 · 还有 {entries.length - limit} 条
        </Button>
      )}
    </section>
  );
}
