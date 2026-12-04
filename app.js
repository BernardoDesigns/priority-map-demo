/* ── Presentation constants ── */
const CATEGORY_COLORS = {
  'Capture':  '#B07A2E',   // amber-brass
  'Recall':   '#D81E7A',   // magenta
  'Brief':    '#8B5CC7',   // purple
  'Connect':  '#4493C6',   // blue
  'Admin':    '#9C8B73',   // muted tan
};

// Light mode only: the unfilled surface pills' text and border, each the
// surface color darkened (same hue) to 4.6:1 on the chart card (--raised
// #F0EDE8), the darkest light background a pill sits on. Dots and filled
// pills keep the surface color; dark mode doesn't use these.
const CATEGORY_INK_LIGHT = {
  'Capture':  '#8D6225',
  'Recall':   '#C91C71',
  'Brief':    '#8250C3',
  'Connect':  '#2F709A',
  'Admin':    '#776854',
};

// A surface pill's colors as custom properties; the CSS picks them per mode.
function pillStyle(s) {
  const c = SURF[s]?.c || '#888';
  return '--surface:' + c + ';--ink:' + (CATEGORY_INK_LIGHT[s] || c);
}

const PALETTE = [
  '#D85A30', '#378ADD', '#7F77DD', '#1D9E75',
  '#B08D57', '#C75DAB', '#5DA6C7', '#8B6FC0',
];

// order keyed on the surface values used in data/priority_clusters.json
const CATEGORY_ORDER = ['Capture', 'Recall', 'Brief', 'Connect', 'Admin'];
const CATEGORY_MERGE = {};

const ACRONYMS = {
  'RTL': 'right-to-left', 'LTR': 'left-to-right', 'AI': 'AI',
  'TT': 'Trending Topics', 'PR': 'public relations',
  'CSM': 'customer success manager', 'DM': 'direct message',
  'IG': 'Instagram', 'FB': 'Facebook', 'CSV': 'CSV export',
  'UX': 'user experience', 'UI': 'user interface', 'API': 'API',
  'URL': 'URL', 'SSO': 'single sign-on', 'CTA': 'call to action',
  'KPI': 'key performance indicator', 'ROI': 'return on investment',
  'SLA': 'service-level agreement', 'QA': 'quality assurance',
  'ETA': 'estimated time',
};

// Short-name expansions for customer names. Empty: Atrium's synthetic
// customers already use their full names.
const CUSTOMER_NAMES = {};

let SURF = {};
let SK = [];
let D = [];
let active = null;
let panelMode = null; // 'category' | 'unprioritized' | 'search'
// Feedback that isn't in a cluster, sorted by what it needs (data/triage.json).
// Themes, requests the AI left off the map, and single requests. `decision` on any of them is this session's call; null means open.
let TRIAGE = { themes: [], omitted: [], singles: [] };
let triageSection = 'themes';
let FEEDBACK = {}; // notion_id -> [record], every record in the dataset
let selected = null; // the cluster whose card is open, or null
let renderBaseBody = null; // renderer for the active panel mode's native body

function categoryColor(name) {
  if (CATEGORY_COLORS[name]) return CATEGORY_COLORS[name];
  const idx = Object.keys(CATEGORY_COLORS).length;
  CATEGORY_COLORS[name] = PALETTE[idx % PALETTE.length];
  return CATEGORY_COLORS[name];
}

function expandAcronyms(text) {
  return text.replace(/\b[A-Z]{2,}\b/g, (match, at) => {
    const expanded = ACRONYMS[match];
    if (!expanded || expanded === match) return match;
    const startsSentence = at === 0 || /[.!?]\s+$/.test(text.slice(0, at));
    return startsSentence ? expanded.charAt(0).toUpperCase() + expanded.slice(1) : expanded;
  });
}

function expandCustomerName(name) {
  return CUSTOMER_NAMES[name] || name;
}

/* Light grammar pass: fix third-person verbs at sentence starts */
function polishGrammar(text) {
  // Fix bare verbs at the start of a sentence (customer feedback style)
  const verbFixes = [
    [/\bWant /g, 'Wants '],
    [/\bNeed /g, 'Needs '],
    [/\bLike /g, 'Likes '],
    [/\bPrefer /g, 'Prefers '],
    [/\bExpect /g, 'Expects '],
    [/\bUse /g, 'Uses '],
    [/\bHave /g, 'Has '],
    [/\bFeel /g, 'Feels '],
    [/\bThink /g, 'Thinks '],
    [/\bSay /g, 'Says '],
    [/\bAsk /g, 'Asks '],
    [/\bReport /g, 'Reports '],
    [/\bRequest /g, 'Requests '],
    [/\bSuggest /g, 'Suggests '],
    [/\bMention /g, 'Mentions '],
  ];
  let result = text;
  verbFixes.forEach(([pattern, replacement]) => {
    result = result.replace(pattern, replacement);
  });
  return result;
}

/* ── Data loading ──
 * The data is synthetic and never changes, so it ships as static JSON in
 * /data rather than living in a database. Ordering that the old queries
 * asked the server for is applied here instead.
 */

async function loadJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
  return res.json();
}

// Both feedback call sites read the same file, so fetch it once and share
// the promise. Kept in file order — only loadAllFeedback() needs a sort.
let feedbackRecordsPromise = null;
function allFeedbackRecords() {
  if (!feedbackRecordsPromise) {
    feedbackRecordsPromise = loadJSON('/data/feedback_records.json')
      .catch(e => { console.warn('feedback_records.json:', e.message); return []; });
  }
  return feedbackRecordsPromise;
}

async function loadClusters() {
  try {
    const rows = await loadJSON('/data/priority_clusters.json');
    return rows.slice().sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  } catch (e) {
    console.warn('priority_clusters.json:', e.message);
    return [];
  }
}

async function loadFeedback(notionIds) {
  if (!notionIds.length) return {};
  const wanted = new Set(notionIds);
  const rows = await allFeedbackRecords();
  const map = {};
  rows.forEach(r => {
    if (!wanted.has(r.notion_id)) return;
    if (!map[r.notion_id]) map[r.notion_id] = [];
    map[r.notion_id].push(r);
  });
  return map;
}

async function loadCascades() {
  try {
    const rows = await loadJSON('/data/moderate_cascades.json');
    return rows.slice().sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  } catch (e) {
    console.warn('moderate_cascades.json:', e.message);
    return [];
  }
}

async function loadTriage() {
  try {
    return await loadJSON('/data/triage.json');
  } catch (e) {
    console.warn('triage.json:', e.message);
    return { needs_human: [], emerging: [], other: [] };
  }
}

// Triage rows carry the sorting; the request text lives on the raw record.
// Records asking the same thing become one card (they share a reason and a set of
// suggestions). The AI decided each one, so it stays off the map unless someone
// overrules it. Anything unclustered that triage.json doesn't mention becomes a
// single request, so nothing can go missing.
function buildTriage(data, rows, clusteredIds) {
  const byId = {};
  rows.forEach(r => { byId[r.notion_id] = r; });
  const full = r => ({ ...byId[r.notion_id], ...r, decision: null });
  const groups = new Map();
  data.needs_human.forEach(r => {
    const key = 'omitted-' + r.subject;
    if (!groups.has(key)) groups.set(key, { key, section: 'omitted', subject: r.subject, reason: r.reason,
      suggestions: r.suggestions, records: [], decision: null });
    groups.get(key).records.push(full(r));
  });
  groups.forEach(g => {
    g.notion_ids = g.records.map(r => r.notion_id);
    g.accounts = [...new Set(g.records.map(accountName).filter(Boolean))];
  });
  const themes = data.emerging.map(t => ({
    ...t, key: 'theme-' + t.notion_ids[0], section: 'themes', decision: null,
    records: t.notion_ids.map(id => byId[id]).filter(Boolean),
  }));
  const placed = new Set([...clusteredIds,
    ...data.needs_human.concat(data.other).map(r => r.notion_id),
    ...data.emerging.flatMap(t => t.notion_ids)]);
  const strays = rows.filter(r => !placed.has(r.notion_id));
  const singles = data.other.concat(strays).map(r => ({ ...full(r), key: r.notion_id, section: 'singles' }));
  return { themes, omitted: [...groups.values()], singles };
}

const accountName = r => expandCustomerName(r.account || r.customer_name || r.prospect_name || '');
const openIn = section => TRIAGE[section].filter(r => !r.decision);

// Every count that reaches prose has its own many, one and zero wording.
function countCopy(n, { many, one, zero }) {
  return n === 0 ? zero : n === 1 ? one : n + ' ' + many;
}
const accountsAsking = n => countCopy(n, { many: 'accounts asking', one: '1 account asking', zero: 'no account named' });

// The panel's sections, in order. `copy` counts what's still open; decided cards
// stay listed as a quiet done line.
const TRIAGE_SECTIONS = {
  themes: { label: 'Emerging Themes',
    copy: { many: 'themes no cluster covers yet', one: 'One theme no cluster covers yet', zero: 'Every theme is on the map' } },
  omitted: { label: 'Omitted by AI',
    copy: { many: 'requests the AI kept off the map', one: 'One request the AI kept off the map', zero: 'Every AI call was overruled' } },
};
// Single requests aren't in the panel. They live in search, under their own label.
const TRIAGE_GROUPS = { ...TRIAGE_SECTIONS, singles: { label: 'Single Requests' } };
const SINGLES_COPY = { many: 'single requests are held until more accounts ask.',
  one: 'One single request is held until more accounts ask.', zero: 'No single requests are being held.' };

