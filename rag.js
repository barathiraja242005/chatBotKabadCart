'use strict';

const https  = require('https');
const http   = require('http');
const { URL } = require('url');

const SITE          = 'https://kabadcart.com';
const REFRESH_MS    = 6 * 60 * 60 * 1000; // re-scrape every 6 hours
const K1 = 1.5, B = 0.75;

// ─── SCRAPING: extract text from Next.js JS bundles ──────────────────────────

function fetchUrl(url, redirects = 4) {
  return new Promise((resolve, reject) => {
    try {
      const u   = new URL(url);
      const mod = u.protocol === 'https:' ? https : http;
      const req = mod.get(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KabadCart-Bot/1.0)' },
        timeout: 14000,
      }, res => {
        const loc = res.headers.location;
        if ([301,302,303,307,308].includes(res.statusCode) && loc && redirects > 0) {
          return fetchUrl(new URL(loc, url).href, redirects - 1).then(resolve).catch(reject);
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', c => { body += c; if (body.length > 600_000) req.destroy(); });
        res.on('end', () => resolve(body));
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    } catch (e) { reject(e); }
  });
}

// Discover chunk URLs from homepage HTML
function discoverChunkUrls(html) {
  const urls = new Set();
  const re = /\/_next\/static\/chunks\/[^"'\s)]+\.js/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    urls.add(SITE + m[0]);
  }
  return [...urls];
}

// Extract readable text from HTML pages (prices, headings, paragraphs)
function extractHtmlText(html) {
  const clean = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#\d+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s.length >= 12 && s.length <= 600 && /[a-zA-Z]/.test(s));
}

// Additional page paths to try for prices and content
const EXTRA_PATHS = ['/rates', '/scrap-rates', '/daily-rates', '/pricing', '/price-list', '/about', '/services'];

// Filter for genuine human-readable text strings (not JSX/CSS/code)
const NOISE_RE = /className|tailwind|import |export |require\(|webpack|_next|chunk|module\.|React\.|undefined|null\b|=>|&&|\|\||\.jsx|\.js"|border-|rounded-|shadow-|hover:|focus:|animate-|^bg-|^text-|^p-\d|^m-\d|gap-\d|flex-|grid-|col-|row-|sm:|md:|lg:|z-\d|inset-|overflow-|transition-|duration-|delay-|opacity-|scale-|translate-|justify-|items-|cursor-|pointer-events|ring-|outline-|min-|max-|aspect-|whitespace-|tracking-|leading-|font-/;

function extractStrings(js) {
  const seen = new Set();
  const out  = [];
  const re   = /"([A-Z₹][^"\\]{12,500})"/g;
  let m;
  while ((m = re.exec(js)) !== null) {
    // Strip control characters and normalize whitespace
    const t = m[1].replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim();
    if (seen.has(t))      continue;
    if (NOISE_RE.test(t)) continue;
    if (!/[a-z]{4,}/.test(t)) continue;
    const words = (t.match(/\S+/g) || []).length;
    // Allow short price strings (₹ symbol or "per kg") even if < 5 words
    const isPriceLine = /[₹]|\bper\s*kg\b|\brs\.?\s*\d/i.test(t);
    if (words < 5 && !isPriceLine) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

async function scrapeWebsite() {
  console.log('[rag] scraping kabadcart.com…');
  let html;
  try {
    html = await fetchUrl(SITE);
  } catch (e) {
    console.error('[rag] failed to fetch homepage:', e.message);
    return [];
  }

  const allStrings = [];

  // Scrape HTML text from homepage + common price/content pages
  allStrings.push(...extractHtmlText(html));
  for (const path of EXTRA_PATHS) {
    try {
      const pageHtml = await fetchUrl(SITE + path);
      const texts = extractHtmlText(pageHtml);
      if (texts.length) {
        console.log(`[rag] ${path}: ${texts.length} text items`);
        allStrings.push(...texts);
      }
    } catch {}
    await new Promise(r => setTimeout(r, 100));
  }

  // Also scrape JS bundles (catches strings embedded in Next.js components)
  const chunkUrls = discoverChunkUrls(html);
  console.log(`[rag] found ${chunkUrls.length} JS chunks`);
  for (const url of chunkUrls) {
    try {
      const js = await fetchUrl(url);
      allStrings.push(...extractStrings(js));
    } catch {}
    await new Promise(r => setTimeout(r, 80));
  }

  const unique = [...new Set(allStrings)];
  console.log(`[rag] extracted ${unique.length} text items from website`);
  return unique;
}

// ─── BM25 INDEX FOR WEBSITE CONTENT ─────────────────────────────────────────

const WEB_STOP = new Set([
  'a','an','the','is','are','was','were','be','been','being','have','has','had',
  'do','does','did','will','would','could','should','may','might','shall','can',
  'i','me','my','we','our','you','your','he','she','it','they','them','their',
  'this','that','these','those','with','for','on','at','by','from','to','of',
  'in','into','or','and','but','not','no','so','if','as','up','out','how',
  'what','when','where','why','which','who','any','all','each','every','both',
  'few','more','most','some','than','then','there','about','after','before',
  'also','just','very','get','go','use','make','need','want','give','take',
  'come','know','look','see','tell','try','keep','put','same','back','much',
  'even','off','between','via','let','well','too','its','us','its','your'
]);

function wTok(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/)
    .filter(w => w.length > 1 && !WEB_STOP.has(w));
}

function wStem(w) {
  if (w.length < 4) return w;
  if (w.endsWith('tion')) return w.slice(0, -4);
  if (w.endsWith('ing'))  return w.slice(0, -3);
  if (w.endsWith('ied'))  return w.slice(0, -3) + 'y';
  if (w.endsWith('ed'))   return w.slice(0, -2);
  if (w.endsWith('ly'))   return w.slice(0, -2);
  if (w.endsWith('ies'))  return w.slice(0, -3) + 'y';
  if (w.endsWith('es') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s')  && w.length > 3) return w.slice(0, -1);
  return w;
}

function wProc(text) { return wTok(text).map(wStem); }

let WEB_DOCS = [];
let WEB_DF   = {};

// Build a set of FAQ token sets for deduplication
let _faqTokenSets = null;
function getFaqTokenSets() {
  if (_faqTokenSets) return _faqTokenSets;
  // Lazy-load FAQS from the parent module context — passed in via buildWebIndex
  return _faqTokenSets;
}

function tokenSetW(text) {
  return new Set(wProc(text));
}

// Returns true if snippet is NOT already covered by any FAQ answer (> 65% overlap)
function isUniqueFromFaqs(snippet, faqTokenSets) {
  const sSet = tokenSetW(snippet);
  if (!sSet.size) return false;
  for (const faqSet of faqTokenSets) {
    const overlap = [...sSet].filter(t => faqSet.has(t)).length;
    if (overlap / sSet.size > 0.65) return false; // too similar to a FAQ
  }
  return true;
}

function buildWebIndex(strings, faqAnswers) {
  // Build FAQ token sets for dedup
  const faqTokenSets = (faqAnswers || []).map(a => tokenSetW(a));

  // Filter out strings that are essentially duplicated FAQ content
  const unique = strings.filter(s => isUniqueFromFaqs(s, faqTokenSets));
  console.log(`[rag] ${strings.length} web items → ${unique.length} after FAQ dedup`);

  WEB_DOCS = unique.map(text => {
    const toks = wProc(text);
    const tf   = {};
    toks.forEach(t => { tf[t] = (tf[t] || 0) + 1; });
    return { text, tf, len: toks.length };
  });
  WEB_DF = {};
  WEB_DOCS.forEach(({ tf }) => Object.keys(tf).forEach(t => { WEB_DF[t] = (WEB_DF[t] || 0) + 1; }));
}

function searchWeb(query, topK = 4) {
  if (!WEB_DOCS.length) return [];
  const qtoks = wProc(query);
  if (!qtoks.length)   return [];

  const N     = WEB_DOCS.length;
  const avgdl = WEB_DOCS.reduce((s, d) => s + d.len, 0) / N;

  return WEB_DOCS
    .map(doc => {
      let score = 0, matched = 0;
      for (const t of qtoks) {
        const tf = doc.tf[t];
        if (!tf) continue;
        const df  = WEB_DF[t] || 1;
        const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);
        const nrm = (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * doc.len / avgdl));
        score += idf * nrm;
        matched++;
      }
      // Require ≥2 matched tokens for multi-word queries (same guard as FAQ BM25)
      const minMatch = qtoks.length >= 2 ? 2 : 1;
      if (matched < minMatch) score = 0;
      return { text: doc.text, score };
    })
    .filter(r => r.score > 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(r => r.text);
}

// ─── HYBRID ANSWER ASSEMBLY (no API key required) ────────────────────────────
// Combines FAQ answer + relevant website snippets into a structured response.
// Website snippets are only appended when they add new information not already
// covered by the FAQ answer (measured by token-level overlap < 55%).

function tokenSet(text) {
  return new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 3));
}

