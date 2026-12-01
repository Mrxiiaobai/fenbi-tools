import * as vscode from "vscode";
import { createHash, randomUUID } from "crypto";
import type { EditorQuestion, NoteAction } from "../shared/editorPractice";
import { CommentImage, commentSyntax, OwnedLine, questionComments, trackCommentLines } from "./practiceComments";
import { PracticeImagePreviews } from "./practiceImagePreviews";

const command = "fenbiTools.editorPracticeAction";

interface Session {
  doc: vscode.TextDocument;
  note: EditorQuestion;
  syntax: ReturnType<typeof commentSyntax>;
  indent: string;
  start: number;
  lines: OwnedLine[];
  images: CommentImage[];
  previews: PracticeImagePreviews;
  token?: string;
  pending?: { offset: number; length: number; text: string; lines: OwnedLine[] };
  saved?: { hash: string; sourceHash: string; lines: OwnedLine[] };
  interrupted?: boolean;
}

export class EditorPractice implements vscode.Disposable {
  private session?: Session;
  private readonly changed = new vscode.EventEmitter<void>();
  private readonly imageDecorations = new Map<string, vscode.TextEditorDecorationType>();
  private readonly subscriptions: vscode.Disposable[];
  private work = Promise.resolve();
  private disposing = false;

  constructor(private readonly view: vscode.WebviewView) {
    this.subscriptions = [
      vscode.workspace.onDidChangeConfiguration(event => {
        if (!event.affectsConfiguration("fenbiTools.editorPracticeEnabled")) return;
        const enabled = vscode.workspace.getConfiguration("fenbiTools").get("editorPracticeEnabled", false);
        void view.webview.postMessage({ command: "setting", data: { editorPracticeEnabled: enabled } });
      }),
      vscode.languages.registerCodeLensProvider("*", {
        onDidChangeCodeLenses: this.changed.event,
        provideCodeLenses: doc => this.lenses(doc),
      }),
      vscode.languages.registerHoverProvider("*", {
        provideHover: (doc, position) => {
          const actions = this.lenses(doc);
          const range = actions[0]?.range;
          if (!range?.contains(position)) return;
          const menu = new vscode.MarkdownString();
          menu.isTrusted = { enabledCommands: [command] };
          menu.appendMarkdown(actions.map(({ command: action }) => {
            const args = encodeURIComponent(JSON.stringify(action.arguments));
            return `[${action.title}](command:${command}?${args})`;
          }).join("　"));
          return new vscode.Hover(menu, range);
        },
      }),
      vscode.commands.registerCommand(command, (token, action) => this.act(token, action)),
      vscode.window.onDidChangeVisibleTextEditors(editors => this.showImages(editors)),
      vscode.workspace.onDidChangeTextDocument(event => this.track(event)),
      vscode.workspace.onDidSaveTextDocument(doc => {
        const session = this.session;
        if (session?.doc !== doc) return;
        const content = doc.getText();
        let offset = 0;
        const source = createHash("sha256");
        for (const line of session.lines) {
          source.update(content.slice(offset, line.offset));
          offset = line.offset + line.text.length;
        }
        session.saved = {
          hash: createHash("sha256").update(content).digest("hex"),
          sourceHash: source.update(content.slice(offset)).digest("hex"),
          lines: session.lines.map(line => ({ ...line })),
        };
      }),
      vscode.workspace.onDidCloseTextDocument(doc => {
        const session = this.session;
        if (session?.doc === doc) void this.enqueue(() => this.close(session));
      }),
      vscode.window.tabGroups.onDidChangeTabs(event => {
        const session = this.session;
        if (!session) return;
        const matches = (tab: vscode.Tab) => tab.input instanceof vscode.TabInputText &&
          tab.input.uri.toString() === session.doc.uri.toString();
        if (event.closed.some(matches) && !vscode.window.tabGroups.all.some(group => group.tabs.some(matches))) {
          void this.enqueue(() => this.close(session));
        }
      }),
      view.webview.onDidReceiveMessage(({ command, postData }) => {
        if (command === "openEditorPractice") {
          const editor = vscode.window.activeTextEditor;
          void this.enqueue(() => this.open(postData, editor));
        } else if (command === "updateEditorPractice") {
          void this.enqueue(async () => {
            if (this.session?.note.session === postData.session) await this.render(this.session, postData);
          });
        } else if (command === "closeEditorPractice") {
          void this.enqueue(async () => {
            if (this.session?.note.session === postData) await this.close(this.session);
          });
        }
      }),
    ];
  }

  private hash(doc: vscode.TextDocument) {
    return createHash("sha256").update(doc.getText()).digest("hex");
  }