/* ── Data mapping ── */

function buildSignal(feedbackMap, notionIds) {
  if (!notionIds || !notionIds.length) return '';
  const records = notionIds.flatMap(nid => feedbackMap[nid] || []);
  if (!records.length) return 'Customer feedback pending sync.';
  // Same words from several accounts read once, with every account named.
  const said = new Map();
  records.forEach(r => {
    const desc = polishGrammar(expandAcronyms(r.request_description || r.subject || ''));
    if (!desc) return;
    if (!said.has(desc)) said.set(desc, new Set());
    const who = expandCustomerName(r.customer_name || r.prospect_name || '');
    if (who) said.get(desc).add(who);
  });
  const parts = [...said].map(([desc, whos]) =>
    [...whos].map(w => '<span class="signal-customer">' + w + '</span> ').join('') + desc);
  return parts.join(' <span style="opacity:.3">&middot;</span> ') || 'Customer feedback pending sync.';
}

// Title Case for every header and label; only descriptions and paragraphs stay
// in sentence case. Hyphenated and slashed words get each part capped. Preserves tokens that already carry uppercase
// (acronyms like X, AI, UX) and keeps minor words lowercase unless first/last.
const TITLE_MINOR = new Set(['a','an','and','as','at','but','by','for','if','in','of','on','or','the','to','v','vs','via','with','per','nor']);
function toTitleCase(text) {
  const words = text.split(/(\s+)/); // keep whitespace tokens
  const lastIdx = words.length - 1;
  return words.map((w, i) => w.split(/([-\/])/).map((part, k, parts) => {
    if (/[A-Z]/.test(part)) return part;          // already-cased token (AI, UX, X)
    const inner = parts.length > 1 ? k > 0 && k < parts.length - 1 : i > 0 && i < lastIdx;
    if (inner && TITLE_MINOR.has(part)) return part;
    return part.replace(/[a-z]/, l => l.toUpperCase()); // first letter, past any opening parenthesis
  }).join('')).join('');
}

// Unique accounts (customers or prospects) behind a set of feedback records.
function countAccounts(feedbackMap, notionIds) {
  const accounts = new Set();
  (notionIds || []).forEach(nid => (feedbackMap[nid] || []).forEach(r => {
    const who = r.customer_name || r.prospect_name;
    if (who) accounts.add(who);
  }));
  return accounts.size;
}

function mapClusterToItem(row, feedbackMap) {
  const effort = row.effort_score ?? 5.0;
  const impact = row.impact_score ?? 5.0;
  const x = effort * 10;
  const y = 100 - (impact * 10);
  return {
    id: row.display_order,
    s: row.surface,
    x, y,
    title: toTitleCase(relabelCategoriesInText(row.display_title || '')),
    sig: relabelCategoriesInText(buildSignal(feedbackMap, row.notion_ids)),
    trust: relabelCategoriesInText(polishGrammar(row.rationale || '')),
    accounts: countAccounts(feedbackMap, row.notion_ids),
    nids: (row.notion_ids || []).slice(),
    joined: [], // records accepted from triage this session
    impactScore: impact,
    fit: row.mission_fit || null,
    bars: row.impact_bars || [],
    parts: row.impact_parts || null,
    aiMatches: row.ai_matches || [],
  };
}

/* ── Rendering ── */

function renderCascadesTable(rows) {
  if (!rows.length) return;
  const modNote = document.getElementById('mod-note');
  const modSection = document.getElementById('mod-footnotes');
  const tbody = document.querySelector('#mod-footnotes .fn-table tbody');
  if (!tbody) return;
  tbody.innerHTML = rows.map(r => `<tr>
    <td>${toTitleCase(relabelCategoriesInText(r.component || r.component_name || ''))}</td>
    <td>${r.source_items || r.source_item_ids || ''}</td>
    <td>${relabelCategoriesInText(r.cascade_description || r.description || '')}</td>
  </tr>`).join('');
  if (modNote) modNote.style.display = '';
  if (modSection) modSection.style.display = '';
}

/* ── Side panel (dual-mode) ── */

// The page narrows and widens with the side panel on desktop, on the panel's
// own timing (--panel-ease). The dots re-space every frame of that slide, so
// they move with the chart instead of jumping once it lands. The last pass
// runs after the slide, at the final width.
const SLIDE_MS = 380;
let respaceRaf;
function respaceAfterSlide() {
  cancelAnimationFrame(respaceRaf);
  const start = performance.now();
  const step = now => {
    repositionDots();
    if (now - start < SLIDE_MS) respaceRaf = requestAnimationFrame(step);
  };
  respaceRaf = requestAnimationFrame(step);
}

// The search scrolls away with the cards, so every new view starts at the top.
function panelTop(behavior) {
  document.getElementById('panel-scroll').scrollTo({ top: 0, behavior });
}

function openPanel() {
  const panel = document.getElementById('side-panel');
  panel.classList.add('open');
  document.getElementById('panel-overlay').classList.add('open');
  document.body.classList.add('panel-open');
  respaceAfterSlide();
}

function closePanel() {
  hideTip();
  document.getElementById('side-panel').classList.remove('open');
  document.getElementById('panel-overlay').classList.remove('open');
  document.body.classList.remove('panel-open');
  respaceAfterSlide();
  panelMode = null;
  renderBaseBody = null;
  resetSearchInput(); // so the phone's toolbar field doesn't keep an old query
  selected = null;
  paintSelection();
  setSurface(null); // nothing selected, so the whole map is lit
}

// Fill one surface's pill and dim the rest of the map. With no surface, the
// whole map is lit.
function setSurface(s) {
  active = s;
  updateFilterButtonStyles();
  sync();
}

// The ring on the selected dot, and on the banner's dot when that's the
// recommendation. Both follow `selected`. The banner itself never dims.
function paintSelection() {
  D.forEach(item => {
    const d = document.getElementById('d' + item.id);
    if (!d) return;
    d.classList.toggle('dot-selected', item === selected);
    d.classList.toggle('dot-ring', item === selected);
  });
  const banner = document.getElementById('alert-banner');
  banner?.querySelector('.alert-icon')?.classList.toggle('dot-ring', !!selected?._recommended);
  // Exactly one card wears the selection: the selected cluster's, in a cluster
  // view. Search and triage clear the selection, so none there.
  document.querySelectorAll('#panel-body .card[data-cluster]').forEach(card => {
    const on = panelMode === 'category' && !!selected && card.dataset.cluster === String(selected.id);
    card.classList.toggle('card-selected', on);
    card.querySelector('.item-num')?.classList.toggle('dot-ring', on);
  });
}

/* ── Category detail panel (dot click) ── */

function openCategoryPanel(selectedItem) {
  panelMode = 'category';
  selected = selectedItem;
  paintSelection();

  renderBaseBody = () => renderCategoryBody(selectedItem);
  resetSearchInput();
  renderBaseBody();
  panelTop('smooth');
  openPanel();
}

// For views that aren't about one cluster
function clearSelection() {
  selected = null;
  paintSelection();
}

function openCategoryListPanel(category) {
  panelMode = 'category';
  clearSelection();

  renderBaseBody = () => renderCategoryListBody(category);
  resetSearchInput();
  renderBaseBody();
  panelTop();
  openPanel();
}

function renderCategoryListBody(category) {
  const c = SURF[category]?.c || '#888';
  const items = D.filter(i => i.s === category).sort((a, b) => a.id - b.id);

  const titleEl = document.getElementById('panel-title');
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Surface: ' + categoryLabel(category);
  countEl.textContent = items.length + ' Cluster' + (items.length !== 1 ? 's' : '');
  bodyEl.innerHTML = '';

  items.forEach(item => {
    bodyEl.appendChild(buildItemCard(item, c));
  });
}

// A cluster's card. Chosen directly (no surface filter), it's the only card,
// with "See All <Surface> (n)" under it when the surface has more. Inside the
// active surface, the rest of the surface follows it, as when the pill came first.
function renderCategoryBody(selectedItem) {
  const category = selectedItem.s;
  const c = SURF[category]?.c || '#888';
  const all = D.filter(i => i.s === category);
  const inSurface = active === category;
  const siblings = inSurface ? all.filter(i => i.id !== selectedItem.id) : [];

  const titleEl = document.getElementById('panel-title');
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Surface: ' + categoryLabel(category);
  // A direct pick counts against the surface, as See All does: "1 of 3
  // Clusters", or "1 Cluster" when it's the only one. Inside the surface the
  // count is the surface list's: "3 Clusters".
  countEl.textContent = inSurface
    ? (siblings.length + 1) + ' Cluster' + (siblings.length ? 's' : '')
    : all.length > 1 ? '1 of ' + all.length + ' Clusters' : '1 Cluster';
  bodyEl.innerHTML = '';

  bodyEl.appendChild(buildItemCard(selectedItem, c));

  if (!inSurface && all.length > 1) {
    const row = document.createElement('div');
    row.className = 'see-all-row';
    const label = `See All ${categoryLabel(category)} (${all.length})`;
    row.innerHTML = `<button type="button" class="remove-btn" data-action="see-all">${label}</button>`;
    // Switch to the surface's view, exactly as if its pill had been picked first
    row.querySelector('button').addEventListener('click', () => {
      setSurface(category);
      renderBaseBody();
    });
    bodyEl.appendChild(row);
  }

  if (siblings.length) {
    const divider = document.createElement('div');
    divider.className = 'panel-divider-labeled';
    divider.innerHTML = '<span class="panel-divider-label">Other Items on This Surface</span><div class="panel-divider"></div>';
    bodyEl.appendChild(divider);
  }

  siblings.forEach(item => {
    bodyEl.appendChild(buildItemCard(item, c));
  });
  paintSelection();  // the selected card's border and ring, as on the map
}

