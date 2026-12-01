import type { DiscussionListRequest, DiscussionComment, DiscussionPage, DiscussionPostRequest, ExerciseComments } from "../shared/discussion";
import { replyTargetType } from "../shared/discussion";
import type { SolutionItem } from "../shared/types";
import ajax from "./request";
import { CURRENT_WEB_API_QUERY, getSolution } from "./service";

const commentApi = "https://hera-webapp.fenbi.com/api/comment";
const pageSize = 20;

export function attachDiscussions(solutions: SolutionItem[], comments: ExerciseComments | undefined, category: string, combineKey: string) {
  if (!comments?.items || comments.commentTargetType == null) return;
  for (const solution of solutions) {
    const questionKey = String(solution.globalId);
    const item = comments.items[questionKey];
    if (item?.commentTargetId) {
      solution.discussion = {
        targetId: item.commentTargetId, targetType: comments.commentTargetType,
        questionKey, category, combineKey, canPost: Boolean(item.commentToken),
      };
    }
  }
}

interface CommentResponse {
  code: number;
  msg?: string;
  datas?: DiscussionComment[];
}

function checkResponse(response: CommentResponse) {
  if (response?.code !== 1) throw new Error(response?.msg || "粉笔讨论请求失败");
}

export async function getDiscussionPage({ targetId, targetType, score }: DiscussionListRequest): Promise<DiscussionPage> {
  const params = new URLSearchParams({ targetId, targetType: String(targetType), score: String(score), commentNum: String(pageSize) });
  const result = await ajax<CommentResponse>("GET", `${commentApi}/list?${params}&${CURRENT_WEB_API_QUERY}`);
  checkResponse(result);
  if (!Array.isArray(result.datas)) throw new Error("未能读取粉笔讨论列表");
  const comments = result.datas;
  const lastScore = comments[comments.length - 1]?.score;
  const hasMore = comments.length === pageSize && Number.isFinite(lastScore) && lastScore !== score;
  return { comments, nextScore: hasMore ? lastScore : undefined };
}

export async function postDiscussion({ target, text, reply }: DiscussionPostRequest) {
  const content = text.trim();
  if (!content) throw new Error("请输入讨论内容");
  // Get a fresh token for this exact question. Only the extension host uses it.
  const exercise = await getSolution(target.category, target.combineKey);
  const comments = exercise.data?.comment;
  const item = comments?.items?.[target.questionKey];
  if (!item?.commentToken || item.commentTargetId !== target.targetId) {
    throw new Error(exercise.code < 0 ? exercise.msg || "获取讨论权限失败" : "该题暂时无法发表讨论");
  }
  const result = await ajax<CommentResponse>("POST", `${commentApi}/add?${CURRENT_WEB_API_QUERY}`, {
    targetId: reply?.rootId ?? item.commentTargetId,
    targetType: reply ? replyTargetType : comments.commentTargetType,
    referCommentId: reply?.commentId,
    needForward: false,
    topicId: 0,
    commentToken: item.commentToken,
    contentFrags: [{ type: 1, display: content }],
  });
  checkResponse(result);
}
