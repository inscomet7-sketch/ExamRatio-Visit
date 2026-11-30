import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  CaAutomationConfig,
  CaFeedRecord,
  CaIngestRunLog,
  CurrentAffairMcq,
  CurrentAffairsCategory,
  CurrentAffairsPdfPeriod,
  LiveCurrentAffairArticle,
} from '../src/types/exam.ts';

export const CA_CATEGORIES: CurrentAffairsCategory[] = [
  'National',
  'International',
  'Economy',
  'Science and Technology',
  'Defence',
  'Sports',
  'Awards',
  'Appointments',
  'Government Schemes',
  'Important Reports and Indexes',
];

const VALID_CA_CATEGORIES = new Set<CurrentAffairsCategory>(CA_CATEGORIES);

export const ALL_NEWS_THUMBNAILS: string[] = [
  '/media/news/isro_rocket.jpg',
  '/media/news/economy_rbi.jpg',
  '/media/news/defence_tech.jpg',
  '/media/news/parliament_india.jpg',
  '/media/news/global_summit.jpg',
  '/media/news/sports_awards.jpg',
  '/media/news/green_solar.jpg',
  '/media/news/ai_semiconductor.jpg',
  '/media/news/railway_vande.jpg',
  '/media/news/supreme_court.jpg',
  '/media/news/agriculture_scheme.jpg',
  '/media/news/banking_digital.jpg',
  '/media/news/defence_navy.jpg',
  '/media/news/healthcare_hospital.jpg',
  '/media/news/appointments_office.jpg',
  '/media/news/national_awards.jpg',
  '/media/news/rbi_budget.jpg',
  '/media/news/maritime_port.jpg',
  '/media/news/border_highway.jpg',
  '/media/news/constitution_book.jpg',
  '/media/news/cricket_trophy.jpg',
  '/media/news/cyclone_weather.jpg',
  '/media/news/film_festival.jpg',
  '/media/news/university_campus.jpg',
  '/media/news/science_space.jpg',
  '/media/news/governance_brief.jpg',
  '/media/news/national_policy.jpg',
  '/media/news/exam_prep.jpg',
  '/media/news/admit_portal.jpg',
  '/media/news/govt_updates.jpg',
];

export function pickTopicMatchedNewsImage(
  headline: string,
  category: string,
  usedSet?: Set<string>
): string {
  const txt = `${headline || ''} ${category || ''}`.toLowerCase();
  const candidates: string[] = [];
  const push = (url: string) => {
    if (!candidates.includes(url)) candidates.push(url);
  };

  if (/\b(isro|gaganyaan|aditya|chandrayaan|pslv|gslv|lvm3|satellite|rocket|space|orbit|nasa|launch)\b/i.test(txt)) {
    push('/media/news/isro_rocket.jpg');
    push('/media/news/science_space.jpg');
  }
  if (/\b(navy|maritime|warship|submarine|fleet|port|sagarmala|shipping|ocean|indian ocean|coast guard)\b/i.test(txt)) {
    push('/media/news/defence_navy.jpg');
    push('/media/news/maritime_port.jpg');
  }
  if (/\b(drdo|missile|fighter|tejas|brahmos|defence|army|air force|exercise|military|border|ladakh|highway|bro)\b/i.test(txt)) {
    push('/media/news/defence_tech.jpg');
    push('/media/news/border_highway.jpg');
  }
  if (/\b(ai|artificial intelligence|semiconductor|chip|quantum|telecom|6g|5g|cyber|digital|tech|software)\b/i.test(txt)) {
    push('/media/news/ai_semiconductor.jpg');
    push('/media/news/science_space.jpg');
  }
  if (/\b(rbi|repo|mpc|inflation|gdp|budget|fiscal|tax|gst|finance commission|imf|world bank|economy)\b/i.test(txt)) {
    push('/media/news/rbi_budget.jpg');
    push('/media/news/economy_rbi.jpg');
  }
  if (/\b(bank|upi|npci|sebi|fintech|rupee|loan|credit|rbi digital)\b/i.test(txt)) {
    push('/media/news/banking_digital.jpg');
    push('/media/news/economy_rbi.jpg');
  }
  if (/\b(solar|green|hydrogen|renewable|climate|wind|ev|electric|net zero|cop|energy|carbon)\b/i.test(txt)) {
    push('/media/news/green_solar.jpg');
  }
  if (/\b(cyclone|weather|imd|monsoon|flood|earthquake|disaster|ndrf|rain)\b/i.test(txt)) {
    push('/media/news/cyclone_weather.jpg');
  }
  if (/\b(health|hospital|aiims|vaccine|medical|icmr|who|disease|pharma|ayushman)\b/i.test(txt)) {
    push('/media/news/healthcare_hospital.jpg');
  }
  if (/\b(agri|farmer|kisan|msp|crop|wheat|rice|rural|yojana|scheme|pm-|mission|welfare|subsidy)\b/i.test(txt)) {
    push('/media/news/agriculture_scheme.jpg');
    push('/media/news/governance_brief.jpg');
  }
  if (/\b(supreme court|court|judiciary|judge|cji|constitution|article|verdict|tribunal|law)\b/i.test(txt)) {
    push('/media/news/supreme_court.jpg');
    push('/media/news/constitution_book.jpg');
  }
  if (/\b(parliament|lok sabha|rajya sabha|cabinet|bill|ordinance|ministry|election|eci)\b/i.test(txt)) {
    push('/media/news/parliament_india.jpg');
    push('/media/news/national_policy.jpg');
  }
  if (/\b(railway|train|vande bharat|metro|rrb|loco|corridor|station)\b/i.test(txt)) {
    push('/media/news/railway_vande.jpg');
  }
  if (/\b(cricket|bcci|ipl|icc|world cup|test match|t20|trophy)\b/i.test(txt)) {
    push('/media/news/cricket_trophy.jpg');
    push('/media/news/sports_awards.jpg');
  }
  if (/\b(sport|olympic|medal|chess|badminton|athletic|asian games|hockey|champion)\b/i.test(txt)) {
    push('/media/news/sports_awards.jpg');
  }
  if (/\b(film|iffi|oscar|cinema|heritage|unesco|culture|festival)\b/i.test(txt)) {
    push('/media/news/film_festival.jpg');
  }
  if (/\b(award|padma|bharat ratna|nobel|jnanpith|sahitya|khel ratna|arjuna|prize|honour)\b/i.test(txt)) {
    push('/media/news/national_awards.jpg');
  }
  if (/\b(appoint|chairman|governor|director|cag|chief|ceo|commissioner|president|takes charge)\b/i.test(txt)) {
    push('/media/news/appointments_office.jpg');
  }
  if (/\b(summit|g20|brics|asean|sco|quad|un|united nations|bilateral|treaty|international|foreign|global)\b/i.test(txt)) {
    push('/media/news/global_summit.jpg');
  }
  if (/\b(admit|city slip|hall ticket|answer key|otr|notification|vacancy)\b/i.test(txt)) {
    push('/media/news/admit_portal.jpg');
    push('/media/news/govt_updates.jpg');
  }
  if (/\b(result|merit|scorecard|cutoff|university|education|ugc|neet|exam|ssc|upsc|campus)\b/i.test(txt)) {
    push('/media/news/university_campus.jpg');
    push('/media/news/exam_prep.jpg');
  }

  for (const fallbackUrl of ALL_NEWS_THUMBNAILS) {
    push(fallbackUrl);
  }

  if (usedSet) {
    for (const c of candidates) {
      if (!usedSet.has(c)) {
        usedSet.add(c);
        return c;
      }
    }
    let hash = 0;
    for (let i = 0; i < txt.length; i++) hash = (hash * 31 + txt.charCodeAt(i)) >>> 0;
    return candidates[hash % candidates.length];
  }
  return candidates[0];
}