function isAdditive(snippet, faqText) {
  if (!faqText) return true;
  const sWords  = tokenSet(snippet);
  const fqWords = tokenSet(faqText);
  if (!sWords.size) return false;
  const shared  = [...sWords].filter(w => fqWords.has(w)).length;
  return (shared / sWords.size) < 0.55; // < 55% overlap → genuinely new info
}

const STRONG_FAQ = 0.8; // question-level BM25 score above which FAQ is reliable

// hybridAnswer: score-aware dual-source answer assembly
// Returns { reply, source } or null if nothing found
function hybridAnswer(faqMatch, faqScore, webSnippets) {
  if (!faqMatch && !webSnippets.length) return null;

  const faqText   = faqMatch ? faqMatch.a : '';
  const additive  = webSnippets.filter(s => isAdditive(s, faqText));
  const hasAddWeb = additive.length > 0;

  // ── Strong FAQ match ──────────────────────────────────────────────────────
  if (faqMatch && faqScore >= STRONG_FAQ) {
    if (hasAddWeb) {
      return {
        reply:  `${faqMatch.a}\n\nFrom KabadCart's website: ${additive[0]}`,
        source: 'hybrid',
      };
    }
    return { reply: faqMatch.a, source: 'faq' };
  }

  // ── Weak/incidental FAQ match — prefer web content ────────────────────────
  if (faqMatch && hasAddWeb) {
    // Web snippet leads; append short FAQ context if it adds something
    const faqShort = faqMatch.a.length > 160 ? faqMatch.a.slice(0, 157) + '…' : faqMatch.a;
    return {
      reply:  `${additive[0]}\n\nRelated: ${faqShort}`,
      source: 'hybrid',
    };
  }

  // ── FAQ only (no useful web supplement) ───────────────────────────────────
  if (faqMatch) {
    return { reply: faqMatch.a, source: 'faq' };
  }

  // ── Web only (no FAQ match at all) ────────────────────────────────────────
  if (webSnippets.length) {
    return {
      reply:  `Here's what KabadCart's website says:\n\n${webSnippets[0]}\n\nFor full details, visit kabadcart.com`,
      source: 'web',
    };
  }

  return null;
}

// ─── INIT & REFRESH ──────────────────────────────────────────────────────────

let ready = false;

async function init(faqAnswers) {
  const strings = await scrapeWebsite();
  buildWebIndex(strings, faqAnswers);
  ready = true;

  setInterval(async () => {
    try {
      const strings = await scrapeWebsite();
      buildWebIndex(strings, faqAnswers);
    } catch (e) {
      console.error('[rag] refresh failed:', e.message);
    }
  }, REFRESH_MS);
}

function isReady() { return ready; }

module.exports = { init, searchWeb, hybridAnswer, isReady };
