/* ── Presentation constants ── */
const CATEGORY_COLORS = {
  'Capture':  '#B07A2E',   // amber-brass
  'Recall':   '#D81E7A',   // magenta
  'Brief':    '#8B5CC7',   // purple
  'Connect':  '#4493C6',   // blue
  'Admin':    '#9C8B73',   // muted tan
};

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
// Themes, questions for a person, calls the reviewer already made, and single
// requests. `decision` on any of them is this session's call; null means open.
let TRIAGE = { themes: [], needs: [], decided: [], singles: [] };
let triageSection = 'themes';
let COMPANY = null; // Atrium's profile: mission, customer, pillars, weights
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

async function loadCompany() {
  try {
    return await loadJSON('/data/company.json');
  } catch (e) {
    console.warn('company.json:', e.message);
    return null;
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
// suggestions). What the reviewer couldn't call needs a person; what it called
// against the model stands unless someone overrules it. Anything unclustered that
// triage.json doesn't mention becomes a single request, so nothing can go missing.
function buildTriage(data, rows, clusteredIds) {
  const byId = {};
  rows.forEach(r => { byId[r.notion_id] = r; });
  const full = r => ({ ...byId[r.notion_id], ...r, decision: null });
  const groups = new Map();
  data.needs_human.forEach(r => {
    const section = r.why === 'model and reviewer disagree' ? 'decided' : 'needs';
    const key = section + '-' + r.subject;
    if (!groups.has(key)) groups.set(key, { key, section, subject: r.subject, reason: r.reason,
      suggestions: r.suggestions, records: [], decision: null });
    groups.get(key).records.push(full(r));
  });
  groups.forEach(g => {
    g.notion_ids = g.records.map(r => r.notion_id);
    g.accounts = [...new Set(g.records.map(accountName).filter(Boolean))];
  });
  const grouped = section => [...groups.values()].filter(g => g.section === section);
  const themes = data.emerging.map(t => ({
    ...t, key: 'theme-' + t.notion_ids[0], section: 'themes', decision: null,
    records: t.notion_ids.map(id => byId[id]).filter(Boolean),
  }));
  const placed = new Set([...clusteredIds,
    ...data.needs_human.concat(data.other).map(r => r.notion_id),
    ...data.emerging.flatMap(t => t.notion_ids)]);
  const strays = rows.filter(r => !placed.has(r.notion_id));
  const singles = data.other.concat(strays).map(r => ({ ...full(r), key: r.notion_id, section: 'singles' }));
  return { themes, needs: grouped('needs'), decided: grouped('decided'), singles };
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
  needs: { label: 'Needs a Human',
    copy: { many: "requests the reviewer couldn't call", one: "One request the reviewer couldn't call", zero: 'Nothing is waiting on a person' } },
  decided: { label: 'Decided by AI',
    copy: { many: 'requests the reviewer kept separate', one: 'One request the reviewer kept separate', zero: 'Every AI decision was overruled' } },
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
    effortModel: row.effort_model || null,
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

// The page narrows while the side panel is open on desktop, so dots get
// re-spaced once the slide finishes.
let respaceTimer;
function respaceAfterSlide() {
  clearTimeout(respaceTimer);
  respaceTimer = setTimeout(repositionDots, 380);
}

// The search scrolls away with the cards, so every new view starts at the top.
function panelTop(behavior) {
  document.getElementById('panel-scroll').scrollTo({ top: 0, behavior });
}

function openPanel() {
  document.getElementById('side-panel').classList.add('open');
  document.getElementById('panel-overlay').classList.add('open');
  document.body.classList.add('panel-open');
  respaceAfterSlide();
}

function closePanel() {
  document.getElementById('side-panel').classList.remove('open');
  document.getElementById('panel-overlay').classList.remove('open');
  document.body.classList.remove('panel-open');
  respaceAfterSlide();
  panelMode = null;
  renderBaseBody = null;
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

// The ring on the selected dot, on the banner's dot when that's the
// recommendation, and whether the banner is dimmed. All three follow `selected`.
function paintSelection() {
  D.forEach(item => {
    const d = document.getElementById('d' + item.id);
    if (!d) return;
    d.classList.toggle('dot-selected', item === selected);
    d.classList.toggle('dot-ring', item === selected);
  });
  const banner = document.getElementById('alert-banner');
  banner?.classList.toggle('alert-dim', !!selected && !selected._recommended);
  banner?.querySelector('.alert-icon')?.classList.toggle('dot-ring', !!selected?._recommended);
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
  countEl.textContent = items.length + ' Item' + (items.length !== 1 ? 's' : '');
  bodyEl.innerHTML = '';

  items.forEach(item => {
    bodyEl.appendChild(buildItemCard(item, c));
  });
}

function renderCategoryBody(selectedItem) {
  const category = selectedItem.s;
  const c = SURF[category]?.c || '#888';
  const siblings = D.filter(i => i.s === category && i.id !== selectedItem.id);

  const titleEl = document.getElementById('panel-title');
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Surface: ' + categoryLabel(category);
  countEl.textContent = (siblings.length + 1) + ' Item' + (siblings.length ? 's' : '');
  bodyEl.innerHTML = '';

  const selectedCard = buildItemCard(selectedItem, c);
  selectedCard.classList.add('card-selected');
  selectedCard.querySelector('.item-num').classList.add('dot-ring');
  bodyEl.appendChild(selectedCard);

  if (siblings.length) {
    const divider = document.createElement('div');
    divider.className = 'panel-divider-labeled';
    divider.innerHTML = '<span class="panel-divider-label">Other Items on This Surface</span><div class="panel-divider"></div>';
    bodyEl.appendChild(divider);
  }

  siblings.forEach(item => {
    bodyEl.appendChild(buildItemCard(item, c));
  });
}

/* ── Score sources ── */

// Unique customers and prospects, counted live so a joined request shows up.
function accountSplit(nids) {
  const recs = nids.flatMap(id => FEEDBACK[id] || []);
  const uniq = key => new Set(recs.map(r => r[key]).filter(Boolean)).size;
  const customers = uniq('customer_name'), prospects = uniq('prospect_name');
  const kinds = [
    countCopy(customers, { many: 'customers', one: '1 customer', zero: '' }),
    countCopy(prospects, { many: 'prospects', one: '1 prospect', zero: '' }),
  ].filter(Boolean);
  return kinds.length > 1 ? (customers + prospects) + ' (' + kinds.join(', ') + ')' : kinds[0] || 'none named';
}

// Five bars, mission fit first. Only the accounts bar moves during a session;
// the rest is the pipeline's and waits for the next run.
function buildScoreHTML(item) {
  if (!item.bars.length) return '';
  const rows = item.bars.map(b => {
    let value = b.value, fraction = b.fraction;
    if (b.key === 'accounts') {
      value = toTitleCase(accountSplit(item.nids));
      if (item.parts?.accounts) fraction = Math.min(1, b.fraction * item.accounts / item.parts.accounts);
    } else if (b.key === 'mission_fit') {
      value = fitValue(b, item.fit);
    }
    return `<div class="score-row">
      <div class="score-head"><span>${toTitleCase(b.label)}</span><span class="detail-strong">${value}</span></div>
      <div class="score-track" aria-hidden="true"><div class="score-fill" style="--filled:${Math.round(fraction * 100)}%"></div></div>
    </div>`;
  }).join('');
  const joined = item.joined.length
    ? '<div class="detail-text">' + countCopy(item.joined.length, {
        many: 'requests accepted this session. Impact and the summary update on the next pipeline run.',
        one: 'One request accepted this session. Impact and the summary update on the next pipeline run.', zero: '' }) + '</div>'
    : '';
  return `<div class="score-rows">${rows}${joined}</div>`;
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

// The score, one paragraph, then the bars behind it. A single promoted request
// has no bars yet, just the surface average.
function buildImpactHTML(item) {
  const summary = joinSentences(item.trust, fitReason(item.bars));
  return `<div>
    <div class="impact-heading">Potential Impact: ${item.impactScore.toFixed(1)} out of 10</div>
    ${summary ? `<div class="detail-text">${summary}</div>` : ''}
    ${buildScoreHTML(item)}
  </div>`;
}

// Closed by default. The signals, then the requests the model matched.
function buildSignalsHTML(item) {
  const id = 'signals-' + item.id;
  return `<div class="signals">
    <button type="button" class="signals-toggle" aria-expanded="false" aria-controls="${id}">
      <span>Customer Signal Sources</span>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </button>
    <div class="signals-body" id="${id}"><div class="signals-inner">
      <div class="detail-text">${item.sig}</div>
      ${buildAIMatchesHTML(item)}
    </div></div>
  </div>`;
}

// Requests the model matched and the reviewer confirmed. The same request from
// several accounts reads as one row.
function buildAIMatchesHTML(item) {
  if (!item.aiMatches.length) return '';
  const groups = new Map();
  item.aiMatches.forEach(m => {
    const key = m.subject + '|' + m.confidence + '|' + m.reason;
    if (!groups.has(key)) groups.set(key, { ...m, accounts: new Set() });
    groups.get(key).accounts.add(expandCustomerName(m.account));
  });
  const rows = [...groups.values()].map(m => `<div class="ai-match">
    <div class="ai-match-head"><span class="tag tag-ai">AI-Matched</span><span><span class="suggest-title">${toTitleCase(m.subject)}</span> · ${m.confidence.toFixed(2)} · ${toTitleCase(m.confidence_word)}</span></div>
    <div class="detail-text">${[...m.accounts].map(a => '<span class="signal-customer">' + a + '</span> ').join('')}${m.reason}</div>
  </div>`).join('');
  const label = countCopy(item.aiMatches.length, { many: 'Requests Matched by AI, Confirmed in Review', one: 'One Request Matched by AI, Confirmed in Review', zero: '' });
  return `<div><div class="detail-label">${label}</div>${rows}</div>`;
}

// Plain tags, each label once per card no matter what the data repeats.
function buildTags(labels) {
  const seen = new Set();
  return labels.filter(Boolean).filter(l => {
    const key = String(l).toLowerCase();
    return !seen.has(key) && seen.add(key);
  }).map(l => '<span class="tag">' + toTitleCase(String(l)) + '</span>').join('');
}

// A cluster dot's fill, wherever it appears: the matrix, its card, the banner.
// Promoted items are dashed. The recommendation adds the halo, which reads --surface.
function dotFill(item, c) {
  return '--surface:' + c + ';' + (item.manual
    ? 'background:transparent;border:2px dashed ' + c + ';color:' + c
    : 'background:' + c);
}

function dotHalo(item) {
  return item._recommended ? ' dot-halo' : '';
}

function buildItemCard(item, c) {
  const el = document.createElement('div');
  el.className = 'card' + (item.manual ? ' card-manual' : '') + (item._recommended ? ' card-recommended' : '');
  const eyebrow = item._recommended ? '<div class="alert-eyebrow">Recommended Priority</div>' : '';
  const manualTag = item.manual ? '<span class="tag tag-manual">Estimated, Needs Review</span>' : '';
  const removeBtn = item.manual
    ? '<a class="remove-btn" data-action="remove">Remove</a>'
    : '';
  el.innerHTML = `<div class="card-top${manualTag ? '' : ' card-top-plain'}">
    <div class="item-num${dotHalo(item)}" style="${dotFill(item, c)}" aria-hidden="true"></div>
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
  const signals = el.querySelector('.signals-toggle');
  signals.onclick = () => signals.setAttribute('aria-expanded', String(signals.getAttribute('aria-expanded') !== 'true'));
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
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Triage';
  const section = TRIAGE_SECTIONS[triageSection];
  countEl.textContent = countCopy(openIn(triageSection).length, section.copy);

  bodyEl.innerHTML = '<div class="triage-sections"></div><div class="triage-note">'
    + countCopy(openIn('singles').length, SINGLES_COPY) + '</div><div class="triage-list"></div>';
  const tabs = bodyEl.querySelector('.triage-sections');
  Object.entries(TRIAGE_SECTIONS).forEach(([key, sec]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fbtn fbtn-section';
    const n = openIn(key).length;
    btn.textContent = sec.label + (n ? ' (' + n + ')' : '');
    btn.dataset.section = key;
    btn.setAttribute('aria-pressed', String(key === triageSection));
    btn.onclick = () => {
      triageSection = key;
      renderUnprioritizedBody();
      panelTop();
      bodyEl.querySelector('[data-section="' + key + '"]')?.focus();
    };
    tabs.appendChild(btn);
  });

  const listEl = bodyEl.querySelector('.triage-list');
  const list = TRIAGE[triageSection];
  list.forEach(r => listEl.appendChild(buildTriageCard(r)));
  if (!list.length) listEl.innerHTML = '<div class="search-empty">' + section.copy.zero + '</div>';
}

// Re-render whatever the panel is showing after a decision, keep the scroll and
// any open signals, and hand focus to the control that takes it back (or to the card's first one).
function refreshPanel(key) {
  const bodyEl = document.getElementById('panel-body');
  const scroller = document.getElementById('panel-scroll');
  const top = scroller.scrollTop;
  const open = [...bodyEl.querySelectorAll('.signals-toggle[aria-expanded="true"]')].map(b => b.getAttribute('aria-controls'));
  const q = document.getElementById('search-input')?.value || '';
  if (q.trim()) renderSearchResults(q);
  else if (renderBaseBody) renderBaseBody();
  bodyEl.querySelectorAll('.signals-toggle').forEach(b => {
    if (open.includes(b.getAttribute('aria-controls'))) b.setAttribute('aria-expanded', 'true');
  });
  scroller.scrollTop = top;
  const card = [...bodyEl.querySelectorAll('.card')].find(c => c.dataset.key === key);
  card?.querySelector('button, select')?.focus({ preventScroll: true });
}

/* ── Mission panel ── */

function openMissionPanel() {
  if (!COMPANY) return;
  if (panelMode === 'mission') { closePanel(); return; }
  panelMode = 'mission';
  // The mission ranks everything, so nothing is singled out
  setSurface(null);
  clearSelection();
  renderBaseBody = renderMissionBody;
  resetSearchInput();
  renderBaseBody();
  panelTop();
  openPanel();
}

function renderMissionBody() {
  const { name, one_liner, mission, primary_customer: customer, pillars, weighting: w } = COMPANY;
  document.getElementById('panel-title').textContent = name + "'s Mission";
  document.getElementById('panel-count').textContent = one_liner;
  const card = inner => '<div class="card"><div class="card-body">' + inner + '</div></div>';
  const block = (label, inner) => '<div><div class="detail-label">' + label + '</div>' + inner + '</div>';
  document.getElementById('panel-body').innerHTML =
    card(block('Mission', '<div class="item-title">' + mission + '</div>')
      + block('How It Counts', '<div class="detail-text">Impact is ' + Math.round(w.mission_fit * 100) + '% mission fit and '
        + Math.round(w.demand * 100) + '% customer demand. Leadership owns the mission and the weights. The AI applies them and gives a reason on every score.</div>'))
    + card(block('Primary Customer', '<div class="detail-text">' + customer.segment + '</div>')
      + block('Who Signs', '<div class="detail-text">' + customer.economic_buyer + '</div>'))
    + card(block('Three Pillars', pillars.map(p =>
        '<div class="pillar"><div class="item-title">' + toTitleCase(p.name) + '</div><div class="detail-text">' + p.description + '</div></div>').join('')));
}

/* ── Search panel ── */

function openSearchPanel() {
  panelMode = 'search';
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

  titleEl.textContent = 'Search Issues';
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

  // Respect the active category filter — show only that category + unprioritized
  const categories = active ? SK.filter(s => s === active) : SK;

  // Group prioritized items by category, in SK order
  const groups = categories.map(s => ({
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
  card.className = 'card' + (r.decision ? ' card-done' : r.section === 'decided' ? ' card-decided' : '');
  card.innerHTML = r.decision ? buildDecisionHTML(r) : buildUnprioritizedCardHTML(r);
  wireUnprioritizedCard(card, r);
  return card;
}

const REASON_LABEL = {
  needs: "Why the Reviewer Couldn't Call It",
  decided: 'Why the Reviewer Kept It Separate',
};

// The suggested clusters that are on the map, best first.
function suggestedClusters(r) {
  return (r.suggestions || []).map(x => ({ ...x, item: D.find(i => i.id === x.cluster) })).filter(x => x.item);
}

function confidenceText(x) {
  return x.confidence.toFixed(2) + ' · ' + toTitleCase(x.confidence_word);
}

function buildUnprioritizedCardHTML(r) {
  const { section } = r;
  const suggested = suggestedClusters(r);
  const top = suggested[0];
  const request = expandAcronyms(r.request_description || r.records?.[0]?.request_description || r.subject || '');
  const accounts = ['Accounts Asking', r.accounts?.length
    ? '<ul class="account-list">' + r.accounts.map(x => '<li>' + x + '</li>').join('') + '</ul>' : 'No account named'];

  const tags = {
    themes: () => [r.surface, accountsAsking(r.accounts.length), 'impact: ' + r.impact_score.toFixed(1)],
    needs: () => r.records.flatMap(x => x.products || []),
    decided: () => [],
    singles: () => [accountName(r) || 'No account named', r.account_type, r.priority && r.priority + ' priority', ...(r.products || [])],
  }[section]();

  const blocks = {
    themes: () => {
      const fit = r.impact_bars?.[0];
      return [
        fitReason(r.impact_bars) && ['', fitReason(r.impact_bars)],
        fit && ['Mission Fit', '<span class="detail-strong">' + fitValue(fit, r.mission_fit) + '</span>'],
        ['Customer Signal Sources', buildSignal(FEEDBACK, r.notion_ids)],
      ];
    },
    needs: () => [['Request', request], accounts, r.reason && [REASON_LABEL.needs, r.reason]],
    decided: () => [
      top && ['', 'Kept separate from <span class="detail-strong">' + top.item.title + '</span>'],
      r.reason && [REASON_LABEL.decided, r.reason],
      top && ["Model's Confidence in the Match", confidenceText(top)],
      accounts,
    ],
    singles: () => [['Request', request]],
  }[section]().filter(Boolean);

  const actions = {
    themes: () => '<button type="button" class="fbtn fbtn-go" data-action="promote-theme">Promote to the Map</button>',
    needs: () => suggested.map(x => `<div class="suggest-row">
        <span class="search-group-dot" style="background:${SURF[x.item.s]?.c || '#888'}"></span>
        <div class="suggest-text"><span class="suggest-title">${x.item.title}</span> · ${confidenceText(x)}</div>
        <button type="button" class="fbtn fbtn-go" data-action="accept" data-cluster="${x.cluster}" aria-label="Accept into ${x.item.title}">Accept</button>
      </div>`).join('') + '<button type="button" class="fbtn fbtn-section" data-action="separate">Keep Separate</button>',
    decided: () => top ? `<button type="button" class="remove-btn" data-action="accept" data-cluster="${top.cluster}" aria-label="Overrule: Add to Cluster ${top.item.title}">Overrule: Add to Cluster</button>` : '',
    singles: () => `<select class="promote-select" data-action="category" aria-label="Make This a Priority">
      <option value="" disabled selected>Make This a Priority</option>
      ${SK.map(s => `<option value="${s}">${categoryLabel(s)}</option>`).join('')}
    </select>`,
  }[section]();

  return `<div class="card-top${tags.length ? '' : ' card-top-plain'}">
    <div class="item-num item-num-empty" aria-hidden="true"></div>
    <div style="flex:1;min-width:0">
      <div class="item-title">${toTitleCase(r.title || r.subject || 'Untitled')}</div>
      ${tags.length ? '<div class="tags">' + buildTags(tags) + '</div>' : ''}
    </div>
  </div>
  <div class="card-body">
    ${blocks.map(([label, text]) => `<div>${label ? `<div class="detail-label">${label}</div>` : ''}<div class="detail-text">${text}</div></div>`).join('')}
  </div>
  <div class="promote-row${section === 'needs' ? ' promote-row-stack' : ''}">${actions}</div>`;
}

// "9/10 · A Record You Can Defend", or a plain statement when it serves no pillar.
function fitValue(bar, fit) {
  return toTitleCase(fit && fit.pillar === 'none' ? bar.value + ' · serves no pillar' : bar.value);
}

function buildDecisionHTML(r) {
  const d = r.decision;
  const c = SURF[d.item?.s]?.c;
  let text;
  if (d.type === 'joined') {
    const n = d.item.accounts;
    text = (r.section === 'decided' ? 'Overruled. ' : '') + 'Joined <span class="detail-strong">' + d.item.title + '</span>. ' + (d.grew
      ? 'Now ' + accountsAsking(n) + '.'
      : countCopy(r.accounts.length, { many: 'accounts were', one: r.accounts[0] + ' was', zero: 'They were' })
        + ' already asking, so the count holds at ' + n + '.');
  } else if (d.type === 'promoted') {
    text = 'On the map under <span class="detail-strong">' + d.item.s + '</span>, estimated, needs review.';
  } else {
    text = 'Kept separate. It stays off the map.';
  }
  return `<span class="search-group-dot" style="background:${c || 'var(--text3)'}"></span>
    <div class="done-text"><span class="suggest-title">${toTitleCase(r.title || r.subject)}</span><br>${text}</div>
    <button type="button" class="remove-btn" data-action="undo" aria-label="Undo for ${toTitleCase(r.title || r.subject)}">Undo</button>`;
}

function wireUnprioritizedCard(cardEl, r) {
  const on = (action, event, fn) =>
    cardEl.querySelectorAll('[data-action="' + action + '"]').forEach(el => el.addEventListener(event, () => fn(el)));
  on('accept', 'click', el => joinCluster(r, D.find(i => i.id === Number(el.dataset.cluster))));
  on('separate', 'click', () => keepSeparate(r));
  on('promote-theme', 'click', () => promoteToPriority(r, r.surface));
  on('category', 'change', el => el.value && promoteToPriority(r, el.value));
  on('undo', 'click', () => undoDecision(r));
}

function updateUnprioritizedCount() {
  const upBtn = document.getElementById('unprioritized-btn');
  if (!upBtn) return;
  const n = openIn('needs').length;
  upBtn.textContent = n ? 'Triage (' + n + ')' : 'Triage: clear';
  upBtn.style.display = Object.values(TRIAGE).some(list => list.length) ? '' : 'none';
}

/* ── Promote / Remove ── */

// Placeholder scores for a request someone promotes by hand: the average of
// the other clusters in the same surface. Deterministic, so promoting the same
// request twice lands in the same spot. Shown dashed and flagged "estimated,
// needs review" until eng and PM confirm real numbers.
function inferScores(category) {
  const peers = D.filter(i => i.s === category && !i.manual);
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
    manual: true,
    _record: source,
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
  updateUnprioritizedCount();
  refreshMap();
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

function keepSeparate(r) {
  decide(r, { type: 'separate' });
  refreshPanel(r.key);
}

function undoDecision(r) {
  const d = r.decision;
  if (!d) return;
  if (d.type === 'promoted') {
    removeFromPriority(d.item);
  } else {
    if (d.type === 'joined') {
      d.item.nids = d.item.nids.filter(id => !r.notion_ids.includes(id));
      d.item.joined = d.item.joined.filter(j => !r.records.includes(j));
    }
    r.decision = null;
    if (d.item) recount(d.item);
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
    const c = SURF[s].c;
    const cnt = D.filter(i => i.s === s).length;
    const btn = document.createElement('button');
    btn.className = 'fbtn';
    btn.dataset.s = s;
    btn.textContent = categoryLabel(s) + ' (' + cnt + ')';
    btn.style.cssText = 'color:' + c + ';border-color:' + c;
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
    const name = b.dataset.s;
    const c = SURF[name]?.c;
    if (!c) return;
    b.classList.toggle('fbtn-filled', active === name);
    if (active === name) {
      b.style.background = c;
      b.style.color = 'white';
    } else {
      b.style.background = 'transparent';
      b.style.color = c;
    }
  });
  const upBtn = document.getElementById('unprioritized-btn');
  if (upBtn) upBtn.classList.toggle('fbtn-active', active === '__unprioritized__');
}

function sync() {
  D.forEach(item => {
    const d = document.getElementById('d' + item.id);
    if (!d) return;
    let show;
    if (!active) show = true;
    // Triage dims the map, except what this session's decisions have touched
    else if (active === '__unprioritized__') show = item.manual || item.joined.length > 0;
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
  d.style.zIndex = 100 - size;
  d.dataset.title = dotName(item);
  const effort = effortLine(item);
  d.setAttribute('aria-label', d.dataset.title + ', ' + effort);
  fillLabel(d.querySelector('.dot-label'), d.dataset.title, effort);
}

// How sure engineering is of the effort score. A promoted request or theme has
// no similar work on file and no sign-off.
function effortLine(item) {
  const { confidence, confidence_word } = item.effortModel || { confidence: 0.1, confidence_word: 'Low' };
  return 'Effort Confidence: ' + confidence + ' · ' + confidence_word;
}

function fillLabel(el, name, effort) {
  el.children[0].textContent = name;
  el.children[1].textContent = effort;
}

function makeLabel(cls) {
  const el = document.createElement('div');
  el.className = cls;
  el.setAttribute('aria-hidden', 'true');
  el.append(document.createElement('div'), document.createElement('div'));
  el.children[1].className = 'dot-label-effort';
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
  fillLabel(labelRuler, dotName(item), effortLine(item));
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

  for (let pass = 0; pass < 300; pass++) {
    let moved = false;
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
function repositionDots() {
  if (!D || !D.length) return;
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

/* ── Init ── */

async function init() {
  const [clusters, cascades, triageData, allFeedback, company] = await Promise.all([
    loadClusters(), loadCascades(), loadTriage(), allFeedbackRecords(), loadCompany(),
  ]);
  COMPANY = company;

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

  // The footer note links to the mission; without the profile it's plain text
  const missionLink = document.getElementById('mission-link');
  if (missionLink && COMPANY) {
    missionLink.setAttribute('href', '#');
    missionLink.onclick = e => { e.preventDefault(); openMissionPanel(); };
  }

  // Wire panel controls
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
      // If panel is closed, open it in search mode first
      if (!document.getElementById('side-panel').classList.contains('open')) {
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
  // dot and the matrix dot marks the recommendation.
}

// One way in for "look at this cluster": fill its surface pill, dim the rest
// and open its card.
function selectCluster(item) {
  setSurface(item.s);
  openCategoryPanel(item);
}

/* ── Banner ──
 * Always the recommended priority. Clicking it selects the recommendation, which
 * rings its dot here and on the matrix. It dims while another cluster is selected.
 */
function renderBanner() {
  const el = document.getElementById('alert-banner');
  const rec = D.find(i => i._recommended);
  if (!el || !rec) return;
  const c = SURF[rec.s]?.c || '#D85A30';

  el.innerHTML = `<div class="alert-icon${dotHalo(rec)}" style="${dotFill(rec, c)}" aria-hidden="true"></div>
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

init();
