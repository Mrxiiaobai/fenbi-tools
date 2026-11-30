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

interface Props {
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

export function EditorPracticeButton({ enabled, session, onSessionChange, item, material, index, total, onAnswer, onMove, onSubmit }: Props) {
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
  React.useEffect(() => {
    if (!note) return;
    const command = opened.current === session ? "updateEditorPractice" : "openEditorPractice";
    opened.current = session;
    vscode.postMessage({ command, postData: note });
  }, [note, session]);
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
