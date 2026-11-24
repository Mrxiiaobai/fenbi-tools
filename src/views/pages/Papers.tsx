import * as React from "react";
import { ArrowLeftOutlined, FileTextOutlined } from "@ant-design/icons";
import { Alert, Button, Empty, Pagination, Radio, Spin, message } from "antd";
import { ShenlunPaperPreview } from "../components/shenlun-paper-preview";
import { useLocation, useNavigate } from "react-router-dom";
import { useSetting } from "../components/hooks";
import { useVscodeMessage } from "../hooks/useVscodeMessage";
import { getVscodeApi } from "../utils/vscodeApi";
import { PaperCatalogPayload, PaperLabel, PastPaper } from "../types";
import "../style/papers.less";

const vscode = getVscodeApi();
const PAGE_SIZE = 12;

interface PapersLocationState {
  category?: string;
}

const getPaperId = (paper: PastPaper) => paper.paperId ?? paper.id;

const getPaperName = (paper: PastPaper) => {
  return paper.name || paper.title || String(paper.paperName || "历年试卷");
};

const getPaperMeta = (paper: PastPaper) => {
  const parts = [paper.year && `${paper.year}年`, paper.province || paper.area];
  const count = paper.questionCount ?? paper.count;
  if (count) parts.push(`${count}题`);
  return parts.filter(Boolean).join(" · ");
};