/* ── Score sources ── */

// One number format on screen: out of 10, one decimal, no "/10". Scores are
// already out of 10; confidences arrive 0 to 1 (scale 1) and stay that way in
// the data and every threshold. Every printed score or confidence comes here.
function formatScore(value, scale = 10) {
  return (value * 10 / scale).toFixed(1);
}

// Unique customers and prospects behind a set of records.
function accountKinds(nids) {
  const recs = nids.flatMap(id => FEEDBACK[id] || []);
  const uniq = key => new Set(recs.map(r => r[key]).filter(Boolean)).size;
  return { customers: uniq('customer_name'), prospects: uniq('prospect_name') };
}

// What each meter means, keyed by bar key, plus the Correlated pill's note
// (`correlated`). Edit the words here; the markup doesn't change. The only
// places the UI explains itself, and only on demand.
const METER_INFO = {
  mission_fit: "How well this request fits Atrium's mission. The AI scores it against the profile leadership wrote and gives a reason. It's the biggest input to impact, so it moves the dot up the most.",
  customers: "How many unique customers asked for this. With prospects, they're the base of demand, the other input to impact, so more of them move the dot up. Together they set the dot's size. The bar is full for the most on the map.",
  prospects: "How many unique prospects, not yet customers, asked for this. Prospects count a little extra, because a request can decide a deal. The bar is full for the most on the map.",
  severity: "How much this hurts, from each request's High, Medium or Low priority tag, averaged across the requests. Higher severity raises demand and moves the dot up.",
  recency: "How much of this was asked for in the last 90 days. Recent requests count in full and older ones count less, so newer demand moves the dot up.",
  effort: "How much work engineering estimates this is, graded from similar shipped work, known risks and an engineer's sign-off. It doesn't change impact: more effort moves the dot right, and the recommendation goes to the best impact for the effort.",
  correlated: "The sorter, a similarity model, proposed this request for the cluster. Then the clerk read it against the company's mission and called it the same request, not different or unsure. Only requests the clerk calls the same join.",
};

let infoSeq = 0;
function infoButton(key, label) {
  const text = METER_INFO[key];
  if (!text) return '';
  const id = 'meter-info-' + (++infoSeq);
  return `<button type="button" class="info-btn" aria-label="About ${label}" aria-describedby="${id}"><span aria-hidden="true">i</span></button><span class="info-tip" role="tooltip" id="${id}">${text}</span>`;
}

function scoreRow(key, label, value, fraction) {
  const name = toTitleCase(label);
  return `<div class="score-row" data-key="${key}">
      <div class="score-head"><span class="score-label"><span>${name}</span>${infoButton(key, name)}</span><span class="detail-strong">${value}</span></div>
      <div class="score-track" aria-hidden="true"><div class="score-fill" style="--filled:${Math.round(fraction * 100)}%"></div></div>
    </div>`;
}

// Engineering's number, right under Mission Fit. Same rhythm as the bars.
// Just the score: its confidence is for the room, not the card.
// Anything promoted shows the surface average.
function effortRow(item) {
  const score = Math.round(item.x) / 10;
  return scoreRow('effort', 'Engineering Effort', formatScore(score), score / 10);
}

// Customers and prospects asking, one number each, counted live. Each fills
// against the most of its kind on the map, so only the biggest ask is full.
function askingRows(item) {
  const kinds = D.map(i => accountKinds(i.nids));
  const own = accountKinds(item.nids);
  const row = (key, label, n) => {
    const max = Math.max(1, own[key], ...kinds.map(k => k[key]));
    return scoreRow(key, label, String(n), n / max);
  };
  return row('customers', 'Customers Asking', own.customers) + row('prospects', 'Prospects Asking', own.prospects);
}

// Six meters inside "How This Was Scored": Mission Fit, Engineering Effort,
// Customers Asking, Prospects Asking, Severity, Recency. The pipeline's
// accounts and prospect bars stay in the data (both are impact inputs); the
// card draws the two counts in their place. Only the counts move during a
// session; the rest is the pipeline's and waits for the next run. A single
// promoted request has no impact bars yet: just effort.
const HIDDEN_BARS = new Set(['prospect_weight']);
function buildScoreHTML(item) {
  const rows = item.bars.filter(b => !HIDDEN_BARS.has(b.key)).map(b => {
    let value = b.value, fraction = b.fraction;
    if (b.key === 'accounts') {
      return askingRows(item);
    } else if (b.key === 'mission_fit') {
      value = fitValue(b, item.fit);
    } else if ((b.key === 'severity' || b.key === 'recency') && item.parts) {
      value = formatScore(item.parts[b.key], 1);
    }
    return scoreRow(b.key, b.label, value, fraction) + (b.key === 'mission_fit' ? effortRow(item) : '');
  }).join('');
  return `<div class="score-rows">${rows.includes('data-key="effort"') ? rows : rows + effortRow(item)}</div>`;
}

// The one hot thing on the card: impact, large, on the only gradient bar.
// The session note sits under it, so an overrule shows without opening anything.
function heroMeter(item) {
  const score = formatScore(item.impactScore);
  const joined = item.joined.length
    ? '<div class="detail-text impact-note">' + countCopy(item.joined.length, {
        many: 'requests accepted this session. Impact and the summary update on the next pipeline run.',
        one: 'One request accepted this session. Impact and the summary update on the next pipeline run.', zero: '' }) + '</div>'
    : '';
  return `<div class="impact-hero">
      <div class="impact-head"><span class="impact-label">Potential Impact</span><span class="impact-value"><span class="impact-score">${score}</span> <span class="impact-of">out of 10</span></span></div>
      <div class="score-track impact-track" aria-hidden="true"><div class="score-fill" style="--filled:${Math.round(item.impactScore * 10)}%"></div></div>
      ${joined}
    </div>`;
}

// A closed-by-default section: a real button over a body that eases open.
function disclosure(id, cls, label, inner) {
  return `<div class="disclosure ${cls}">
    <button type="button" class="disclosure-toggle" aria-expanded="false" aria-controls="${id}">
      <span>${label}</span>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </button>
    <div class="disclosure-body" id="${id}"><div class="disclosure-inner">${inner}</div></div>
  </div>`;
}

