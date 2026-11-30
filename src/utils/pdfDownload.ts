import { getOrCreateClientId } from './aiClient.ts';

export class PdfDownloadError extends Error {
  isPremiumRequired: boolean;
  status: number;

  constructor(message: string, status: number, isPremiumRequired = false) {
    super(message);
    this.name = 'PdfDownloadError';
    this.status = status;
    this.isPremiumRequired = isPremiumRequired;
  }
}

export interface DownloadProtectedPdfOptions {
  url: string;
  fallbackFilename: string;
  token?: string | null;
  onProgress?: (pct: number) => void;
}

function parseFilenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utfMatch = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim());
    } catch {
      // ignore decode error
    }
  }
  const basicMatch = /filename="?([^";\n]+)"?/i.exec(header);
  if (basicMatch?.[1]) {
    return basicMatch[1].trim();
  }
  return fallback;
}

export async function downloadProtectedPdf({
  url,
  fallbackFilename,
  token,
  onProgress,
}: DownloadProtectedPdfOptions): Promise<{ filename: string; bytes: number }> {
  const headers: Record<string, string> = {
    'X-ExamRatio-Client': getOrCreateClientId(),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  onProgress?.(5);
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({} as { error?: string; code?: string }));
    const isPremium = res.status === 403 && data?.code === 'PREMIUM_REQUIRED';
    throw new PdfDownloadError(
      data?.error || (isPremium ? 'ExamRatio Premium is required to download this PDF.' : 'Download failed.'),
      res.status,
      isPremium
    );
  }

  const filename = parseFilenameFromDisposition(
    res.headers.get('Content-Disposition'),
    fallbackFilename.endsWith('.pdf') ? fallbackFilename : `${fallbackFilename}.pdf`
  );
  const totalBytes = Number(res.headers.get('Content-Length') || 0);

  let blob: Blob;
  let received = 0;

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const copy = new Uint8Array(value.byteLength);
        copy.set(value);
        chunks.push(copy);
        received += value.byteLength;
        if (totalBytes > 0) {
          onProgress?.(Math.min(98, Math.max(8, Math.round((received / totalBytes) * 95))));
        } else {
          onProgress?.(Math.min(92, 20 + chunks.length * 8));
        }
      }
    }
    blob = new Blob(chunks, { type: 'application/pdf' });
  } else {
    const buf = await res.arrayBuffer();
    received = buf.byteLength;
    blob = new Blob([buf], { type: 'application/pdf' });
  }

  onProgress?.(100);

  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }

  return { filename, bytes: received || blob.size };
}