export function getCuratedNewsImageForCategory(category: string, headline = ''): string {
  return pickTopicMatchedNewsImage(headline, category);
}

interface SeedFeedSource {
  id: string;
  sourceName: string;
  url: string;
  defaultCategory: CurrentAffairsCategory;
  priority: boolean;
}

const DEFAULT_RSS_FEEDS: SeedFeedSource[] = [
  {
    id: 'pib_direct',
    sourceName: 'PIB (Government of India)',
    url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3',
    defaultCategory: 'National',
    priority: true,
  },
  {
    id: 'pib_hindi',
    sourceName: 'PIB Hindi (पत्र सूचना कार्यालय)',
    url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=2&Regid=3',
    defaultCategory: 'National',
    priority: true,
  },
  {
    id: 'pib_gnews',
    sourceName: 'PIB (Government Schemes)',
    url: 'https://news.google.com/rss/search?q=site:pib.gov.in&hl=en-IN&gl=IN&ceid=IN:en',
    defaultCategory: 'Government Schemes',
    priority: true,
  },
  {
    id: 'rbi_press',
    sourceName: 'Reserve Bank of India (RBI)',
    url: 'https://www.rbi.org.in/pressreleases_rss.xml',
    defaultCategory: 'Economy',
    priority: true,
  },
  {
    id: 'isro_space',
    sourceName: 'ISRO / Space Updates',
    url: 'https://news.google.com/rss/search?q=site:isro.gov.in+OR+%22ISRO%22+mission&hl=en-IN&gl=IN&ceid=IN:en',
    defaultCategory: 'Science and Technology',
    priority: true,
  },
  {
    id: 'pib_defence',
    sourceName: 'Ministry of Defence (India)',
    url: 'https://news.google.com/rss/search?q=DRDO+OR+%22Indian+Navy%22+OR+%22Defence+Exercise%22+site:pib.gov.in&hl=en-IN&gl=IN&ceid=IN:en',
    defaultCategory: 'Defence',
    priority: true,
  },
  {
    id: 'mea_india',
    sourceName: 'Ministry of External Affairs (MEA)',
    url: 'https://news.google.com/rss/search?q=site:mea.gov.in&hl=en-IN&gl=IN&ceid=IN:en',
    defaultCategory: 'International',
    priority: true,
  },
  {
    id: 'un_news',
    sourceName: 'United Nations (UN News)',
    url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml',
    defaultCategory: 'Important Reports and Indexes',
    priority: false,
  },
  {
    id: 'hindu_national',
    sourceName: 'The Hindu (National)',
    url: 'https://www.thehindu.com/news/national/feeder/default.rss',
    defaultCategory: 'National',
    priority: false,
  },
  {
    id: 'hindu_international',
    sourceName: 'The Hindu (International)',
    url: 'https://www.thehindu.com/news/international/feeder/default.rss',
    defaultCategory: 'International',
    priority: false,
  },
  {
    id: 'hindu_economy',
    sourceName: 'The Hindu (Economy)',
    url: 'https://www.thehindu.com/business/Economy/feeder/default.rss',
    defaultCategory: 'Economy',
    priority: false,
  },
  {
    id: 'hindu_scitech',
    sourceName: 'The Hindu (Science & Tech)',
    url: 'https://www.thehindu.com/sci-tech/science/feeder/default.rss',
    defaultCategory: 'Science and Technology',
    priority: false,
  },
  {
    id: 'hindu_sport',
    sourceName: 'The Hindu (Sports)',
    url: 'https://www.thehindu.com/sport/feeder/default.rss',
    defaultCategory: 'Sports',
    priority: false,
  },
  {
    id: 'bbc_world',
    sourceName: 'BBC World News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    defaultCategory: 'International',
    priority: false,
  },
  {
    id: 'bbc_hindi',
    sourceName: 'BBC News Hindi (बीबीसी हिन्दी)',
    url: 'https://feeds.bbci.co.uk/hindi/rss.xml',
    defaultCategory: 'National',
    priority: false,
  },
];

interface ParsedRssItem {
  title: string;
  link: string;
  description: string;
  imageUrl: string | null;
  pubDateIso: string;
  pubDateDay: string;
  sourceName: string;
  defaultCategory: CurrentAffairsCategory;
  guidHash: string;
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match ? decodeXmlEntities(match[1]) : '';
}

function normalizeDate(rawDate: string): { iso: string; day: string } {
  const ms = rawDate ? Date.parse(rawDate) : NaN;
  const dt = Number.isFinite(ms) ? new Date(ms) : new Date();
  const iso = dt.toISOString();
  return { iso, day: iso.slice(0, 10) };
}

function makeGuidHash(title: string, link: string): string {
  const normTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim()
    .slice(0, 140);
  const normUrl = link.trim().split('?')[0].toLowerCase();
  return crypto.createHash('sha256').update(`${normTitle}|${normUrl}`).digest('hex').slice(0, 28);
}

function extractRssImageUrl(block: string): string | null {
  const candidates: string[] = [];
  const mediaMatch = block.match(/<media:content[^>]+url=["']([^"']+)["']/i);
  if (mediaMatch?.[1]) candidates.push(mediaMatch[1]);
  const thumbMatch = block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
  if (thumbMatch?.[1]) candidates.push(thumbMatch[1]);
  const encMatch = block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image\/[^"']+["']/i);
  if (encMatch?.[1]) candidates.push(encMatch[1]);
  const imgMatch = block.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch?.[1]) candidates.push(imgMatch[1]);

  for (const raw of candidates) {
    const clean = raw
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .trim();
    const low = clean.toLowerCase();
    if (
      isSafePublicHttpUrl(clean) &&
      !low.includes('googleusercontent') &&
      !low.includes('gstatic.com') &&
      !low.includes('1x1') &&
      !low.includes('pixel') &&
      !low.includes('favicon')
    ) {
      return clean;
    }
  }
  return null;
}

function parseRssXml(xml: string, feed: CaFeedRecord): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];
  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];

  for (const rawBlock of itemMatches.slice(0, 12)) {
    const title = extractTag(rawBlock, 'title').slice(0, 260);
    let link = extractTag(rawBlock, 'link');
    if (!link) {
      const hrefMatch = rawBlock.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (hrefMatch) link = decodeXmlEntities(hrefMatch[1]);
    }
    const description = (
      extractTag(rawBlock, 'description') ||
      extractTag(rawBlock, 'summary') ||
      extractTag(rawBlock, 'content:encoded') ||
      title
    ).slice(0, 1800);

    const pubDateRaw =
      extractTag(rawBlock, 'pubDate') ||
      extractTag(rawBlock, 'published') ||
      extractTag(rawBlock, 'updated') ||
      extractTag(rawBlock, 'dc:date');

    if (!title || title.length < 15 || !isSafePublicHttpUrl(link)) {
      continue;
    }

    const { iso, day } = normalizeDate(pubDateRaw);
    const guidHash = makeGuidHash(title, link);
    const imageUrl = extractRssImageUrl(rawBlock);
    items.push({
      title,
      link,
      description,
      imageUrl,
      pubDateIso: iso,
      pubDateDay: day,
      sourceName: feed.sourceName,
      defaultCategory: feed.defaultCategory,
      guidHash,
    });
  }
  return items;
}

