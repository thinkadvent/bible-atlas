import { readFile } from "node:fs/promises";

async function main(args) {
  if (args.length > 1) {
    console.error("用法：node scripts/audit.mjs [file]");
    return 2;
  }
  let input;
  try {
    const file = args[0] ?? new URL("../data/atlas.json", import.meta.url);
    const text = await readFile(file, "utf8");
    input = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    // A JSON syntax error can contain fragments of the user's file.
    console.error(error instanceof SyntaxError
      ? "error $：JSON 格式无效，请检查引号、逗号和括号。"
      : "error $：无法读取文件，请检查路径和读取权限。");
    return 2;
  }

  // Load the bundled reference tables only after parsing the source file.
  const { audit } = await import("../src/editor/validation.ts");
  // With a draft, report editable story fields just like the editor. The
  // repository audit also owns the complete, separately maintained object file.
  const { auditObjects } = await import("../src/editor/objects.ts");
  const issues = audit(input, args.length ? undefined : auditObjects);
  let errors = 0;
  for (const { severity, path, message } of issues) {
    if (severity === "error") errors++;
    console.error(`${severity} ${path}：${message}`);
  }
  console.log(`资料审校：${errors} 项错误，${issues.length - errors} 项警告。机器检查不代替史料核实。`);
  return errors ? 1 : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch {
  console.error("error $：无法载入审校程序或关联资料，请检查项目文件和 Node.js 版本。");
  process.exitCode = 2;
}