// Two sentences as one piece: one space, one period between them.
function joinSentences(...parts) {
  return parts.map(p => (p || '').trim()).filter(Boolean)
    .map(p => p.replace(/[.\s]+$/, '') + (/[!?]["'”’)]*$|\.["'”’)]+$/.test(p) ? '' : '.'))
    .join(' ');
}

// The mission fit reason closes the summary; its bar only carries the value.
function fitReason(bars) {
  return bars?.find(b => b.key === 'mission_fit')?.reason || '';
}

// One paragraph, the hero impact meter, then the meters behind it, always open:
// in gray they explain the hero without competing with it.
function buildImpactHTML(item) {
  const summary = joinSentences(item.trust, fitReason(item.bars));
  return `<div>
    ${summary ? `<div class="detail-text">${summary}</div>` : ''}
    ${heroMeter(item)}
    <section class="scored" aria-labelledby="scored-${item.id}">
      <h3 class="scored-label" id="scored-${item.id}">How This Was Scored</h3>
      ${buildScoreHTML(item)}
    </section>
  </div>`;
}

// Closed by default. Says two things: who is asking, in their own words, and
// that a second pass added more accounts. How the AI works is a deck slide,
// not the card.
function buildSignalsHTML(item) {
  return disclosure('signals-' + item.id, 'signals', 'Customer Signal Sources', signalsBody(item));
}

// One body for the cluster card and the triage theme card, so they can't drift:
// the summary line (only when the second pass added someone), the original
// signals (Direct Matches), the second pass's requests (Correlated), then
// anything added by you this session. No account appears twice.
function signalsBody(item) {
  const src = accountSources(item);
  const summary = accountSummary(src);
  return (summary ? `<div class="signal-summary">${summary}</div>` : '')
    + buildOriginalHTML(src, item.aiMatches.length > 0) + buildAIMatchesHTML(item, src) + buildAddedHTML(src);
}

// Each account counts once, under the first way it got here: the original
// signals (Claude's first grouping), then matched in by AI on a second pass,
// then added by you (an overrule this session). Anything promoted to the map
// this session is added by you. Counted live from the same records as the two
// count meters. Each record keeps the way it came in, and only records under
// their account's first way are shown.
function accountSources(item) {
  const ai = new Map(item.aiMatches.map(m => [m.notion_id, m.subject]));
  const you = new Set(item.joined.map(j => j.notion_id));
  const way = nid => item._record || you.has(nid) ? 2 : ai.has(nid) ? 1 : 0;
  const first = new Map(), records = [];
  item.nids.forEach(nid => (FEEDBACK[nid] || []).forEach(r => {
    const who = r.customer_name || r.prospect_name;
    if (!who) return;
    const w = way(nid);
    if (!(first.get(who) <= w)) first.set(who, w);
    records.push({ who, w, subject: ai.get(nid),
      quote: polishGrammar(expandAcronyms(r.request_description || r.subject || '')) });
  }));
  const counts = [0, 0, 0];
  first.forEach(w => counts[w]++);
  return { total: first.size, counts, shown: records.filter(r => r.w === first.get(r.who)) };
}

// "12 Accounts Total: 5 Direct Matches + 7 Correlated", on every card with
// signals. Each part shows only when it has accounts, and "Added by You"
// joins when an overrule or a promote brought some in, so the parts always
// add up to the total.
function accountSummary({ total, counts }) {
  if (!total) return '';
  const parts = [
    counts[0] && counts[0] + (counts[0] === 1 ? ' Direct Match' : ' Direct Matches'),
    counts[1] && counts[1] + ' Correlated',
    counts[2] && counts[2] + ' Added by You',
  ].filter(Boolean);
  return total + (total === 1 ? ' Account' : ' Accounts') + ' Total: ' + parts.join(' + ');
}

// One pill for both kinds of signal: the sparkle, then the label. Solid for
// Direct Matches, dashed for Correlated. The sparkle takes the text color.
const SPARKLE = '<svg class="tag-sparkle" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M5 0.5 6.1 3.9 9.5 5 6.1 6.1 5 9.5 3.9 6.1 0.5 5 3.9 3.9Z" fill="currentColor"/></svg>';
function signalPill(label, dashed) {
  return `<span class="tag tag-signal${dashed ? ' tag-correlated' : ''}">${SPARKLE}${label}</span>`;
}

// Quotes with their accounts: one line per account, its chip first, then its
// words. Accounts saying the same words share one line and one quote.
function quotesHTML(records) {
  const byWho = new Map();
  records.forEach(r => {
    if (!byWho.has(r.who)) byWho.set(r.who, []);
    if (r.quote && !byWho.get(r.who).includes(r.quote)) byWho.get(r.who).push(r.quote);
  });
  const said = new Map();
  byWho.forEach((quotes, who) => {
    const key = quotes.join(' ');
    if (!said.has(key)) said.set(key, []);
    said.get(key).push(expandCustomerName(who));
  });
  return [...said].map(([quote, whos]) => '<div class="signal-line">'
    + whos.map(w => '<span class="signal-customer">' + w + '</span> ').join('') + quote + '</div>')
    .join('');
}

const accountCount = n => n + ' Account' + (n === 1 ? '' : 's');

// The original signals, first. Under the "Direct Matches" pill only when
// Correlated rows follow; on their own, they need no label.
function buildOriginalHTML(src, paired) {
  const recs = src.shown.filter(r => r.w === 0);
  if (!recs.length) return '';
  const pill = paired ? `<div class="signal-pill-row">${signalPill('Direct Matches')}</div>` : '';
  return `<div class="detail-text source-section" data-source="original">${pill}${quotesHTML(recs)}</div>`;
}

function buildAddedHTML(src) {
  const recs = src.shown.filter(r => r.w === 2);
  if (!recs.length) return '';
  return `<div class="source-section" data-source="you"><div class="detail-label">Added by You · ${accountCount(src.counts[2])}</div>
    <div class="detail-text">${quotesHTML(recs)}</div></div>`;
}

// Requests the second pass added, no label above them. One row per
// request: the dashed "Correlated" pill and title, the accounts that came in through it
// and their words, then the reason as plain text. Rows sort by the first-pass
// score, which stays off the card. A row shows only the accounts that came in
// through it (an account already in the original signals stays there).
function buildAIMatchesHTML(item, src) {
  if (!item.aiMatches.length) return '';
  const groups = new Map();
  item.aiMatches.forEach(m => {
    const key = m.subject;
    if (!groups.has(key)) groups.set(key, { ...m, accounts: new Set() });
    const g = groups.get(key);
    if (m.confidence > g.confidence) Object.assign(g, { confidence: m.confidence, reason: m.reason });
    g.accounts.add(expandCustomerName(m.account));
  });
  // The model's confidence, highest first. Ties go to more accounts, then the
  // title, so the order never depends on data order or IDs. Sorted here, at
  // render, so anything added to the list in a session slots in by its own.
  const sorted = [...groups.values()].sort((x, y) =>
    y.confidence - x.confidence || y.accounts.size - x.accounts.size || x.subject.localeCompare(y.subject));
  const rows = sorted.map(m => {
    const quotes = quotesHTML(src.shown.filter(r => r.w === 1 && r.subject === m.subject));
    return `<div class="ai-match" data-confidence="${m.confidence}" data-accounts="${m.accounts.size}">
    <div class="ai-match-head">${signalPill('Correlated', true)}${infoButton('correlated', 'Correlated')}<span class="suggest-title">${toTitleCase(m.subject)}</span></div>
    ${quotes ? `<div class="detail-text">${quotes}</div>` : ''}
    <div class="detail-text">${m.reason}</div>
  </div>`;
  }).join('');
  return `<div class="source-section ai-matches" data-source="ai">${rows}</div>`;
}

// Plain tags, each label once per card no matter what the data repeats.
function buildTags(labels) {
  const seen = new Set();
  return labels.filter(Boolean).filter(l => {
    const key = String(l).toLowerCase();
    return !seen.has(key) && seen.add(key);
  }).map(l => '<span class="tag">' + toTitleCase(String(l)) + '</span>').join('');
}

// A cluster dot's fill, wherever it appears: the map, its card, the banner.
// Single requests promoted by hand are dashed. The recommendation adds the halo, which reads --surface.
function dotFill(item, c) {
  return '--surface:' + c + ';' + (item.manual
    ? 'background:transparent;border:2px dashed ' + c + ';color:' + c
    : 'background:' + c);
}

// A panel or banner copy of a cluster dot: the map's own size, in a column
// as wide as the largest dot so titles line up. paintDot() keeps it in step.
function dotCol(item, cls, style) {
  const size = dotSize(item);
  return `<div class="dot-col"><div class="${cls}" data-dot="${item.id ?? ''}" style="${style};width:${size}px;height:${size}px" aria-hidden="true"></div></div>`;
}

function dotHalo(item) {
  return item._recommended ? ' dot-halo' : '';
}

function buildItemCard(item, c) {
  const el = document.createElement('div');
  el.className = 'card' + (item.manual ? ' card-manual' : '') + (item._recommended ? ' card-recommended' : '');
  el.dataset.cluster = item.id;
  el.style.setProperty('--surface', c);  // the selection border reads it
  const eyebrow = item._recommended ? '<div class="alert-eyebrow">Recommended Priority</div>' : '';
  const manualTag = item.manual ? '<span class="tag tag-manual">Estimated, Needs Review</span>' : '';
  const removeBtn = item._record
    ? '<a class="remove-btn" data-action="remove">Remove</a>'
    : '';
  el.innerHTML = `<div class="card-top${manualTag ? '' : ' card-top-plain'}">
    ${dotCol(item, 'item-num' + dotHalo(item), dotFill(item, c))}
    <div style="flex:1;min-width:0">
      ${eyebrow}<div class="item-title">${item.title}</div>
      ${manualTag ? '<div class="tags">' + manualTag + '</div>' : ''}
    </div>
    ${removeBtn}
  </div>
  <div class="card-body">
    ${buildImpactHTML(item)}
    ${buildSignalsHTML(item)}
  </div>`;
  el.querySelectorAll('.disclosure-toggle').forEach(t => {
    t.onclick = () => t.setAttribute('aria-expanded', String(t.getAttribute('aria-expanded') !== 'true'));
  });
  const rmBtn = el.querySelector('[data-action="remove"]');
  if (rmBtn) rmBtn.onclick = () => {
    removeFromPriority(item);
    closePanel();
  };
  const numEl = el.querySelector('.item-num');
  if (numEl) numEl.onclick = () => selectCluster(item);
  return el;
}

/* ── Unprioritized panel (See details) ── */

function openUnprioritizedPanel() {
  panelMode = 'unprioritized';
  triageSection = 'themes';
  clearSelection();
  renderBaseBody = renderUnprioritizedBody;
  resetSearchInput();
  renderBaseBody();
  panelTop();
  openPanel();
}

function renderUnprioritizedBody() {
  const titleEl = document.getElementById('panel-title');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Triage';
  // The section pills stay put between renders, so a click never rebuilds the
  // pill under the pointer or has to hand focus back to it.
  if (!bodyEl.querySelector('.triage-sections')) {
    bodyEl.innerHTML = '<div class="triage-sections"></div><div class="triage-note"></div><div class="triage-list"></div>';
    Object.keys(TRIAGE_SECTIONS).forEach(key => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fbtn fbtn-section';
      btn.dataset.section = key;
      btn.onclick = () => {
        triageSection = key;
        renderUnprioritizedBody();
        panelTop();
      };
      bodyEl.querySelector('.triage-sections').appendChild(btn);
    });
  }
  updateUnprioritizedCount();

  const listEl = bodyEl.querySelector('.triage-list');
  listEl.innerHTML = '';
  const list = TRIAGE[triageSection];
  list.forEach(r => listEl.appendChild(buildTriageCard(r)));
  if (!list.length) listEl.innerHTML = '<div class="search-empty">' + TRIAGE_SECTIONS[triageSection].copy.zero + '</div>';
  setTriageDotColumn(listEl);
}

// The triage list's dot column: the largest dot in this list plus GLOW each
// side, not the largest on the map, so the title sits close to its dot. Theme
// dots are sized by dotSize() (inline); an omitted card's empty dot by its CSS.
// Rerun on every render, so a promote, an overrule or an Undo recounts it.
function setTriageDotColumn(listEl) {
  const sizes = [...listEl.querySelectorAll('.dot-col > [data-dot], .dot-col > .item-num')]
    .map(d => parseFloat(d.style.width) || parseFloat(getComputedStyle(d).width) || 0);
  if (sizes.length) listEl.style.setProperty('--dot-col-triage', Math.max(...sizes) + 2 * GLOW + 'px');
  else listEl.style.removeProperty('--dot-col-triage');
}

// Re-render whatever the panel is showing after a decision, keep the scroll and
// any open signals, and hand focus to the control that takes it back (or to the card's first one).
function refreshPanel(key) {
  const bodyEl = document.getElementById('panel-body');
  const scroller = document.getElementById('panel-scroll');
  const top = scroller.scrollTop;
  const open = [...bodyEl.querySelectorAll('.disclosure-toggle[aria-expanded="true"]')].map(b => b.getAttribute('aria-controls'));
  const q = document.getElementById('search-input')?.value || '';
  if (q.trim()) renderSearchResults(q);
  else if (renderBaseBody) renderBaseBody();
  bodyEl.querySelectorAll('.disclosure-toggle').forEach(b => {
    if (open.includes(b.getAttribute('aria-controls'))) b.setAttribute('aria-expanded', 'true');
  });
  scroller.scrollTop = top;
  const card = [...bodyEl.querySelectorAll('.card')].find(c => c.dataset.key === key);
  card?.querySelector('button, select')?.focus({ preventScroll: true });
}

/* ── Search panel ── */

// Search is a view of everything: from any state it clears the selection and
// the filter, so the whole map is lit and the results cover every surface.
function openSearchPanel() {
  panelMode = 'search';
  clearSelection();
  setSurface(null);
  renderBaseBody = renderSearchBody;
  resetSearchInput();
  renderBaseBody();
  panelTop();
  openPanel();
  // Autofocus only on desktop — on mobile it pops the keyboard over the
  // freshly opened drawer (and iOS zooms the page to the focused input)
  if (!window.matchMedia('(max-width: 640px)').matches) {
    setTimeout(() => {
      const input = document.getElementById('search-input');
      if (input) input.focus();
    }, 200);
  }
}

function renderSearchBody() {
  const titleEl = document.getElementById('panel-title');
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Search Clusters and Requests';
  countEl.textContent = 'Clusters, triage and single requests, every surface';
  bodyEl.innerHTML = '<div id="search-results" class="search-results"></div>';
  renderSearchResults('');
}

function resetSearchInput() {
  const panelInput = document.getElementById('search-input');
  if (panelInput) panelInput.value = '';
  const toolbarInput = document.getElementById('toolbar-search-input');
  if (toolbarInput) toolbarInput.value = '';
}

function searchableTextForItem(item) {
  return [
    item.title,
    item.s,
    item.sig,
    item.trust,
  ].filter(Boolean).join(' ').toLowerCase();
}

function searchableTextForUnprioritized(r) {
  return [
    r.title,
    r.surface,
    r.mission_fit?.reason,
    ...(r.records || []).map(searchableTextForUnprioritized),
    r.subject,
    r.request_description,
    r.customer_name,
    r.prospect_name,
    expandCustomerName(r.customer_name || r.prospect_name || ''),
    r.priority,
    r.reason,
    ...(r.suggestions || []).map(x => x.title),
    ...(r.products || []),
  ].filter(Boolean).join(' ').toLowerCase();
}

function renderSearchResults(query) {
  const bodyEl = document.getElementById('panel-body');
  if (!bodyEl) return;
  let resultsEl = document.getElementById('search-results');
  if (!resultsEl) {
    bodyEl.innerHTML = '<div id="search-results" class="search-results"></div>';
    resultsEl = document.getElementById('search-results');
  }
  const q = query.trim().toLowerCase();

  // Every surface, always: search has no filter of its own
  const groups = SK.map(s => ({
    category: s,
    color: SURF[s]?.c || '#888',
    items: D
      .filter(i => i.s === s)
      .filter(i => !q || searchableTextForItem(i).includes(q))
      .sort((a, b) => a.id - b.id),
  }));

  // Triage sections last
  const triageGroups = Object.entries(TRIAGE_GROUPS).map(([key, { label }]) => ({
    label,
    records: TRIAGE[key].filter(r => !q || searchableTextForUnprioritized(r).includes(q)),
  }));

  const totalMatches = groups.reduce((n, g) => n + g.items.length, 0)
    + triageGroups.reduce((n, g) => n + g.records.length, 0);

  if (q) {
    const countEl = document.getElementById('panel-count');
    const titleEl = document.getElementById('panel-title');
    if (countEl) countEl.textContent = totalMatches + ' match' + (totalMatches !== 1 ? 'es' : '') + ' for "' + query.trim() + '"';
    if (titleEl) titleEl.textContent = 'Search Results';
  }

  if (q && totalMatches === 0) {
    resultsEl.innerHTML = '<div class="search-empty">No results found</div>';
    return;
  }

  resultsEl.innerHTML = '';

  groups.forEach(g => {
    if (!g.items.length) return;
    const header = document.createElement('div');
    header.className = 'search-group-header';
    header.innerHTML = `<span class="search-group-dot" style="background:${g.color}"></span>
      <span class="search-group-label">${categoryLabel(g.category)}</span>
      <span class="search-group-count">${g.items.length}</span>`;
    resultsEl.appendChild(header);
    g.items.forEach(item => {
      resultsEl.appendChild(buildItemCard(item, g.color));
    });
  });

  triageGroups.forEach(g => {
    if (!g.records.length) return;
    const header = document.createElement('div');
    header.className = 'search-group-header';
    header.innerHTML = `<span class="search-group-dot" style="background:var(--text3)"></span>
      <span class="search-group-label">${g.label}</span>
      <span class="search-group-count">${g.records.length}</span>`;
    resultsEl.appendChild(header);
    g.records.forEach(r => resultsEl.appendChild(buildTriageCard(r)));
  });
}

// One card for every theme, group and single request. Once decided, it's a quiet line.
function buildTriageCard(r) {
  const card = document.createElement('div');
  card.dataset.key = r.key;
  card.className = 'card' + (r.decision ? ' card-done' + (r.decision.item.manual ? ' card-manual' : '') : r.section === 'omitted' ? ' card-omitted' : '');
  card.innerHTML = r.decision ? buildDecisionHTML(r) : buildUnprioritizedCardHTML(r);
  wireUnprioritizedCard(card, r);
  return card;
}

// The model's best match that's on the map: what an omitted request was left out of.
function suggestedCluster(r) {
  return (r.suggestions || []).map(x => ({ ...x, item: D.find(i => i.id === x.cluster) })).find(x => x.item);
}

function buildUnprioritizedCardHTML(r) {
  const { section } = r;
  const c = SURF[r.surface]?.c || '#888';
  const top = suggestedCluster(r);
  const accounts = ['Accounts Asking', r.accounts?.length
    ? '<ul class="account-list">' + r.accounts.map(x => '<li>' + x + '</li>').join('') + '</ul>' : 'No account named'];

  const tags = {
    themes: () => [r.surface, accountsAsking(r.accounts.length), 'impact: ' + formatScore(r.impact_score)],
    omitted: () => [],
    singles: () => [accountName(r) || 'No account named', r.account_type, r.priority && r.priority + ' priority', ...(r.products || [])],
  }[section]();

  const blocks = {
    themes: () => {
      const fit = r.impact_bars?.find(b => b.key === 'mission_fit');
      return [
        fitReason(r.impact_bars) && ['', fitReason(r.impact_bars)],
        // The cluster card's gray meter, info icon and all
        fit && '<div class="score-rows">' + scoreRow('mission_fit', 'Mission Fit', fitValue(fit, r.mission_fit), fit.fraction) + '</div>',
        // The cluster card's signals body, open: a theme has no AI matches yet
        ['Customer Signal Sources', signalsBody({ nids: r.notion_ids, aiMatches: [], joined: [] })],
      ];
    },
    omitted: () => [
      top && ['', 'Kept separate from <span class="detail-strong">' + top.item.title + '</span>'],
      // The first pass first: it looked close, then why it isn't. The number
      // only; the confidence word and the thresholds stay in the data.
      top && ['How Similar It Looked', formatScore(top.confidence, 1)],
      r.reason && ['Why the AI Left It Out', r.reason],
      accounts,
    ],
    singles: () => [['Request', expandAcronyms(r.request_description || r.subject || '')]],
  }[section]().filter(Boolean);

  const actions = {
    themes: () => `<button type="button" class="fbtn fbtn-surface" style="${pillStyle(r.surface)}" data-action="promote-theme">Promote to the Map</button>`,
    // Same pill as Promote, in the surface of the cluster it would join
    omitted: () => {
      if (!top) return '';
      return `<button type="button" class="fbtn fbtn-surface" style="${pillStyle(top.item.s)}" data-action="accept" data-cluster="${top.cluster}" aria-label="Overrule: Add to Cluster ${top.item.title}">Overrule: Add to Cluster</button>`;
    },
    singles: () => `<select class="promote-select" data-action="category" aria-label="Make This a Priority">
      <option value="" disabled selected>Make This a Priority</option>
      ${SK.map(s => `<option value="${s}">${categoryLabel(s)}</option>`).join('')}
    </select>`,
  }[section]();

  return `<div class="card-top${tags.length ? '' : ' card-top-plain'}">
    ${section === 'themes'
      ? dotCol({ accounts: r.accounts.length }, 'item-num item-num-static', 'background:' + c)
      : '<div class="dot-col"><div class="item-num item-num-static item-num-empty" aria-hidden="true"></div></div>'}
    <div style="flex:1;min-width:0">
      <div class="item-title">${toTitleCase(r.title || r.subject || 'Untitled')}</div>
      ${tags.length ? '<div class="tags">' + buildTags(tags) + '</div>' : ''}
    </div>
  </div>
  <div class="card-body">
    ${blocks.map(b => typeof b === 'string' ? b
      : `<div>${b[0] ? `<div class="detail-label">${b[0]}</div>` : ''}<div class="detail-text">${b[1]}</div></div>`).join('')}
  </div>
  <div class="promote-row">${actions}</div>`;
}

// Just the score, "9.0". The pillar name stays in the data, off the card: a
// phrase after the number invites questions it can't answer on its own.
function fitValue(bar, fit) {
  return fit ? formatScore(fit.fit) : bar.value.split(' · ')[0];
}

function buildDecisionHTML(r) {
  const d = r.decision;
  const c = SURF[d.item?.s]?.c;
  let text;
  if (d.type === 'joined') {
    const n = d.item.accounts;
    text = 'Overruled. Joined <span class="detail-strong">' + d.item.title + '</span>. ' + (d.grew
      ? 'Now ' + accountsAsking(n) + '.'
      : countCopy(r.accounts.length, { many: 'accounts were', one: r.accounts[0] + ' was', zero: 'They were' })
        + ' already asking, so the count holds at ' + n + '.');
  } else {
    text = 'On the map under <span class="detail-strong">' + d.item.s + '</span>' + (d.item.manual ? ', estimated, needs review.' : '.');
  }
  return `<span class="search-group-dot" style="background:${c || 'var(--text3)'}"></span>
    <div class="done-text"><span class="suggest-title">${toTitleCase(r.title || r.subject)}</span><br>${text}</div>
    <button type="button" class="remove-btn" data-action="undo" aria-label="Undo for ${toTitleCase(r.title || r.subject)}">Undo</button>`;
}

function wireUnprioritizedCard(cardEl, r) {
  const on = (action, event, fn) =>
    cardEl.querySelectorAll('[data-action="' + action + '"]').forEach(el => el.addEventListener(event, () => fn(el)));
  on('accept', 'click', el => joinCluster(r, D.find(i => i.id === Number(el.dataset.cluster))));
  on('promote-theme', 'click', () => promoteToPriority(r, r.surface));
  on('category', 'change', el => el.value && promoteToPriority(r, el.value));
  on('undo', 'click', () => undoDecision(r));
}

// The one place triage is counted: the toolbar pill (open themes), the section
// pills, the panel's subtitle and the single requests line. Runs after every
// promote, overrule and undo.
function updateUnprioritizedCount() {
  const upBtn = document.getElementById('unprioritized-btn');
  if (upBtn) {
    const n = openIn('themes').length;
    upBtn.textContent = n ? 'Triage (' + n + ')' : 'Triage: Clear';
    upBtn.style.display = Object.values(TRIAGE).some(list => list.length) ? '' : 'none';
  }
  const note = document.querySelector('#panel-body .triage-note');
  if (!note) return;
  note.textContent = countCopy(openIn('singles').length, SINGLES_COPY);
  document.getElementById('panel-count').textContent =
    countCopy(openIn(triageSection).length, TRIAGE_SECTIONS[triageSection].copy);
  document.querySelectorAll('.triage-sections [data-section]').forEach(btn => {
    const key = btn.dataset.section;
    const n = openIn(key).length;
    btn.textContent = TRIAGE_SECTIONS[key].label + (n ? ' (' + n + ')' : '');
    btn.setAttribute('aria-pressed', String(key === triageSection));
  });
}

/* ── Promote / Remove ── */

// Placeholder scores for a request someone promotes by hand: the average of
// the other clusters in the same surface. Deterministic, so promoting the same
// request twice lands in the same spot. Shown dashed and flagged "estimated,
// needs review" until eng and PM confirm real numbers.
function inferScores(category) {
  const peers = D.filter(i => i.s === category && !i._record);
  if (!peers.length) return { effort: 5.0, impact: 5.0 };
  const avgEffort = peers.reduce((sum, p) => sum + (p.x / 10), 0) / peers.length;
  const avgImpact = peers.reduce((sum, p) => sum + ((100 - p.y) / 10), 0) / peers.length;
  return { effort: Math.round(avgEffort * 10) / 10, impact: Math.round(avgImpact * 10) / 10 };
}

// Promotes a single request or a whole emerging theme. A theme keeps the impact
// the pipeline already gave it; everything else is the surface average.
function promoteToPriority(source, category) {
  const nextOrder = (D.length ? Math.max(...D.map(i => i.id)) : 0) + 1;
  const records = source.records || [source];
  const nids = records.map(r => r.notion_id);
  const inferred = inferScores(category);
  const effort = inferred.effort;
  const impact = source.records ? source.impact_score : inferred.impact;

  const newItem = {
    id: nextOrder,
    s: category,
    x: effort * 10,
    y: 100 - (impact * 10),
    title: toTitleCase(source.title || source.subject || 'Untitled'),
    sig: buildSignal(FEEDBACK, nids),
    trust: source.records
      ? ''
      : polishGrammar(source.request_benefit || ''),
    accounts: countAccounts(FEEDBACK, nids),
    nids,
    joined: [],
    impactScore: impact,
    fit: source.mission_fit || null,
    bars: source.impact_bars || [],
    parts: source.impact_parts || null,
    aiMatches: [],
    manual: !source.records, // estimated: dashed and tagged. A theme is a normal cluster
    _record: source,         // what it was promoted from
  };
  D.push(newItem);
  decide(source, { type: 'promoted', item: newItem });
  refreshMap();
  refreshPanel(source.key);
}

function removeFromPriority(item) {
  const idx = D.indexOf(item);
  if (idx > -1) D.splice(idx, 1);
  if (item._record) item._record.decision = null; // open again
  // A removed cluster can't stay selected, and its surface stays unfilled
  if (item === selected) { selected = null; active = null; }
  updateUnprioritizedCount();
  refreshMap();
  paintSelection();
}

/* ── Triage decisions (session only) ── */

// The model's top suggestion is kept next to what the person chose.
function decide(r, decision) {
  r.decision = { suggested: r.suggestions?.[0]?.cluster ?? null, final: decision.item?.id ?? null, ...decision };
  updateUnprioritizedCount();
}

// Every record in the group joins in one step.
function joinCluster(r, item) {
  const before = item.accounts;
  item.nids.push(...r.notion_ids);
  item.joined.push(...r.records);
  recount(item);
  decide(r, { type: 'joined', item, grew: item.accounts > before });
  refreshPanel(r.key);
}

function undoDecision(r) {
  const d = r.decision;
  if (!d) return;
  if (d.type === 'promoted') {
    removeFromPriority(d.item);
  } else {
    d.item.nids = d.item.nids.filter(id => !r.notion_ids.includes(id));
    d.item.joined = d.item.joined.filter(j => !r.records.includes(j));
    r.decision = null;
    recount(d.item);
    updateUnprioritizedCount();
  }
  refreshPanel(r.key);
}

// After a cluster's records change: accounts, signal, dot and banner follow.
// Position holds, because impact is the pipeline's to rescore.
function recount(item) {
  item.accounts = countAccounts(FEEDBACK, item.nids);
  item.sig = buildSignal(FEEDBACK, item.nids);
  repositionDots();
  sync();
  if (item._recommended) renderBanner();
}

function refreshMap() {
  mkFilters(document.getElementById('hfilters'));
  renderDots();
  updateFilterButtonStyles();
  sync();
}

/* ── Filters & interaction ── */

// Surface values ARE the on-screen labels now, so no key->label mapping is needed.
function categoryLabel(s) {
  return s;
}

// Display text already uses the live vocabulary; no category relabeling needed.
function relabelCategoriesInText(text) {
  return text;
}

function mkFilters(el) {
  el.innerHTML = '';
  SK.forEach(s => {
    const cnt = D.filter(i => i.s === s).length;
    const btn = document.createElement('button');
    btn.className = 'fbtn';
    btn.dataset.s = s;
    btn.textContent = categoryLabel(s) + ' (' + cnt + ')';
    btn.style.cssText = pillStyle(s);
    btn.onclick = () => {
      if (active === s) {
        closePanel();
        return;
      }
      setSurface(s);
      openCategoryListPanel(s);
    };
    el.appendChild(btn);
  });
}

function updateFilterButtonStyles() {
  document.querySelectorAll('.fbtn[data-s]').forEach(b => {
    // Colors live in the CSS (per mode); the pill only says whether it's filled
    b.classList.toggle('fbtn-filled', active === b.dataset.s);
  });
  const upBtn = document.getElementById('unprioritized-btn');
  if (upBtn) upBtn.classList.toggle('fbtn-active', active === '__unprioritized__');
}

function sync() {
  D.forEach(item => {
    const d = document.getElementById('d' + item.id);
    if (!d) return;
    // Dimming follows the view: no filter lights everything, or only the
    // cluster chosen directly; a surface lights exactly its dots; triage lights
    // what this session's decisions touched
    let show;
    if (!active) show = !selected || item === selected;
    else if (active === '__unprioritized__') show = !!item._record || item.joined.length > 0;
    else show = item.s === active;
    d.classList.toggle('dot-dim', !show);
  });
  const mf = document.getElementById('mod-footnotes');
  if (mf) mf.style.opacity = active ? '0.35' : '1';
}

// Dot diameter scales with the number of accounts asking (area, not width,
// so a cluster with twice the accounts reads as twice the ink).
const DOT_MIN = 18;
const DOT_MAX = 40;
let SIZE_RANGE = null; // set once from the loaded clusters, so a cluster that
                       // gains an account grows and the others hold still
function dotSize(item) {
  const [lo, hi] = SIZE_RANGE || [1, 2];
  const n = Math.max(lo, item.accounts || 1);
  const t = (Math.sqrt(n) - Math.sqrt(lo)) / (Math.sqrt(hi) - Math.sqrt(lo));
  return Math.round(DOT_MIN + t * (DOT_MAX - DOT_MIN));
}

function dotName(item) {
  const n = item.accounts || 0;
  // Non-breaking, so a wrapped name never leaves a stray dot or splits the count
  return item.title + (n ? '\u00a0·\u00a0' + n + '\u00a0Account' + (n !== 1 ? 's' : '') : '');
}

// Size, stacking and label: everything on a dot that follows its account count.
function paintDot(d, item) {
  const size = dotSize(item);
  d.style.width = size + 'px';
  d.style.height = size + 'px';
  // Its copies in the panel and the banner follow, so an overrule resizes both
  document.querySelectorAll('[data-dot="' + item.id + '"]').forEach(p => {
    p.style.width = size + 'px';
    p.style.height = size + 'px';
  });
  d.style.zIndex = 100 - size;
  d.dataset.title = dotName(item);
  d.setAttribute('aria-label', d.dataset.title);
  d.querySelector('.dot-label').textContent = d.dataset.title;
}

function makeLabel(cls) {
  const el = document.createElement('div');
  el.className = cls;
  el.setAttribute('aria-hidden', 'true');
  return el;
}

// The label's real size, from a hidden copy in the chart. Names wrap to one,
// two or three lines, so no fixed height works for all of them.
let labelRuler;
function labelSize(item) {
  if (!labelRuler) {
    labelRuler = makeLabel('dot-label dot-label-ruler');
    document.getElementById('scatter').appendChild(labelRuler);
  }
  labelRuler.textContent = dotName(item);
  return { w: labelRuler.offsetWidth, h: labelRuler.offsetHeight };
}

// Push dots apart until none overlap. Works in real pixels so the gap holds
// at any plot size (desktop, narrowed by the side panel, or phone). Each dot
// keeps a clear ring around it; the recommended dot gets extra room for its halo.
const DOT_GAP = 8;
const GLOW = 6;
const EDGE = 6;        // breathing room between any dot state and the chart border
const STATE_SCALE = 1.3; // matches .dot:hover / .dot-selected in styles.css
const LABEL_GAP = 10;    // matches the .dot-label offset in styles.css
function resolveCollisions(items) {
  const scatter = document.getElementById('scatter');
  const rect = scatter ? scatter.getBoundingClientRect() : { width: 800, height: 360 };
  const W = Math.max(1, rect.width), H = Math.max(1, rect.height);

  // r: resting radius (plus the halo on the recommended dot).
  // big: the largest the dot ever gets, when hovered or selected (scaled 1.3x
  // with the 2px ring, plus the 6px halo on the recommendation). Edges are kept clear of `big`, so no state of any dot
  // can spill past the chart's border.
  const pts = items.map((item, i) => {
    const half = dotSize(item) / 2;
    const r = half + (item._recommended ? GLOW : 0);
    const big = (half + GLOW) * STATE_SCALE;
    return { id: item.id, x: item.x / 100 * W, y: item.y / 100 * H, r, big, i, half, label: labelSize(item) };
  });
  const clamp = p => {
    p.x = Math.max(p.big + EDGE, Math.min(W - p.big - EDGE, p.x));
    p.y = Math.max(p.big + EDGE, Math.min(H - p.big - EDGE, p.y));
  };
  pts.forEach(clamp);

  // Quadrant labels are obstacles: each label's measured box plus EDGE. No dot,
  // at rest or at its largest (selected, ring and halo), may cover one. The
  // labels never move; a dot that reaches into a box is pushed straight out.
  const obstacles = scatter
    ? [...scatter.querySelectorAll('.ql')].map(el => {
        const r = el.getBoundingClientRect();
        return { l: r.left - rect.left - EDGE, t: r.top - rect.top - EDGE,
                 r: r.right - rect.left + EDGE, b: r.bottom - rect.top + EDGE };
      })
    : [];
  const clearLabels = p => {
    let moved = false;
    for (const o of obstacles) {
      const cx = Math.max(o.l, Math.min(o.r, p.x)), cy = Math.max(o.t, Math.min(o.b, p.y));
      const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
      if (d >= p.big) continue;
      if (d < 0.01) {
        // Center inside the box: leave by the nearest side
        const outs = [[p.x - o.l, -1, 0], [o.r - p.x, 1, 0], [p.y - o.t, 0, -1], [o.b - p.y, 0, 1]];
        const [dist, ux, uy] = outs.reduce((m, s) => s[0] < m[0] ? s : m);
        p.x += ux * (dist + p.big + 0.5); p.y += uy * (dist + p.big + 0.5);
      } else {
        const push = p.big - d + 0.5;
        p.x += dx / d * push; p.y += dy / d * push;
      }
      clamp(p);
      moved = true;
    }
    return moved;
  };

  for (let pass = 0; pass < 300; pass++) {
    let moved = false;
    for (const p of pts) if (clearLabels(p)) moved = true;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        // Only one dot is ever selected at a time, so each pair needs room for
        // one of them at full size next to the other at rest.
        const minD = Math.max(a.big + b.r, a.r + b.big, a.r + b.r + DOT_GAP);
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 0.01) {
          // Exactly stacked: separate along a fixed, index-based angle so the
          // result is the same on every load
          const ang = (a.i * 2.399963) % (Math.PI * 2);
          dx = Math.cos(ang); dy = Math.sin(ang); d = 1;
        }
        const push = (minD - d) / 2 + 0.5;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        clamp(a); clamp(b);
        moved = true;
      }
    }
    if (!moved) break;
  }

  // Tooltip placement: flip below near the top, pin to an edge near the sides,
  // so the hover label stays inside the chart too. Thresholds come from each
  // label's own size, measured on the dot at full hover scale.
  const posMap = {};
  pts.forEach(p => {
    const above = (p.half + LABEL_GAP) * STATE_SCALE + p.label.h + EDGE;
    const side = p.label.w / 2 + EDGE;
    posMap[p.id] = {
      x: p.x / W * 100, y: p.y / H * 100,
      tip: (p.y < above ? 'tip-below' : '') + (p.x < side ? ' tip-left' : p.x > W - side ? ' tip-right' : ''),
    };
  });
  return posMap;
}

