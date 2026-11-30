export interface NoteImage {
  image: string;
  width?: number;
  height?: number;
}

export type NoteContent = Array<string | NoteImage>;

export interface EditorQuestion {
  session: string;
  index: number;
  total: number;
  multiple: boolean;
  material: NoteContent;
  stem: NoteContent;
  options: NoteContent[];
  selected: number[];
}

export type NoteAction = number | "previous" | "next" | "submit" | "close";

export interface EditorPracticeAction {
  session: string;
  index: number;
  action: NoteAction;
}
