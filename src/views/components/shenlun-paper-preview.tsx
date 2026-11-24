import * as React from "react";
import { Alert, Button, Spin } from "antd";
import type { PastPaper, ShenlunPaperDocument, ShenlunPaperRequest } from "../../shared/types";
import { useVscodeMessage } from "../hooks/useVscodeMessage";
import { getVscodeApi } from "../utils/vscodeApi";
import { QuestionCollections, QuestionCollectionButton } from "./question-collection";

const textTags = new Set("p br b strong i em u span div ul ol li table thead tbody tr th td sub sup blockquote".split(" "));
function paperNode(node: Node, index: number): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (!(node instanceof Element)) return null;
  const tag = node.tagName.toLowerCase();
  if (["style", "script", "iframe", "object"].includes(tag)) return null;
  if (tag === "img") {
    const src = (node.getAttribute("src") || "").replace(/^\/\//, "https://").replace(/^http:/, "https:");
    return /^https:\/\//i.test(src) ? <img key={index} src={src} alt={node.getAttribute("alt") || "试卷插图"} /> : null;
  }
  if (tag === "br") return <br key={index} />;
  return React.createElement(textTags.has(tag) ? tag : React.Fragment, { key: index }, Array.from(node.childNodes, paperNode));
}

function PaperText({ html }: { html?: string }) {
  const nodes = React.useMemo(() => {
    if (typeof html !== "string") return null;
    const body = new DOMParser().parseFromString(html, "text/html").body;
    return Array.from(body.childNodes, paperNode);
  }, [html]);
  return <div className="paper-prose">{nodes}</div>;
}

const sectionNames: Record<string, string> = { reference: "参考答案", demonstrate: "答题演示", zstz: "知识拓展" };

export function ShenlunPaperPreview({ item, examCatId, onBack }: { item: PastPaper; examCatId?: string; onBack: () => void }) {
  const [paper, setPaper] = React.useState<ShenlunPaperDocument>();
  const [error, setError] = React.useState("");
  const requestId = React.useRef("");
  const load = React.useCallback(() => {
    const payload: ShenlunPaperRequest = {
      paperId: String(item.id ?? item.paperId), key: item.combineKey, checkId: item.encodeCheckInfo,
      requestId: crypto.randomUUID(), examCatId,
    };
    requestId.current = payload.requestId;
    setError("");
    getVscodeApi().postMessage({ command: "getShenlunPaper", postData: payload });
  }, [item, examCatId]);
  useVscodeMessage(({ command, data }) => {
    if (command !== "shenlunPaper") return;
    const response = data as { requestId: string; paper?: ShenlunPaperDocument; message?: string };
    if (response.requestId !== requestId.current) return;
    setPaper(response.paper);
    setError(response.message || "");
  });
  React.useEffect(load, [load]);
  const openOfficial = () => {
    const params = new URLSearchParams({ routecs: "shenlun", checkId: item.encodeCheckInfo, paperId: String(item.id) });
    if (examCatId) params.set("examcatid", examCatId);
    const url = `https://spa.fenbi.com/ti/view/paper/${encodeURIComponent(item.combineKey)}?${params}`;
    getVscodeApi().postMessage({ command: "openInBrowser", postData: { url } });
  };
  return <div className="papers-page shenlun-paper">
    <Button onClick={onBack}>返回试卷列表</Button>
    <Button type="link" onClick={openOfficial}>在粉笔官网查看</Button>
    <h2>{item.name}</h2>
    {error ? <Alert type="error" message={error} action={<Button onClick={load}>重试</Button>} /> : !paper ? <Spin /> : <>
      {paper.materials?.map((material, index) => material?.content && <details key={material.globalId ?? index}>
        <summary>材料 {index + 1}</summary><PaperText html={material.content} />
      </details>)}
      <QuestionCollections category="shenlun">{paper.solutions.map((question, index) => <section key={question.globalId ?? question.id ?? index}>
        <header><h3>第 {index + 1} 题</h3><QuestionCollectionButton question={question} /></header><PaperText html={question.content} />
        {question.correctAnswer?.answer && !question.solutionAccessories?.some(part => part.label === "reference" && part.content) &&
          <details><summary>参考答案</summary><PaperText html={question.correctAnswer.answer} /></details>}
        {question.solution && <details><summary>解析</summary><PaperText html={question.solution} /></details>}
        {question.solutionAccessories?.map((part, order) => part.content && <details key={order}>
          <summary>{sectionNames[part.label] || part.label || "解析补充"}</summary><PaperText html={part.content} />
        </details>)}
      </section>)}</QuestionCollections>
    </>}
  </div>;
}