// Move existing dots to fresh collision-free positions without rebuilding
// them, so selection and dimming survive a resize.
// The panel's dot column is as wide as the largest dot on the map (at least
// DOT_MAX), so a cluster that grows past it in a session still lines up.
// The panel and banner dot column: the largest dot plus GLOW each side, so the
// dot can sit GLOW in from the top left with its halo and ring unclipped.
function setDotColumn() {
  const root = document.documentElement.style;
  root.setProperty('--glow', GLOW + 'px');
  root.setProperty('--dot-col', Math.max(DOT_MAX, ...D.map(dotSize)) + 2 * GLOW + 'px');
}

function repositionDots() {
  if (!D || !D.length) return;
  setDotColumn();
  const posMap = resolveCollisions(D);
  D.forEach(item => {
    const d = document.getElementById('d' + item.id);
    const pos = posMap[item.id];
    if (d && pos) {
      d.style.left = pos.x + '%'; d.style.top = pos.y + '%';
      d.classList.remove('tip-below', 'tip-left', 'tip-right');
      pos.tip.split(' ').filter(Boolean).forEach(t => d.classList.add(t));
      paintDot(d, item);
    }
  });
}

function renderDots() {
  const scatter = document.getElementById('scatter');
  scatter.querySelectorAll('.dot').forEach(d => d.remove());
  setDotColumn();
  const posMap = resolveCollisions(D);
  D.forEach(item => {
    const d = document.createElement('div');
    d.className = 'dot' + dotHalo(item) + (item.manual ? ' dot-manual' : '') + (posMap[item.id]?.tip ? ' ' + posMap[item.id].tip.trim() : '');
    d.id = 'd' + item.id;
    const c = SURF[item.s]?.c || '#888';
    const pos = posMap[item.id] || { x: item.x, y: item.y };
    d.style.cssText = 'left:' + pos.x + '%;top:' + pos.y + '%;' + dotFill(item, c);
    d.appendChild(makeLabel('dot-label'));
    paintDot(d, item);
    d.setAttribute('role', 'button');
    d.setAttribute('tabindex', '0');
    d.onclick = () => selectCluster(item);
    d.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectCluster(item); }
    };
    scatter.appendChild(d);
  });
  paintSelection();
}

