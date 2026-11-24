import * as React from "react";
import { Button, message } from "antd";
import { StarFilled, StarOutlined } from "@ant-design/icons";
import { getCategoryRouteConfig } from "../../shared/category";
import type { QuestionCollectionResult, QuestionItem, SetQuestionCollection } from "../../shared/types";
import { useVscodeMessage } from "../hooks/useVscodeMessage";
import { getVscodeApi } from "../utils/vscodeApi";

type Entry = { collected?: boolean; pending?: boolean };
const Collections = React.createContext<{
  routecs: string;
  profileIds: boolean;
  entries: Record<string, Entry>;
  update: (questionKey: string, routecs: string, collected: boolean) => void;
} | null>(null);

const entryKey = (routecs: string, questionKey: string) => JSON.stringify([routecs, questionKey]);

export const QuestionCollections = ({ category, profileIds = false, children }: { category?: string; profileIds?: boolean; children: React.ReactNode }) => {
  const [entries, setEntries] = React.useState<Record<string, Entry>>({});
  const pending = React.useRef(new Map<string, string>());
  const [notice, holder] = message.useMessage();

  const update = (questionKey: string, routecs: string, collected: boolean) => {
    const key = entryKey(routecs, questionKey);
    if (pending.current.has(key)) return;
    const requestId = crypto.randomUUID();
    pending.current.set(key, requestId);
    setEntries(previous => ({ ...previous, [key]: { ...previous[key], pending: true } }));
    const postData: SetQuestionCollection = { questionKey, routecs, collected, requestId, profileId: profileIds };
    getVscodeApi().postMessage({ command: "setQuestionCollection", postData });
  };

  useVscodeMessage(({ command, data }) => {
    if (command !== "questionCollectionResult") return;
    const result = data as QuestionCollectionResult;
    const key = entryKey(result.routecs, result.questionKey);
    if (pending.current.get(key) !== result.requestId) return;
    pending.current.delete(key);
    setEntries(previous => ({ ...previous, [key]: result.error
      ? { ...previous[key], pending: false }
      : { collected: result.collected } }));
    if (result.error) void notice.error(result.error);
  });

  return (
    <Collections.Provider value={{ routecs: getCategoryRouteConfig(category).tikuPrefix, profileIds, entries, update }}>
      {holder}{children}
    </Collections.Provider>
  );
};

export const QuestionCollectionButton = ({ question, disabled }: { question: QuestionItem; disabled?: boolean }) => {
  const context = React.useContext(Collections);
  const identity = context?.profileIds ? question.id : question.globalId;
  if (!context || identity == null || identity === "" || question.collectionState === "unsupported") return null;

  const questionKey = String(identity);
  const routecs = context.profileIds ? context.routecs : question.tikuPrefix || context.routecs;
  const entry = context.entries[entryKey(routecs, questionKey)];
  const collected = entry?.collected ?? (question.collectionState && question.collectionState === "collected");
  const label = collected ? "取消收藏" : collected === false ? "收藏此题" : "收藏此题（当前收藏状态未知）";
  return (
    <Button type="text" size="small" title={label} aria-label={label} aria-pressed={collected}
      icon={collected ? <StarFilled /> : <StarOutlined />} loading={entry?.pending}
      disabled={disabled || entry?.pending} onClick={() => context.update(questionKey, routecs, !collected)} />
  );
};