export function initCurrentAffairsSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ca_news (
      id TEXT PRIMARY KEY,
      title_en TEXT NOT NULL,
      title_hi TEXT NOT NULL,
      summary_hi TEXT NOT NULL,
      summary_en TEXT NOT NULL DEFAULT '',
      facts_json TEXT NOT NULL,
      why_it_matters_hi TEXT NOT NULL,
      why_it_matters_en TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      exam_tags_json TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      source_guid TEXT NOT NULL UNIQUE,
      published_date TEXT NOT NULL,
      published_at TEXT NOT NULL,
      mcqs_json TEXT NOT NULL,
      ai_verified INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ca_news_date ON ca_news(published_date DESC);
    CREATE INDEX IF NOT EXISTS idx_ca_news_category ON ca_news(category);

    CREATE TABLE IF NOT EXISTS ca_feeds (
      id TEXT PRIMARY KEY,
      source_name TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      default_category TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_fetched_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ca_ingest_runs (
      id TEXT PRIMARY KEY,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      fetched_count INTEGER NOT NULL DEFAULT 0,
      filtered_out_count INTEGER NOT NULL DEFAULT 0,
      published_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS ca_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ca_bookmarks (
      actor_id TEXT NOT NULL,
      article_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (actor_id, article_id)
    );

    CREATE TABLE IF NOT EXISTS ca_quiz_attempts (
      actor_id TEXT NOT NULL,
      article_id TEXT NOT NULL,
      mcq_id TEXT NOT NULL,
      selected_index INTEGER NOT NULL,
      is_correct INTEGER NOT NULL,
      attempted_at TEXT NOT NULL,
      PRIMARY KEY (actor_id, mcq_id)
    );
  `);

  const caCols = db.prepare('PRAGMA table_info(ca_news)').all() as Array<{ name: string }>;
  const ensureCol = (col: string, defSql: string) => {
    if (!caCols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ca_news ADD COLUMN ${col} ${defSql};`);
    }
  };
  ensureCol('image_url', 'TEXT');
  ensureCol('one_liner_en', "TEXT NOT NULL DEFAULT ''");
  ensureCol('one_liner_hi', "TEXT NOT NULL DEFAULT ''");
  ensureCol('full_content_en', "TEXT NOT NULL DEFAULT ''");
  ensureCol('full_content_hi', "TEXT NOT NULL DEFAULT ''");
  ensureCol('exam_pyq_note_en', "TEXT NOT NULL DEFAULT ''");
  ensureCol('exam_pyq_note_hi', "TEXT NOT NULL DEFAULT ''");

  const v2FeedsSeeded = db
    .prepare("SELECT value FROM ca_settings WHERE key = 'ca_feeds_v2_seeded'")
    .get() as { value?: string } | undefined;
  const feedCount = db.prepare('SELECT COUNT(*) AS cnt FROM ca_feeds').get() as { cnt: number };
  if (Number(feedCount?.cnt || 0) === 0 || !v2FeedsSeeded) {
    const insFeed = db.prepare(`
      INSERT OR IGNORE INTO ca_feeds (id, source_name, url, default_category, priority, enabled)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    for (const f of DEFAULT_RSS_FEEDS) {
      insFeed.run(f.id, f.sourceName, f.url, f.defaultCategory, f.priority ? 1 : 0);
    }
    db.prepare(
      `INSERT INTO ca_settings (key, value) VALUES ('ca_feeds_v2_seeded', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(new Date().toISOString());
  }

  const existingCfg = db.prepare('SELECT value FROM ca_settings WHERE key = ?').get('config') as
    | { value?: string }
    | undefined;
  if (!existingCfg) {
    const defaultCfg: CaAutomationConfig = {
      autoRefreshEnabled: true,
      refreshIntervalMinutes: 10,
      priorityIntervalMinutes: 5,
      enabledCategories: [...CA_CATEGORIES],
      lastRunAt: null,
      nextRunAt: null,
    };
    db.prepare('INSERT INTO ca_settings (key, value) VALUES (?, ?)').run(
      'config',
      JSON.stringify(defaultCfg)
    );
  }

  db.prepare(
    "UPDATE ca_ingest_runs SET status = 'failed', finished_at = ?, error_message = 'Interrupted by server restart' WHERE status = 'running'"
  ).run(new Date().toISOString());

  // One-time v3 migration: assign unique, topic-matched local /media/news/*.jpg thumbnails to every ca_news row
  const thumbsV3 = db
    .prepare("SELECT value FROM ca_settings WHERE key = 'ca_thumbs_v3_unique'")
    .get() as { value?: string } | undefined;
  if (!thumbsV3) {
    const allCaRows = db
      .prepare('SELECT id, title_en, category, image_url FROM ca_news ORDER BY published_at DESC, created_at DESC')
      .all() as Array<{ id: string; title_en: string; category: string; image_url: string | null }>;
    const usedThumbs = new Set<string>();
    const updThumb = db.prepare('UPDATE ca_news SET image_url = ? WHERE id = ?');
    for (const row of allCaRows) {
      const cur = (row.image_url || '').trim();
      const isUploadedLocal = cur.startsWith('/uploads/');
      const isValidLocalNews = cur.startsWith('/media/news/') && !usedThumbs.has(cur);
      if (isUploadedLocal) {
        continue;
      }
      if (isValidLocalNews) {
        usedThumbs.add(cur);
        continue;
      }
      const nextImg = pickTopicMatchedNewsImage(row.title_en, row.category, usedThumbs);
      updThumb.run(nextImg, row.id);
    }
    db.prepare(
      `INSERT INTO ca_settings (key, value) VALUES ('ca_thumbs_v3_unique', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(new Date().toISOString());
  }
}

export function listCaFeeds(db: DatabaseSync): CaFeedRecord[] {
  const rows = db
    .prepare('SELECT id, source_name, url, default_category, priority, enabled, last_fetched_at FROM ca_feeds ORDER BY priority DESC, source_name ASC')
    .all() as Array<{
    id: string;
    source_name: string;
    url: string;
    default_category: string;
    priority: number;
    enabled: number;
    last_fetched_at: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    sourceName: r.source_name,
    url: r.url,
    defaultCategory: VALID_CA_CATEGORIES.has(r.default_category as CurrentAffairsCategory)
      ? (r.default_category as CurrentAffairsCategory)
      : 'National',
    priority: r.priority === 1,
    enabled: r.enabled === 1,
    lastFetchedAt: r.last_fetched_at,
  }));
}

export function addCaFeed(
  db: DatabaseSync,
  input: { sourceName: string; url: string; defaultCategory: CurrentAffairsCategory; priority?: boolean }
): CaFeedRecord {
  const cleanUrl = input.url.trim();
  if (!isSafePublicHttpUrl(cleanUrl)) {
    throw new Error('Provide a valid public http(s) RSS URL.');
  }
  const cleanName = input.sourceName.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Source name is required.');
  }
  const cat = VALID_CA_CATEGORIES.has(input.defaultCategory) ? input.defaultCategory : 'National';
  const id = `feed-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO ca_feeds (id, source_name, url, default_category, priority, enabled)
    VALUES (?, ?, ?, ?, ?, 1)
  `).run(id, cleanName, cleanUrl, cat, input.priority ? 1 : 0);

  return {
    id,
    sourceName: cleanName,
    url: cleanUrl,
    defaultCategory: cat,
    priority: Boolean(input.priority),
    enabled: true,
    lastFetchedAt: null,
  };
}

export function getCaAutomationConfig(db: DatabaseSync): CaAutomationConfig {
  const row = db.prepare('SELECT value FROM ca_settings WHERE key = ?').get('config') as
    | { value?: string }
    | undefined;
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value) as Partial<CaAutomationConfig>;
      const cats = Array.isArray(parsed.enabledCategories)
        ? parsed.enabledCategories.filter((c): c is CurrentAffairsCategory =>
            VALID_CA_CATEGORIES.has(c as CurrentAffairsCategory)
          )
        : [...CA_CATEGORIES];
      const refreshMin = Math.max(5, Math.min(720, Number(parsed.refreshIntervalMinutes) || 10));
      const priorityMin = Math.max(5, Math.min(refreshMin, Number(parsed.priorityIntervalMinutes) || 5));
      return {
        autoRefreshEnabled: parsed.autoRefreshEnabled !== false,
        refreshIntervalMinutes: refreshMin,
        priorityIntervalMinutes: priorityMin,
        enabledCategories: cats.length > 0 ? cats : [...CA_CATEGORIES],
        lastRunAt: parsed.lastRunAt || null,
        nextRunAt: parsed.nextRunAt || null,
      };
    } catch {
      // fall through
    }
  }
  return {
    autoRefreshEnabled: true,
    refreshIntervalMinutes: 10,
    priorityIntervalMinutes: 5,
    enabledCategories: [...CA_CATEGORIES],
    lastRunAt: null,
    nextRunAt: null,
  };
}

export function saveCaAutomationConfig(db: DatabaseSync, cfg: CaAutomationConfig): CaAutomationConfig {
  const sanitized: CaAutomationConfig = {
    ...cfg,
    refreshIntervalMinutes: Math.max(5, Math.min(720, Number(cfg.refreshIntervalMinutes) || 10)),
    priorityIntervalMinutes: Math.max(5, Math.min(120, Number(cfg.priorityIntervalMinutes) || 5)),
  };
  db.prepare(`
    INSERT INTO ca_settings (key, value) VALUES ('config', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(JSON.stringify(sanitized));
  return sanitized;
}

interface DbCaNewsRow {
  id: string;
  title_en: string;
  title_hi: string;
  summary_hi: string;
  summary_en: string;
  facts_json: string;
  why_it_matters_hi: string;
  why_it_matters_en: string;
  category: string;
  exam_tags_json: string;
  source_name: string;
  source_url: string;
  published_date: string;
  published_at: string;
  mcqs_json: string;
  ai_verified: number;
  enabled: number;
  created_at: string;
  image_url?: string | null;
  one_liner_en?: string | null;
  one_liner_hi?: string | null;
  full_content_en?: string | null;
  full_content_hi?: string | null;
  exam_pyq_note_en?: string | null;
  exam_pyq_note_hi?: string | null;
}

function mapCaRow(r: DbCaNewsRow): LiveCurrentAffairArticle {
  const category = VALID_CA_CATEGORIES.has(r.category as CurrentAffairsCategory)
    ? (r.category as CurrentAffairsCategory)
    : 'National';
  const facts = (() => {
    try {
      const parsed = JSON.parse(r.facts_json);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  })();
  const examTags = (() => {
    try {
      const parsed = JSON.parse(r.exam_tags_json);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  })();
  const mcqs = (() => {
    try {
      const parsed = JSON.parse(r.mcqs_json);
      return Array.isArray(parsed) ? (parsed as CurrentAffairMcq[]) : [];
    } catch {
      return [];
    }
  })();

  const img =
    r.image_url && (r.image_url.startsWith('/media/') || r.image_url.startsWith('/uploads/') || isSafePublicHttpUrl(r.image_url))
      ? r.image_url
      : pickTopicMatchedNewsImage(r.title_en, category);

  const summaryEn = r.summary_en || r.summary_hi || r.title_en;
  const summaryHi = r.summary_hi || r.summary_en || r.title_hi;

  return {
    id: r.id,
    titleEn: r.title_en,
    titleHi: r.title_hi,
    summaryHi,
    summaryEn,
    oneLinerEn: r.one_liner_en || r.title_en,
    oneLinerHi: r.one_liner_hi || r.title_hi || r.title_en,
    fullContentEn:
      r.full_content_en ||
      [summaryEn, facts.length > 0 ? `Key Facts:\n• ${facts.join('\n• ')}` : '', r.why_it_matters_en ? `Exam Perspective:\n${r.why_it_matters_en}` : '']
        .filter(Boolean)
        .join('\n\n'),
    fullContentHi:
      r.full_content_hi ||
      [summaryHi, facts.length > 0 ? `प्रमुख तथ्य:\n• ${facts.join('\n• ')}` : '', r.why_it_matters_hi ? `परीक्षा उपयोगिता:\n${r.why_it_matters_hi}` : '']
        .filter(Boolean)
        .join('\n\n'),
    facts,
    whyItMattersHi: r.why_it_matters_hi,
    whyItMattersEn: r.why_it_matters_en,
    examPyqNoteEn: r.exam_pyq_note_en || r.why_it_matters_en || '',
    examPyqNoteHi: r.exam_pyq_note_hi || r.why_it_matters_hi || '',
    category,
    examTags,
    imageUrl: img,
    sourceName: r.source_name,
    sourceUrl: r.source_url,
    publishedDate: r.published_date,
    publishedAt: r.published_at,
    mcqs,
    aiVerified: r.ai_verified === 1,
    enabled: r.enabled === 1,
    createdAt: r.created_at,
  };
}

export function listLiveCurrentAffairs(
  db: DatabaseSync,
  opts: {
    category?: string;
    search?: string;
    date?: string;
    month?: string;
    period?: CurrentAffairsPdfPeriod;
    includeDisabled?: boolean;
    limit?: number;
  } = {}
): LiveCurrentAffairArticle[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (!opts.includeDisabled) {
    clauses.push('enabled = 1');
  }
  if (opts.category && VALID_CA_CATEGORIES.has(opts.category as CurrentAffairsCategory)) {
    clauses.push('category = ?');
    params.push(opts.category);
  }
  if (opts.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
    clauses.push('published_date = ?');
    params.push(opts.date);
  } else if (opts.month && /^\d{4}-\d{2}$/.test(opts.month)) {
    clauses.push('published_date LIKE ?');
    params.push(`${opts.month}%`);
  } else if (opts.period) {
    const daysBack =
      opts.period === 'daily' ? 2 : opts.period === 'weekly' ? 7 : opts.period === 'monthly' ? 30 : 180;
    const cutoff = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    clauses.push('published_date >= ?');
    params.push(cutoff);
  }
  if (opts.search && opts.search.trim()) {
    const term = `%${opts.search.trim()}%`;
    clauses.push(
      '(title_en LIKE ? OR title_hi LIKE ? OR summary_hi LIKE ? OR summary_en LIKE ? OR facts_json LIKE ? OR source_name LIKE ?)'
    );
    params.push(term, term, term, term, term, term);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.max(1, Math.min(250, Number(opts.limit) || 100));
  const rows = db
    .prepare(`SELECT * FROM ca_news ${whereSql} ORDER BY published_at DESC, created_at DESC LIMIT ?`)
    .all(...params, limit) as unknown as DbCaNewsRow[];

  return rows.map(mapCaRow);
}

export function upsertAdminCurrentAffair(
  db: DatabaseSync,
  input: {
    id?: string;
    titleEn: string;
    titleHi?: string;
    summaryEn: string;
    summaryHi?: string;
    oneLinerEn?: string;
    oneLinerHi?: string;
    fullContentEn?: string;
    fullContentHi?: string;
    whyItMattersEn?: string;
    whyItMattersHi?: string;
    category: CurrentAffairsCategory;
    examTags?: string[];
    facts?: string[];
    imageUrl?: string | null;
    sourceName?: string;
    publishedDate?: string;
    enabled?: boolean;
  }
): LiveCurrentAffairArticle {
  const cleanTitleEn = input.titleEn.trim().slice(0, 240);
  if (!cleanTitleEn || !input.summaryEn.trim()) {
    throw new Error('Title and Summary are required.');
  }
  const cat = VALID_CA_CATEGORIES.has(input.category) ? input.category : 'National';
  const titleHi = (input.titleHi || cleanTitleEn).trim().slice(0, 240);
  const summaryEn = input.summaryEn.trim().slice(0, 1500);
  const summaryHi = (input.summaryHi || summaryEn).trim().slice(0, 1500);
  const oneLinerEn = (input.oneLinerEn || cleanTitleEn).trim().slice(0, 320);
  const oneLinerHi = (input.oneLinerHi || titleHi).trim().slice(0, 320);
  const fullContentEn = (input.fullContentEn || summaryEn).trim().slice(0, 6000);
  const fullContentHi = (input.fullContentHi || summaryHi).trim().slice(0, 6000);
  const whyEn = (input.whyItMattersEn || 'High-yield static & dynamic linkage for SSC, Railway, and State Police GK sections.').trim().slice(0, 600);
  const whyHi = (input.whyItMattersHi || whyEn).trim().slice(0, 600);
  const facts = (input.facts || []).map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const examTags = (input.examTags && input.examTags.length > 0 ? input.examTags : ['SSC', 'Railway', 'Police']).slice(0, 6);
  const sourceName = (input.sourceName || 'ExamRatio Editorial Desk').trim().slice(0, 80);
  const publishedDate =
    input.publishedDate && /^\d{4}-\d{2}-\d{2}$/.test(input.publishedDate)
      ? input.publishedDate
      : new Date().toISOString().slice(0, 10);
  const publishedAt = `${publishedDate}T${new Date().toISOString().slice(11)}`;
  const imageUrl =
    input.imageUrl && (input.imageUrl.startsWith('/media/') || input.imageUrl.startsWith('/uploads/') || isSafePublicHttpUrl(input.imageUrl))
      ? input.imageUrl
      : pickTopicMatchedNewsImage(cleanTitleEn, cat);
  const enabled = input.enabled !== false ? 1 : 0;

  if (input.id) {
    const existing = db.prepare('SELECT id FROM ca_news WHERE id = ?').get(input.id) as { id?: string } | undefined;
    if (!existing?.id) {
      throw new Error('Current Affairs article not found.');
    }
    db.prepare(`
      UPDATE ca_news SET
        title_en = ?, title_hi = ?, summary_en = ?, summary_hi = ?,
        one_liner_en = ?, one_liner_hi = ?, full_content_en = ?, full_content_hi = ?,
        why_it_matters_en = ?, why_it_matters_hi = ?, category = ?,
        exam_tags_json = ?, facts_json = ?, image_url = ?, source_name = ?,
        published_date = ?, enabled = ?
      WHERE id = ?
    `).run(
      cleanTitleEn,
      titleHi,
      summaryEn,
      summaryHi,
      oneLinerEn,
      oneLinerHi,
      fullContentEn,
      fullContentHi,
      whyEn,
      whyHi,
      cat,
      JSON.stringify(examTags),
      JSON.stringify(facts),
      imageUrl,
      sourceName,
      publishedDate,
      enabled,
      input.id
    );
    const updated = db.prepare('SELECT * FROM ca_news WHERE id = ?').get(input.id) as unknown as DbCaNewsRow;
    return mapCaRow(updated);
  }

  const id = `ca-${crypto.randomUUID().slice(0, 10)}`;
  const guidHash = makeGuidHash(cleanTitleEn, `https://examratio.in/ca/${id}`);
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO ca_news (
      id, title_en, title_hi, summary_hi, summary_en, facts_json,
      why_it_matters_hi, why_it_matters_en, category, exam_tags_json,
      source_name, source_url, source_guid, published_date, published_at,
      mcqs_json, ai_verified, enabled, created_at,
      image_url, one_liner_en, one_liner_hi, full_content_en, full_content_hi
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    cleanTitleEn,
    titleHi,
    summaryHi,
    summaryEn,
    JSON.stringify(facts),
    whyHi,
    whyEn,
    cat,
    JSON.stringify(examTags),
    sourceName,
    `https://examratio.in/ca/${id}`,
    guidHash,
    publishedDate,
    publishedAt,
    JSON.stringify([]),
    enabled,
    nowIso,
    imageUrl,
    oneLinerEn,
    oneLinerHi,
    fullContentEn,
    fullContentHi
  );

  const created = db.prepare('SELECT * FROM ca_news WHERE id = ?').get(id) as unknown as DbCaNewsRow;
  return mapCaRow(created);
}

export function listCaIngestRuns(db: DatabaseSync, limit = 15): CaIngestRunLog[] {
  const rows = db
    .prepare('SELECT * FROM ca_ingest_runs ORDER BY started_at DESC LIMIT ?')
    .all(limit) as Array<{
    id: string;
    started_at: string;
    finished_at: string | null;
    fetched_count: number;
    filtered_out_count: number;
    published_count: number;
    status: string;
    error_message: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    fetchedCount: r.fetched_count,
    filteredOutCount: r.filtered_out_count,
    publishedCount: r.published_count,
    status: (r.status === 'completed' || r.status === 'failed' ? r.status : 'running') as CaIngestRunLog['status'],
    errorMessage: r.error_message,
  }));
}

interface GeminiEnrichedNewsItem {
  idx: number;
  examRelevant: boolean;
  rejectionReason?: string;
  category: CurrentAffairsCategory;
  titleHi: string;
  summaryHi: string;
  summaryEn: string;
  facts: string[];
  whyItMattersHi: string;
  whyItMattersEn: string;
  examTags: string[];
  mcqs: Array<{
    questionHi: string;
    questionEn: string;
    optionsHi: [string, string, string, string];
    optionsEn: [string, string, string, string];
    correctIndex: number;
    explanationHi: string;
    explanationEn: string;
  }>;
}

async function fetchRssBatch(
  db: DatabaseSync,
  priorityOnly = false
): Promise<{ items: ParsedRssItem[]; errors: string[] }> {
  const feeds = listCaFeeds(db).filter((f) => f.enabled && (!priorityOnly || f.priority));
  const perFeedBuckets: ParsedRssItem[][] = [];
  const errors: string[] = [];

  await Promise.allSettled(
    feeds.map(async (feed) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7500);
      try {
        const res = await fetch(feed.url, {
          signal: ctrl.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
          },
        });
        if (!res.ok) {
          errors.push(`${feed.sourceName}: HTTP ${res.status}`);
          return;
        }
        const xml = await res.text();
        db.prepare('UPDATE ca_feeds SET last_fetched_at = ? WHERE id = ?').run(
          new Date().toISOString(),
          feed.id
        );
        const parsed = parseRssXml(xml, feed);
        parsed.sort((a, b) => (b.pubDateIso > a.pubDateIso ? 1 : -1));
        if (parsed.length > 0) {
          perFeedBuckets.push(parsed);
        }
      } catch (err) {
        errors.push(`${feed.sourceName}: ${err instanceof Error ? err.message : 'fetch failed'}`);
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const interleaved: ParsedRssItem[] = [];
  const maxDepth = perFeedBuckets.reduce((m, b) => Math.max(m, b.length), 0);
  for (let i = 0; i < maxDepth; i++) {
    for (const bucket of perFeedBuckets) {
      if (i < bucket.length) {
        interleaved.push(bucket[i]);
      }
    }
  }

  const seenHashes = new Set<string>();
  const seenTitles = new Set<string>();
  const deduped: ParsedRssItem[] = [];
  for (const item of interleaved) {
    const titleKey = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .slice(0, 70);
    if (seenHashes.has(item.guidHash) || (titleKey.length > 15 && seenTitles.has(titleKey))) {
      continue;
    }
    seenHashes.add(item.guidHash);
    seenTitles.add(titleKey);
    deduped.push(item);
  }

  return { items: deduped, errors };
}

async function evaluateAndSummarizeBatchWithGemini(
  ai: GoogleGenAI,
  batch: ParsedRssItem[],
  enabledCategories: CurrentAffairsCategory[]
): Promise<{ items: GeminiEnrichedNewsItem[]; tokensEst: number }> {
  const promptItems = batch.map((it, idx) => ({
    idx,
    sourceName: it.sourceName,
    defaultCategory: it.defaultCategory,
    publishedDate: it.pubDateDay,
    headline: it.title,
    excerpt: it.description,
  }));

  const modelsToTry: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  const promptText =
    `You are an authoritative Indian Competitive Exam Current Affairs Editor (SSC CGL/CHSL/MTS, RRB NTPC/Group D, Banking IBPS/SBI, State PSC).\n` +
    `Evaluate ONLY the provided RSS news items. STRICTLY follow these rules:\n` +
    `1. Reject (examRelevant=false) celebrity gossip, movies/entertainment, routine local crime, political mudslinging, astrology, and commercials.\n` +
    `2. Accept (examRelevant=true) all genuine policy announcements, government schemes, PIB/RBI/ISRO/MEA/UN updates, economy/GDP/banking news, defence exercises/inductions, science/space missions, major awards, national/international summits, key appointments, global reports/indexes, and major national/international sports events within enabled categories: ${enabledCategories.join(', ')}.\n` +
    `3. NEVER invent facts, numbers, dates, or source URLs outside the provided item.\n` +
    `4. For each examRelevant=true item:\n` +
    `   - Write a crisp Hindi headline (titleHi).\n` +
    `   - Write a clear, simple Hindi summary (summaryHi, 3–4 sentences) and short English summary (summaryEn).\n` +
    `   - Extract 3–4 important exam facts in simple Hindi (facts).\n` +
    `   - Explain why this matters for SSC/Railway/Banking/State exams in simple Hindi (whyItMattersHi) and English (whyItMattersEn).\n` +
    `   - Generate STRICTLY 3 to 5 accurate exam-oriented MCQs (minimum 3 MCQs per accepted item, with 4 options each in Hindi & English, correctIndex 0..3, and clear Hindi & English explanations).\n` +
    `\nItems:\n${JSON.stringify(promptItems)}`;

  let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
  let lastErr: unknown = null;
  for (const candidate of modelsToTry) {
    try {
      response = await ai.models.generateContent({
        model: candidate.model,
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        config: {
          thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                idx: { type: Type.INTEGER },
                examRelevant: { type: Type.BOOLEAN },
                rejectionReason: { type: Type.STRING },
                category: { type: Type.STRING },
                titleHi: { type: Type.STRING },
                summaryHi: { type: Type.STRING },
                summaryEn: { type: Type.STRING },
                facts: { type: Type.ARRAY, items: { type: Type.STRING } },
                whyItMattersHi: { type: Type.STRING },
                whyItMattersEn: { type: Type.STRING },
                examTags: { type: Type.ARRAY, items: { type: Type.STRING } },
                mcqs: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionHi: { type: Type.STRING },
                      questionEn: { type: Type.STRING },
                      optionsHi: { type: Type.ARRAY, items: { type: Type.STRING } },
                      optionsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
                      correctIndex: { type: Type.INTEGER },
                      explanationHi: { type: Type.STRING },
                      explanationEn: { type: Type.STRING },
                    },
                    required: [
                      'questionHi',
                      'questionEn',
                      'optionsHi',
                      'optionsEn',
                      'correctIndex',
                      'explanationHi',
                      'explanationEn',
                    ],
                  },
                },
              },
              required: ['idx', 'examRelevant', 'category', 'titleHi', 'summaryHi', 'facts', 'whyItMattersHi', 'mcqs'],
            },
          },
        },
      });
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!response) {
    throw lastErr instanceof Error ? lastErr : new Error('Gemini news evaluation failed.');
  }

  const rawText = (response.text || '[]').trim();
  const parsed = JSON.parse(rawText);
  const tokensEst = Math.round((promptText.length + rawText.length) / 4);
  return {
    items: Array.isArray(parsed) ? (parsed as GeminiEnrichedNewsItem[]) : [],
    tokensEst,
  };
}

function classifyVerifiedRssCategory(
  title: string,
  description: string,
  fallback: CurrentAffairsCategory
): { relevant: boolean; category: CurrentAffairsCategory } {
  const text = `${title} ${description}`.toLowerCase();
  const junkRe = /\b(celebrity|bollywood|box office|horoscope|astrology|zodiac|fashion week|recipe|gossip)\b/i;
  if (junkRe.test(text)) {
    return { relevant: false, category: fallback };
  }
  if (/\b(drdo|missile|defence|navy|army|air force|exercise|warship|indigenous|brahmos|tejas)\b/i.test(text)) {
    return { relevant: true, category: 'Defence' };
  }
  if (/\b(rbi|repo rate|inflation|gdp|fiscal|sebi|rupee|imf|world bank|economy|gst|trade deficit|export)\b/i.test(text)) {
    return { relevant: true, category: 'Economy' };
  }
  if (/\b(isro|satellite|pslv|gslv|lvm3|space|quantum|ai|semiconductor|mission|telescope|vaccine|science)\b/i.test(text)) {
    return { relevant: true, category: 'Science and Technology' };
  }
  if (/\b(olympic|asian games|commonwealth|cricket|world cup|chess|badminton|gold medal|bcci|championship|medal)\b/i.test(text)) {
    return { relevant: true, category: 'Sports' };
  }
  if (/\b(padma|bharat ratna|award|nobel|sahitya|jnanpith|khel ratna|arjuna|prize)\b/i.test(text)) {
    return { relevant: true, category: 'Awards' };
  }
  if (/\b(appointed|chairman|governor|chief justice|director|ceo|commissioner|cag|takes charge)\b/i.test(text)) {
    return { relevant: true, category: 'Appointments' };
  }
  if (/\b(yojana|scheme|mission|abhiyan|cabinet approves|pm |pm-|subsidy|msp|budget|portal)\b/i.test(text)) {
    return { relevant: true, category: 'Government Schemes' };
  }
  if (/\b(index|report|ranking|human development|global|un|unesco|who|climate|summit|g20|brics|asean)\b/i.test(text)) {
    return { relevant: true, category: fallback === 'International' ? 'International' : 'Important Reports and Indexes' };
  }
  return { relevant: true, category: fallback };
}

let caIngestionInFlight = false;

export async function runCurrentAffairsIngestion(
  db: DatabaseSync,
  getGeminiClient: () => GoogleGenAI | null,
  maxNewItems = 8,
  opts: { priorityOnly?: boolean; onTokensUsed?: (tokens: number) => void; onPublished?: () => void } = {}
): Promise<CaIngestRunLog> {
  if (caIngestionInFlight) {
    const latest = listCaIngestRuns(db, 1)[0];
    if (latest) return latest;
  }

  caIngestionInFlight = true;
  const runId = `ca-run-${crypto.randomUUID().slice(0, 10)}`;
  const startedAt = new Date().toISOString();

  db.prepare(
    'INSERT INTO ca_ingest_runs (id, started_at, fetched_count, filtered_out_count, published_count, status) VALUES (?, ?, 0, 0, 0, ?)'
  ).run(runId, startedAt, 'running');

  let fetchedCount = 0;
  let filteredOutCount = 0;
  let publishedCount = 0;

  try {
    const cfg = getCaAutomationConfig(db);
    const { items, errors } = await fetchRssBatch(db, Boolean(opts.priorityOnly));
    fetchedCount = items.length;

    const existingGuids = new Set(
      (db.prepare('SELECT source_guid FROM ca_news').all() as Array<{ source_guid: string }>).map(
        (r) => r.source_guid
      )
    );
    const existingTitleNorms = new Set(
      (db.prepare('SELECT title_en FROM ca_news ORDER BY created_at DESC LIMIT 250').all() as Array<{ title_en: string }>).map(
        (r) => r.title_en.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim().slice(0, 65)
      )
    );

    const unseen = items.filter((item) => {
      if (existingGuids.has(item.guidHash)) return false;
      const norm = item.title.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim().slice(0, 65);
      if (norm.length > 15 && existingTitleNorms.has(norm)) return false;
      return true;
    });

    const ai = getGeminiClient();
    const candidates = unseen.slice(0, Math.min(20, maxNewItems + 10));
    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO ca_news (
        id, title_en, title_hi, summary_hi, summary_en, facts_json,
        why_it_matters_hi, why_it_matters_en, category, exam_tags_json,
        source_name, source_url, source_guid, published_date, published_at,
        mcqs_json, ai_verified, enabled, created_at,
        image_url, one_liner_en, one_liner_hi, full_content_en, full_content_hi
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `);
    const syncLegacyStmt = db.prepare(`
      INSERT OR IGNORE INTO current_affairs (
        id, title_en, title_hi, summary_en, summary_hi, category, published_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const processedSrcHashes = new Set<string>();

    if (candidates.length > 0 && ai) {
      const chunkSize = 5;
      for (let offset = 0; offset < candidates.length && publishedCount < maxNewItems; offset += chunkSize) {
        const chunk = candidates.slice(offset, offset + chunkSize);
        try {
          const { items: enriched, tokensEst } = await evaluateAndSummarizeBatchWithGemini(
            ai,
            chunk,
            cfg.enabledCategories
          );
          opts.onTokensUsed?.(tokensEst);

          for (const item of enriched) {
            if (publishedCount >= maxNewItems) break;
            const src = chunk[item.idx];
            if (!src) continue;
            processedSrcHashes.add(src.guidHash);

            if (!item.examRelevant) {
              filteredOutCount++;
              continue;
            }

            const category: CurrentAffairsCategory = VALID_CA_CATEGORIES.has(item.category)
              ? item.category
              : src.defaultCategory;

            if (!cfg.enabledCategories.includes(category)) {
              filteredOutCount++;
              continue;
            }

            const sanitizedMcqs: CurrentAffairMcq[] = (Array.isArray(item.mcqs) ? item.mcqs : [])
              .slice(0, 5)
              .filter(
                (m) =>
                  m.questionHi &&
                  Array.isArray(m.optionsHi) &&
                  m.optionsHi.length === 4 &&
                  Array.isArray(m.optionsEn) &&
                  m.optionsEn.length === 4
              )
              .map((m, idx) => ({
                id: `camcq-${crypto.randomUUID().slice(0, 8)}-${idx}`,
                questionHi: String(m.questionHi).trim(),
                questionEn: String(m.questionEn || m.questionHi).trim(),
                optionsHi: m.optionsHi.slice(0, 4).map((o) => String(o)) as [string, string, string, string],
                optionsEn: m.optionsEn.slice(0, 4).map((o) => String(o)) as [string, string, string, string],
                correctIndex:
                  Number.isInteger(m.correctIndex) && m.correctIndex >= 0 && m.correctIndex <= 3
                    ? m.correctIndex
                    : 0,
                explanationHi: String(m.explanationHi || '').trim(),
                explanationEn: String(m.explanationEn || m.explanationHi || '').trim(),
              }));

            if (sanitizedMcqs.length < 2 || !item.summaryHi || !item.titleHi) {
              filteredOutCount++;
              continue;
            }

            const id = `ca-${crypto.randomUUID().slice(0, 10)}`;
            const facts = (Array.isArray(item.facts) ? item.facts : [])
              .map((f) => String(f).trim())
              .filter(Boolean)
              .slice(0, 6);
            const examTags = (Array.isArray(item.examTags) && item.examTags.length > 0
              ? item.examTags
              : ['SSC', 'Railway', 'Banking', 'State PSC']
            )
              .map((t) => String(t).trim())
              .slice(0, 4);
            const recentImgRows = db
              .prepare("SELECT image_url FROM ca_news WHERE image_url LIKE '/media/news/%' ORDER BY created_at DESC LIMIT 28")
              .all() as Array<{ image_url: string }>;
            const recentUsed = new Set(recentImgRows.map((x) => x.image_url));
            const imageUrl = src.imageUrl || pickTopicMatchedNewsImage(src.title, category, recentUsed);
            const summaryEnClean = (item.summaryEn || src.description).trim().slice(0, 900);
            const summaryHiClean = item.summaryHi.trim().slice(0, 900);
            const fullEn = [summaryEnClean, facts.length > 0 ? `Key Facts:\n• ${facts.join('\n• ')}` : '', item.whyItMattersEn || ''].filter(Boolean).join('\n\n');
            const fullHi = [summaryHiClean, facts.length > 0 ? `प्रमुख तथ्य:\n• ${facts.join('\n• ')}` : '', item.whyItMattersHi].filter(Boolean).join('\n\n');

            const res = insertStmt.run(
              id,
              src.title,
              item.titleHi.trim(),
              summaryHiClean,
              summaryEnClean,
              JSON.stringify(facts),
              item.whyItMattersHi.trim(),
              (item.whyItMattersEn || '').trim(),
              category,
              JSON.stringify(examTags),
              src.sourceName,
              src.link,
              src.guidHash,
              src.pubDateDay,
              src.pubDateIso,
              JSON.stringify(sanitizedMcqs),
              1,
              new Date().toISOString(),
              imageUrl,
              src.title.slice(0, 260),
              item.titleHi.trim().slice(0, 260),
              fullEn,
              fullHi
            );

            if (res.changes > 0) {
              publishedCount++;
              syncLegacyStmt.run(
                id,
                src.title.slice(0, 200),
                item.titleHi.trim().slice(0, 200),
                summaryEnClean.slice(0, 500),
                summaryHiClean.slice(0, 500),
                category,
                src.pubDateDay
              );
            }
          }
        } catch {
          // If Gemini batch call fails or quota hits, fall through to resilient verified-RSS ingestion below
        }
      }
    }

    // Resilient fallback for verified real RSS items when Gemini key is unavailable or batch failed (never fabricates news/dates)
    for (const src of candidates) {
      if (publishedCount >= maxNewItems) break;
      if (processedSrcHashes.has(src.guidHash)) continue;
      const cls = classifyVerifiedRssCategory(src.title, src.description, src.defaultCategory);
      if (!cls.relevant || !cfg.enabledCategories.includes(cls.category)) {
        filteredOutCount++;
        continue;
      }
      const id = `ca-${crypto.randomUUID().slice(0, 10)}`;
      const desc = src.description.replace(/\s+/g, ' ').trim();
      const sentences = desc
        .split(/(?<=[.!?।])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 18)
        .slice(0, 4);
      const summary = desc.slice(0, 700) || src.title;
      const recentImgRows = db
        .prepare("SELECT image_url FROM ca_news WHERE image_url LIKE '/media/news/%' ORDER BY created_at DESC LIMIT 28")
        .all() as Array<{ image_url: string }>;
      const recentUsed = new Set(recentImgRows.map((x) => x.image_url));
      const imageUrl = src.imageUrl || pickTopicMatchedNewsImage(src.title, cls.category, recentUsed);
      const res = insertStmt.run(
        id,
        src.title,
        src.title,
        summary,
        summary,
        JSON.stringify(sentences.length > 0 ? sentences : [src.title]),
        `स्रोत (${src.sourceName}) द्वारा जारी आधिकारिक अपडेट — SSC, रेलवे एवं राज्य परीक्षाओं के लिए उपयोगी।`,
        `Verified update from ${src.sourceName} — relevant for SSC, Railway, and State Competitive Examinations.`,
        cls.category,
        JSON.stringify(['SSC', 'Railway', 'Police']),
        src.sourceName,
        src.link,
        src.guidHash,
        src.pubDateDay,
        src.pubDateIso,
        JSON.stringify([]),
        0,
        new Date().toISOString(),
        imageUrl,
        src.title.slice(0, 260),
        src.title.slice(0, 260),
        summary,
        summary
      );
      if (res.changes > 0) {
        publishedCount++;
        syncLegacyStmt.run(
          id,
          src.title.slice(0, 200),
          src.title.slice(0, 200),
          summary.slice(0, 500),
          summary.slice(0, 500),
          cls.category,
          src.pubDateDay
        );
      }
    }

    const finishedAt = new Date().toISOString();
    const nextRunAt = new Date(
      Date.now() + (cfg.refreshIntervalMinutes || 10) * 60 * 1000
    ).toISOString();
    saveCaAutomationConfig(db, {
      ...cfg,
      lastRunAt: finishedAt,
      nextRunAt,
    });

    if (publishedCount > 0) {
      opts.onPublished?.();
    }

    const partialWarn =
      errors.length > 0 && publishedCount === 0 && fetchedCount === 0 ? errors.slice(0, 3).join('; ') : null;

    db.prepare(
      'UPDATE ca_ingest_runs SET finished_at = ?, fetched_count = ?, filtered_out_count = ?, published_count = ?, status = ?, error_message = ? WHERE id = ?'
    ).run(finishedAt, fetchedCount, filteredOutCount, publishedCount, 'completed', partialWarn, runId);

    return {
      id: runId,
      startedAt,
      finishedAt,
      fetchedCount,
      filteredOutCount,
      publishedCount,
      status: 'completed',
      errorMessage: partialWarn,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const finishedAt = new Date().toISOString();
    db.prepare(
      'UPDATE ca_ingest_runs SET finished_at = ?, fetched_count = ?, filtered_out_count = ?, published_count = ?, status = ?, error_message = ? WHERE id = ?'
    ).run(finishedAt, fetchedCount, filteredOutCount, publishedCount, 'failed', errMsg.slice(0, 400), runId);

    return {
      id: runId,
      startedAt,
      finishedAt,
      fetchedCount,
      filteredOutCount,
      publishedCount,
      status: 'failed',
      errorMessage: errMsg.slice(0, 400),
    };
  } finally {
    caIngestionInFlight = false;
  }
}

export function startCurrentAffairsScheduler(
  db: DatabaseSync,
  getGeminiClient: () => GoogleGenAI | null,
  onTokensUsed?: (tokens: number) => void,
  onPublished?: () => void
): () => void {
  const bootTimer = setTimeout(() => {
    try {
      const cfg = getCaAutomationConfig(db);
      if (!cfg.autoRefreshEnabled) return;
      const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM ca_news WHERE enabled = 1').get() as { cnt: number };
      const lastMs = cfg.lastRunAt ? Date.parse(cfg.lastRunAt) : 0;
      const stale = !lastMs || Date.now() - lastMs >= 10 * 60 * 1000;
      if (Number(countRow?.cnt || 0) < 4 || stale) {
        void runCurrentAffairsIngestion(db, getGeminiClient, 8, { onTokensUsed, onPublished });
      }
    } catch (err) {
      console.error('Current affairs boot check warning:', err);
    }
  }, 4500);

  let lastPriorityCheckMs = 0;

  // Poll scheduler every 5 minutes (supports 5-min priority official feeds & 10-min full RSS refresh)
  const interval = setInterval(() => {
    try {
      const cfg = getCaAutomationConfig(db);
      if (!cfg.autoRefreshEnabled) return;
      const nowMs = Date.now();
      const lastMs = cfg.lastRunAt ? Date.parse(cfg.lastRunAt) : 0;
      const fullIntervalMs = Math.max(5, cfg.refreshIntervalMinutes || 10) * 60 * 1000;
      const priorityIntervalMs = Math.max(5, cfg.priorityIntervalMinutes || 5) * 60 * 1000;

      if (!lastMs || nowMs - lastMs >= fullIntervalMs) {
        lastPriorityCheckMs = nowMs;
        void runCurrentAffairsIngestion(db, getGeminiClient, 8, { onTokensUsed, onPublished });
      } else if (nowMs - lastPriorityCheckMs >= priorityIntervalMs) {
        lastPriorityCheckMs = nowMs;
        void runCurrentAffairsIngestion(db, getGeminiClient, 5, {
          priorityOnly: true,
          onTokensUsed,
          onPublished,
        });
      }
    } catch (err) {
      console.error('Current affairs scheduler warning:', err);
    }
  }, 5 * 60 * 1000);

  return () => {
    clearTimeout(bootTimer);
    clearInterval(interval);
  };
}