function buildUI() {
  mkFilters(document.getElementById('hfilters'));
  renderDots();
}

// Labels are measured, so measure again once the web fonts are in
document.fonts?.ready.then(repositionDots);

// Re-resolve collisions when the plot resizes (orientation change, etc.)
let resizeRaf;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    repositionDots();
  });
});

/* ── Meter info ── */

// One open at a time. Hover and keyboard focus show it, a tap toggles it,
// Escape closes it. Placed against the side panel so it never leaves it.
let openTip = null;
let tipPointer = 'mouse';

function showTip(btn) {
  const tip = document.getElementById(btn.getAttribute('aria-describedby'));
  if (!tip) return;
  if (openTip && openTip.tip !== tip) hideTip();
  openTip = { btn, tip };
  const panel = document.getElementById('side-panel');
  const pr = panel.getBoundingClientRect(), br = btn.getBoundingClientRect();
  const PAD = 12, GAP = 8;
  // As wide as the meter's bar track, lined up with its left and right edges;
  // the Correlated pill has no track, so its tip spans the whole row
  const track = btn.closest('.score-row')?.querySelector('.score-track') || btn.closest('.ai-match');
  const tr = track ? track.getBoundingClientRect() : null;
  const span = tr ? Math.min(tr.width, pr.width - 2 * PAD) : Math.min(260, pr.width - 2 * PAD);
  tip.style.width = span + 'px';
  tip.style.maxWidth = span + 'px';
  tip.classList.add('open');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = tr ? tr.left : br.left + br.width / 2 - w / 2;
  x = Math.max(pr.left + PAD, Math.min(pr.right - PAD - w, x));
  let y = br.top - GAP - h;
  if (y < pr.top + PAD) y = br.bottom + GAP;
  y = Math.max(pr.top + PAD, Math.min(pr.bottom - PAD - h, y));
  // The panel is transformed, so it's the containing block for a fixed tip
  tip.style.left = (x - pr.left - panel.clientLeft) + 'px';
  tip.style.top = (y - pr.top - panel.clientTop) + 'px';
}

