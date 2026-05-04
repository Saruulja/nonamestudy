import { type Material, type MaterialFormat } from "@nonamestudy/core";
import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../lib/request-auth";

export const dynamic = "force-dynamic";

function inferMaterialFormat(fileName: string, mimeType: string): MaterialFormat | null {
  const lowerName = fileName.toLowerCase();
  const normalizedMimeType = mimeType.toLowerCase();
  if (lowerName.endsWith(".txt") || normalizedMimeType.startsWith("text/")) {
    return "text";
  }

  if (normalizedMimeType.startsWith("image/")) {
    return "image";
  }

  if (
    lowerName.endsWith(".docx") ||
    normalizedMimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }

  if (lowerName.endsWith(".pdf") || normalizedMimeType === "application/pdf") {
    return "pdf";
  }

  if (
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".webp") ||
    lowerName.endsWith(".heic") ||
    lowerName.endsWith(".heif")
  ) {
    return "image";
  }

  return null;
}

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
}

function ensureTextFileName(title: string) {
  const safeTitle = sanitizeFileName(title.trim() || "text-material");
  return safeTitle.toLowerCase().endsWith(".txt") ? safeTitle : `${safeTitle}.txt`;
}

function ensureTextMaterialTitle(title: string) {
  const trimmedTitle = title.trim() || "Text study material";
  return trimmedTitle.toLowerCase().endsWith(".txt") ? trimmedTitle : `${trimmedTitle}.txt`;
}

export async function GET(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request);
    const { data, error } = await supabase
      .from("materials")
      .select("id, group_id, topic_id, title, format, ingestion_status, page_count, created_at, uploaded_by, storage_path")
      .eq("group_id", viewer.groupId)
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    const materials = (data ?? []).map<Material>((entry) => ({
      id: entry.id,
      groupId: entry.group_id,
      topicId: entry.topic_id ?? "",
      title: entry.title,
      format: entry.format as MaterialFormat,
      status: entry.ingestion_status as Material["status"],
      pages: entry.page_count ?? 1,
      uploadedAt: entry.created_at,
      uploadedBy: entry.uploaded_by,
      isPinned: false,
    }));

    const sourceMaterials = (data ?? []).map((entry) => ({
      id: entry.id,
      groupId: entry.group_id,
      topicId: entry.topic_id ?? "",
      title: entry.title,
      format: entry.format as MaterialFormat,
      status: entry.ingestion_status as Material["status"],
      storagePath: entry.storage_path,
    }));

    return NextResponse.json({
      materials:
        viewer.role === "admin"
          ? materials
          : materials.filter((material) => material.status === "ready"),
      sourceMaterials:
        viewer.role === "admin"
          ? sourceMaterials
          : sourceMaterials.filter((material) => material.status === "ready"),
    });
  } catch (error) {
    if (error instanceof RequestAuthError) {
      return NextResponse.json(
        {
          materials: [],
          sourceMaterials: [],
          error: error.message,
          code: error.code,
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        materials: [],
        sourceMaterials: [],
        error: error instanceof Error ? error.message : "Could not load materials",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const formData = await request.formData();
    const uploadMode = String(formData.get("mode") ?? "file").trim();
    const file = formData.get("file");
    const topicId = String(formData.get("topicId") ?? "").trim();

    if (!topicId) {
      return NextResponse.json({ error: "Choose a category before uploading." }, { status: 400 });
    }

    const { data: topicRow, error: topicLookupError } = await supabase
      .from("topics")
      .select("id")
      .eq("id", topicId)
      .eq("group_id", viewer.groupId)
      .maybeSingle();

    if (topicLookupError) {
      throw topicLookupError;
    }

    if (!topicRow) {
      return NextResponse.json(
        { error: "That category does not belong to this study group." },
        { status: 400 },
      );
    }

    if (uploadMode === "text") {
      const text = String(formData.get("text") ?? "").trim();
      const title = ensureTextMaterialTitle(String(formData.get("title") ?? ""));

      if (!text) {
        return NextResponse.json({ error: "Enter study material text before saving." }, { status: 400 });
      }

      const safeName = ensureTextFileName(title);
      const storagePath = `${viewer.groupId}/${Date.now()}-${safeName}`;
      const buffer = Buffer.from(text, "utf-8");

      const { error: uploadError } = await supabase.storage
        .from("study-materials")
        .upload(storagePath, buffer, {
          contentType: "text/plain; charset=utf-8",
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      const { data: insertedRows, error: insertError } = await supabase
        .from("materials")
        .insert({
          group_id: viewer.groupId,
          topic_id: topicId,
          title,
          format: "text",
          storage_path: storagePath,
          ingestion_status: "processing",
          page_count: 1,
          uploaded_by: viewer.id,
        })
        .select("id, group_id, topic_id, title, format, ingestion_status, page_count, created_at, uploaded_by")
        .limit(1);

      if (insertError) {
        throw insertError;
      }

      const inserted = insertedRows?.[0];
      if (!inserted) {
        throw new Error("Material row was not created");
      }

      const material: Material = {
        id: inserted.id,
        groupId: inserted.group_id,
        topicId: inserted.topic_id ?? topicId,
        title: inserted.title,
        format: inserted.format as MaterialFormat,
        status: inserted.ingestion_status as Material["status"],
        pages: inserted.page_count ?? 1,
        uploadedAt: inserted.created_at,
        uploadedBy: inserted.uploaded_by,
        isPinned: false,
      };

      return NextResponse.json({ material, storagePath });
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    const format = inferMaterialFormat(file.name, file.type);
    if (!format) {
      return NextResponse.json(
        {
          error:
            "Unsupported file type. Upload a PDF, DOCX, text, or image file.",
        },
        { status: 400 },
      );
    }
    const safeName = sanitizeFileName(file.name);
    const storagePath = `${viewer.groupId}/${Date.now()}-${safeName}`;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { error: uploadError } = await supabase.storage
      .from("study-materials")
      .upload(storagePath, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: insertedRows, error: insertError } = await supabase
      .from("materials")
      .insert({
        group_id: viewer.groupId,
        topic_id: topicId,
        title: file.name,
        format,
        storage_path: storagePath,
        ingestion_status: "processing",
        page_count: 1,
        uploaded_by: viewer.id,
      })
      .select("id, group_id, topic_id, title, format, ingestion_status, page_count, created_at, uploaded_by")
      .limit(1);

    if (insertError) {
      throw insertError;
    }

    const inserted = insertedRows?.[0];
    if (!inserted) {
      throw new Error("Material row was not created");
    }

    const material: Material = {
      id: inserted.id,
      groupId: inserted.group_id,
      topicId: inserted.topic_id ?? topicId,
      title: inserted.title,
      format: inserted.format as MaterialFormat,
      status: inserted.ingestion_status as Material["status"],
      pages: inserted.page_count ?? 1,
      uploadedAt: inserted.created_at,
      uploadedBy: inserted.uploaded_by,
      isPinned: false,
    };

    return NextResponse.json({ material, storagePath });
  } catch (error) {
    if (error instanceof RequestAuthError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Upload failed",
      },
      { status: 500 },
    );
  }
}
