export interface ExerciseComments {
  commentTargetType: number;
  items: Record<string, { commentTargetId: string; commentToken?: string }>;
}

export interface QuestionDiscussionTarget {
  targetId: string;
  targetType: number;
  questionKey: string;
  combineKey: string;
  category: string;
  canPost: boolean;
}

export interface DiscussionComment {
  id: string | number;
  senderUser?: { displayName?: string };
  referUser?: { displayName?: string };
  comment?: string;
  pics?: Array<{ picUrl: string }>;
  createTime?: number;
  score: number;
  likeNum?: number;
  childComments?: DiscussionComment[];
  childCommentNum?: number;
}

export const replyTargetType = 2;

export interface DiscussionListRequest {
  targetId: string;
  targetType: number;
  score: number;
}

export interface DiscussionPage {
  comments: DiscussionComment[];
  nextScore?: number;
}

export interface DiscussionPostRequest {
  target: QuestionDiscussionTarget;
  text: string;
  reply?: { rootId: string; commentId: string };
}