function hideTip() {
  if (!openTip) return;
  openTip.tip.classList.remove('open');
  openTip = null;
}

/* ── Light / dark switch ──
 * The head script in index.html already set data-theme before first paint. A
 * click sets the mode and saves it; blocked storage still switches for the
 * session. Until someone picks, the page follows the system setting. */
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.getElementById('theme-switch')?.setAttribute('aria-checked', String(theme === 'dark'));
}

function wireThemeSwitch() {
  const btn = document.getElementById('theme-switch');
  if (!btn) return;
  setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem('theme', next); } catch (e) { /* this session only */ }
  });
  const system = window.matchMedia('(prefers-color-scheme: light)');
  system.addEventListener?.('change', e => {
    let saved = null;
    try { saved = localStorage.getItem('theme'); } catch (err) {}
    if (saved !== 'light' && saved !== 'dark') setTheme(e.matches ? 'light' : 'dark');
  });
}

function wireMeterInfo() {
  const panel = document.getElementById('side-panel');
  const infoBtn = e => e.target.closest?.('.info-btn');
  panel.addEventListener('pointerdown', e => { tipPointer = e.pointerType || 'mouse'; });
  panel.addEventListener('pointerover', e => { const b = infoBtn(e); if (b && e.pointerType === 'mouse') showTip(b); });
  panel.addEventListener('pointerout', e => {
    const b = infoBtn(e);
    if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget) && document.activeElement !== b) hideTip();
  });
  panel.addEventListener('focusin', e => { const b = infoBtn(e); if (b && b.matches(':focus-visible')) showTip(b); });
  panel.addEventListener('focusout', e => { if (infoBtn(e) && openTip?.btn === e.target) hideTip(); });
  panel.addEventListener('click', e => {
    const b = infoBtn(e);
    if (!b) return;
    e.stopPropagation();
    // A tap toggles; a mouse click keeps what hover already opened
    if (tipPointer !== 'mouse' && openTip?.btn === b) hideTip(); else showTip(b);
  });
  document.addEventListener('pointerdown', e => { if (openTip && !infoBtn(e)) hideTip(); }, true);
  document.getElementById('panel-scroll').addEventListener('scroll', hideTip, { passive: true });
  // Escape closes the tip first, and only the tip
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openTip) { hideTip(); e.stopPropagation(); }
  }, true);
}