  private enqueue(task: () => Promise<void>) {
    this.work = this.work.then(task).catch(error => {
      void vscode.window.showErrorMessage(`注释答题：${error instanceof Error ? error.message : error}`);
    });
    return this.work;
  }

  private async open(note: EditorQuestion, editor?: vscode.TextEditor) {
    await this.close(this.session);
    const syntax = editor && commentSyntax(editor.document.languageId);
    if (!editor || !syntax) {
      const message = !editor ? "请先打开代码文件。" : "当前文件类型没有可用的注释格式，请打开支持注释的代码文件。";
      void vscode.window.showInformationMessage(message);
      this.notifyClosed(note.session);
      return;
    }
    const doc = editor.document;
    const line = doc.lineAt(editor.selection.active.line);
    const session: Session = { doc, note, syntax, indent: line.text.slice(0, line.firstNonWhitespaceCharacterIndex),
      start: doc.offsetAt(line.range.start), lines: [], images: [],
      previews: new PracticeImagePreviews(() => this.showImages()) };
    this.session = session;
    await this.render(session, note);
    if (this.session === session) editor.revealRange(line.range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }

  private async render(session: Session, note: EditorQuestion) {
    if (session.interrupted || session.doc.isClosed) return;
    const { doc } = session;
    const { lines, images } = questionComments(note, session.syntax, session.indent,
      doc.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n");
    const old = session.lines.map(line => line.text).join("");
    const start = session.lines[0]?.offset ?? session.start;
    const range = new vscode.Range(doc.positionAt(start), doc.positionAt(start + old.length));
    const text = lines.join("");
    if (doc.getText(range) !== old) {
      await this.close(session);
      return;
    }
    if (old !== text) {
      const edit = new vscode.WorkspaceEdit();
      edit.replace(doc.uri, range, text);
      let offset = start;
      const ownedLines = lines.map(text => {
        const line = { offset, text };
        offset += text.length;
        return line;
      });
      const pendingEdit = { offset: start, length: old.length, text, lines: ownedLines };
      session.pending = pendingEdit;
      try {
        if (!await vscode.workspace.applyEdit(edit)) throw new Error("无法修改当前文件，请检查它是否可写。");
        // The edit acknowledgement and document event can arrive in either order.
        if (session.pending === pendingEdit) session.lines = ownedLines;
      } catch (error) {
        session.pending = undefined;
        await this.close(session);
        throw error;
      }
    }
    session.note = note;
    session.images = images;
    session.token = randomUUID();
    this.showImages();
    this.changed.fire();
  }

  private showImages(editors = vscode.window.visibleTextEditors) {
    const session = this.session;
    const byUrl = new Map<string, vscode.DecorationOptions[]>();
    if (session && !session.interrupted) {
      for (const { url, label, lineIndex, column, width, height } of session.images) {
        const start = session.lines[lineIndex].offset + column;
        // Workbench images require HTTPS. The open-original action keeps the source URL.
        const previewUrl = url.replace(/^http:/, "https:");
        const displayUrl = session.previews.get(previewUrl, width, height)?.toString() ?? previewUrl;
        const markdownUrl = displayUrl.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\|/g, "%7C");
        const dimensions = Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0
          ? `|width=${width},height=${height}` : "";
        const options = byUrl.get(displayUrl) || [];
        options.push({
          range: new vscode.Range(session.doc.positionAt(start), session.doc.positionAt(start + label.length)),
          hoverMessage: new vscode.MarkdownString(`![${label}](<${markdownUrl}${dimensions}>)`),
        });
        byUrl.set(displayUrl, options);
      }
    }
    for (const [url, decoration] of this.imageDecorations) {
      if (!byUrl.has(url)) {
        decoration.dispose();
        this.imageDecorations.delete(url);
      }
    }
    for (const [url, options] of byUrl) {
      let decoration = this.imageDecorations.get(url);
      if (!decoration) {
        decoration = vscode.window.createTextEditorDecorationType({
          gutterIconPath: vscode.Uri.parse(url), gutterIconSize: "contain",
          rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
        });
        this.imageDecorations.set(url, decoration);
      }
      for (const editor of editors) {
        if (editor.document === session.doc) editor.setDecorations(decoration, options);
      }
    }
  }

  private track(event: vscode.TextDocumentChangeEvent) {
    const session = this.session;
    if (!session || session.doc !== event.document || !event.contentChanges.length) return;
    const changes = [...event.contentChanges].sort((a, b) => b.rangeOffset - a.rangeOffset);
    const pending = session.pending;
    // VS Code can report a replacement as several minimal edits inside the old block.
    if (pending && changes.every(c => c.rangeOffset >= pending.offset &&
        c.rangeOffset + c.rangeLength <= pending.offset + pending.length) &&
        event.document.getText(new vscode.Range(event.document.positionAt(pending.offset),
          event.document.positionAt(pending.offset + pending.text.length))) === pending.text) {
      session.lines = pending.lines;
      session.pending = undefined;
      this.changed.fire();
      return;
    }
    const count = session.lines.length;
    for (const change of changes) {
      session.lines = trackCommentLines(session.lines, change.rangeOffset, change.rangeLength, change.text.length);
    }
    const split = session.lines.some((line, i) => i > 0 && session.lines[i - 1].offset + session.lines[i - 1].text.length !== line.offset);
    if (!session.interrupted && (session.lines.length !== count || split)) {
      session.interrupted = true;
      void this.enqueue(() => this.close(session));
    }
    this.changed.fire();
  }

  private lenses(doc: vscode.TextDocument): vscode.CodeLens[] {
    const session = this.session;
    if (!session || session.doc !== doc || !session.lines.length || session.interrupted) return [];
    const last = session.lines[session.lines.length - 1];
    const range = doc.lineAt(doc.positionAt(last.offset).line).range;
    const lens = (title: string, action: NoteAction | `image-${number}`) =>
      new vscode.CodeLens(range, { title, command, arguments: [session.token, action] });
    const result = session.note.options.map((_, index) =>
      lens((session.note.selected.includes(index) ? "✓ " : "") + String.fromCharCode(65 + index), index));
    session.images.forEach((_, i) => result.push(lens(`题图 ${i + 1}`, `image-${i}`)));
    if (session.note.index > 0) result.push(lens("上一题", "previous"));
    if (session.note.index + 1 < session.note.total) result.push(lens("下一题", "next"));
    result.push(lens("交卷", "submit"));
    result.push(lens("关闭答题", "close"));
    return result;
  }

  private async act(token: string, action: NoteAction | `image-${number}`) {
    const session = this.session;
    if (!session || !token || session.token !== token || session.interrupted) return;
    if (typeof action === "string" && action.startsWith("image-")) {
      const image = session.images[Number(action.slice(6))];
      if (image) await vscode.env.openExternal(vscode.Uri.parse(image.url));
      return;
    }
    if (action === "close") return this.enqueue(async () => {
      await vscode.workspace.getConfiguration("fenbiTools")
        .update("editorPracticeEnabled", false, vscode.ConfigurationTarget.Global);
      await this.close(session);
    });
    session.token = undefined;
    const delivered = await this.view.webview.postMessage({
      command: "editorPracticeAction", data: { session: session.note.session, index: session.note.index, action },
    });
    if (!delivered) await this.enqueue(() => this.close(session));
  }

  private notifyClosed(session: string) {
    if (!this.disposing) void this.view.webview.postMessage({ command: "editorPracticeClosed", data: session });
  }

  private async close(session?: Session) {
    if (!session || this.session !== session) return;
    this.session = undefined;
    this.showImages();
    this.changed.fire();
    this.notifyClosed(session.note.session);
    await session.previews.dispose();
    let { doc, lines } = session;
    if (doc.isClosed) {
      // A tab may have been saved, discarded or externally replaced before VS Code releases it.
      if (!session.saved || doc.isUntitled) return;
      doc = await vscode.workspace.openTextDocument(doc.uri);
      if (this.hash(doc) !== session.saved.hash) return;
      lines = session.saved.lines;
    }
    const edit = new vscode.WorkspaceEdit();
    for (const { offset, text } of lines) {
      const range = new vscode.Range(doc.positionAt(offset), doc.positionAt(offset + text.length));
      if (doc.getText(range) === text) edit.delete(doc.uri, range);
    }
    if (!edit.size) return;
    const wasSaved = !doc.isDirty;
    const version = doc.version;
    if (!await vscode.workspace.applyEdit(edit)) throw new Error("清理题目注释失败，请检查文件中的答题注释。");
    // A later question alone may have dirtied a file saved during practice.
    const matchesSavedSource = session.saved && this.hash(doc) === session.saved.sourceHash;
    if (!doc.isUntitled && (wasSaved || matchesSavedSource) && doc.version === version + 1 && !await doc.save()) {
      throw new Error("题目注释已清理，请保存文件。");
    }
  }

  dispose() {
    if (this.disposing) return this.work;
    this.disposing = true;
    return this.enqueue(async () => {
      try {
        await this.close(this.session);
      } finally {
        this.subscriptions.forEach(subscription => subscription.dispose());
        this.changed.dispose();
      }
    });
  }
}
