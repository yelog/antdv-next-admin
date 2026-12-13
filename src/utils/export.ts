/**
 * Excel 导入导出工具
 * 基于原生实现，不依赖第三方库，生成标准 CSV 格式
 */

export interface ExportColumn {
  title: string;
  dataIndex: string;
  /** 自定义格式化 */
  render?: (value: unknown, record: unknown) => string;
}

function csvCell(value: unknown): string {
  const text = String(value);
  // Keep spreadsheet programs from interpreting imported text as formulas.
  const safe = typeof value === "string" && /^\s*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

/**
 * 导出数据为 CSV 文件
 */
export function exportToCSV(
  columns: ExportColumn[],
  data: unknown[],
  filename: string = "export",
) {
  const BOM = "\uFEFF";
  const header = columns.map((col) => csvCell(col.title)).join(",");
  const rows = data.map((record) =>
    columns
      .map((col) => {
        const recordObj = record as Record<string, unknown>;
        const value = col.render
          ? col.render(recordObj[col.dataIndex], record)
          : (recordObj[col.dataIndex] ?? "");
        return csvCell(value);
      })
      .join(","),
  );

  const csv = BOM + [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, `${filename}.csv`);
}

/**
 * 解析 CSV 文件为数据数组
 */
export function parseCSVText(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? "\n";
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === "," || char === "\r" || char === "\n") {
      row.push(field.trim());
      field = "";
      closed = false;
      if (char !== ",") {
        if (row.length > 1 || row[0]) rows.push(row);
        row = [];
        if (char === "\r" && text[i + 1] === "\n") i++;
      }
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else if (closed || char === '"') {
      throw new Error("Unexpected CSV quote");
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  return rows;
}

export async function parseCSV(file: File): Promise<string[][]> {
  return parseCSVText(await file.text());
}

/**
 * 导出数据为 JSON 文件
 */
export function exportToJSON(data: unknown, filename: string = "export") {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
  downloadBlob(blob, `${filename}.json`);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
