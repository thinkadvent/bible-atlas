import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpenText, CheckCircle2, CircleAlert, Download, Eye, FileJson2, FilePenLine,
  FolderOpen, HardDrive, ListChecks, LockKeyhole, PanelLeft, Redo2, RotateCcw, Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Directory } from "./Directory";
import { Fields } from "./Fields";
import { Preview } from "./Preview";
import {
  addStory, byId, download, kinds, locate, original, pathOf, replace, rowAt, title,
  type Issue, type Selection, type Sheet,
} from "./model";
import { audit } from "./validation";
import { readAtlas, useWorkspace } from "./workspace";

type Modal = "new" | "issues" | { open: Sheet } | { notice: string };
type Pane = "directory" | "fields" | "preview";

function NewStory({ sheet, create }: { sheet: Sheet; create: (next: Sheet) => void }) {
  const [id, setId] = useState("");
  const next = addStory(sheet, id);
  const error = byId(sheet.atlas.stories, id) ? "已有故事使用此 ID。" :
    audit(next.atlas).find((i) => i.severity === "error" && i.path === `${pathOf(next.at)}.id`)?.message;
  return <>
    <DialogTitle>新增故事</DialogTitle>
    <DialogDescription>用小写英文字母开头，可含数字，用短横线分词。创建后 ID 不可修改。</DialogDescription>
    <label htmlFor="new-id">故事 ID</label>
    <Input id="new-id" value={id} placeholder="例如：new-story" autoComplete="off"
      onChange={(e) => setId(e.target.value.trim())} aria-invalid={!!id && !!error} />
    {id && error && <p className="error" role="alert">{error}</p>}
    <DialogFooter><Button disabled={!id || !!error} onClick={() => create(next)}>创建故事</Button></DialogFooter>
  </>;
}

