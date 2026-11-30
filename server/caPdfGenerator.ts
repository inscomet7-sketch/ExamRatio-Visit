import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import type {
  CurrentAffairsPdfPeriod,
  LiveCurrentAffairArticle,
} from '../src/types/exam.ts';
import {
  createPdfFontPack,
  drawExamRatioPosterPage,
  drawMixedText,
  toPdfWinAnsi,
  wrapMixedLines,
} from './pyqLibraryData.ts';
import { listLiveCurrentAffairs } from './currentAffairsEngine.ts';
import { CA_PDF_DIR } from './paths.ts';

export type CaPdfLanguageMode = 'en' | 'hi' | 'bilingual';

export interface CaPdfMeta {
  period: CurrentAffairsPdfPeriod;
  lang: CaPdfLanguageMode;
  title: string;
  articleCount: number;
  mcqCount: number;
  fileSizeBytes: number;
  generatedAt: string;
  dateRangeLabel: string;
}

const PERIOD_TITLES: Record<CurrentAffairsPdfPeriod, { en: string; hi: string; days: number }> = {
  daily: {
    en: 'Daily Current Affairs Digest & Quiz',
    hi: 'दैनिक करंट अफेयर्स डाइजेस्ट एवं प्रश्नोत्तरी',
    days: 2,
  },
  weekly: {
    en: 'Weekly Current Affairs Compendium',
    hi: 'साप्ताहिक करंट अफेयर्स संकलन',
    days: 7,
  },
  monthly: {
    en: 'Monthly Current Affairs Master PDF',
    hi: 'मासिक करंट अफेयर्स मास्टर पीडीएफ',
    days: 30,
  },
  '6months': {
    en: 'Last 6 Months Current Affairs Mega Digest',
    hi: 'पिछले 6 माह करंट अफेयर्स महा-संकलन',
    days: 180,
  },
};

function ensureCaPdfDir(): void {
  if (!fs.existsSync(CA_PDF_DIR)) {
    fs.mkdirSync(CA_PDF_DIR, { recursive: true });
  }
}

export function getCaPdfCacheFilePath(
  period: CurrentAffairsPdfPeriod,
  lang: CaPdfLanguageMode
): string {
  ensureCaPdfDir();
  return path.join(CA_PDF_DIR, `examratio_ca_${period}_${lang}.pdf`);
}

