import Papa from 'papaparse';

/** A CSV file with its columns renamed to the app's own names. */
export interface CsvFile {
  rows: Record<string, unknown>[];
  errors: string[];
  /** Which column of the file each field came from. */
  columns: Record<string, string>;
}

/** Puts "Row 2: …" messages from several checks in the order of the file. */
export const byRow = (errors: string[]) =>
  [...errors].sort((a, b) => Number(a.match(/^Row (\d+)/)?.[1] ?? 0) - Number(b.match(/^Row (\d+)/)?.[1] ?? 0));

/** Finds the column for each field: first by exact name, then by part of the name. */
export function matchColumns(headers: string[], names: Record<string, string[]>): Record<string, string> {
  const plain = (text: string) => text.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const columns: Record<string, string> = {};
  const free = () => headers.filter((header) => !Object.values(columns).includes(header));
  for (const matches of [(header: string, name: string) => header === name, (header: string, name: string) => header.includes(name)]) {
    for (const [field, options] of Object.entries(names)) {
      if (columns[field]) continue;
      const found = free().find((header) => options.some((name) => matches(plain(header), name)));
      if (found) columns[field] = found;
    }
  }
  return columns;
}

/** Reads a CSV file. Rows with the wrong number of columns are reported and left out. */
export function readCsv(file: File, names: Record<string, string[]>): Promise<CsvFile> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      complete: ({ data, errors, meta }) => {
        const columns = matchColumns(meta.fields ?? [], names);
        const broken = new Set(errors.flatMap((error) => (error.row === undefined ? [] : [error.row])));
        resolve({
          columns,
          errors: [...broken].map((row) => `Row ${row + 1}: the number of columns is wrong. Put amounts with commas in quotes`),
          rows: data.flatMap((source, index) => broken.has(index) ? [] : [{
            ...Object.fromEntries(Object.entries(columns).map(([field, column]) => [field, source[column]?.trim() ?? ''])),
            row: index + 1,
          }]),
        });
      },
      error: reject,
    });
  });
}
