import type { ExerciseComments, QuestionDiscussionTarget } from "./discussion";

export type RequestMethod = "POST" | "GET" | "FORM" | "PUT" | "DELETE";

export interface FenbiSetting {
  color?: string;
  backgroundColor?: string;
  categoryId?: string;
  answerMode?: "all" | "single";
  autoHideOnMouseLeave?: boolean;
  editorPracticeEnabled?: boolean;
  needLineThrough?: boolean;
  fontSize?: number;
  correctColor?: string;
  wrongColor?: string;
  buttonBorderColor?: string;
  cardBorderColor?: string;
  canvasBrushColor?: string;
  canvasBrushWidth?: number;
  cookie?: string;
  [key: string]: unknown;
}

export interface FenbiAnswer {
  type: number;
  choice?: string;
  answer?: string;
}

export interface UserAnswerRecord {
  answer?: FenbiAnswer;
  time?: number;
}

export type UserAnswers = Record<string, UserAnswerRecord>;

export interface StaticUrlData {
  type?: number;
  urls?: string[];
}

export interface ExerciseData {
  comment?: ExerciseComments;
  staticUrl?: StaticUrlData;
  switchVO?: { flags?: string[]; requestKey?: string };
  userAnswers?: UserAnswers;
  elapsedTime?: number;
  sheet?: {
    difficulty?: number;
  };
  ancientExerciseId?: {
    id?: number;
  };
}

export interface ExerciseResult {
  code?: number;
  msg?: string;
  message?: string;
  data?: ExerciseData;
}

export interface ExerciseReportCourseStat {
  elapseTime?: number;
}

export interface ExerciseReportCourse {
  courseStat?: ExerciseReportCourseStat;
}

export interface ExerciseReportSubReport {
  type?: number;
  difficulty?: number;
  courseReports?: ExerciseReportCourse[];
}

export interface ExerciseReportData {
  subReports?: ExerciseReportSubReport[];
}

export interface ExerciseReportResponse {
  code?: number;
  msg?: string;
  message?: string;
  data?: ExerciseReportData;
}

export interface ExerciseKeyResponse {
  code?: number;
  message?: string;
  key?: string;
  sheet?: {
    difficulty?: number;
  };
}

export interface UserQuestionInfoData {
  questionCount?: number;
  sheetType?: number;
  yearScope?: number | string;
  correctRatioLow?: number;
  correctRatioHigh?: number;
}

export interface UserQuestionInfoResponse {
  data?: UserQuestionInfoData;
}

export interface UserTemplateInfoData {
  yearScope?: number;
}

export interface UserTemplateInfoResponse {
  data?: UserTemplateInfoData;
}

export interface MaterialData {
  globalId?: string | number;
  content?: string | null;
}

export interface QuestionCardNode {
  children?: QuestionCardNode[];
  materialKeys?: Array<string | number>;
}

export interface QuestionCard {
  children?: QuestionCardNode[];
}

export interface QuestionAccessory {
  options?: string[];
  type?: number;
  wordCount?: number;
}

export interface QuestionItem {
  id?: number;
  globalId?: string | number;
  tikuPrefix?: string;
  collectionState?: "collected" | "notCollected" | "unsupported";
  content?: string;
  material?: number[] | null;
  type?: number;
  difficulty?: number;
  createdTime?: number;
  shortSource?: string | null;
  accessories?: QuestionAccessory[];
  correctAnswer?: FenbiAnswer | null;
  hasVideo?: number;
  materialIndexes?: number[] | null;
  materialKeys?: Array<string | number>;
  userAnswer?: FenbiAnswer;
  answerTime?: number;
  materialContent?: string | null;
}

export interface SolutionKeypoint {
  id: number;
  name: string;
}

export interface SetQuestionCollection {
  profileId?: boolean;
  questionKey: string;
  routecs: string;
  collected: boolean;
  requestId: string;
}

export interface QuestionCollectionResult extends SetQuestionCollection {
  error?: string;
}

export interface QuestionMeta {
  id?: number;
  correctRatio?: number;
  mostWrongAnswer?: FenbiAnswer | null;
}

export interface SolutionItem extends QuestionItem {
  discussion?: QuestionDiscussionTarget;
  meta?: QuestionMeta;
  solution?: string;
  keypoints?: SolutionKeypoint[];
}

