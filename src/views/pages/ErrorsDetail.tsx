import * as React from "react";
import { SwapOutlined } from "@ant-design/icons";
import { getObjectiveResultStats } from "../../shared/resultStats";
import { LeaderboardResultStatus } from "../components/leaderboard-result";
import "../style/leaderboard.less";
import { Button, Modal, Pagination, Spin } from "antd";
import { RadioChangeEvent } from "antd/es/radio";
import { useLocation, useNavigate } from "react-router-dom";
import { groupByMaterialIndexesTo2DArray } from "../utils/analyze";
import {
  TMaterials,
  TQuestionItem,
  TSolutionData,
  TSolutionItem,
} from "../types";
import { QuestionItem } from "../components/question-item";
import { QuestionCollections } from "../components/question-collection";
import { ShenlunItem } from "../components/shenlun-item";
import CanvasDrawing from "../components/canvas-drawing";
import { getVscodeApi } from "../utils/vscodeApi";
import { isEssayCategory, SELECTENUM } from "../utils/constant";
import { useSetting } from "../components/hooks";
import { useVscodeMessage } from "../hooks/useVscodeMessage";
import { formatStudyTime, useStudyTimer } from "../hooks/useStudyTimer";

import "../style/detail.less";

const vscode = getVscodeApi();
const ERROR_PAGE_SIZE = 10;
let modalIs = false;

interface ErrorsDetailLocationState {
  category?: string;
  categoryId?: number | string;
  errorTotal?: number;
  errorPageSize?: number;
  fallbackQuestionIds?: Array<number | string>;
  title?: string;
}

const getQuestionKey = (item: TQuestionItem) => {
  return String(item.globalId || item.id || "");
};

const buildGroupMaterials = (
  group: Array<TQuestionItem | TSolutionItem>,
): TMaterials[] => {
  return group.map((q) => {
    const content = q.materialContent;
    if (content === undefined) return null;
    return content ? { content } : null;
  });
};

