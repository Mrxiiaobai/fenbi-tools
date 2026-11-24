import type { ExerciseResult, PaperCatalogPayload, PaperLabel, PastPaper, ShenlunPaperDocument, ShenlunPaperRequest } from "../shared/types";
import ajax from "./request";
import { applyCollectionStates, getCollectionStates } from "./service";

const tiku = "https://tiku.fenbi.com";
const query = (params: Record<string, string>, examCatId?: string) =>
  new URLSearchParams({ app: "web", kav: "125", av: "127", hav: "125", ...params, ...(examCatId ? { examcatid: examCatId } : {}) });

interface LabelNode extends PaperLabel {
  labelMeta?: { id?: number | string; name?: string };
  childrenLabels?: LabelNode[];
}

const toLabels = (nodes: LabelNode[]): PaperLabel[] => nodes.map(node => ({
  id: node.id ?? node.labelMeta?.id,
  name: node.name || node.labelMeta?.name,
  children: toLabels(node.childrenLabels ?? node.children ?? []),
})).filter(node => node.id != null && node.name);

export async function getShenlunCatalog(page: number, pageSize: number, labelId: string, examCatId?: string): Promise<PaperCatalogPayload> {
  if (!examCatId) {
    const current = await ajax<{ data?: { examCategoryId?: number } }>("GET", `${tiku}/activity/userexamcategory/getCurrent?${query({})}`)
      .catch(() => undefined);
    if (current?.data?.examCategoryId) examCatId = String(current.data.examCategoryId);
  }
  const endpoint = labelId === "0" ? "recommend" : "v2";
  const base = `${tiku}/api/shenlun`;
  const [labels, result] = await Promise.all([
    ajax<LabelNode[]>("GET", `${base}/subLabels/v2?${query({}, examCatId)}`),
    ajax<{ list?: PastPaper[]; pageInfo?: { totalItem?: number }; msg?: string }>("GET", `${base}/papers/${endpoint}?${query({ labelId, toPage: String(page - 1), pageSize: String(pageSize) }, examCatId)}`),
  ]);
  if (!Array.isArray(labels) || !Array.isArray(result?.list)) throw new Error(result?.msg || "申论试卷目录加载失败");
  return {
    examCatId, page, pageSize, total: result.pageInfo?.totalItem, hasMore: result.list.length === pageSize,
    labels: [{ id: "0", name: "推荐" }, ...toLabels(labels).filter(label => String(label.id) !== "0")],
    papers: result.list.map(paper => ({ ...paper, name: String(paper.content || paper.name || paper.paperName || paper.sheetName || "申论试卷") })),
  };
}

export async function getShenlunPaper({ key, paperId, checkId, examCatId }: ShenlunPaperRequest) {
  if (!key || !paperId || !checkId) throw new Error("缺少试卷查看信息，请返回刷新目录");
  const params = query({ format: "html", routecs: "shenlun", key, paperId, checkId }, examCatId);
  const result = await ajax<ExerciseResult>("GET", `${tiku}/combine/exercise/getPaperSolution?${params}`);
  const source = result?.data?.staticUrl;
  if (!source?.urls?.length) throw new Error(result?.msg || result?.message || "未获取到试卷内容地址");

  let lastError: unknown;
  for (const raw of source.urls) {
    try {
      const url = new URL(raw, tiku);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) continue;
      url.protocol = "https:";
      const authenticated = url.origin === tiku;
      if (!authenticated && !/\.(?:fbstatic\.cn|fenbi\.com)$/.test(url.hostname)) continue;
      if (source.type === 1) {
        const extra = authenticated ? query({ routecs: "shenlun", type: "1" }, examCatId) : new URLSearchParams({ routecs: "shenlun", type: "1" });
        extra.forEach((value, name) => url.searchParams.set(name, value));
      }
      const document = await ajax<ShenlunPaperDocument>("GET", url.href, undefined, authenticated ? undefined : { Cookie: "" });
      if (!Array.isArray(document?.solutions) || !document.solutions.length) throw new Error("试卷未返回题目");
      applyCollectionStates(document.solutions, await getCollectionStates(result.data.switchVO, "shenlun"));
      return document;
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error("未找到可用的试卷内容地址");
}
