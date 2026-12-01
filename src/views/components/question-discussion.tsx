import * as React from "react";
import { Button } from "antd";
import type {
  DiscussionComment, DiscussionListRequest, DiscussionPage, DiscussionPostRequest, QuestionDiscussionTarget,
} from "../../shared/discussion";
import { replyTargetType } from "../../shared/discussion";
import { useVscodeMessage } from "../hooks/useVscodeMessage";
import { getVscodeApi } from "../utils/vscodeApi";

type Reply = { rootId: string; commentId: string; name: string };

function useDiscussionRequest(onSuccess: (page?: DiscussionPage) => void) {
  const pending = React.useRef<string>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  useVscodeMessage(({ command, data }) => {
    if (command !== "discussionResult" || !pending.current) return;
    const result = data as { requestId: string; page?: DiscussionPage; error?: string };
    if (result.requestId !== pending.current) return;
    pending.current = undefined;
    setBusy(false);
    if (result.error) setError(result.error);
    else onSuccess(result.page);
  });

  const send = React.useCallback((request: DiscussionListRequest | DiscussionPostRequest) => {
    if (pending.current) return;
    pending.current = crypto.randomUUID();
    setBusy(true);
    setError("");
    getVscodeApi().postMessage({
      command: "text" in request ? "postDiscussion" : "getDiscussionPage",
      postData: { ...request, requestId: pending.current },
    });
  }, []);
  return { busy, error, send };
}

interface DiscussionListProps {
  targetId: string;
  targetType: number;
  parent?: DiscussionComment;
  onReply?: (reply: Reply) => void;
}

function DiscussionList({ targetId, targetType, parent, onReply }: DiscussionListProps) {
  const [comments, setComments] = React.useState(parent?.childComments || []);
  const [cursor, setCursor] = React.useState<number | undefined>(() => {
    if (parent && comments.length >= (parent.childCommentNum || 0)) return;
    return comments[comments.length - 1]?.score ?? -1;
  });
  const { busy, error, send } = useDiscussionRequest(page => {
    setComments(previous => {
      const unique = new Map(previous.map(item => [String(item.id), item]));
      for (const item of page.comments) unique.set(String(item.id), item);
      return Array.from(unique.values());
    });
    setCursor(page.nextScore);
  });

  React.useEffect(() => {
    if (!parent) send({ targetId, targetType, score: -1 });
  }, [targetId, targetType, parent, send]);

  return (
    <div className={parent ? "discussion-replies" : "discussion-list"}>
      {comments.map(item => {
        const name = item.senderUser?.displayName || "粉笔用户";
        return (
          <article key={item.id}>
            <div className="discussion-byline">
              <strong>{name}</strong>
              {item.referUser?.displayName && <span>回复 {item.referUser.displayName}</span>}
              {item.createTime > 0 && <time>{new Date(item.createTime).toLocaleDateString("zh-CN")}</time>}
            </div>
            {item.comment && <div className="discussion-text">{item.comment}</div>}
            {item.pics?.map(({ picUrl }, index) => /^(?:https:)?\/\//i.test(picUrl) && (
              <img key={index} loading="lazy" alt={`讨论配图 ${index + 1}`}
                src={picUrl.replace(/^\/\//, "https://")} />
            ))}
            <div className="discussion-actions">
              {item.likeNum > 0 && <span>{item.likeNum} 人赞同</span>}
              {onReply && (
                <Button size="small" type="text" onClick={() => onReply({
                  rootId: String(parent?.id ?? item.id), commentId: String(item.id), name,
                })}>回复</Button>
              )}
            </div>
            {!parent && (item.childCommentNum > 0 || Boolean(item.childComments?.length)) && (
              <DiscussionList targetId={String(item.id)} targetType={replyTargetType} parent={item} onReply={onReply} />
            )}
          </article>
        );
      })}
      {busy && <span role="status">正在加载{parent ? "回复" : "讨论"}…</span>}
      {error && <span role="alert">{error}</span>}
      {!parent && !comments.length && cursor === undefined && <span>暂无讨论</span>}
      {cursor !== undefined && !busy && (parent || error || comments.length > 0) && (
        <Button size="small" onClick={() => send({ targetId, targetType, score: cursor })}>
          {error ? "重试" : parent ? "查看更多回复" : "查看更多讨论"}
        </Button>
      )}
    </div>
  );
}

function DiscussionPanel({ target }: { target: QuestionDiscussionTarget }) {
  const input = React.useRef<HTMLTextAreaElement>(null);
  const [text, setText] = React.useState("");
  const [reply, setReply] = React.useState<Reply>();
  const [revision, setRevision] = React.useState(0);
  const { busy, error, send } = useDiscussionRequest(() => {
    setText("");
    setReply(undefined);
    setRevision(value => value + 1);
  });

  const chooseReply = (next: Reply) => {
    setReply(next);
    input.current?.focus();
  };

  return (
    <div className="discussion-panel">
      {target.canPost && (
        <form onSubmit={event => {
          event.preventDefault();
          if (text.trim()) send({ target, text: text.trim(), reply });
        }}>
          <textarea rows={2} ref={input} value={text} disabled={busy}
            maxLength={2000}
            aria-label={reply ? `回复 ${reply.name}` : "讨论内容"}
            placeholder={reply ? `回复 ${reply.name}` : "写下你的解题思路…"}
            onChange={event => setText(event.target.value)} />
          <div className="discussion-actions">
            <Button size="small" htmlType="submit" loading={busy} disabled={!text.trim() || busy}>
              {reply ? "发表回复" : "发表讨论"}
            </Button>
            {reply && <Button size="small" type="text" disabled={busy} onClick={() => setReply(undefined)}>取消回复</Button>}
          </div>
          {error && <span role="alert">{error}</span>}
          {revision > 0 && !text && !error && <span role="status">已发表</span>}
        </form>
      )}
      <DiscussionList key={revision} targetId={target.targetId} targetType={target.targetType}
        onReply={target.canPost && !busy ? chooseReply : undefined} />
    </div>
  );
}

export function QuestionDiscussion({ target }: { target: QuestionDiscussionTarget }) {
  const [visited, setVisited] = React.useState(false);
  return (
    <details className="question-discussion" onToggle={event => {
      if (event.currentTarget.open) setVisited(true);
    }}>
      <summary>题目讨论</summary>
      {visited && <DiscussionPanel target={target} />}
    </details>
  );
}