export interface CacheData {
  combineKey?: string;
  exerciseId?: number;
  keypointIds?: Array<number | string>;
  sheetType?: number;
}

export interface QuestionPayload {
  exerciseId?: number;
  combineKey?: string;
  combinKey?: string;
  difficulty?: number;
  questions?: QuestionItem[];
  materials?: Array<MaterialData | null>;
  questionCount?: number;
  errorPagination?: ErrorPracticePagination;
  leaderboardSubmissionId?: string;
}

export interface SolutionPayload extends QuestionPayload {
  solutions?: SolutionItem[];
  correctCount?: number;
  totalTime?: number;
  leaderboardCompletedAt?: string;
}

export type LeaderboardSort = "quantity" | "winRate";

export interface LeaderboardEntry {
  userId: string;
  nickname: string;
  questionCount: number;
  correctCount: number;
  winRate: number;
  rank: number | null;
}

export interface LeaderboardPayload {
  date: string;
  timezone: string;
  sort: LeaderboardSort;
  minQuestionCount: number;
  page: number;
  pageSize: number;
  total: number;
  updatedAt: string;
  me: LeaderboardEntry | null;
  entries: LeaderboardEntry[];
}

export interface LeaderboardResult {
  submissionId: string;
  questionCount: number;
  correctCount: number;
  completedAt: string;
}

export interface LeaderboardReportStatus {
  submissionId: string;
  status: "uploading" | "success" | "error";
  message?: string;
}

export interface FenbiUserInfo {
  id?: number | string;
  userId?: number | string;
  nickname?: string;
}

export interface FenbiUserInfoResponse extends FenbiUserInfo {
  data?: FenbiUserInfo;
}

export interface ErrorKeypointNode extends CategoryNode {
  children?: ErrorKeypointNode[];
  childrenLabels?: ErrorKeypointNode[] | null;
  categoryId?: number | string;
  keypointId?: number | string;
  questionIds?: Array<number | string>;
  wrongCount?: number;
}

export type ErrorKeypointTreeResponse = ErrorKeypointNode[];

export interface ErrorPracticePagination {
  categoryId?: number | string;
  page?: number;
  limit?: number;
  total?: number;
  questionIds?: string[];
}

export type ErrorQuestionIdsResponse =
  | Array<number | string>
  | {
      data?: unknown;
      datas?: unknown;
      questionIds?: Array<number | string>;
      ids?: Array<number | string>;
      items?: Array<number | string>;
      list?: Array<number | string>;
      total?: number;
      totalCount?: number;
      count?: number;
      [key: string]: unknown;
    };

export type ErrorSolutionsResponse =
  | SolutionItem[]
  | {
      data?: SolutionItem[] | Record<string, SolutionItem>;
      datas?: SolutionItem[];
      solutions?: SolutionItem[];
      materials?: Array<MaterialData | null>;
      card?: QuestionCard;
      [key: string]: unknown;
    };

export interface SydwmsGiantQuestion extends QuestionItem {
  questionId?: number | string;
  idStr?: string;
  title?: string;
  stem?: string;
  question?: string | Record<string, unknown>;
  answer?: string;
  analysis?: string;
  solution?: string;
  parse?: string;
  source?: string;
  name?: string;
  children?: SydwmsGiantQuestion[];
  [key: string]: unknown;
}

export type SydwmsGiantPayload = Array<number | string>;

export interface SydwmsSolutionAccessory {
  label?: string;
  content?: string;
  name?: string;
  title?: string;
  [key: string]: unknown;
}

export interface SydwmsSolutionItem extends SolutionItem {
  questionId?: number | string;
  idStr?: string;
  answer?: string;
  analysis?: string;
  parse?: string;
  solutionAccessories?: SydwmsSolutionAccessory[];
  [key: string]: unknown;
}

export interface SydwmsSolutionPayload {
  data?: SydwmsSolutionItem[] | Record<string, SydwmsSolutionItem>;
  datas?: SydwmsSolutionItem[];
  materials?: Array<MaterialData | null>;
  solutions?: SydwmsSolutionItem[];
  [key: string]: unknown;
}

export interface SydwmsEpisodeMediaItem {
  url?: string;
  playbackUrl?: string;
  playerUrl?: string;
  originalUrl?: string;
  format?: number;
  duration?: number;
  size?: number;
  realSize?: number;
  bitrate?: number;
  height?: number;
  width?: number;
  [key: string]: unknown;
}

