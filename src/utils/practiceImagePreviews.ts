import { createHash } from "crypto";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { Uri } from "vscode";

// Gutter icons and Markdown hovers render in the workbench, outside the webview's CSS.
// Embed the original image over a white rectangle, so both surfaces use the same pixels.
export class PracticeImagePreviews {
  private readonly files = new Map<string, Uri | undefined>();
  private readonly requests = new Set<AbortController>();
  private readonly pending = new Set<Promise<void>>();
  private directory?: Promise<string>;
  private disposed = false;

  constructor(private readonly refresh: () => void) {}

  get(url: string, width: number, height: number): Uri | undefined {
    if (this.disposed || !Number.isSafeInteger(width) || width <= 0 ||
        !Number.isSafeInteger(height) || height <= 0) return;
    if (!this.files.has(url)) {
      this.files.set(url, undefined);
      const request = new AbortController();
      this.requests.add(request);
      const timer = setTimeout(() => request.abort(), 15000);
      const task = this.create(url, width, height, request.signal).then(uri => {
        if (!this.disposed) {
          this.files.set(url, uri);
          this.refresh();
        }
      }).catch(() => {
        // Leave the original image available if the preview cannot be generated.
      }).finally(() => {
        clearTimeout(timer);
        this.requests.delete(request);
        this.pending.delete(task);
      });
      this.pending.add(task);
    }
    return this.files.get(url);
  }

  private async create(url: string, width: number, height: number, signal: AbortSignal) {
    const response = await fetch(url, { signal, credentials: "omit" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const mime = type && /^image\/[a-z0-9.+-]+$/.test(type) ? type : "application/octet-stream";
    const bytes = Buffer.from(await response.arrayBuffer());
    if (signal.aborted) throw new Error("Preview cancelled");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="white"/><image width="100%" height="100%" preserveAspectRatio="none" href="data:${mime};base64,${bytes.toString("base64")}"/></svg>`;
    this.directory ??= mkdtemp(join(tmpdir(), "fenbi-practice-images-"));
    const file = join(await this.directory, createHash("sha256").update(url).digest("hex") + ".svg");
    await writeFile(file, svg);
    return Uri.file(file);
  }

  async dispose() {
    this.disposed = true;
    for (const request of this.requests) request.abort();
    await Promise.all(this.pending);
    if (this.directory) await rm(await this.directory, { recursive: true, force: true });
    this.files.clear();
  }
}
