import * as React from "react";
import { SwapOutlined } from "@ant-design/icons";
import { LeaderboardResultStatus } from "../components/leaderboard-result";
import "../style/leaderboard.less";
import { Button, Spin, Modal } from "antd";
import { EditorPracticeButton } from "../components/editor-practice-button";
import { groupByMaterialIndexesTo2DArray } from "../utils/analyze";
import {
  TQuestionData,
  TQuestionItem,
  TSolutionData,
  TSolutionItem,
} from "../types";
import { QuestionItem } from "../components/question-item";
import { QuestionCollections } from "../components/question-collection";
import { useNavigate, useLocation } from "react-router-dom";
import { useSetting } from "../components/hooks";

import { getVscodeApi } from "../utils/vscodeApi";
import { ShenlunItem } from "../components/shenlun-item";

import CanvasDrawing from "../components/canvas-drawing";
import "../style/detail.less";
import { isEssayCategory, SELECTENUM } from "../utils/constant";
import { useVscodeMessage } from "../hooks/useVscodeMessage";
import { formatStudyTime, useStudyTimer } from "../hooks/useStudyTimer";

const vscode = getVscodeApi();
let modalIs = false;

interface DetailLocationState {
  id?: number;
  paperId?: number | string;
  paperTitle?: string;
  type?: number;
  combineKey?: string;
  mode?: "quick" | "smart" | "real";
  smartYearScope?: number;
}

