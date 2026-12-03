import { api } from '../../services/api';

export async function readExportError(error: unknown): Promise<string | null> {
  const data = (error as { response?: { data?: unknown } })?.response?.data;
  if (!(data instanceof Blob)) return null;
  try {
    const parsed = JSON.parse(await data.text());
    return typeof parsed?.error === 'string' ? parsed.error : null;
  } catch {
    return null;
  }
}

export function buildExportFilename(year: number, month?: number): string {
  const period = month ? `${year}-${String(month).padStart(2, '0')}` : String(year);
  return `lancamentos-${period}.csv`;
}

export async function downloadTransactionsCsv(
  params: Record<string, string | number | undefined>,
  filename: string
): Promise<void> {
  const response = await api.get<Blob>('/transactions/export', {
    params,
    responseType: 'blob',
  });

  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}