/* ── Init ── */

async function init() {
  const [clusters, cascades, triageData, allFeedback] = await Promise.all([
    loadClusters(), loadCascades(), loadTriage(), allFeedbackRecords(),
  ]);

  clusters.forEach(c => {
    if (CATEGORY_MERGE[c.surface]) c.surface = CATEGORY_MERGE[c.surface];
  });

  const allNotionIds = [...new Set(clusters.flatMap(c => c.notion_ids || []))];
  FEEDBACK = await loadFeedback(allFeedback.map(r => r.notion_id));
  D = clusters.map(c => mapClusterToItem(c, FEEDBACK));
  const counts = D.map(i => i.accounts || 1);
  const least = counts.length ? Math.min(...counts) : 1;
  SIZE_RANGE = [least, Math.max(...counts, least + 1)];

  const categoryNames = [...new Set(clusters.map(c => c.surface).filter(Boolean))];
  SK = CATEGORY_ORDER.filter(s => categoryNames.includes(s));
  categoryNames.forEach(s => { if (!SK.includes(s)) SK.push(s); });
  SK.forEach((name, i) => {
    SURF[name] = { c: categoryColor(name), brief: '', effort: '', order: i + 1 };
  });

  // Find the most strategically significant item
  const alertEl = document.getElementById('alert-banner');
  // Best impact-to-effort ratio. Ties go to the higher impact, then to more
  // accounts asking, never to the ID.
  const impactOf = item => (100 - item.y) / 10;
  const value = item => impactOf(item) / Math.max(0.5, item.x / 10);
  const topItem = D.slice().sort((a, b) =>
    value(b) - value(a) || impactOf(b) - impactOf(a) || b.accounts - a.accounts)[0];
  if (topItem) topItem._recommended = true;
  if (!alertEl || !topItem) { if (alertEl) alertEl.style.display = 'none'; }

  renderCascadesTable(cascades);

  TRIAGE = buildTriage(triageData, allFeedback, allNotionIds);
  updateUnprioritizedCount();

  const upBtn = document.getElementById('unprioritized-btn');
  if (upBtn) {
    upBtn.onclick = () => {
      if (active === '__unprioritized__') {
        closePanel();
        return;
      }
      setSurface('__unprioritized__');
      openUnprioritizedPanel();
    };
  }

  // Wire panel controls
  wireMeterInfo();
  document.getElementById('panel-close').addEventListener('click', closePanel);
  document.getElementById('panel-overlay').addEventListener('click', closePanel);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closePanel();
  });
  const searchBtn = document.getElementById('search-btn');
  if (searchBtn) searchBtn.addEventListener('click', openSearchPanel);

  const panelInput = document.getElementById('search-input');
  const toolbarInput = document.getElementById('toolbar-search-input');

  const handleSearch = (q, sourceInput) => {
    // Sync the other input
    if (sourceInput !== panelInput && panelInput) panelInput.value = q;
    if (sourceInput !== toolbarInput && toolbarInput) toolbarInput.value = q;
    if (q.trim()) {
      // From a closed panel or any other view, typing opens search first
      if (panelMode !== 'search') {
        openSearchPanel();
        // Re-sync the panel input after open (it may have been reset)
        if (panelInput) panelInput.value = q;
        if (toolbarInput) toolbarInput.value = q;
      }
      renderSearchResults(q);
    } else if (renderBaseBody) {
      renderBaseBody();
    }
  };

  if (panelInput) {
    panelInput.addEventListener('input', () => handleSearch(panelInput.value, panelInput));
  }
  if (toolbarInput) {
    toolbarInput.addEventListener('input', () => handleSearch(toolbarInput.value, toolbarInput));
    // On mobile the toolbar field acts as a button: cancel the focus at
    // pointerdown (no keyboard, no iOS zoom) and just open the drawer
    toolbarInput.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (!document.getElementById('side-panel').classList.contains('open')) {
        openSearchPanel();
      }
    });
    // Keyboard/AT fallback: tabbing into the field still opens the panel
    toolbarInput.addEventListener('focus', () => {
      if (!document.getElementById('side-panel').classList.contains('open')) {
        openSearchPanel();
      }
    });
  }

  // Empty space on the chart closes the open card. Dots handle their own
  // clicks, dimmed or not.
  document.getElementById('scatter').addEventListener('click', e => {
    if (selected && !e.target.closest('.dot')) closePanel();
  });

  buildUI();
  renderBanner();

  // First load: nothing is open, selected or filtered. The halo on the banner's
  // dot and the map dot marks the recommendation.
}

// One way in for "look at this cluster". Selection lights what you chose:
// inside a surface you already picked, the whole surface stays lit and its pill
// filled; from anywhere else (a dot, the banner, search, another surface) the
// filter drops and only this cluster is lit. Its card opens either way.
function selectCluster(item) {
  const inSurface = !!active && active === item.s;
  openCategoryPanel(item);
  setSurface(inSurface ? item.s : null);
}

/* ── Banner ──
 * Always the recommended priority. Clicking it selects the recommendation, which
 * rings its dot here and on the map. It stays at full strength in every state.
 */
function renderBanner() {
  const el = document.getElementById('alert-banner');
  const rec = D.find(i => i._recommended);
  if (!el || !rec) return;
  const c = SURF[rec.s]?.c || '#D85A30';
  el.style.setProperty('--surface', c);  // the border, the same color as its dot

  el.innerHTML = `${dotCol(rec, 'alert-icon' + dotHalo(rec), dotFill(rec, c))}
    <div class="alert-body">
      <div class="alert-eyebrow">Recommended Priority${rec.accounts ? ' · ' + toTitleCase(accountsAsking(rec.accounts)) : ''}</div>
      <button type="button" class="alert-title">${rec.title}</button>
      <div class="alert-desc">${rec.trust || rec.sig}</div>
    </div>`;
  el.style.display = '';
  el.style.cursor = 'pointer';
  el.onclick = () => selectCluster(rec);
  paintSelection();
}

wireThemeSwitch();  // works before the data loads
init();