const normalizeLabels = (labels: PaperLabel[]) => {
  const seen = new Set<string>();
  return [{ id: "", name: "全部" }, ...labels].filter((label) => {
    const id = String(label.id ?? "");
    if (!label.name || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

export const Papers = () => {
  const [messageApi, messageHolder] = message.useMessage();
  const { setting } = useSetting();
  const location = useLocation();
  const navigate = useNavigate();
  const category =
    ((location.state || {}) as PapersLocationState).category ||
    setting.categoryId ||
    "xingce";
  const [catalog, setCatalog] = React.useState<PaperCatalogPayload>({
    labels: [],
    papers: [],
    page: 1,
    pageSize: PAGE_SIZE,
  });
  const [labelPath, setLabelPath] = React.useState<string[]>([category === "shenlun" ? "0" : ""]);
  const selectedLabel = labelPath[labelPath.length - 1];
  const [preview, setPreview] = React.useState<PastPaper>();
  const [error, setError] = React.useState("");
  const request = React.useRef({ id: "", page: 1, label: "" });
  const examCatId = React.useRef<string>();
  const shenlun = category === "shenlun";
  const pageSize = shenlun ? 15 : PAGE_SIZE;
  const [loading, setLoading] = React.useState(true);

  const requestCatalog = React.useCallback(
    (page: number, labelId: string) => {
      const requestId = crypto.randomUUID();
      request.current = { id: requestId, page, label: labelId };
      setError("");
      setLoading(true);
      vscode.postMessage({
        command: "getPaperCatalog",
        postData: {
          category,
          page,
          pageSize, requestId, examCatId: examCatId.current,
          labelId,
        },
      });
    },
    [category, pageSize],
  );

  React.useEffect(() => {
    const first = shenlun ? "0" : "";
    setLabelPath([first]);
    examCatId.current = undefined;
    requestCatalog(1, first);
  }, [requestCatalog, shenlun]);

  useVscodeMessage(
    React.useCallback(
      (incoming) => {
        if (!["paperCatalog", "paperCatalogError"].includes(incoming.command)) return;
        const data = incoming.data as PaperCatalogPayload & { message?: string };
        if (data.requestId !== request.current.id) return;
        if (incoming.command === "paperCatalog") {
          setCatalog(data);
          examCatId.current = data.examCatId;
          setLoading(false);
        }
        if (incoming.command === "paperCatalogError") {
          setError(data.message || "试卷加载失败");
          setLoading(false);
        }
      },
      [],
    ),
  );

  const labelGroups: PaperLabel[][] = [shenlun ? catalog.labels : normalizeLabels(catalog.labels)];
  if (shenlun) {
    for (const [level, id] of labelPath.entries()) {
      const children = labelGroups[level].find(label => String(label.id) === id)?.children;
      if (!children?.length) break;
      labelGroups.push(children);
    }
  }

  const selectLabel = (level: number, id: string) => {
    const path = [...labelPath.slice(0, level), id];
    let label = labelGroups[level].find(option => String(option.id) === id);
    while (shenlun && label?.children?.length) {
      label = label.children[0];
      path.push(String(label.id));
    }
    setLabelPath(path);
    requestCatalog(1, path[path.length - 1]);
  };
  const hasTotal = typeof catalog.total === "number";
  const total = hasTotal
    ? catalog.total || 0
    : catalog.hasMore
      ? catalog.page * pageSize + 1
      : (catalog.page - 1) * pageSize + catalog.papers.length;

  const startPaper = (paper: PastPaper) => {
    if (shenlun) {
      if (paper.id == null || !paper.combineKey || !paper.encodeCheckInfo) {
        messageApi.info("缺少试卷查看信息，请刷新目录后重试");
        return;
      }
      setPreview(paper);
      return;
    }
    const paperId = getPaperId(paper);
    if (!paperId) {
      messageApi.info("缺少试卷 ID，无法开始答题");
      return;
    }
    navigate("/detail", {
      state: {
        category,
        mode: "real",
        paperId,
        paperTitle: getPaperName(paper),
      },
    });
  };

  if (preview) return <ShenlunPaperPreview item={preview} examCatId={examCatId.current} onBack={() => setPreview(undefined)} />;

  return (
    <div className="papers-page">
      {messageHolder}
      <div className="papers-header">
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate(-1)}
        >
          返回首页
        </Button>
        <div>
          <h2>历年试卷</h2>
          <p>{shenlun ? "从推荐或分类中选择试卷，查看申论材料、题目和解析。" : "按年份和地区选择整套试卷，进入后按真实考试顺序作答。"}</p>
        </div>
      </div>

      {labelGroups.map((labels, level) => {
        const title = level === 0 ? "试卷分类" : `${labelGroups[level - 1].find(label => String(label.id) === labelPath[level - 1])?.name}分类`;
        return (
          <div className="papers-filter" key={level}>
            <span className="papers-filter-label">{title}</span>
            <Radio.Group
              aria-label={title}
              value={labelPath[level]}
              optionType="button"
              buttonStyle="solid"
              options={labels.map(label => ({ label: label.name, value: String(label.id) }))}
              onChange={event => selectLabel(level, event.target.value)}
            />
          </div>
        );
      })}

      <Spin spinning={loading} tip="加载试卷中...">
        {error ? <Alert type="error" message={error} action={<Button onClick={() => requestCatalog(request.current.page, request.current.label)}>重试</Button>} /> : catalog.papers.length > 0 ? (
          <div className="paper-grid">
            {catalog.papers.map((paper, index) => (
              <article className="paper-card" key={String(getPaperId(paper) || index)}>
                <div className="paper-card-icon">
                  <FileTextOutlined />
                </div>
                <div className="paper-card-body">
                  <h3>{getPaperName(paper)}</h3>
                  <p>{getPaperMeta(paper) || "整套试卷"}</p>
                </div>
                <Button type="primary" onClick={() => startPaper(paper)}>
                  {shenlun ? "查看试卷" : "开始答题"}
                </Button>
              </article>
            ))}
          </div>
        ) : (
          !loading && <Empty description="暂无符合条件的试卷" />
        )}
      </Spin>

      {!error && total > pageSize && (
        <div className="papers-pagination">
          <Pagination
            current={catalog.page || 1}
            pageSize={pageSize}
            total={total}
            showSizeChanger={false}
            onChange={(page) => requestCatalog(page, selectedLabel)}
          />
        </div>
      )}
    </div>
  );
};