export function clearCaPdfCache(): void {
  try {
    if (!fs.existsSync(CA_PDF_DIR)) return;
    for (const file of fs.readdirSync(CA_PDF_DIR)) {
      if (file.endsWith('.pdf') || file.endsWith('.json')) {
        try {
          fs.unlinkSync(path.join(CA_PDF_DIR, file));
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
}

export function getArticlesForPeriod(
  db: DatabaseSync,
  period: CurrentAffairsPdfPeriod
): { articles: LiveCurrentAffairArticle[]; dateRangeLabel: string } {
  const cfg = PERIOD_TITLES[period];
  const now = new Date();
  const fromDt = new Date(now.getTime() - cfg.days * 24 * 60 * 60 * 1000);
  const fromDateStr = fromDt.toISOString().slice(0, 10);
  const toDateStr = now.toISOString().slice(0, 10);

  const all = listLiveCurrentAffairs(db, { limit: 200 });
  let filtered = all.filter((a) => String(a.publishedDate) >= fromDateStr);

  if (filtered.length === 0 && all.length > 0) {
    // If feeds had older verified dates (e.g. offline mode), use latest verified items up to sensible slice
    const sliceLimit = period === 'daily' ? 8 : period === 'weekly' ? 20 : period === 'monthly' ? 45 : 80;
    filtered = all.slice(0, sliceLimit);
  } else {
    const cap = period === 'daily' ? 20 : period === 'weekly' ? 40 : period === 'monthly' ? 75 : 120;
    filtered = filtered.slice(0, cap);
  }

  const dates = filtered.map((a) => a.publishedDate).filter(Boolean).sort();
  const minDate = dates[0] || fromDateStr;
  const maxDate = dates[dates.length - 1] || toDateStr;
  const dateRangeLabel = minDate === maxDate ? maxDate : `${minDate} to ${maxDate}`;
  return { articles: filtered, dateRangeLabel };
}

export async function generateCurrentAffairsPdf(
  db: DatabaseSync,
  period: CurrentAffairsPdfPeriod,
  lang: CaPdfLanguageMode = 'bilingual',
  forceRegenerate = false
): Promise<{ bytes: Uint8Array; meta: CaPdfMeta }> {
  const pdfPath = getCaPdfCacheFilePath(period, lang);
  const metaPath = `${pdfPath}.json`;

  if (!forceRegenerate && fs.existsSync(pdfPath) && fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as CaPdfMeta;
      const ageMs = Date.now() - Date.parse(meta.generatedAt || '');
      if (Number.isFinite(ageMs) && ageMs < 6 * 60 * 60 * 1000) {
        const bytes = fs.readFileSync(pdfPath);
        return { bytes, meta };
      }
    } catch {
      // regenerate cleanly
    }
  }

  const { articles, dateRangeLabel } = getArticlesForPeriod(db, period);
  const cfg = PERIOD_TITLES[period];

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`ExamRatio ${cfg.en} (${dateRangeLabel})`);
  pdfDoc.setAuthor('ExamRatio Editorial & News Desk');
  pdfDoc.setSubject(`${cfg.en} — SSC, Railway, Banking & State Exam Notes`);

  const fonts = await createPdfFontPack(pdfDoc);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;

  const drawTopBar = (p: PDFPage, pageNum: number) => {
    p.drawRectangle({
      x: 0,
      y: pageHeight - 36,
      width: pageWidth,
      height: 36,
      color: rgb(0.05, 0.08, 0.16),
    });
    drawMixedText(p, `EXAMRATIO CURRENT AFFAIRS  |  ${cfg.en.toUpperCase()}`, {
      x: marginX,
      y: pageHeight - 23,
      size: 8.5,
      bold: true,
      color: rgb(0.98, 0.84, 0.04),
      fonts,
    });
    drawMixedText(p, `Page ${pageNum}`, {
      x: pageWidth - marginX - 46,
      y: pageHeight - 23,
      size: 8.5,
      bold: true,
      color: rgb(0.9, 0.92, 0.96),
      fonts,
    });
  };

  drawExamRatioPosterPage(pdfDoc, fonts, {
    variant: 'opening',
    contextTitle: cfg.en,
    subtitle: `${cfg.hi} · Period: ${dateRangeLabel} · Verified News, Notes & MCQs`,
  });

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  drawTopBar(page, pdfDoc.getPageCount());
  let y = pageHeight - 60;

  const ensureSpace = (needed: number) => {
    if (y - needed < 48) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      drawTopBar(page, pdfDoc.getPageCount());
      y = pageHeight - 56;
    }
  };

  // Summary Cover Card
  page.drawRectangle({
    x: marginX,
    y: y - 96,
    width: contentWidth,
    height: 98,
    color: rgb(0.95, 0.97, 1.0),
    borderColor: rgb(0.15, 0.38, 0.92),
    borderWidth: 1.4,
  });

  drawMixedText(page, lang === 'hi' ? cfg.hi : cfg.en, {
    x: marginX + 14,
    y: y - 22,
    size: 13.5,
    bold: true,
    color: rgb(0.07, 0.18, 0.48),
    fonts,
  });
  drawMixedText(page, lang === 'bilingual' ? cfg.hi : `Exam Coverage: SSC CGL, CHSL, RRB NTPC, Group D, Police & Banking`, {
    x: marginX + 14,
    y: y - 40,
    size: 9.5,
    bold: true,
    color: rgb(0.18, 0.24, 0.34),
    fonts,
  });
  const totalMcqs = articles.reduce((sum, a) => sum + (a.mcqs?.length || 0), 0);
  drawMixedText(
    page,
    `Date Window: ${dateRangeLabel}  |  Articles Included: ${articles.length}  |  Exam MCQs: ${totalMcqs}  |  Lang: ${lang.toUpperCase()}`,
    {
      x: marginX + 14,
      y: y - 60,
      size: 8.6,
      bold: false,
      color: rgb(0.10, 0.36, 0.18),
      fonts,
    }
  );
  drawMixedText(page, `Generated on: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC  |  Verified Sources Only`, {
    x: marginX + 14,
    y: y - 78,
    size: 8.2,
    bold: false,
    color: rgb(0.32, 0.36, 0.44),
    fonts,
  });
  y -= 114;

  // Section 1: Important Exam One-Liners
  if (articles.length > 0) {
    ensureSpace(44);
    page.drawRectangle({
      x: marginX,
      y: y - 22,
      width: contentWidth,
      height: 24,
      color: rgb(0.08, 0.16, 0.36),
    });
    drawMixedText(
      page,
      lang === 'hi'
        ? 'भाग 1: प्रमुख परीक्षा वन-लाइनर (Important Exam One-Liners)'
        : 'SECTION 1: IMPORTANT EXAM ONE-LINERS',
      {
        x: marginX + 10,
        y: y - 15,
        size: 10,
        bold: true,
        color: rgb(0.98, 0.84, 0.04),
        fonts,
      }
    );
    y -= 32;

    articles.slice(0, 35).forEach((art, idx) => {
      const lineText =
        lang === 'hi'
          ? art.oneLinerHi || art.titleHi || art.titleEn
          : lang === 'en'
          ? art.oneLinerEn || art.titleEn
          : `${art.oneLinerEn || art.titleEn}${art.oneLinerHi && art.oneLinerHi !== art.titleEn ? ` | ${art.oneLinerHi}` : ''}`;

      const wrapped = wrapMixedLines(`${idx + 1}. [${art.category}] ${lineText}`, contentWidth - 10, 8.6, false, fonts);
      ensureSpace(wrapped.length * 12.5 + 4);
      for (const wl of wrapped) {
        drawMixedText(page, wl, {
          x: marginX + 6,
          y,
          size: 8.6,
          bold: false,
          color: rgb(0.12, 0.15, 0.22),
          fonts,
        });
        y -= 12.5;
      }
      y -= 3;
    });
    y -= 10;
  }

  // Section 2: Topic-Wise Detailed Short Notes & Key Facts
  const byCategory = new Map<string, LiveCurrentAffairArticle[]>();
  for (const art of articles) {
    const arr = byCategory.get(art.category) || [];
    arr.push(art);
    byCategory.set(art.category, arr);
  }

  ensureSpace(44);
  page.drawRectangle({
    x: marginX,
    y: y - 22,
    width: contentWidth,
    height: 24,
    color: rgb(0.08, 0.16, 0.36),
  });
  drawMixedText(
    page,
    lang === 'hi'
      ? 'भाग 2: विषयवार संक्षिप्त नोट्स एवं तथ्य (Topic-Wise Short Notes)'
      : 'SECTION 2: TOPIC-WISE DETAILED SHORT NOTES & EXAM FACTS',
    {
      x: marginX + 10,
      y: y - 15,
      size: 10,
      bold: true,
      color: rgb(0.98, 0.84, 0.04),
      fonts,
    }
  );
  y -= 34;

  if (articles.length === 0) {
    drawMixedText(page, 'No verified news articles found for this window yet. Refresh Current Affairs in ExamRatio.', {
      x: marginX + 6,
      y,
      size: 9.2,
      bold: false,
      color: rgb(0.3, 0.34, 0.4),
      fonts,
    });
    y -= 20;
  } else {
    let artIndex = 0;
    for (const [category, catItems] of byCategory.entries()) {
      ensureSpace(34);
      page.drawRectangle({
        x: marginX,
        y: y - 19,
        width: contentWidth,
        height: 20,
        color: rgb(0.92, 0.95, 1.0),
        borderColor: rgb(0.70, 0.80, 0.96),
        borderWidth: 0.8,
      });
      drawMixedText(page, `CATEGORY: ${category.toUpperCase()} (${catItems.length})`, {
        x: marginX + 8,
        y: y - 13,
        size: 9,
        bold: true,
        color: rgb(0.09, 0.24, 0.56),
        fonts,
      });
      y -= 28;

      for (const art of catItems) {
        artIndex++;
        const headline =
          lang === 'hi'
            ? art.titleHi || art.titleEn
            : lang === 'en'
            ? art.titleEn
            : `${art.titleEn}${art.titleHi && art.titleHi !== art.titleEn ? ` / ${art.titleHi}` : ''}`;

        const headLines = wrapMixedLines(`${artIndex}. ${headline}`, contentWidth - 10, 9.5, true, fonts);
        ensureSpace(headLines.length * 13 + 36);
        for (const hl of headLines) {
          drawMixedText(page, hl, {
            x: marginX + 4,
            y,
            size: 9.5,
            bold: true,
            color: rgb(0.06, 0.14, 0.34),
            fonts,
          });
          y -= 13;
        }

        drawMixedText(
          page,
          `Date: ${art.publishedDate}  |  Source: ${art.sourceName}  |  Exams: ${(art.examTags || []).join(', ')}`,
          {
            x: marginX + 8,
            y,
            size: 7.9,
            bold: true,
            color: rgb(0.07, 0.42, 0.20),
            fonts,
          }
        );
        y -= 13;

        const bodyText =
          lang === 'hi'
            ? art.fullContentHi || art.summaryHi || art.summaryEn
            : lang === 'en'
            ? art.fullContentEn || art.summaryEn || art.summaryHi
            : [art.summaryEn, art.summaryHi].filter((s, i, a) => Boolean(s) && a.indexOf(s) === i).join('\n');

        for (const bl of wrapMixedLines(bodyText, contentWidth - 14, 8.7, false, fonts)) {
          ensureSpace(13);
          drawMixedText(page, bl, {
            x: marginX + 8,
            y,
            size: 8.7,
            bold: false,
            color: rgb(0.16, 0.19, 0.25),
            fonts,
          });
          y -= 12.5;
        }

        if (art.facts && art.facts.length > 0) {
          for (const fact of art.facts.slice(0, 5)) {
            for (const fl of wrapMixedLines(`• ${fact}`, contentWidth - 20, 8.4, false, fonts)) {
              ensureSpace(12);
              drawMixedText(page, fl, {
                x: marginX + 14,
                y,
                size: 8.4,
                bold: false,
                color: rgb(0.12, 0.22, 0.36),
                fonts,
              });
              y -= 12;
            }
          }
        }

        const whyNote = lang === 'hi' ? art.whyItMattersHi : art.whyItMattersEn || art.whyItMattersHi;
        if (whyNote) {
          for (const wl of wrapMixedLines(`Exam Note: ${whyNote}`, contentWidth - 20, 8.3, true, fonts)) {
            ensureSpace(12);
            drawMixedText(page, wl, {
              x: marginX + 14,
              y,
              size: 8.3,
              bold: true,
              color: rgb(0.45, 0.24, 0.04),
              fonts,
            });
            y -= 12;
          }
        }
        y -= 8;
      }
    }
  }

  // Section 3: Exam-Oriented Practice MCQs + Verified Answer Key
  const allMcqs: Array<{
    qNo: number;
    category: string;
    question: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation: string;
  }> = [];

  for (const art of articles) {
    for (const m of art.mcqs || []) {
      const question = lang === 'hi' ? m.questionHi || m.questionEn : m.questionEn || m.questionHi;
      const options = lang === 'hi' && m.optionsHi?.length === 4 ? m.optionsHi : m.optionsEn;
      const explanation = lang === 'hi' ? m.explanationHi || m.explanationEn : m.explanationEn || m.explanationHi;
      if (question && options?.length === 4) {
        allMcqs.push({
          qNo: allMcqs.length + 1,
          category: art.category,
          question,
          options,
          correctIndex: m.correctIndex,
          explanation,
        });
      }
      if (allMcqs.length >= 60) break;
    }
    if (allMcqs.length >= 60) break;
  }

  if (allMcqs.length > 0) {
    ensureSpace(50);
    page.drawRectangle({
      x: marginX,
      y: y - 22,
      width: contentWidth,
      height: 24,
      color: rgb(0.08, 0.16, 0.36),
    });
    drawMixedText(
      page,
      lang === 'hi'
        ? `भाग 3: परीक्षा उपयोगी अभ्यास प्रश्न एवं उत्तर कुंजी (${allMcqs.length} MCQs)`
        : `SECTION 3: EXAM-ORIENTED PRACTICE MCQs & ANSWER KEY (${allMcqs.length} Qs)`,
      {
        x: marginX + 10,
        y: y - 15,
        size: 10,
        bold: true,
        color: rgb(0.98, 0.84, 0.04),
        fonts,
      }
    );
    y -= 34;

    const letters = ['A', 'B', 'C', 'D'];
    for (const m of allMcqs) {
      const qLines = wrapMixedLines(`Q${m.qNo}. [${m.category}] ${m.question}`, contentWidth - 10, 8.8, true, fonts);
      ensureSpace(qLines.length * 13 + 54);
      for (const ql of qLines) {
        drawMixedText(page, ql, {
          x: marginX + 4,
          y,
          size: 8.8,
          bold: true,
          color: rgb(0.08, 0.18, 0.44),
          fonts,
        });
        y -= 12.5;
      }

      for (let oi = 0; oi < 4; oi++) {
        const cx = oi % 2 === 0 ? marginX + 12 : marginX + contentWidth / 2;
        drawMixedText(page, `(${letters[oi]}) ${String(m.options[oi]).slice(0, 38)}`, {
          x: cx,
          y,
          size: 8.3,
          bold: false,
          color: rgb(0.12, 0.14, 0.18),
          fonts,
        });
        if (oi % 2 === 1) y -= 12.5;
      }

      const ansText = `Answer: (${letters[m.correctIndex]}) ${m.explanation ? `— ${m.explanation}` : ''}`;
      for (const al of wrapMixedLines(ansText, contentWidth - 18, 8.1, false, fonts)) {
        ensureSpace(12);
        drawMixedText(page, al, {
          x: marginX + 12,
          y,
          size: 8.1,
          bold: false,
          color: rgb(0.06, 0.42, 0.18),
          fonts,
        });
        y -= 11.5;
      }
      y -= 6;
    }
  }

  drawExamRatioPosterPage(pdfDoc, fonts, {
    variant: 'closing',
    contextTitle: cfg.en,
    subtitle: 'Revise Daily, Weekly, Monthly & 6-Month Current Affairs inside ExamRatio',
  });

  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    if (idx === 0 || idx === pages.length - 1) return;
    p.drawText(
      toPdfWinAnsi(`ExamRatio Current Affairs PDF (${period.toUpperCase()})  |  ${dateRangeLabel}  |  Page ${idx + 1} of ${pages.length}`),
      {
        x: marginX,
        y: 20,
        size: 7.4,
        font: fonts.en,
        color: rgb(0.45, 0.48, 0.54),
      }
    );
  });

  const bytes = await pdfDoc.save();
  const meta: CaPdfMeta = {
    period,
    lang,
    title: lang === 'hi' ? cfg.hi : cfg.en,
    articleCount: articles.length,
    mcqCount: allMcqs.length,
    fileSizeBytes: bytes.byteLength,
    generatedAt: new Date().toISOString(),
    dateRangeLabel,
  };

  ensureCaPdfDir();
  fs.writeFileSync(pdfPath, bytes);
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));

  return { bytes, meta };
}
