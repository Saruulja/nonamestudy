import { NextResponse } from "next/server";

import { chunkMaterialText, extractTextFromMaterial } from "../../../../lib/material-ingestion";
import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

interface MaterialRow {
  id: string;
  group_id: string;
  topic_id: string | null;
  title: string;
  format: "pdf" | "docx" | "image" | "text";
  storage_path: string;
  ingestion_status?: "processing" | "failed" | "ready";
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    let requestedMaterialId = "";

    try {
      const body = (await request.json()) as { materialId?: string };
      requestedMaterialId = body.materialId?.trim() ?? "";
    } catch {
      requestedMaterialId = "";
    }

    let materialQuery = supabase
      .from("materials")
      .select("id, group_id, topic_id, title, format, storage_path, ingestion_status")
      .eq("group_id", viewer.groupId)
      .order("created_at", { ascending: true });

    if (requestedMaterialId) {
      materialQuery = materialQuery.eq("id", requestedMaterialId);
    }

    const { data: materials, error } = await materialQuery;

    if (error) {
      throw error;
    }

    const rows = (materials ?? []) as MaterialRow[];

    if (requestedMaterialId && rows.length === 0) {
      return NextResponse.json({ error: "Material not found." }, { status: 404 });
    }

    let existingChunks: Array<{ material_id: string }> = [];
    if (rows.length > 0) {
      const { data, error: chunkLookupError } = await supabase
        .from("material_chunks")
        .select("material_id")
        .in(
          "material_id",
          rows.map((material) => material.id),
        );

      if (chunkLookupError) {
        throw chunkLookupError;
      }

      existingChunks = data ?? [];
    }

    const chunkedMaterialIds = new Set((existingChunks ?? []).map((entry) => entry.material_id));
    const rowsToProcess = rows.filter(
      (material) =>
        material.ingestion_status !== "ready" || !chunkedMaterialIds.has(material.id),
    );
    const results: Array<{ id: string; title: string; status: string; chunks: number; error?: string }> = [];

    for (const material of rowsToProcess) {
      try {
        const { data: fileBlob, error: downloadError } = await supabase.storage
          .from("study-materials")
          .download(material.storage_path);

        if (downloadError) {
          throw downloadError;
        }

        const arrayBuffer = await fileBlob.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const extracted = await extractTextFromMaterial(buffer, material.format, material.title);

        // For images, we still want the material to be usable even if OCR finds no text.
        if (!extracted.text.trim() && material.format === "image") {
          const { error: deleteError } = await supabase
            .from("material_chunks")
            .delete()
            .eq("material_id", material.id);

          if (deleteError) {
            throw deleteError;
          }

          const { error: updateError } = await supabase
            .from("materials")
            .update({
              ingestion_status: "ready",
              page_count: extracted.pageCount,
            })
            .eq("id", material.id);

          if (updateError) {
            throw updateError;
          }

          results.push({
            id: material.id,
            title: material.title,
            status: "ready",
            chunks: 0,
          });
          continue;
        }

        const chunks = chunkMaterialText(extracted.text, extracted.pageCount);
        if (chunks.length === 0) {
          throw new Error("No chunks were created from the extracted text.");
        }

        const { error: deleteError } = await supabase
          .from("material_chunks")
          .delete()
          .eq("material_id", material.id);

        if (deleteError) {
          throw deleteError;
        }

        const { error: insertError } = await supabase.from("material_chunks").insert(
          chunks.map((chunk) => ({
            material_id: material.id,
            group_id: material.group_id,
            topic_id: material.topic_id,
            chunk_text: chunk.chunk_text,
            section_label: chunk.section_label,
            page_number: chunk.page_number,
          })),
        );

        if (insertError) {
          throw insertError;
        }

        const { error: updateError } = await supabase
          .from("materials")
          .update({
            ingestion_status: "ready",
            page_count: extracted.pageCount,
          })
          .eq("id", material.id);

        if (updateError) {
          throw updateError;
        }

        results.push({
          id: material.id,
          title: material.title,
          status: "ready",
          chunks: chunks.length,
        });
      } catch (error) {
        await supabase
          .from("materials")
          .update({ ingestion_status: "failed" })
          .eq("id", material.id);

        results.push({
          id: material.id,
          title: material.title,
          status: "failed",
          chunks: 0,
          error: error instanceof Error ? error.message : "Unknown ingestion error",
        });
      }
    }

    return NextResponse.json({
      processed: results.length,
      results,
    });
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
        error: error instanceof Error ? error.message : "Ingestion failed",
      },
      { status: 500 },
    );
  }
}
