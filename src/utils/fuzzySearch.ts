import { useEffect, useState } from 'react';
import type { SearchResultItem } from '../types/exam.ts';

const SYNONYM_MAP: Record<string, string[]> = {
  percentage: ['math', 'maths', 'mathematics', 'arithmetic', 'ratio', 'profit', 'discount', 'interest', 'quantitative', 'aptitude'],
  percent: ['math', 'maths', 'mathematics', 'arithmetic', 'ratio', 'profit'],
  profit: ['math', 'maths', 'mathematics', 'arithmetic', 'percentage', 'loss'],
  trigonometry: ['math', 'maths', 'mathematics', 'advance', 'geometry', 'algebra'],
  algebra: ['math', 'maths', 'mathematics', 'advance', 'geometry'],
  geometry: ['math', 'maths', 'mathematics', 'mensuration', 'advance'],
  mensuration: ['math', 'maths', 'mathematics', 'geometry', 'area', 'volume'],
  math: ['mathematics', 'quantitative', 'arithmetic', 'aptitude'],
  maths: ['mathematics', 'quantitative', 'arithmetic', 'aptitude'],
  quant: ['mathematics', 'quantitative', 'arithmetic', 'aptitude'],
  reasoning: ['intelligence', 'verbal', 'non-verbal', 'puzzle', 'syllogism', 'coding'],
  polity: ['constitution', 'article', 'parliament', 'citizenship', 'fundamental', 'amendment', 'governance'],
  constitution: ['polity', 'article', 'preamble', 'amendment'],
  article: ['polity', 'constitution', 'amendment'],
  history: ['ancient', 'medieval', 'modern', 'freedom', 'harappan', 'mughal', 'gandhi'],
  geography: ['river', 'monsoon', 'mountain', 'climate', 'soil', 'atlas'],
  economy: ['economics', 'budget', 'rbi', 'inflation', 'fiscal', 'banking'],
  biology: ['cell', 'vitamin', 'disease', 'human', 'botany', 'zoology', 'science'],
  physics: ['motion', 'optics', 'light', 'electricity', 'force', 'sound', 'science'],
  chemistry: ['acid', 'base', 'periodic', 'metal', 'chemical', 'science'],
  science: ['physics', 'chemistry', 'biology', 'general science', 'ncert'],
  computer: ['cpu', 'osi', 'network', 'ms office', 'shortcut', 'memory', 'cyber'],
  english: ['grammar', 'vocab', 'vocabulary', 'idiom', 'synonym', 'antonym', 'comprehension'],
  hindi: ['vyakaran', 'sandhi', 'samas', 'muhavare', 'alankar', 'ras'],
  gk: ['general awareness', 'static', 'current affairs', 'lucent'],
  ca: ['current affairs', 'monthly', 'capsule', 'awards', 'summit'],
  ntpc: ['railway', 'rrb', 'cbt'],
  rrb: ['railway', 'ntpc', 'group d', 'alp', 'technician', 'rpf'],
  cgl: ['ssc', 'combined graduate', 'tier'],
  chsl: ['ssc', 'combined higher', 'ldc'],
  police: ['constable', 'si', 'up police', 'bihar police', 'rpf'],
  upsc: ['ias', 'cse', 'pcs', 'prelims', 'state pcs'],
};

function boundedEditDistanceOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a === b) return true;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

export function fuzzyMatchesQuery(haystack: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const hay = haystack.toLowerCase();
  if (hay.includes(q)) return true;

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return hay.includes(q);

  const hayWords = hay.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);

  return tokens.every((tok) => {
    if (hay.includes(tok)) return true;
    const syns = SYNONYM_MAP[tok];
    if (syns && syns.some((s) => hay.includes(s))) return true;
    for (const [key, list] of Object.entries(SYNONYM_MAP)) {
      if (key.startsWith(tok) && (hay.includes(key) || list.some((s) => hay.includes(s)))) {
        return true;
      }
    }
    if (tok.length >= 4) {
      return hayWords.some(
        (hw) => hw.startsWith(tok.slice(0, -1)) || boundedEditDistanceOne(tok, hw)
      );
    }
    return false;
  });
}

export function useRemoteLibrarySearch(query: string): {
  results: SearchResultItem[];
  searching: boolean;
} {
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setSearching(true);
        try {
          const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
          const data = (await res.json().catch(() => null)) as {
            results?: SearchResultItem[];
          } | null;
          if (!cancelled) {
            setResults(Array.isArray(data?.results) ? data.results.slice(0, 6) : []);
          }
        } catch {
          if (!cancelled) setResults([]);
        } finally {
          if (!cancelled) setSearching(false);
        }
      })();
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  return { results, searching };
}
