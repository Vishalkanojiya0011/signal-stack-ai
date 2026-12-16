import Papa from "papaparse";
import ExcelJS from "exceljs";

export interface ParsedInternalFile {
  fileType: "csv" | "xlsx" | "pdf" | "txt";
  rowCount: number;
  extractedText: string;
}

export async function parseInternalDocumentBuffer(
  fileName: string,
  buffer: Buffer
): Promise<ParsedInternalFile> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".csv")) {
    const raw = buffer.toString("utf-8");
    const parsed = Papa.parse<Record<string, string>>(raw, {
      header: true,
      skipEmptyLines: true,
    });
    const rows = parsed.data || [];
    const formattedRows = rows
      .slice(0, 200)
      .map((row, idx) => `Row ${idx + 1}: ${Object.entries(row).map(([k, v]) => `${k}=${v}`).join(" | ")}`)
      .join("\n");
    return {
      fileType: "csv",
      rowCount: rows.length,
      extractedText: formattedRows || raw.slice(0, 30000),
    };
  }

  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const lines: string[] = [];
    let totalRows = 0;

    workbook.eachSheet((sheet) => {
      lines.push(`=== Sheet: ${sheet.name} ===`);
      sheet.eachRow((row, rowNumber) => {
        if (totalRows >= 250) return;
        totalRows += 1;
        const vals = Array.isArray(row.values)
          ? row.values.slice(1).map((v) => (v === null || v === undefined ? "" : String(v)))
          : [];
        if (vals.some((v) => v.trim().length > 0)) {
          lines.push(`Row ${rowNumber}: ${vals.join(" | ")}`);
        }
      });
    });

    return {
      fileType: "xlsx",
      rowCount: totalRows,
      extractedText: lines.join("\n").slice(0, 35000),
    };
  }

  if (lower.endsWith(".pdf")) {
    // pdf-parse v1 exports a function at default or module.exports
    const pdfParseModule = await import("pdf-parse");
    const pdfParse = (pdfParseModule.default ?? pdfParseModule) as unknown as (
      data: Buffer
    ) => Promise<{ text: string; numpages?: number }>;
    const parsed = await pdfParse(buffer);
    return {
      fileType: "pdf",
      rowCount: parsed.numpages || 1,
      extractedText: (parsed.text || "").trim().slice(0, 35000),
    };
  }

  // Fallback for .txt, .md, .log, .json
  const text = buffer.toString("utf-8").trim();
  const lineCount = text ? text.split(/\r?\n/).length : 0;
  return {
    fileType: "txt",
    rowCount: lineCount,
    extractedText: text.slice(0, 35000),
  };
}
