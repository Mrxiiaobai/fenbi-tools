import type { EditorQuestion, NoteContent, NoteImage } from "../shared/editorPractice";

type Syntax = readonly [string, string];

export function commentSyntax(language: string): Syntax | undefined {
  switch (language) {
    case "html": case "xml": case "markdown": case "vue": case "svelte": return ["<!--", "-->"];
    case "css": return ["/*", "*/"];
    case "sql": case "lua": case "haskell": return ["--", ""];
    case "python": case "ruby": case "shellscript": case "yaml": case "toml":
    case "r": case "perl": case "powershell": case "dockerfile": case "makefile":
    case "julia": case "elixir": return ["#", ""];
    case "latex": case "matlab": case "erlang": return ["%", ""];
    case "clojure": case "lisp": return [";", ""];
    case "bat": return ["REM", ""];
    case "javascript": case "typescript": case "javascriptreact": case "typescriptreact":
    case "java": case "c": case "cpp": case "csharp": case "go": case "rust": case "dart":
    case "swift": case "kotlin": case "php": case "scala": case "groovy": case "jsonc":
    case "objective-c": case "objective-cpp": case "less": case "scss": case "plaintext":
      return ["//", ""];
  }
}

export function questionComments(note: EditorQuestion, syntax: Syntax, indent: string, eol: string) {
  const sources: NoteImage[] = [];
  const images: CommentImage[] = [];
  function text(parts: NoteContent) {
    return parts.map(part => {
      if (typeof part === "string") return part.split("\0").join("");
      try {
        const url = new URL(part.image, "https://tiku.fenbi.com");
        if (url.protocol === "https:" || url.protocol === "http:") {
          sources.push({ ...part, image: url.href });
          return "\0\n";
        }
      } catch { /* Keep surrounding question text when an image URL is malformed. */ }
      return "〔题图〕";
    }).join("").trim();
  }
  const [prefix, suffix] = syntax;
  const paragraphs = [
    `${note.index + 1} / ${note.total} · ${note.multiple ? "多选" : "单选"}`,
    text(note.material), text(note.stem),
    ...note.options.map((parts, i) => `${String.fromCharCode(65 + i)}. ${text(parts)}`),
    "答题操作（悬停可选）",
  ];
  const lines = paragraphs.flatMap(paragraph => paragraph.split(/\r\n?|\n|\u2028|\u2029/))
    .filter(line => line.trim())
    .map((line, lineIndex) => {
      let content = line.trim();
      if (suffix === "-->") content = content.replace(/--/g, "—");
      if (suffix === "*/") content = content.replace(/\*\//g, "* /");
      const raw = indent + prefix + " " + content + (suffix ? " " + suffix : "") + eol;
      // Resolve image positions after trimming, indentation and comment delimiter escaping.
      const [first, ...following] = raw.split("\0");
      let result = first;
      for (const tail of following) {
        const label = `〔题图 ${images.length + 1}〕`;
        const { image: url, width, height } = sources[images.length];
        images.push({ url, width, height, label, lineIndex, column: result.length });
        result += label + tail;
      }
      return result;
    });
  return { lines, images };
}

export interface CommentImage {
  url: string;
  width?: number;
  height?: number;
  label: string;
  lineIndex: number;
  column: number;
}

export interface OwnedLine { offset: number; text: string }

// Offsets refer to the document before the edit. A manually edited line becomes the user's.
export function trackCommentLines(lines: OwnedLine[], start: number, removed: number, added: number) {
  const end = start + removed;
  return lines.filter(line => {
    if (end <= line.offset) {
      line.offset += added - removed;
      return true;
    }
    return start >= line.offset + line.text.length;
  });
}
