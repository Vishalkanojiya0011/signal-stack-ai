import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/apiUtils";
import { processInternalUpload } from "@/lib/engines/internalAnalysis";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const formData = await req.formData();
    const file = formData.get("file");
    const sourceLabel = String(formData.get("sourceLabel") || "Internal Upload");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a CSV, Excel (.xlsx), PDF, or TXT file." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await processInternalUpload({
      companyId: id,
      fileName: file.name,
      buffer,
      sourceLabel,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