export const Detail = () => {
  const [modal, contextHolder] = Modal.useModal();
  const [isFirst, setFirst] = React.useState(false);
  const [startTime, setStartTime] = React.useState(0);
  const answerTimerRef = React.useRef(Date.now());
  const lastQuestionIdRef = React.useRef<number | string>();
  const pausedAtRef = React.useRef<number | null>(null);
  const studyTimer = useStudyTimer();
  const [isPaused, setIsPaused] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  const [page, setPage] = React.useState<number>(1);
  const [editorSession, setEditorSession] = React.useState<string>();
  const questionContainer = React.useRef<HTMLDivElement>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = React.useState(0);
  const [questionData, setQuestionData] = React.useState<TQuestionData>();
  const [solutionData, setSolutionData] = React.useState<TSolutionData>();
  const { setting, setSetting } = useSetting();
  const canUseSingleQuestionMode = !isEssayCategory(setting.categoryId);
  const singleQuestion = canUseSingleQuestionMode && (Boolean(editorSession) || setting.answerMode === "single");

  const navigate = useNavigate();
  const location = useLocation();
  const {
    id,
    paperId,
    paperTitle,
    type = 1,
    combineKey: defaultCombineKey = "",
    mode,
    smartYearScope,
  } =
    ((location.state || {}) as DetailLocationState);
  const [combineKey, setCombineKey] = React.useState(defaultCombineKey);

  React.useEffect(() => {
    getQuestion({
      category: setting.categoryId,
      id,
      paperId,
      combineKey,
      type,
      mode,
      smartYearScope,
    });
  }, []);

  React.useEffect(() => {
    if (isFirst) return;
    if ((questionData?.questions || []).length > 0) {
      const now = Date.now();
      setFirst(true);
      setStartTime(now);
      answerTimerRef.current = now;
      studyTimer.start();
    }
  }, [questionData?.questions, isFirst, studyTimer.start]);

  const getAnswerTime = React.useCallback(() => {
    const now = Date.now();
    const elapsedMs = Math.max(0, now - answerTimerRef.current);
    const time = Math.floor(elapsedMs / 1000);
    if (time > 0) answerTimerRef.current += time * 1000;
    return time;
  }, []);

  const getQuestion = ({
    category,
    id,
    paperId,
    combineKey,
    type = 1,
    mode,
    smartYearScope,
  }: {
    category?: string;
    id?: number;
    paperId?: number | string;
    combineKey?: string | null;
    type?: number;
    mode?: "quick" | "smart" | "real";
    smartYearScope?: number;
  }) => {
    setLoading(true);
    if (mode === "real") {
      vscode.postMessage({
        command: "getRealQuestion",
        postData: { category, paperId },
      });
      return;
    }
    if (mode === "smart") {
      vscode.postMessage({
        command: "getSmartQuestion",
        postData: { category, combineKey, yearScope: smartYearScope },
      });
      return;
    }
    if (mode === "quick" || type == 2) {
      vscode.postMessage({
        command: "getQuickQuestion",
        postData: { category, combineKey },
      });
      return;
    }
    vscode.postMessage({
      command: "getQuestion",
      postData: { category, id, combineKey },
    });
  };

  const onBack = () => {
    studyTimer.destroy();
    pausedAtRef.current = null;
    setIsPaused(false);
    navigate(-1);
  };

  const onPause = () => {
    if (!studyTimer.isRunning) return;
    setEditorSession(undefined);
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

  const answerChoice = (value: string | number, item: TQuestionItem, advance: boolean) => {
    lastQuestionIdRef.current = item.globalId ?? item.id;
    if (page === 1) {
      const questionKey = String(item.globalId || item.id || "");
      setQuestionData((prev) => {
        if (!prev?.questions) return prev;
        return {
          ...prev,
          questions: prev.questions.map((question) => {
            const currentKey = String(question.globalId || question.id || "");
            if (currentKey !== questionKey) return question;
            return {
              ...question,
              userAnswer: {
                ...question.userAnswer,
                type: 201,
                choice: String(value),
              },
            };
          }),
        };
      });
      if (advance && item.type !== 2) {
        setCurrentQuestionIndex((current) =>
          Math.min(
            current + 1,
            Math.max((questionData?.questions?.length || 1) - 1, 0),
          ),
        );
      }
    }
    vscode.postMessage({
      command: "answer",
      inc: true,
      postData: {
        ...item,
        startTime: startTime,
        time: getAnswerTime(),
        combineKey: combineKey,
        category: setting.categoryId,
        answer: value,
        exerciseId: questionData?.exerciseId,
      },
    });
  };

  const onShenlunChange = (text: string, item: TQuestionItem | TSolutionItem) => {
    lastQuestionIdRef.current = item.globalId ?? item.id;
    vscode.postMessage({
      command: "answer",
      inc: true,
      postData: {
        ...item,
        startTime: startTime,
        time: getAnswerTime(),
        combineKey: combineKey,
        category: setting.categoryId,
        answer: text,
        exerciseId: questionData?.exerciseId,
      },
    });
  };

  const submit = () => {
    setEditorSession(undefined);
    const finalTime = getAnswerTime();
    const finalQuestion =
      lastQuestionIdRef.current ??
      questionData?.questions?.[currentQuestionIndex]?.globalId ??
      questionData?.questions?.[currentQuestionIndex]?.id ??
      questionData?.questions?.[0]?.globalId ??
      questionData?.questions?.[0]?.id;
    const totalTime = studyTimer.getElapsedSeconds();
    studyTimer.destroy();
    pausedAtRef.current = null;
    setIsPaused(false);
    setLoading(true);
    vscode.postMessage({
      command: "submit",
      postData: {
        startTime: startTime,
        combineKey: combineKey,
        category: setting.categoryId,
        totalTime,
        time: finalTime,
        exerciseId: questionData?.exerciseId,
        questionId: finalQuestion,
        difficulty: questionData?.difficulty,
      },
    });
  };

  const onSubmit = () => {
    modal.confirm({ title: "确认提交", onOk: submit });
  };

  const questions = groupByMaterialIndexesTo2DArray(
    questionData?.questions || [],
  );

  const solutions = groupByMaterialIndexesTo2DArray(
    solutionData?.solutions || [],
  );

  const onJump = () => {
    vscode.postMessage({
      command: "jumpFenbi",
      postData: {
        category: setting.categoryId,
        exerciseId: questionData?.exerciseId,
      },
    });
  };

  const list: Array<TQuestionItem[] | TSolutionItem[]> =
    page === 1 ? questions : solutions;

  const questionEntries = canUseSingleQuestionMode
    ? questions.flatMap((group, groupIndex) =>
        group.map((item) => {
          const material = item.materialContent
            ? { content: item.materialContent }
            : questionData?.materials?.[groupIndex];
          return {
            item,
            materials: material === undefined ? [] : [material],
          };
        }),
      )
    : [];
  const currentQuestion = questionEntries[currentQuestionIndex];
  const editorExercise = page === 1 && setting.categoryId === SELECTENUM.XINGCE &&
    currentQuestion && !loading && !isPaused ? combineKey : undefined;
  React.useEffect(() => {
    // A failed or interrupted session can be retried manually without losing the preference.
    setEditorSession(editorExercise && setting.editorPracticeEnabled ? crypto.randomUUID() : undefined);
  }, [editorExercise, setting.editorPracticeEnabled]);
  const displayGroups =
    page === 1 && singleQuestion
      ? currentQuestion
        ? [
            {
              items: [currentQuestion.item],
              materials: currentQuestion.materials,
              questionNumberOffset: currentQuestionIndex,
              index: 0,
              key: `single-${currentQuestionIndex}`,
            },
          ]
        : []
      : list.map((items, index) => ({
          items,
          materials: questionData?.materials || [],
          questionNumberOffset: 0,
          index,
          key: `${page}-${index}`,
        }));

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
    if (page !== 1 || !singleQuestion) return;
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [singleQuestion, currentQuestionIndex, page]);

  React.useLayoutEffect(() => {
    if (page === 2) window.scrollTo(0, 0);
  }, [page]);

  useVscodeMessage((message) => {
    if (["getQuestion", "solution", "message"].includes(message.command)) setLoading(false);

    if (message.command === "getQuestion") {
      const data = message.data as TQuestionData;
      setEditorSession(undefined);
      lastQuestionIdRef.current = undefined;
      setQuestionData(data);
      setCombineKey(data.combineKey || "");
      setCurrentQuestionIndex(0);
    }
    if (message.command === "message") {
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
    if (message.command === "solution") {
      studyTimer.destroy();
      pausedAtRef.current = null;
      setIsPaused(false);
      setPage(2);
      setSolutionData(message.data as TSolutionData);
    }
  });

  return (
    <div className="detail_page">
      <Spin tip="loading..." spinning={loading}>
        <div className="question-container" ref={questionContainer}>
          <div className="top-bar">
            <Button type="text" onClick={onBack}>
              返回上一页
            </Button>
            {studyTimer.isStarted && page === 1 && (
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
            {page == 1 && (
              <>
                <Button
                  type="primary"
                  style={{ borderColor: "white" }}
                  onClick={onSubmit}
                >
                  交卷
                </Button>
              </>
            )}

            {page == 2 && <Button onClick={onJump}>跳转粉笔网址</Button>}
          </div>
          {mode === "real" && paperTitle && (
            <div className="paper-answer-title">{paperTitle}</div>
          )}
          {page === 1 && canUseSingleQuestionMode && (
            <div className="answer-mode-row">
              <Button
                icon={<SwapOutlined aria-hidden="true" />}
                title={editorSession ? "注释答题期间使用逐题模式" : singleQuestion ? "切换为整页答题" : "切换为逐题答题"}
                onClick={toggleAnswerMode}
                disabled={Boolean(editorSession) || loading || isPaused || !questionEntries.length}
              >
                答题模式：{singleQuestion ? "逐题答题" : "整页答题"}
              </Button>
              {editorExercise && (
                <EditorPracticeButton key={combineKey}
                  enabled={Boolean(setting.editorPracticeEnabled)}
                  session={editorSession} onSessionChange={setEditorSession}
                  questionContainer={questionContainer}
                  item={currentQuestion.item}
                  material={currentQuestion.materials[0]?.content}
                  index={currentQuestionIndex} total={questionEntries.length}
                  onAnswer={value => answerChoice(value, currentQuestion.item, true)}
                  onMove={moveQuestion} onSubmit={submit}
                />
              )}
            </div>
          )}
          {page == 2 && (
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
          {page === 2 && (
            <LeaderboardResultStatus key={solutionData?.leaderboardSubmissionId} data={solutionData} />
          )}

          <div style={{ height: "10px" }}></div>

          <QuestionCollections category={setting.categoryId}>
            {displayGroups.map((group) => {
              if (isEssayCategory(setting.categoryId)) {
                return (
                  <ShenlunItem
                    key={group.key}
                    onChange={onShenlunChange}
                    data={group.items}
                    index={group.index}
                    materials={group.materials}
                    disabled={isPaused}
                  />
                );
              }
              return (
                <QuestionItem
                  showSolution={page === 2}
                  key={group.key}
                  onChange={(event, item) => answerChoice(event.target.value, item, singleQuestion)}
                  controlled={page === 1}
                  data={group.items}
                  index={group.index}
                  materials={group.materials}
                  questionNumberOffset={group.questionNumberOffset}
                  disabled={isPaused}
                />
              );
            })}
          </QuestionCollections>

          {page === 1 &&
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

          <CanvasDrawing shortcutsEnabled={!loading && !isPaused} />

          {page == 1 && (
            <Button
              type="primary"
              style={{ borderColor: "white" }}
              onClick={onSubmit}
            >
              交卷
            </Button>
          )}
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
