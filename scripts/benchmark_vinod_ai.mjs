#!/usr/bin/env node
import 'dotenv/config';

const BASE_URL = process.env.BENCHMARK_URL || 'http://127.0.0.1:3000';
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE?.trim();

const SAMPLE_QUERIES = [
  'Show current app health digest',
  'Summarize active subscription plans and user count',
  'Change app primary color to #1D4ED8',
  'Enable announcement banner saying Daily AI Mock Tests Live Now',
  'How many PYQ PDFs are currently published?',
  'Check failed orders count and membership summary',
  'Prepare preview to add exam category Bihar SSC Inter Level',
  'Enable daily tests and rankings feature flags',
  'Give a concise summary of active languages and default language',
  'Diagnose database and content readiness',
];

async function loginAdmin() {
  if (!ADMIN_PASSCODE) {
    throw new Error('Set ADMIN_PASSCODE in environment to run Vinod AI live benchmark.');
  }
  const r = await fetch(`${BASE_URL}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: ADMIN_PASSCODE }),
  });
  const data = await r.json();
  if (!r.ok || !data.token) {
    throw new Error(`Admin login failed: ${JSON.stringify(data)}`);
  }
  return data.token;
}

async function runSingleStream(token, prompt) {
  const t0 = Date.now();
  let firstChunkMs = null;
  let errorMsg = null;
  let cacheHit = false;

  const res = await fetch(`${BASE_URL}/api/ai/admin-stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, history: [] }),
  });

  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => '');
    return { ok: false, firstChunkMs: null, totalMs: Date.now() - t0, cacheHit: false, error: `HTTP ${res.status}: ${txt}` };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split('\n\n');
    buf = parts.pop() || '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      try {
        const evt = JSON.parse(line.slice(5).trim());
        if (evt.type === 'chunk' && firstChunkMs === null) {
          firstChunkMs = Date.now() - t0;
        } else if (evt.type === 'done') {
          if (evt.cacheHit) cacheHit = true;
        } else if (evt.type === 'error') {
          errorMsg = evt.error;
        }
      } catch {
        // ignore partial chunk
      }
    }
  }

  const totalMs = Date.now() - t0;
  return {
    ok: !errorMsg,
    firstChunkMs: firstChunkMs ?? totalMs,
    totalMs,
    cacheHit,
    error: errorMsg,
  };
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  const totalQueries = Math.max(1, Math.min(100, Number(process.argv[2]) || 100));
  console.log(`Running Vinod AI streaming benchmark (${totalQueries} queries -> ${BASE_URL})...`);
  const token = await loginAdmin();

  const firstChunks = [];
  const totals = [];
  let cacheHits = 0;
  let failures = 0;

  for (let i = 0; i < totalQueries; i++) {
    const prompt = SAMPLE_QUERIES[i % SAMPLE_QUERIES.length];
    const outcome = await runSingleStream(token, prompt);
    if (!outcome.ok) {
      failures++;
      if (failures <= 3) console.warn(`Query #${i + 1} error:`, outcome.error);
    }
    firstChunks.push(outcome.firstChunkMs);
    totals.push(outcome.totalMs);
    if (outcome.cacheHit) cacheHits++;
  }

  firstChunks.sort((a, b) => a - b);
  totals.sort((a, b) => a - b);

  const avg = (arr) => (arr.length ? Math.round(arr.reduce((s, n) => s + n, 0) / arr.length) : 0);

  console.log(
    JSON.stringify(
      {
        queries: totalQueries,
        failures,
        cacheHits,
        cacheHitRatePct: Math.round((cacheHits / totalQueries) * 100),
        firstChunkMs: { avg: avg(firstChunks), p50: percentile(firstChunks, 50), p95: percentile(firstChunks, 95) },
        totalMs: { avg: avg(totals), p50: percentile(totals, 50), p95: percentile(totals, 95) },
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Benchmark failed:', err.message);
  process.exit(1);
});