export const ErrorsDetail = ({ collection = false }: { collection?: boolean }) => {
  const [modal, contextHolder] = Modal.useModal();
  const [loading, setLoading] = React.useState(true);
  const [viewMode, setViewMode] = React.useState<"question" | "solution">(
    "question",
  );
  const [questionData, setQuestionData] = React.useState<TSolutionData>();
  const [solutionData, setSolutionData] = React.useState<TSolutionData>();
  const [currentPage, setCurrentPage] = React.useState(1);
  const [currentQuestionIds, setCurrentQuestionIds] = React.useState<
    Array<number | string>
  >([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = React.useState(0);
  const answerTimerRef = React.useRef(Date.now());
  const lastQuestionIdRef = React.useRef<number | string>();
  const pageLoadPausedTimerRef = React.useRef(false);
  const pausedAtRef = React.useRef<number | null>(null);
  const studyTimer = useStudyTimer();
  const [isPaused, setIsPaused] = React.useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const {
    category = SELECTENUM.XINGCE,
    categoryId,
    errorTotal = 0,
    errorPageSize = ERROR_PAGE_SIZE,
    fallbackQuestionIds,
    title = collection ? "我的收藏" : "我的错题",
  } = (location.state || {}) as ErrorsDetailLocationState;
  const [total, setTotal] = React.useState(errorTotal);
  const { setting, setSetting } = useSetting();
  const canUseSingleQuestionMode = !isEssayCategory(category);
  const singleQuestion = canUseSingleQuestionMode && setting.answerMode === "single";

  const loadPage = React.useCallback(
    (page: number) => {
      if (categoryId == null) {
        setLoading(false);
        modal.error({ title: "提示", content: "缺少知识点 ID" });
        return;
      }

      if (studyTimer.isRunning) {
        studyTimer.pause();
        pageLoadPausedTimerRef.current = true;
      }
      setLoading(true);
      setViewMode("question");
      setQuestionData(undefined);
      setSolutionData(undefined);
      setCurrentPage(page);
      setCurrentQuestionIndex(0);

      const questionId =
        lastQuestionIdRef.current ??
        questionData?.questions?.[currentQuestionIndex]?.globalId ??
        questionData?.questions?.[currentQuestionIndex]?.id;
      const elapsedMs = questionData
        ? Math.max(0, Date.now() - answerTimerRef.current)
        : 0;
      const time = Math.floor(elapsedMs / 1000);
      if (questionId != null && time > 0) {
        answerTimerRef.current += time * 1000;
        vscode.postMessage({
          command: "answer",
          postData: {
            category,
            exerciseId: questionData?.exerciseId,
            globalId: questionId,
            time,
          },
        });
      }

      vscode.postMessage({
        command: collection ? "getCollectionPracticeQuestion" : "getErrorPracticeQuestion",
        postData: {
          category,
          categoryId,
          page,
          limit: errorPageSize,
          total,
          fallbackQuestionIds,
        },
      });
    },
    [category, categoryId, collection, currentQuestionIndex, errorPageSize, fallbackQuestionIds, modal, questionData, studyTimer.isRunning, studyTimer.pause, total],
  );

  React.useEffect(() => {
    loadPage(1);
  }, []);

  const onBack = () => {
    studyTimer.destroy();
    pausedAtRef.current = null;
    setIsPaused(false);
    navigate(-1);
  };

  const onPause = () => {
    if (!studyTimer.isRunning) return;
    pausedAtRef.current = Date.now();
    studyTimer.pause();
    setIsPaused(true);
  };

  const onResume = () => {
    const pausedAt = pausedAtRef.current;
    if (pausedAt === null) return;

    answerTimerRef.current += Date.now() - pausedAt;
    pausedAtRef.current = null;
    studyTimer.resume();
    setIsPaused(false);
  };

  const getAnswerTime = React.useCallback(() => {
    const now = Date.now();
    const elapsedMs = Math.max(0, now - answerTimerRef.current);
    const time = Math.floor(elapsedMs / 1000);
    if (time > 0) answerTimerRef.current += time * 1000;
    return time;
  }, []);

  const onAnswerChange = (event: RadioChangeEvent, item: TQuestionItem) => {
    if (viewMode !== "question") return;

    lastQuestionIdRef.current = item.globalId ?? item.id;
    const time = getAnswerTime();

    setQuestionData((prev) => {
      if (!prev?.questions) return prev;

      return {
        ...prev,
        questions: prev.questions.map((question) => {
          if (getQuestionKey(question) !== getQuestionKey(item)) return question;

          return {
            ...question,
            answerTime: (question.answerTime ?? 0) + time,
            userAnswer: {
              type: 201,
              choice: String(event.target.value),
            },
          };
        }),
      };
    });

    vscode.postMessage({
      command: "answer",
      inc: Boolean(questionData?.combineKey),
      postData: {
        ...item,
        category,
        combineKey: questionData?.combineKey,
        exerciseId: questionData?.exerciseId,
        answer: event.target.value,
        time,
      },
    });

    if (singleQuestion) {
      setCurrentQuestionIndex((current) =>
        Math.min(current + 1, Math.max(questionEntries.length - 1, 0)),
      );
    }
  };

  const onSubmit = () => {
    modal.confirm({
      title: "确认提交",
      onOk: () => {
        const finalTime = getAnswerTime();
        const finalQuestion =
          lastQuestionIdRef.current ??
          questionData?.questions?.[currentQuestionIndex]?.globalId ??
          questionData?.questions?.[currentQuestionIndex]?.id ??
          questionData?.questions?.[0]?.globalId ??
          questionData?.questions?.[0]?.id;
        const totalTime = studyTimer.getElapsedSeconds();
        if (collection) {
          if (finalQuestion != null && finalTime > 0) {
            vscode.postMessage({
              command: "answer",
              postData: {
                category,
                exerciseId: questionData?.exerciseId,
                globalId: finalQuestion,
                time: finalTime,
              },
            });
          }
          if (questionData?.solutions) {
            showSolution({
              ...questionData,
              totalTime,
              leaderboardCompletedAt: new Date().toISOString(),
            });
          }
          return;
        }
        studyTimer.destroy();
        pausedAtRef.current = null;
        setIsPaused(false);
        setLoading(true);
        vscode.postMessage({
          command: "getErrorPracticeSolution",
          postData: {
            category,
            categoryId,
            questionIds: currentQuestionIds,
            page: currentPage,
            limit: errorPageSize,
            total,
            leaderboardSubmissionId: questionData?.leaderboardSubmissionId,
            completedAt: new Date().toISOString(),
            totalTime,
            time: finalTime,
            exerciseId: questionData?.exerciseId,
            questionId: finalQuestion,
          },
        });
      },
    });
  };

  useVscodeMessage((message) => {
    const questionCommand = collection ? "collectionPracticeQuestion" : "errorPracticeQuestion";
    if ([questionCommand, "message"].includes(message.command) || (!collection && message.command === "errorPracticeSolution")) setLoading(false);

    if (message.command === "message") {
      if (pageLoadPausedTimerRef.current) {
        pageLoadPausedTimerRef.current = false;
        studyTimer.resume();
      }
      if (modalIs) return;
      modal.error({
        title: "提示",
        content: (message.data as { message?: string })?.message || "",
        onOk: () => {
          modalIs = false;
        },
      });
      modalIs = true;
    }

    if (message.command === questionCommand) {
      const data = message.data as TSolutionData;
      const pagination = data.errorPagination || {};
      setQuestionData(data);
      setSolutionData(undefined);
      setViewMode("question");
      setCurrentQuestionIds(pagination.questionIds || []);
      setCurrentQuestionIndex(0);
      lastQuestionIdRef.current = undefined;
      setTotal(Number(pagination.total) || data.questionCount || 0);
      setCurrentPage(Number(pagination.page) || currentPage);
      answerTimerRef.current = Date.now();
      if (pageLoadPausedTimerRef.current) {
        pageLoadPausedTimerRef.current = false;
        studyTimer.resume();
      } else {
        studyTimer.start();
      }
    }

    if (!collection && message.command === "errorPracticeSolution") showSolution(message.data as TSolutionData);
  });

  function showSolution(data: TSolutionData) {
    const attempts = new Map(
      (questionData?.questions || []).map((item) => [getQuestionKey(item), item]),
    );
    const solutionsWithUserAnswers = (data.solutions || []).map((item) => {
      const attempt = attempts.get(getQuestionKey(item));
      return { ...item, userAnswer: attempt?.userAnswer, answerTime: attempt?.answerTime };
    });
    const { correctCount } = getObjectiveResultStats(solutionsWithUserAnswers);

    if (!collection) {
      const correctQuestionIds = solutionsWithUserAnswers
        .filter((item) => getObjectiveResultStats([item]).correctCount === 1)
        .map((item) => getQuestionKey(item))
        .filter(Boolean);

      if (correctQuestionIds.length) {
        vscode.postMessage({
          command: "removeErrorQuestions",
          postData: {
            category,
            questionIds: correctQuestionIds,
          },
        });
      }

    }
    studyTimer.destroy();
    pausedAtRef.current = null;
    setIsPaused(false);
    setViewMode("solution");
    setSolutionData({
      ...data,
      solutions: solutionsWithUserAnswers,
      correctCount,
      questionCount: solutionsWithUserAnswers.length,
    });
  }

  const questions = groupByMaterialIndexesTo2DArray(
    questionData?.questions || [],
  );
  const solutions = groupByMaterialIndexesTo2DArray(
    solutionData?.solutions || [],
  );
  const list = viewMode === "question" ? questions : solutions;

  const questionEntries = canUseSingleQuestionMode
    ? questions.flatMap((group) =>
        group.map((item) => {
          const materialIndex = item.materialIndexes?.[0];
          const material = item.materialContent
            ? { content: item.materialContent }
            : typeof materialIndex === "number"
              ? questionData?.materials?.[materialIndex]
              : undefined;
          return {
            item,
            materials: material?.content ? [material] : [],
          };
        }),
      )
    : [];
  const currentQuestion = questionEntries[currentQuestionIndex];

  const toggleAnswerMode = () => {
    const nextMode = singleQuestion ? "all" : "single";
    if (nextMode === "single") setCurrentQuestionIndex(0);
    setSetting((prev) => ({ ...prev, answerMode: nextMode }));
    vscode.postMessage({
      command: "updateSettings",
      postData: { answerMode: nextMode },
    });
  };

  const moveQuestion = (offset: number) => {
    setCurrentQuestionIndex((current) =>
      Math.min(
        Math.max(current + offset, 0),
        Math.max(questionEntries.length - 1, 0),
      ),
    );
  };

  React.useEffect(() => {
    if (viewMode !== "question" || !singleQuestion) return;
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [singleQuestion, currentQuestionIndex, viewMode]);

  React.useLayoutEffect(() => {
    if (viewMode === "solution") window.scrollTo(0, 0);
  }, [viewMode]);

  const displayGroups =
    viewMode === "question" && singleQuestion
      ? currentQuestion
        ? [
            {
              items: [currentQuestion.item],
              materials: currentQuestion.materials,
              questionNumberOffset:
                (currentPage - 1) * errorPageSize + currentQuestionIndex,
              index: 0,
              key: `single-${currentQuestionIndex}`,
            },
          ]
        : []
      : list.map((items, index) => ({
          items,
          materials: isEssayCategory(category)
            ? viewMode === "question"
              ? questionData?.materials || []
              : solutionData?.materials || []
            : buildGroupMaterials(items),
          questionNumberOffset: (currentPage - 1) * errorPageSize,
          index,
          key: `${viewMode}-${currentPage}-${index}`,
        }));

  return (
    <div className="detail_page">
      <Spin tip="loading..." spinning={loading}>
        <div className="question-container">
          <div className="top-bar">
            <Button type="text" onClick={onBack}>
              返回上一页
            </Button>
            {studyTimer.isStarted && viewMode === "question" && (
              <Button
                className="study-timer-button"
                type="text"
                onClick={onPause}
                disabled={isPaused || loading}
                aria-label="暂停计时"
              >
                {formatStudyTime(studyTimer.elapsedSeconds)}
              </Button>
            )}
            {viewMode === "question" && (
              <Button
                type="primary"
                style={{ borderColor: "white" }}
                onClick={onSubmit}
              >
                交卷
              </Button>
            )}
          </div>

          <div>{title}</div>
          {viewMode === "question" && canUseSingleQuestionMode && (
            <div className="answer-mode-row">
              <Button
                icon={<SwapOutlined aria-hidden="true" />}
                title={singleQuestion ? "切换为整页答题" : "切换为逐题答题"}
                onClick={toggleAnswerMode}
                disabled={loading || isPaused || !questionEntries.length}
              >
                答题模式：{singleQuestion ? "逐题答题" : "整页答题"}
              </Button>
            </div>
          )}
          {viewMode === "solution" && (
            <div className="answer-summary">
              答对题目数：{solutionData?.correctCount} /{" "}
              {solutionData?.questionCount}
              {solutionData?.totalTime !== undefined && (
                <span> · 总用时：{formatStudyTime(solutionData.totalTime)}</span>
              )}
              {solutionData?.difficulty !== undefined && (
                <span> · 难度：{solutionData.difficulty}</span>
              )}
            </div>
          )}
          {viewMode === "solution" && (
            <LeaderboardResultStatus key={solutionData?.leaderboardSubmissionId} data={solutionData} />
          )}

          <div style={{ height: "10px" }}></div>

          <QuestionCollections category={category} profileIds={collection}>
            {displayGroups.map((group) => {
              if (isEssayCategory(category)) {
                return (
                  <ShenlunItem
                    key={group.key}
                    onChange={(text, item) => {
                      lastQuestionIdRef.current = item.globalId ?? item.id;
                      vscode.postMessage({
                        command: "answer",
                        inc: true,
                        postData: {
                          ...item,
                          category,
                          combineKey: questionData?.combineKey,
                          exerciseId: questionData?.exerciseId,
                          answer: text,
                          time: getAnswerTime(),
                        },
                      });
                    }}
                    data={group.items}
                    index={group.index}
                    materials={group.materials}
                    disabled={isPaused}
                  />
                );
              }

              return (
                <QuestionItem
                  showSolution={viewMode === "solution"}
                  key={group.key}
                  onChange={onAnswerChange}
                  controlled={viewMode === "question"}
                  data={group.items}
                  index={group.index}
                  materials={group.materials}
                  disabled={isPaused}
                  questionNumberOffset={group.questionNumberOffset}
                />
              );
            })}
          </QuestionCollections>

          {viewMode === "question" &&
            singleQuestion &&
            questionEntries.length > 0 && (
              <div className="single-question-navigation">
                <Button
                  onClick={() => moveQuestion(-1)}
                  disabled={loading || isPaused || currentQuestionIndex === 0}
                >
                  上一题
                </Button>
                <span>
                  {currentQuestionIndex + 1} / {questionEntries.length}
                </span>
                <Button
                  onClick={() => moveQuestion(1)}
                  disabled={
                    loading ||
                    isPaused ||
                    currentQuestionIndex >= questionEntries.length - 1
                  }
                >
                  下一题
                </Button>
              </div>
            )}

          {viewMode === "question" && (
            <Button
              type="primary"
              style={{ borderColor: "white" }}
              onClick={onSubmit}
            >
              交卷
            </Button>
          )}

          {total > errorPageSize && (
            <div className="error-practice-pagination">
              <Pagination
                size="small"
                current={currentPage}
                pageSize={errorPageSize}
                total={total}
                disabled={isPaused}
                showSizeChanger={false}
                onChange={loadPage}
              />
            </div>
          )}

          <CanvasDrawing shortcutsEnabled={!loading && !isPaused} />
        </div>
      </Spin>

      {contextHolder}
      <Modal
        open={isPaused}
        centered
        closable={false}
        maskClosable={false}
        keyboard={false}
        title="做题已暂停"
        footer={
          <Button type="primary" onClick={onResume}>
            继续做题
          </Button>
        }
      >
        <div>计时已暂停，继续后可以恢复答题。</div>
      </Modal>
    </div>
  );
};
