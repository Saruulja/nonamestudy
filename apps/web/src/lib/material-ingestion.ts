import type { MaterialFormat } from "@nonamestudy/core";
import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

interface ExtractionResult {
  text: string;
  pageCount: number;
}

interface ChunkRecordInput {
  chunk_text: string;
  section_label: string;
  page_number: number;
}

const execFileAsync = promisify(execFile);
const OCR_TIMEOUT_MS = 20_000;
const PDF_TIMEOUT_MS = 30_000;

function getTempImageExtension(fileName: string) {
  const extension = path.extname(fileName).toLowerCase();
  return extension || ".png";
}

async function resolveWorkspaceFilePath(candidates: string[]) {
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }

  return null;
}

async function resolveOcrScriptPath() {
  const scriptPath = await resolveWorkspaceFilePath([
    path.join(process.cwd(), "scripts", "ocr-image.ps1"),
    path.join(process.cwd(), "apps", "web", "scripts", "ocr-image.ps1"),
  ]);

  if (!scriptPath) {
    throw new Error("Could not find the OCR helper script.");
  }

  return scriptPath;
}

async function resolvePdfCliPath() {
  const cliPath = await resolveWorkspaceFilePath([
    path.join(process.cwd(), "node_modules", "pdf-parse", "bin", "cli.mjs"),
    path.join(process.cwd(), "apps", "web", "node_modules", "pdf-parse", "bin", "cli.mjs"),
  ]);

  if (!cliPath) {
    throw new Error("Could not find the pdf-parse CLI helper.");
  }

  return cliPath;
}

function buildTempFilePath(tempDir: string, fileName: string, fallbackExtension: string) {
  const extension = path.extname(fileName).toLowerCase() || fallbackExtension;
  return path.join(tempDir, `material${extension}`);
}

async function extractTextFromPdf(buffer: Buffer, fileName: string) {
  if (!fileName.toLowerCase().endsWith(".pdf")) {
    throw new Error("This file is not a PDF. Re-upload it as a PDF, DOCX, or image.");
  }

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "nonamestudy-pdf-"));
  const tempFilePath = buildTempFilePath(tempDir, fileName, ".pdf");
  const cliPath = await resolvePdfCliPath();

  try {
    await writeFile(tempFilePath, buffer);

    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [cliPath, "text", tempFilePath],
      {
        timeout: PDF_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024 * 8,
      },
    );

    if (stderr.trim()) {
      throw new Error(stderr.trim());
    }

    return normalizeText(stdout);
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "PDF extraction failed in the helper process.";
    throw new Error(message);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function extractTextFromImage(buffer: Buffer, fileName: string) {
  if (process.platform !== "win32") {
    throw new Error("Image OCR is currently supported only on Windows hosts.");
  }

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "nonamestudy-ocr-"));
  const tempFilePath = buildTempFilePath(tempDir, fileName, getTempImageExtension(fileName));
  const tempOutputPath = path.join(tempDir, "ocr-result.json");
  const scriptPath = await resolveOcrScriptPath();

  try {
    await writeFile(tempFilePath, buffer);

    const { stderr } = await execFileAsync(
      "powershell.exe",
      [
        "-NoLogo",
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptPath,
        "-ImagePath",
        tempFilePath,
        "-OutputPath",
        tempOutputPath,
      ],
      {
        timeout: OCR_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024 * 4,
      },
    );

    if (stderr.trim()) {
      throw new Error(stderr.trim());
    }

    const payload = (await readFile(tempOutputPath, "utf8")).replace(/^\uFEFF/, "").trim();
    if (!payload) {
      throw new Error("No text could be extracted from this image.");
    }

    const parsed = JSON.parse(payload) as { text?: string; lineCount?: number; error?: string };
    if (parsed.error) {
      throw new Error(parsed.error);
    }

    return normalizeText(parsed.text ?? "");
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error("Image OCR returned an unreadable response.");
    }

    throw error;
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

function normalizeText(value: string) {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractTextFromMaterial(
  buffer: Buffer,
  format: MaterialFormat,
  fileName: string,
): Promise<ExtractionResult> {
  if (format === "text" || fileName.toLowerCase().endsWith(".txt")) {
    return {
      text: normalizeText(buffer.toString("utf-8")),
      pageCount: 1,
    };
  }

  if (format === "pdf" || fileName.toLowerCase().endsWith(".pdf")) {
    return {
      text: await extractTextFromPdf(buffer, fileName),
      pageCount: 1,
    };
  }

  if (format === "docx" || fileName.toLowerCase().endsWith(".docx")) {
    const mammothModule = await import("mammoth");
    const result = await mammothModule.extractRawText({ buffer });

    return {
      text: normalizeText(result.value ?? ""),
      pageCount: 1,
    };
  }

  if (format === "image") {
    return {
      text: await extractTextFromImage(buffer, fileName),
      pageCount: 1,
    };
  }

  const fallbackText = normalizeText(buffer.toString("utf-8"));
  return {
    text: fallbackText,
    pageCount: 1,
  };
}

export function chunkMaterialText(text: string, pageCount: number): ChunkRecordInput[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return [];
  }

  const chunks: ChunkRecordInput[] = [];
  let current = "";
  let chunkIndex = 0;

  function pushChunk(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      return;
    }

    const pageNumber = Math.min(pageCount, Math.max(1, chunkIndex + 1));
    chunks.push({
      chunk_text: trimmed,
      section_label: `Chunk ${chunkIndex + 1}`,
      page_number: pageNumber,
    });
    chunkIndex += 1;
  }

  for (const paragraph of paragraphs) {
    if ((current + "\n\n" + paragraph).trim().length > 1200) {
      pushChunk(current);
      current = paragraph;
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph;
    }
  }

  pushChunk(current);
  return chunks;
}