export function Editor() {
  const work = useWorkspace();
  const { sheet } = work;
  const { at, atlas } = sheet;
  const row = rowAt(sheet);
  const issues = useMemo(() => audit(atlas), [atlas]);
  const selectedIssues = issues.filter((issue) => issue.path.startsWith(pathOf(at)));
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;
  const [dialog, setDialog] = useState<Modal | null>(work.notice ? { notice: work.notice } : null);
  const [query, setQuery] = useState("");
  const [pane, setPane] = useState<Pane>("fields");
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const summary = errors ? `${errors} 个错误 · ${warnings} 个提醒` : warnings ? `${warnings} 个提醒` : "校验通过";
  const local = work.unsaved ? "未能保存草稿，请及时导出" : work.changed ? "草稿已保存在本机" : "仅在本机编辑";

  function reveal() {
    setDialog(null);
    setQuery("");
    setPane("fields");
  }
  function select(next: Selection, issue?: Issue) {
    work.select(next);
    reveal();
    if (!issue) return;
    const field = issue.path.slice(pathOf(next).length + 1) || "id";
    requestAnimationFrame(() => {
      const target = document.getElementById(field) ?? document.getElementById(field.split("[")[0]);
      target?.focus();
      target?.scrollIntoView({ block: "center" });
    });
  }
  async function load(input: File) {
    setReading(true);
    try {
      const next = await readAtlas(input);
      setDialog({ open: next });
    } catch (error) {
      setDialog({ notice: error instanceof Error && error.name === "Error" ? error.message : "无法读取文件，请检查文件权限。" });
    } finally {
      setReading(false);
    }
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.isComposing || document.querySelector('[role="dialog"]')) return;
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !(e.target as Element).closest("input, textarea, select")) {
        e.preventDefault();
        setPane("directory");
        requestAnimationFrame(() => document.getElementById("search")?.focus());
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      if ((e.target as Element).closest("#search")) return;
      e.preventDefault();
      if (e.shiftKey || key === "y") work.redo();
      else work.undo();
      reveal();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [work]);

  return <main className="editor" data-pane={pane}>
    <header className="mast">
      <div className="brand"><BookOpenText /><h1>图集资料编辑器</h1></div>
      <div className="source"><FileJson2 /><span>{sheet.file}</span></div>
      <input type="file" hidden accept=".json,application/json" ref={file} aria-label="选择图集 JSON"
        onChange={(e) => {
          const input = e.target.files?.[0];
          e.target.value = "";
          if (input) void load(input);
        }} />
      <Button className="import" aria-label="导入 JSON" disabled={reading} variant="outline"
        onClick={() => file.current?.click()}><FolderOpen /><span>{reading ? "读取中…" : "导入 JSON"}</span></Button>
      <Button className="export" aria-label="导出 JSON" disabled={!!errors}
        title={errors ? "请先修正错误" : "下载完整的图集副本"} onClick={() => !errors && download(atlas)}>
        <Download />导出<span> JSON</span>
      </Button>
    </header>
    <Directory sheet={sheet} query={query} search={setQuery} issues={issues}
      browse={(kind) => { setQuery(""); work.select({ kind, index: 0 }); }}
      select={(next) => { work.select(next); setPane("fields"); }} create={() => setDialog("new")} />
    <div className="edit-bar">
      <div className="pane-switch">
        <button aria-pressed={pane === "directory"} onClick={() => setPane("directory")}><PanelLeft />目录</button>
        <button aria-pressed={pane === "fields"} onClick={() => setPane("fields")}><FilePenLine />编辑</button>
        <button aria-pressed={pane === "preview"} onClick={() => setPane("preview")}><Eye />预览</button>
      </div>
      <h2><FilePenLine />编辑{kinds[at.kind]}</h2>
      <Button variant="ghost" size="sm" aria-label="撤销" title="撤销 (Ctrl / ⌘ Z)" disabled={!work.canUndo}
        onClick={() => { work.undo(); reveal(); }}><Undo2 /><span>撤销</span></Button>
      <Button variant="ghost" size="sm" aria-label="重做" title="重做 (Ctrl / ⌘ Shift Z)" disabled={!work.canRedo}
        onClick={() => { work.redo(); reveal(); }}><Redo2 /><span>重做</span></Button>
    </div>
    <section className="editor-fields" aria-label={`编辑${kinds[at.kind]}`} key={`form:${pathOf(at)}`}>
      <div className="id-line">
        <label htmlFor="id"><LockKeyhole />{kinds[at.kind]} ID</label>
        <input id="id" value={row.id} readOnly title="标识固定，不能修改" />
      </div>
      {selectedIssues.filter((issue) => issue.path === pathOf(at) || issue.path.endsWith(".id"))
        .map((issue, i) => <p key={i} role="alert" className={issue.severity}>{issue.message}</p>)}
      <Fields sheet={sheet} change={(updated) => work.edit(replace(sheet, updated))} issues={selectedIssues} />
    </section>
    <aside className="preview" aria-label="实时预览" key={`proof:${pathOf(at)}`}>
      <h2><Eye />实时预览</h2>
      <Preview sheet={sheet} go={select} />
      <p className="proof-note">预览仅供校对，地点与连线均为示意。</p>
    </aside>
    <footer>
      <span role="status" className={work.unsaved ? "error" : ""}><HardDrive />{local}</span>
      <Button variant="ghost" size="sm" aria-label="恢复内置图集" title="恢复内置图集" disabled={!work.changed}
        onClick={() => setDialog({ open: original })}><RotateCcw /><span>恢复内置图集</span></Button>
      <Button aria-label={`问题清单 · ${summary}`} title="问题清单" variant="ghost" size="sm"
        className={errors ? "error" : warnings ? "warning" : "passed"} onClick={() => setDialog("issues")}>
        {issues.length ? <CircleAlert /> : <CheckCircle2 />}{summary}<ListChecks /><span>问题清单</span>
      </Button>
    </footer>
    <Dialog open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null); }}>
      <DialogContent className="editor-dialog" finalFocus={dialog === "issues" ? false : undefined}>
        {dialog === "new" && <NewStory sheet={sheet} create={(next) => {
          work.edit(next);
          reveal();
          requestAnimationFrame(() => document.getElementById("title")?.focus());
        }} />}
        {dialog === "issues" && <>
          <DialogTitle>问题清单 · {summary}</DialogTitle>
          <DialogDescription>{errors ? "有错误，暂不能导出。选择问题可前往对应记录。" :
            warnings ? "提醒不阻止导出，请核实依据。" : "当前图集通过校验，可导出完整 JSON。"}</DialogDescription>
          <div className="choice-list">
            {issues.map((issue, i) => {
              const target = locate(atlas, issue.path);
              return <button key={i} type="button" disabled={!target} onClick={() => target && select(target, issue)}>
                <span className={issue.severity}>
                  {issue.severity === "error" ? "错误" : "提醒"} · {target && title(atlas[target.kind][target.index])}
                  <small>{issue.path} · {issue.message}</small>
                </span>
              </button>;
            })}
          </div>
        </>}
        {dialog && typeof dialog === "object" && ("notice" in dialog ? <>
          <DialogTitle>文件与草稿提示</DialogTitle>
          <DialogDescription>{dialog.notice}</DialogDescription>
          <DialogFooter><Button onClick={() => setDialog(null)}>知道了</Button></DialogFooter>
        </> : <>
          <DialogTitle>{dialog.open === original ? "恢复内置图集？" : `导入 ${dialog.open.file}？`}</DialogTitle>
          <DialogDescription>
            将替换当前工作区、清除撤销记录{work.changed ? "和现有草稿，请先导出需要保留的资料" : ""}。不会改写原文件。
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>取消</Button>
            <Button onClick={() => { work.open(dialog.open); reveal(); }}>
              {dialog.open === original ? "确认恢复" : "确认导入"}
            </Button>
          </DialogFooter>
        </>)}
      </DialogContent>
    </Dialog>
  </main>;
}
