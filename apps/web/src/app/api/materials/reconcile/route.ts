import { NextResponse } from "next/server";

import { getServerSupabaseClient } from "../../../../lib/supabase-server";

function inferMaterialFormat(fileName: string) {
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith(".docx")) {
    return "docx" as const;
  }

  if (
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".webp")
  ) {
    return "image" as const;
  }

  return "pdf" as const;
}

function isRealStoredFile(name: string) {
  return Boolean(name) && !name.startsWith(".emptyFolderPlaceholder");
}

export async function POST() {
  try {
    const supabase = getServerSupabaseClient();
    const { data: groups, error: groupError } = await supabase
      .from("study_groups")
      .select("id, created_by")
      .order("created_at", { ascending: true })
      .limit(1);

    if (groupError) {
      throw groupError;
    }

    const group = groups?.[0];
    if (!group) {
      return NextResponse.json({ inserted: 0, skipped: 0, results: [] });
    }

    const { data: storageEntries, error: storageError } = await supabase.storage
      .from("study-materials")
      .list(group.id, {
        limit: 1000,
        offset: 0,
        sortBy: { column: "name", order: "asc" },
      });

    if (storageError) {
      throw storageError;
    }

    const { data: existingMaterials, error: existingError } = await supabase
      .from("materials")
      .select("storage_path");

    if (existingError) {
      throw existingError;
    }

    const existingPaths = new Set((existingMaterials ?? []).map((entry) => entry.storage_path));
    const files = (storageEntries ?? []).filter((entry) => isRealStoredFile(entry.name));
    const missingFiles = files.filter((entry) => !existingPaths.has(`${group.id}/${entry.name}`));

    if (missingFiles.length === 0) {
      return NextResponse.json({
        inserted: 0,
        skipped: files.length,
        results: [],
      });
    }

    const rowsToInsert = missingFiles.map((entry) => ({
      group_id: group.id,
      topic_id: null,
      title: entry.name,
      format: inferMaterialFormat(entry.name),
      storage_path: `${group.id}/${entry.name}`,
      ingestion_status: "processing",
      page_count: 1,
      uploaded_by: group.created_by,
    }));

    const { data: insertedRows, error: insertError } = await supabase
      .from("materials")
      .insert(rowsToInsert)
      .select("id, title, storage_path, ingestion_status");

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json({
      inserted: insertedRows?.length ?? 0,
      skipped: files.length - missingFiles.length,
      results: insertedRows ?? [],
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Reconciliation failed",
      },
      { status: 500 },
    );
  }
}