export interface SydwmsEpisodeMetaPayload {
  code?: number;
  msg?: string;
  total?: number;
  data?: SydwmsEpisodeMediaItem | SydwmsEpisodeMediaItem[];
  datas?: SydwmsEpisodeMediaItem[];
  [key: string]: unknown;
}

export interface SydwmsEpisodeItem {
  id?: number | string;
  episodeId?: number | string;
  episode_id?: number | string;
  title?: string;
  name?: string;
  questionId?: number | string;
  tikuId?: number | string;
  media?: unknown;
  meta?: unknown;
  [key: string]: unknown;
}

export interface SydwmsEpisodePayload {
  data?: Record<
    string,
    Record<string, SydwmsEpisodeItem> | SydwmsEpisodeItem[]
  >;
  [key: string]: unknown;
}

export interface SydwmsNotePayload {
  data?: unknown;
  datas?: unknown;
  notes?: unknown;
  [key: string]: unknown;
}

export interface SydwmsInterviewDetailPayload {
  category?: string;
  materials: Array<MaterialData | null>;
  questions: SydwmsSolutionItem[];
  solutions: SydwmsSolutionItem[];
  episodes: SydwmsEpisodeItem[];
  notes?: unknown;
  questionId?: number | string;
  questionIndex: number;
  questionCount: number;
  questionIds: Array<number | string>;
}

export interface CategoryNode {
  id: number | string;
  name?: string;
  children?: CategoryNode[];
  childrenLabels?: CategoryNode[] | null;
  count?: number;
  answerCount?: number;
  labelMeta?: {
    paperCount?: number;
  };
}

export interface HistoryExercise {
  id?: number;
  key?: string;
  status?: number;
  createdTime?: number | string;
  updatedTime?: number | string;
  questionCount?: number;
  correctCount?: number;
  sheet?: {
    name?: string;
    type?: number;
  };
}

export interface HistoryResponse {
  datas?: HistoryExercise[];
}

export interface PaperLabel {
  id: number | string;
  children?: PaperLabel[];
  name?: string;
  parentId?: number | string;
  count?: number;
  [key: string]: unknown;
}

export interface PastPaper {
  combineKey?: string;
  encodeCheckInfo?: string;
  id?: number | string;
  paperId?: number | string;
  name?: string;
  title?: string;
  year?: number | string;
  province?: string;
  area?: string;
  questionCount?: number;
  count?: number;
  labelId?: number | string;
  [key: string]: unknown;
}

export interface PaperCatalogPayload {
  requestId?: string;
  examCatId?: string;
  labels: PaperLabel[];
  papers: PastPaper[];
  page: number;
  pageSize: number;
  total?: number;
  hasMore?: boolean;
}

export interface ShenlunPaperDocument {
  materials?: MaterialData[];
  solutions: Array<SolutionItem & { solutionAccessories?: Array<{ label?: string; content?: string }> }>;
}

export interface ShenlunPaperRequest {
  requestId: string;
  paperId: string;
  key: string;
  checkId: string;
  examCatId?: string;
}

export interface FavoriteQuizResponseData {
  currentQuizVO?: {
    quizId?: number;
  };
  favoriteQuizVO?: Array<{
    id: number;
    name: string;
  }>;
  courseVOList?: Array<{
    id: number;
    name: string;
    prefix: string;
  }>;
}

export interface FavoriteQuizResponse {
  data?: FavoriteQuizResponseData;
  currentQuizVO?: FavoriteQuizResponseData["currentQuizVO"];
  favoriteQuizVO?: FavoriteQuizResponseData["favoriteQuizVO"];
  courseVOList?: FavoriteQuizResponseData["courseVOList"];
}

export const sidebarActions = ["toggleCanvas", "toggleDisguise"] as const;
export type SidebarAction = (typeof sidebarActions)[number];

export interface WebviewRequestMessage<T = unknown> {
  command: string;
  postData?: T;
  inc?: boolean;
}

export interface VscodeHostMessage<T = unknown> {
  command: string;
  data?: T;
}

export interface VscodeApi {
  postMessage(message: WebviewRequestMessage): void;
  getState?<T = unknown>(): T;
  setState?(state: unknown): void;
}
