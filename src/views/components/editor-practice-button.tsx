import * as React from "react";
import { Button } from "antd";
import { CommentOutlined } from "@ant-design/icons";
import type { EditorPracticeAction, EditorQuestion, NoteContent } from "../../shared/editorPractice";
import { normalizeChoice, parseChoiceIndexes } from "../../shared/answerChoice";
import type { QuestionItem } from "../../shared/types";
import { useVscodeMessage } from "../hooks/useVscodeMessage";
import { getVscodeApi } from "../utils/vscodeApi";

const vscode = getVscodeApi();

// Extract text and image sources for native editor comments.
function noteContent(html?: string | null): NoteContent {
  const template = document.createElement("template");
  template.innerHTML = html || "";
  const root = template.content;
  root.querySelectorAll("script,style").forEach(node => node.remove());
  root.querySelectorAll("br,p,div,li,tr").forEach(node => node.after("\n"));
  root.querySelectorAll("td,th").forEach(node => node.after("　"));
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const parts: NoteContent = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) parts.push(node.textContent || "");
    if (node instanceof HTMLImageElement) {
      const src = node.getAttribute("src");
      if (src) parts.push({ image: src });
    }
  }
  return parts;
}

function displayedImageSize(image: HTMLImageElement, availableWidth: number) {
  let { width, height } = image.getBoundingClientRect();
  if (!width || !height) {
    // The sidebar can be collapsed while the user advances from a code comment.
    const style = getComputedStyle(image);
    width = style.width.endsWith("px") ? parseFloat(style.width) : 0;
    height = style.height.endsWith("px") ? parseFloat(style.height) : 0;
    if (image.naturalWidth && image.naturalHeight) {
      const ratio = image.naturalWidth / image.naturalHeight;
      width ||= height ? height * ratio : image.naturalWidth;
      height ||= width / ratio;
    }
  }
  if (!(width > 0 && height > 0)) return;
  const scale = Math.min(1, (availableWidth || width) / width);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

interface Props {
  questionContainer: React.RefObject<HTMLDivElement>;
  enabled: boolean;
  session?: string;
  onSessionChange: (session: string | undefined) => void;
  item: QuestionItem;
  material?: string;
  index: number;
  total: number;
  onAnswer: (choice: string) => void;
  onMove: (offset: number) => void;
  onSubmit: () => void;
}

export function EditorPracticeButton({ enabled, session, onSessionChange, questionContainer, item, material, index, total, onAnswer, onMove, onSubmit }: Props) {
  const note = React.useMemo((): EditorQuestion | undefined => {
    if (!session) return;
    const multiple = item.type === 2;
    return {
      session, index, total, multiple,
      stem: noteContent(item.content),
      material: noteContent(material),
      options: (item.accessories?.find(accessory => accessory.options?.length)?.options || []).map(noteContent),
      selected: parseChoiceIndexes(item.userAnswer?.choice, multiple),
    };
  }, [item, material, index, total, session]);

  const opened = React.useRef<string>();
  const sidebarWidth = React.useRef(0);
  React.useEffect(() => {
    if (!note) return;
    const container = questionContainer.current;
    const images = (selector: string) => Array.from(container.querySelectorAll<HTMLImageElement>(selector));
    const materialImages = images('[data-practice-content="material"] img');
    const stemImages = images('[data-practice-content="stem"] img');
    const optionImages = Array.from(container.querySelectorAll('[data-practice-content="option"]'),
      option => Array.from(option.querySelectorAll("img")));
    const sizes = new Map<HTMLImageElement, { width: number; height: number }>();
    let sent = false;
    const sync = () => {
      let changed = false;
      if (container.clientWidth) sidebarWidth.current = container.clientWidth;
      const measure = (parts: NoteContent, elements: HTMLImageElement[]): NoteContent => {
        let index = 0;
        return parts.map(part => {
          if (typeof part === "string") return part;
          const image = elements[index++];
          if (!image) return part;
          const size = displayedImageSize(image, sidebarWidth.current);
          const previous = sizes.get(image);
          if (size && (previous?.width !== size.width || previous.height !== size.height) &&
              (container.clientWidth || !previous)) {
            sizes.set(image, size);
            changed = true;
          }
          return { ...part, ...sizes.get(image) };
        });
      };
      const measured: EditorQuestion = {
        ...note, material: measure(note.material, materialImages), stem: measure(note.stem, stemImages),
        options: note.options.map((option, i) => measure(option, optionImages[i] || [])),
      };
      if (!sent || changed) {
        const command = opened.current === session ? "updateEditorPractice" : "openEditorPractice";
        opened.current = session;
        vscode.postMessage({ command, postData: measured });
        sent = true;
      }
    };
    sync();
    const allImages = [...materialImages, ...stemImages, ...optionImages.flat()];
    if (!allImages.length) return;
    const observer = new ResizeObserver(sync);
    for (const image of allImages) observer.observe(image);
    observer.observe(container);
    container.addEventListener("load", sync, true);
    return () => {
      observer.disconnect();
      container.removeEventListener("load", sync, true);
    };
  }, [note, session, questionContainer]);
  React.useEffect(() => () => {
    if (session) vscode.postMessage({ command: "closeEditorPractice", postData: session });
  }, [session]);

  useVscodeMessage(({ command, data }) => {
    if (!session) return;
    if (command === "editorPracticeClosed" && data === session) onSessionChange(undefined);
    if (command !== "editorPracticeAction" || !note) return;
    const event = data as EditorPracticeAction;
    if (event.session !== session || event.index !== index) return;
    const { action } = event;
    if (action === "previous" || action === "next") onMove(action === "next" ? 1 : -1);
    if (action === "submit") onSubmit();
    if (typeof action === "number" && Number.isInteger(action) && note.options[action]) {
      if (note.multiple) {
        const selected = new Set(note.selected);
        if (selected.has(action)) selected.delete(action);
        else selected.add(action);
        onAnswer(normalizeChoice([...selected], true));
      } else {
        onAnswer(String(action));
      }
    }
  });

  return <>
    <Button icon={<CommentOutlined />} aria-pressed={enabled}
      title="同时保存为全局设置，下次行测练习会沿用"
      onClick={() => vscode.postMessage({ command: "updateSettings", postData: { editorPracticeEnabled: !enabled } })}>
      {enabled ? "关闭注释答题" : "在代码注释中答题"}
    </Button>
    {enabled && !session && <Button onClick={() => onSessionChange(crypto.randomUUID())}>
      重新打开本题注释
    </Button>}
  </>;
}
