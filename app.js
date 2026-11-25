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

const TIER = { 1: 'quick win', 2: 'trust builder', 3: 'strategic' };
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
// `decision` on a record or theme is this session's call on it; null means open.
let TRIAGE = { needs: [], themes: [], other: [] };
let triageSection = 'needs';
let COMPANY = null; // Atrium's profile: mission, customer, pillars, weights
let FEEDBACK = {}; // notion_id -> [record], every record in the dataset
let renderBaseBody = null; // renderer for the active panel mode's native body

/* ── Score-to-label helpers (effort/impact scores run 0.0–10.0) ── */

function effortLabel(score) {
  if (score <= 1) return '~1-2 hrs';
  if (score <= 2.5) return '~3 hrs – 3 days';
  if (score <= 5) return '~1-2 wks';
  if (score <= 7.5) return '~1 mo';
  return '~2+ mos';
}

function impactLabel(score) {
  if (score >= 8) return 'Very high';
  if (score >= 6) return 'High';
  if (score >= 4) return 'Med';
  if (score >= 2) return 'Low-med';
  return 'Low';
}

function tierFromScores(effort, impact) {
  if (effort <= 3 && impact >= 5) return 1;
  if (effort <= 6) return 2;
  return 3;
}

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

function quadrant(x, y) {
  if (x < 50 && y < 50) return 'sweet spot';
  if (x >= 50 && y < 50) return 'strategic bet';
  if (x < 50 && y >= 50) return 'low priority';
  return 'high effort, low return';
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
// Anything unclustered that triage.json doesn't mention falls into Other, so
// nothing can go missing.
function buildTriage(data, rows, clusteredIds) {
  const byId = {};
  rows.forEach(r => { byId[r.notion_id] = r; });
  const full = r => ({ ...byId[r.notion_id], ...r, decision: null });
  const needs = data.needs_human.map(r => ({ ...full(r), key: r.notion_id, section: 'needs' }));
  const themes = data.emerging.map(t => ({
    ...t, key: 'theme-' + t.notion_ids[0], section: 'themes', decision: null,
    records: t.notion_ids.map(id => byId[id]).filter(Boolean),
  }));
  const placed = new Set([...clusteredIds,
    ...data.needs_human.concat(data.other).map(r => r.notion_id),
    ...data.emerging.flatMap(t => t.notion_ids)]);
  const strays = rows.filter(r => !placed.has(r.notion_id));
  const other = data.other.concat(strays).map(r => ({ ...full(r), key: r.notion_id, section: 'other' }));
  return { needs, themes, other };
}

const openNeeds = () => TRIAGE.needs.filter(r => !r.decision);
const openThemes = () => TRIAGE.themes.filter(t => !t.decision);
// Requests kept separate leave the queue and stay promotable here.
const keptSeparate = () => TRIAGE.needs.filter(r => r.decision?.type === 'separate');
const openOther = () => keptSeparate().concat(TRIAGE.other.filter(r => !r.decision));

// Every count that reaches prose has its own many, one and zero wording.
function countCopy(n, { many, one, zero }) {
  return n === 0 ? zero : n === 1 ? one : n + ' ' + many;
}
const accountsAsking = n => countCopy(n, { many: 'accounts asking', one: '1 account asking', zero: 'no account named' });

// `open` is what still counts. `list` is what the section shows, including the
// quiet done line each decided card leaves behind.
const TRIAGE_SECTIONS = {
  needs: { label: 'Needs a human', open: openNeeds, list: () => TRIAGE.needs,
    copy: { many: "requests need a person's call", one: "One request left that needs a person's call", zero: 'Nothing is waiting on a person' } },
  themes: { label: 'Emerging themes', open: openThemes, list: () => TRIAGE.themes,
    copy: { many: 'themes no cluster covers yet', one: 'One theme no cluster covers yet', zero: 'Every theme is on the map' } },
  other: { label: 'Other', open: openOther,
    list: () => TRIAGE.needs.filter(r => r.decision?.type === 'separate' || r.decision?.prev).concat(TRIAGE.other),
    copy: { many: 'requests with no theme yet', one: 'One request with no theme yet', zero: 'Every request has a home' } },
};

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

// Title Case for cluster titles. Preserves tokens that already carry uppercase
// (acronyms like X, AI, UX) and keeps minor words lowercase unless first/last.
const TITLE_MINOR = new Set(['a','an','and','as','at','but','by','for','if','in','of','on','or','the','to','v','vs','via','with','per','nor']);
function toTitleCase(text) {
  const words = text.split(/(\s+)/); // keep whitespace tokens
  const lastIdx = words.length - 1;
  return words.map((w, i) => {
    if (!w.trim()) return w;                      // whitespace
    if (/[A-Z]/.test(w)) return w;                // already-cased token (AI, UX, X)
    const lower = w.toLowerCase();
    if (i !== 0 && i !== lastIdx && TITLE_MINOR.has(lower)) return lower;
    return w.replace(/[a-z]/, l => l.toUpperCase()); // first letter, past any opening parenthesis
  }).join('');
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
    t: row.tier || tierFromScores(effort, impact),
    x, y,
    title: toTitleCase(relabelCategoriesInText(row.display_title || '')),
    effort: row.effort_label || effortLabel(effort),
    impact: row.impact_label || impactLabel(impact),
    sig: relabelCategoriesInText(buildSignal(feedbackMap, row.notion_ids)),
    trust: relabelCategoriesInText(polishGrammar(row.rationale || '')),
    urgent: row.is_urgent || false,
    urgentBy: row.urgent_set_by || 'PM',
    urgentReason: row.urgent_reason || '',
    accounts: countAccounts(feedbackMap, row.notion_ids),
    nids: (row.notion_ids || []).slice(),
    joined: [], // records accepted from triage this session
    impactScore: impact,
    fit: row.mission_fit || null,
    bars: row.impact_bars || [],
    parts: row.impact_parts || null,
    sources: row.sources || null,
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
    <td>${relabelCategoriesInText(r.component || r.component_name || '')}</td>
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
  document.querySelectorAll('.dot-selected').forEach(d => {
    d.classList.remove('dot-selected');
    d.style.boxShadow = '';
  });
  // Reset the active category filter — closing the panel returns the map to default state
  if (active) {
    active = null;
    updateFilterButtonStyles();
    sync();
  }
  // Restore the recommended-priority glow now that nothing else is active
  const recommended = D.find(i => i._recommended);
  if (recommended) {
    const recDot = document.getElementById('d' + recommended.id);
    const c = SURF[recommended.s]?.c || '#888';
    if (recDot) recDot.style.boxShadow = '0 0 0 6px ' + c + '33';
  }
  panelMode = null;
  renderBaseBody = null;
  renderBanner(D.find(i => i._recommended));
}

/* ── Category detail panel (dot click) ── */

function openCategoryPanel(selectedItem) {
  panelMode = 'category';
  renderBanner(selectedItem);
  const category = selectedItem.s;
  const c = SURF[category]?.c || '#888';

  // Mark the selected dot on the scatter plot
  document.querySelectorAll('.dot-selected').forEach(d => {
    d.classList.remove('dot-selected');
    d.style.boxShadow = '';
  });
  // Clear the recommended-priority glow — only one item can be active at a time
  const recommended = D.find(i => i._recommended);
  if (recommended && recommended.id !== selectedItem.id) {
    const recDot = document.getElementById('d' + recommended.id);
    if (recDot) recDot.style.boxShadow = '';
  }
  const dot = document.getElementById('d' + selectedItem.id);
  if (dot) {
    dot.classList.add('dot-selected');
    dot.style.boxShadow = '0 0 0 6px ' + c + '40';
  }

  renderBaseBody = () => renderCategoryBody(selectedItem);
  resetSearchInput();
  renderBaseBody();
  document.getElementById('panel-body').scrollTo({ top: 0, behavior: 'smooth' });
  openPanel();
}

// For views that aren't about one cluster: drop the selected-dot treatment and
// the recommended glow, and put the recommendation back in the banner.
function clearSelection() {
  document.querySelectorAll('.dot-selected').forEach(d => {
    d.classList.remove('dot-selected');
    d.style.boxShadow = '';
  });
  const recommended = D.find(i => i._recommended);
  if (recommended) {
    const recDot = document.getElementById('d' + recommended.id);
    if (recDot) recDot.style.boxShadow = '';
  }
  renderBanner(recommended);
}

function openCategoryListPanel(category) {
  panelMode = 'category';
  clearSelection();

  renderBaseBody = () => renderCategoryListBody(category);
  resetSearchInput();
  renderBaseBody();
  openPanel();
}

function renderCategoryListBody(category) {
  const c = SURF[category]?.c || '#888';
  const items = D.filter(i => i.s === category).sort((a, b) => a.id - b.id);

  const titleEl = document.getElementById('panel-title');
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Surface: ' + categoryLabel(category);
  countEl.textContent = items.length + ' item' + (items.length !== 1 ? 's' : '');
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
  countEl.textContent = (siblings.length + 1) + ' item' + (siblings.length ? 's' : '');
  bodyEl.innerHTML = '';

  const selectedCard = buildItemCard(selectedItem, c);
  selectedCard.classList.add('card-selected');
  const selectedNum = selectedCard.querySelector('.item-num');
  if (selectedNum) selectedNum.style.boxShadow = '0 0 0 4px ' + c + '40';
  bodyEl.appendChild(selectedCard);

  if (siblings.length) {
    const divider = document.createElement('div');
    divider.className = 'panel-divider-labeled';
    divider.innerHTML = '<span class="panel-divider-label">Other items on this surface</span><div class="panel-divider"></div>';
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
function buildScoreHTML(item, c) {
  if (!item.bars.length) return '';
  const w = COMPANY?.weighting;
  const split = w ? ' · ' + Math.round(w.mission_fit * 100) + '% mission fit, ' + Math.round(w.demand * 100) + '% demand' : '';
  const rows = item.bars.map(b => {
    let value = b.value, fraction = b.fraction;
    if (b.key === 'accounts') {
      value = accountSplit(item.nids);
      if (item.parts?.accounts) fraction = Math.min(1, b.fraction * item.accounts / item.parts.accounts);
    } else if (b.key === 'mission_fit') {
      value = fitValue(b, item.fit);
    }
    return `<div class="score-row">
      <div class="score-head"><span>${b.label}</span><span class="detail-strong">${value}</span></div>
      <div class="score-track" aria-hidden="true"><div class="score-fill" style="width:${Math.round(fraction * 100)}%${b.key === 'mission_fit' ? ';background:' + c : ''}"></div></div>
      ${b.reason ? '<div class="detail-text">' + b.reason + '</div>' : ''}
    </div>`;
  }).join('');
  const joined = item.joined.length
    ? '<div class="detail-text">' + countCopy(item.joined.length, {
        many: 'requests accepted this session. Impact and the summary update on the next pipeline run.',
        one: 'One request accepted this session. Impact and the summary update on the next pipeline run.', zero: '' }) + '</div>'
    : '';
  return `<div><div class="detail-label">Impact ${item.impactScore.toFixed(1)}${split}</div><div class="score-rows">${rows}${joined}</div></div>`;
}

// Who each part of the card comes from, one chip per owner.
const SOURCE_OWNERS = ['leadership', 'customer team', 'AI', 'eng', 'PM'];
const SOURCE_PARTS = { mission: 'mission', feedback: 'feedback', cluster: 'grouping', summary: 'summary', mission_fit: 'fit', effort: 'effort', override: 'override' };
function buildSourcesHTML(item) {
  if (!item.sources) return '';
  const chips = SOURCE_OWNERS.map(owner => {
    const parts = Object.keys(SOURCE_PARTS)
      .filter(k => (item.sources[k] || '').startsWith(owner)).map(k => SOURCE_PARTS[k]);
    return parts.length ? `<span class="tag"><span class="detail-strong">${owner}</span> ${parts.join(', ')}</span>` : '';
  }).join('');
  return `<div><div class="detail-label">Sources</div><div class="tags">${chips}</div></div>`;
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
    <div class="ai-match-head"><span class="tag tag-ai">AI-matched</span><span><span class="suggest-title">${m.subject}</span> · ${m.confidence.toFixed(2)} · ${m.confidence_word}</span></div>
    <div class="detail-text">${[...m.accounts].map(a => '<span class="signal-customer">' + a + '</span> ').join('')}${m.reason}</div>
  </div>`).join('');
  const label = countCopy(item.aiMatches.length, { many: 'requests matched by AI, confirmed in review', one: 'One request matched by AI, confirmed in review', zero: '' });
  return `<div><div class="detail-label">${label}</div>${rows}</div>`;
}

// Plain tags, each label once per card no matter what the data repeats.
function buildTags(labels) {
  const seen = new Set();
  return labels.filter(Boolean).filter(l => {
    const key = String(l).toLowerCase();
    return !seen.has(key) && seen.add(key);
  }).map(l => '<span class="tag">' + l + '</span>').join('');
}

function buildItemCard(item, c) {
  const el = document.createElement('div');
  el.className = 'card' + (item.manual ? ' card-manual' : '');
  const manualTag = item.manual ? '<span class="tag tag-manual">estimated, needs review</span>' : '';
  const recTag = item._recommended ? '<span class="tag tag-recommended">recommended priority</span>' : '';
  const overrideTag = item.urgent ? '<span class="tag tag-override">' + item.urgentBy + ' override</span>' : '';
  const overrideBlock = item.urgent && item.urgentReason
    ? '<div class="override-block"><div class="detail-label">Why the ' + item.urgentBy + ' moved this up</div><div class="detail-text">' + item.urgentReason + '</div></div>'
    : '';
  const removeBtn = item.manual
    ? '<a class="remove-btn" data-action="remove">Remove</a>'
    : '';
  el.innerHTML = `<div class="card-top">
    <div class="item-num" style="${item.manual
      ? 'background:transparent;border:2px dashed ' + c + ';color:' + c
      : 'background:' + c}" aria-hidden="true"></div>
    <div style="flex:1;min-width:0">
      <div class="item-title">${item.title}</div>
      <div class="tags">
        ${recTag}
        ${overrideTag}
        ${manualTag}
        ${buildTags([item.accounts && accountsAsking(item.accounts), TIER[item.t] || '—',
          'effort: ' + item.effort, 'impact: ' + item.impact, quadrant(item.x, item.y)])}
      </div>
    </div>
    ${removeBtn}
  </div>
  <div class="card-body">
    ${overrideBlock}
    <div><div class="detail-label">Why this matters</div><div class="detail-text">${item.trust}</div></div>
    ${buildScoreHTML(item, c)}
    <div><div class="detail-label">Customer signal</div><div class="detail-text">${item.sig}</div></div>
    ${buildAIMatchesHTML(item)}
    ${buildSourcesHTML(item)}
  </div>`;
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
  clearSelection();
  renderBaseBody = renderUnprioritizedBody;
  resetSearchInput();
  renderBaseBody();
  openPanel();
}

function renderUnprioritizedBody() {
  const titleEl = document.getElementById('panel-title');
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Triage';
  const section = TRIAGE_SECTIONS[triageSection];
  countEl.textContent = countCopy(section.open().length, section.copy);

  bodyEl.innerHTML = '<div class="triage-sections"></div><div class="triage-list"></div>';
  const tabs = bodyEl.querySelector('.triage-sections');
  Object.entries(TRIAGE_SECTIONS).forEach(([key, sec]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fbtn fbtn-section';
    const n = sec.open().length;
    btn.textContent = sec.label + (n ? ' (' + n + ')' : '');
    btn.dataset.section = key;
    btn.setAttribute('aria-pressed', String(key === triageSection));
    btn.onclick = () => {
      triageSection = key;
      renderUnprioritizedBody();
      bodyEl.scrollTo({ top: 0 });
      bodyEl.querySelector('[data-section="' + key + '"]')?.focus();
    };
    tabs.appendChild(btn);
  });

  const listEl = bodyEl.querySelector('.triage-list');
  const list = section.list();
  list.forEach(r => listEl.appendChild(buildTriageCard(r, triageSection)));
  if (!list.length) listEl.innerHTML = '<div class="search-empty">' + section.copy.zero + '</div>';
}

// Re-render whatever the panel is showing after a decision, keep the scroll,
// and hand focus to the control that takes it back (or to the card's first one).
function refreshPanel(key) {
  const bodyEl = document.getElementById('panel-body');
  const top = bodyEl.scrollTop;
  const q = document.getElementById('search-input')?.value || '';
  if (q.trim()) renderSearchResults(q);
  else if (renderBaseBody) renderBaseBody();
  bodyEl.scrollTop = top;
  const card = [...bodyEl.querySelectorAll('.card')].find(c => c.dataset.key === key);
  card?.querySelector('button, select')?.focus({ preventScroll: true });
}

/* ── Mission panel ── */

function openMissionPanel() {
  if (!COMPANY) return;
  if (panelMode === 'mission') { closePanel(); return; }
  panelMode = 'mission';
  // The mission ranks everything, so nothing is singled out
  active = null;
  updateFilterButtonStyles();
  sync();
  clearSelection();
  renderBaseBody = renderMissionBody;
  resetSearchInput();
  renderBaseBody();
  document.getElementById('panel-body').scrollTo({ top: 0 });
  openPanel();
}

function renderMissionBody() {
  const { name, one_liner, mission, primary_customer: customer, pillars, weighting: w } = COMPANY;
  document.getElementById('panel-title').textContent = name + "'s mission";
  document.getElementById('panel-count').textContent = one_liner;
  const card = inner => '<div class="card"><div class="card-body">' + inner + '</div></div>';
  const block = (label, inner) => '<div><div class="detail-label">' + label + '</div>' + inner + '</div>';
  document.getElementById('panel-body').innerHTML =
    card(block('Mission', '<div class="item-title">' + mission + '</div>')
      + block('How it counts', '<div class="detail-text">Impact is ' + Math.round(w.mission_fit * 100) + '% mission fit and '
        + Math.round(w.demand * 100) + '% customer demand. Leadership owns the mission and the weights. The AI applies them and gives a reason on every score.</div>'))
    + card(block('Primary customer', '<div class="detail-text">' + customer.segment + '</div>')
      + block('Who signs', '<div class="detail-text">' + customer.economic_buyer + '</div>'))
    + card(block('Three pillars', pillars.map(p =>
        '<div class="pillar"><div class="item-title">' + p.name + '</div><div class="detail-text">' + p.description + '</div></div>').join('')));
}

/* ── Search panel ── */

function openSearchPanel() {
  panelMode = 'search';
  renderBaseBody = renderSearchBody;
  resetSearchInput();
  renderBaseBody();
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

  titleEl.textContent = 'Search issues';
  countEl.textContent = 'Clusters and triage, every surface';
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
    item.effort,
    item.impact,
    item.sig,
    item.trust,
    TIER[item.t] || '',
  ].filter(Boolean).join(' ').toLowerCase();
}

function searchableTextForUnprioritized(r) {
  if (r.records) {
    return [r.title, r.surface, r.mission_fit?.reason, ...r.accounts,
      ...r.records.map(searchableTextForUnprioritized)].filter(Boolean).join(' ').toLowerCase();
  }
  return [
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
  const triageGroups = Object.entries(TRIAGE_SECTIONS).map(([key, sec]) => ({
    key, label: sec.label,
    records: sec.list().filter(r => !q || searchableTextForUnprioritized(r).includes(q)),
  }));

  const totalMatches = groups.reduce((n, g) => n + g.items.length, 0)
    + triageGroups.reduce((n, g) => n + g.records.length, 0);

  if (q) {
    const countEl = document.getElementById('panel-count');
    const titleEl = document.getElementById('panel-title');
    if (countEl) countEl.textContent = totalMatches + ' match' + (totalMatches !== 1 ? 'es' : '') + ' for "' + query.trim() + '"';
    if (titleEl) titleEl.textContent = 'Search results';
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
    g.records.forEach(r => resultsEl.appendChild(buildTriageCard(r, g.key)));
  });
}

// One card for every triage record and theme. Once decided, it's a quiet line.
function buildTriageCard(r, section) {
  const card = document.createElement('div');
  card.dataset.key = r.key;
  const done = r.decision && !(r.decision.type === 'separate' && section === 'other');
  card.className = 'card' + (done ? ' card-done' : '');
  card.innerHTML = done ? buildDecisionHTML(r) : buildUnprioritizedCardHTML(r, section);
  wireUnprioritizedCard(card, r);
  return card;
}

const REASON_LABEL = {
  'model and reviewer disagree': 'Why the reviewer disagreed',
  'reviewer unsure': "Why it's unsure",
};

function buildUnprioritizedCardHTML(r, section) {
  const isTheme = !!r.records;
  const who = expandCustomerName(r.account || r.customer_name || r.prospect_name || '');
  const tags = isTheme
    ? [r.surface, accountsAsking(r.accounts.length), 'impact: ' + r.impact_score.toFixed(1)]
    : [who || 'No account named', r.account_type, r.priority && r.priority + ' priority', ...(r.products || [])];

  const blocks = [];
  if (isTheme) {
    const fit = r.impact_bars?.[0];
    if (fit) blocks.push(['Mission fit', '<span class="detail-strong">' + fitValue(fit, r.mission_fit) + '</span><br>' + fit.reason]);
    blocks.push(['Customer signal', buildSignal(FEEDBACK, r.notion_ids)]);
  } else {
    if (section === 'needs' && r.reason) blocks.push([REASON_LABEL[r.why] || 'Reason', r.reason]);
    blocks.push(['Request', expandAcronyms(r.request_description || r.subject || '')]);
  }

  let actions;
  if (isTheme) {
    actions = '<button type="button" class="fbtn fbtn-go" data-action="promote-theme">Promote to the map</button>';
  } else if (section === 'needs') {
    actions = r.suggestions.map(x => {
      const item = D.find(i => i.id === x.cluster);
      if (!item) return '';
      return `<div class="suggest-row">
        <span class="search-group-dot" style="background:${SURF[item.s]?.c || '#888'}"></span>
        <div class="suggest-text"><span class="suggest-title">${item.title}</span> · ${x.confidence.toFixed(2)} · ${x.confidence_word}</div>
        <button type="button" class="fbtn fbtn-go" data-action="accept" data-cluster="${x.cluster}" aria-label="Accept into ${item.title}">Accept</button>
      </div>`;
    }).join('') + '<button type="button" class="fbtn fbtn-section" data-action="separate">Keep separate</button>';
  } else {
    actions = `<select class="promote-select" data-action="category" aria-label="Make this a priority">
      <option value="" disabled selected>Make this a priority</option>
      ${SK.map(s => `<option value="${s}">${categoryLabel(s)}</option>`).join('')}
    </select>`;
  }

  return `<div class="card-top">
    <div class="item-num item-num-empty" aria-hidden="true"></div>
    <div style="flex:1;min-width:0">
      <div class="item-title">${r.title || r.subject || 'Untitled'}</div>
      <div class="tags">${buildTags(tags)}</div>
    </div>
  </div>
  <div class="card-body">
    ${blocks.map(([label, text]) => `<div><div class="detail-label">${label}</div><div class="detail-text">${text}</div></div>`).join('')}
  </div>
  <div class="promote-row${section === 'needs' ? ' promote-row-stack' : ''}">${actions}</div>`;
}

// "9/10 · A record you can defend", or a plain statement when it serves no pillar.
function fitValue(bar, fit) {
  return fit && fit.pillar === 'none' ? bar.value + ' · serves no pillar' : bar.value;
}

function buildDecisionHTML(r) {
  const d = r.decision;
  const c = SURF[d.item?.s]?.c;
  let text;
  if (d.type === 'joined') {
    const n = d.item.accounts;
    text = 'Joined <span class="detail-strong">' + d.item.title + '</span>. ' + (d.grew
      ? 'Now ' + accountsAsking(n) + '.'
      : expandCustomerName(r.account) + ' was already asking, so the count holds at ' + n + '.');
  } else if (d.type === 'promoted') {
    text = 'On the map under <span class="detail-strong">' + d.item.s + '</span>, estimated, needs review.';
  } else {
    text = "Kept separate. It's in Other now.";
  }
  return `<span class="search-group-dot" style="background:${c || 'var(--text3)'}"></span>
    <div class="done-text"><span class="suggest-title">${r.title || r.subject}</span><br>${text}</div>
    <button type="button" class="remove-btn" data-action="undo" aria-label="Undo for ${r.title || r.subject}">Undo</button>`;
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
  const n = openNeeds().length;
  upBtn.textContent = n ? 'Triage (' + n + ')' : 'Triage: clear';
  upBtn.style.display = TRIAGE.needs.length + TRIAGE.themes.length + TRIAGE.other.length ? '' : 'none';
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
    t: tierFromScores(effort, impact),
    x: effort * 10,
    y: 100 - (impact * 10),
    title: toTitleCase(source.title || source.subject || 'Untitled'),
    effort: effortLabel(effort),
    impact: impactLabel(impact),
    sig: buildSignal(FEEDBACK, nids),
    trust: source.records
      ? countCopy(source.accounts.length, { many: 'accounts are asking for this and no cluster covered it.', one: 'One account is asking for this and no cluster covered it.', zero: 'No cluster covered this yet.' })
      : polishGrammar(source.request_benefit || ''),
    urgent: false,
    accounts: countAccounts(FEEDBACK, nids),
    nids,
    joined: [],
    impactScore: impact,
    fit: source.mission_fit || null,
    bars: source.impact_bars || [],
    parts: source.impact_parts || null,
    sources: source.records
      ? { mission: 'leadership', feedback: 'customer team', cluster: 'AI', mission_fit: 'AI' }
      : { feedback: 'customer team' },
    aiMatches: [],
    manual: true,
    _record: source,
  };
  D.push(newItem);
  decide(source, { type: 'promoted', item: newItem, prev: source.decision });
  refreshMap();
  refreshPanel(source.key);
}

function removeFromPriority(item) {
  const idx = D.indexOf(item);
  if (idx > -1) D.splice(idx, 1);
  // Back to wherever it was before: open in the queue, or kept separate
  if (item._record) item._record.decision = item._record.decision?.prev || null;
  updateUnprioritizedCount();
  refreshMap();
}

/* ── Triage decisions (session only) ── */

// The model's top suggestion is kept next to what the person chose.
function decide(r, decision) {
  r.decision = { suggested: r.suggestions?.[0]?.cluster ?? null, final: decision.item?.id ?? null, ...decision };
  updateUnprioritizedCount();
}

function joinCluster(r, item) {
  const before = item.accounts;
  item.nids.push(r.notion_id);
  item.joined.push(r);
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
      d.item.nids = d.item.nids.filter(id => id !== r.notion_id);
      d.item.joined = d.item.joined.filter(j => j !== r);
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
  if (bannerItem === item) renderBanner(item);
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
      active = s;
      updateFilterButtonStyles();
      sync();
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
    d.style.opacity = show ? '1' : '0.09';
    d.style.pointerEvents = show ? 'auto' : 'none';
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

// Size, stacking and label: everything on a dot that follows its account count.
function paintDot(d, item) {
  const size = dotSize(item);
  d.style.width = size + 'px';
  d.style.height = size + 'px';
  d.style.zIndex = 100 - size;
  const n = item.accounts || 0;
  d.dataset.title = item.title + (n ? '  ·  ' + n + ' account' + (n !== 1 ? 's' : '') : '')
    + (item.urgent ? '  ·  ' + item.urgentBy + ' override' : '');
  d.setAttribute('aria-label', d.dataset.title);
}

// Push dots apart until none overlap. Works in real pixels so the gap holds
// at any plot size (desktop, narrowed by the side panel, or phone). Each dot
// keeps a clear ring around it; the recommended dot gets extra room for its glow.
const DOT_GAP = 8;
const GLOW = 6;
const EDGE = 6;        // breathing room between any dot state and the chart border
const STATE_SCALE = 1.3; // matches .dot:hover / .dot-selected in styles.css
function resolveCollisions(items) {
  const scatter = document.getElementById('scatter');
  const rect = scatter ? scatter.getBoundingClientRect() : { width: 800, height: 360 };
  const W = Math.max(1, rect.width), H = Math.max(1, rect.height);

  // r: resting radius (plus glow for the recommended dot).
  // big: the largest the dot ever gets, when hovered or selected (scaled 1.3x
  // with a 6px ring). Edges are kept clear of `big`, so no state of any dot
  // can spill past the chart's border.
  const pts = items.map((item, i) => {
    const half = dotSize(item) / 2;
    const r = half + (item._recommended ? GLOW : 0);
    const big = (half + GLOW) * STATE_SCALE;
    return { id: item.id, x: item.x / 100 * W, y: item.y / 100 * H, r, big, i };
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
  // so the hover label stays inside the chart too.
  const posMap = {};
  pts.forEach(p => {
    posMap[p.id] = {
      x: p.x / W * 100, y: p.y / H * 100,
      tip: (p.y < 70 ? 'tip-below' : '') + (p.x < 150 ? ' tip-left' : p.x > W - 150 ? ' tip-right' : ''),
    };
  });
  return posMap;
}

// Move existing dots to fresh collision-free positions without rebuilding
// them, so selection, dimming and glow states survive a resize.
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
    d.className = 'dot' + (item.manual ? ' dot-manual' : '') + (posMap[item.id]?.tip ? ' ' + posMap[item.id].tip.trim() : '');
    d.id = 'd' + item.id;
    const c = SURF[item.s]?.c || '#888';
    const pos = posMap[item.id] || { x: item.x, y: item.y };
    if (item.manual) {
      d.style.cssText = 'left:' + pos.x + '%;top:' + pos.y
        + '%;background:transparent;border:2px dashed ' + c
        + ';color:' + c;
    } else {
      d.style.cssText = 'left:' + pos.x + '%;top:' + pos.y + '%;background:' + c
        + (item._recommended ? ';box-shadow:0 0 0 6px ' + c + '33' : '');
    }
    paintDot(d, item);
    if (item.urgent) {
      const flag = document.createElement('span');
      flag.className = 'dot-flag';
      flag.setAttribute('aria-hidden', 'true');
      d.appendChild(flag);
    }
    d.setAttribute('role', 'button');
    d.setAttribute('tabindex', '0');
    d.onclick = () => selectCluster(item);
    d.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectCluster(item); }
    };
    scatter.appendChild(d);
  });
}

function buildUI() {
  mkFilters(document.getElementById('hfilters'));
  renderDots();
}

// Re-resolve collisions when the plot resizes (orientation change, etc.)
let resizeRaf;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    repositionDots();
  });
});

const eyebrow = document.getElementById('hero-eyebrow');
if (eyebrow) eyebrow.textContent = 'Clustered from Atrium customer feedback';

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
  // Urgent items go first; within a group, the best impact-to-effort ratio wins.
  // The ID never breaks a tie.
  const value = item => ((100 - item.y) / 10) / Math.max(0.5, item.x / 10);
  const bestOf = items => items.reduce((best, item) => (value(item) > value(best) ? item : best));
  const urgentItems = D.filter(i => i.urgent);
  let topItem = urgentItems.length ? bestOf(urgentItems) : (D.length ? bestOf(D) : null);
  // What the map alone would pick. When an override beats it, the banner says so.
  const mapPick = D.length ? bestOf(D) : null;
  MAP_PICK = mapPick;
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
      active = '__unprioritized__';
      updateFilterButtonStyles();
      sync();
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

  buildUI();

  // First load: show the recommendation without a single click. Its surface
  // pill is filled, the other surfaces dim, and on desktop the card is open.
  focusRecommended({ openPanelOnMobile: false });
}

function focusRecommended({ openPanelOnMobile }) {
  const top = D.find(i => i._recommended);
  if (!top) return;
  const desktop = window.matchMedia('(min-width: 1024px)').matches;
  if (desktop || openPanelOnMobile) {
    selectCluster(top);
  } else {
    active = top.s;
    updateFilterButtonStyles();
    sync();
    renderBanner(top);
  }
}

// One way in for "look at this cluster": fill its surface pill, dim the rest,
// open its card, and put it in the banner.
function selectCluster(item) {
  active = item.s;
  updateFilterButtonStyles();
  sync();
  openCategoryPanel(item);
}

/* ── Banner ──
 * Shows the recommended priority by default, and whatever cluster is
 * selected while one is. Closing the panel brings the recommendation back.
 */
let MAP_PICK = null;
let bannerItem = null;

function renderBanner(item) {
  const el = document.getElementById('alert-banner');
  if (!el || !item) return;
  bannerItem = item;
  const rec = D.find(i => i._recommended);
  const isRec = item === rec;
  const c = SURF[item.s]?.c || '#D85A30';
  const n = item.accounts || 0;

  let note = '';
  if (isRec && item.urgent && MAP_PICK && MAP_PICK !== item) {
    note = `<div class="alert-override">
      <span class="override-pill">${item.urgentBy} override</span>
      <span>The map's own pick is <a href="#" class="override-link" data-go="map">${MAP_PICK.title}</a>, the best impact for the effort. ${item.urgentReason}</span>
    </div>`;
  } else if (!isRec && item.urgent) {
    note = `<div class="alert-override">
      <span class="override-pill">${item.urgentBy} override</span>
      <span>${item.urgentReason}</span>
    </div>`;
  } else if (!isRec && item === MAP_PICK && rec) {
    note = `<div class="alert-override alert-note">
      <span class="override-pill override-pill-quiet">Map's pick</span>
      <span>The best impact for the effort on the map. A PM override puts <a href="#" class="override-link" data-go="rec">${rec.title}</a> ahead of it.</span>
    </div>`;
  }

  el.innerHTML = `<div class="alert-icon" style="background:${c};box-shadow:${c}33 0 0 0 5px" aria-hidden="true"></div>
    <div class="alert-body">
      <div class="alert-eyebrow-row">
        <div class="alert-eyebrow">${isRec ? 'Recommended priority' : 'Selected cluster'}${n ? ' · ' + n + ' account' + (n !== 1 ? 's' : '') + ' asking' : ''}</div>
        ${isRec ? '' : '<button type="button" class="alert-back" data-go="rec">Back to the recommendation</button>'}
      </div>
      <div class="alert-title">${item.title}</div>
      <div class="alert-desc">${item.trust || item.sig}</div>
      ${note}
    </div>`;
  el.style.display = '';
  el.style.cursor = 'pointer';
  el.style.borderColor = isRec ? '' : c;
  el.classList.toggle('alert-selected', !isRec);

  el.querySelectorAll('[data-go]').forEach(b => {
    b.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      if (b.dataset.go === 'map') selectCluster(MAP_PICK);
      else focusRecommended({ openPanelOnMobile: true });
    };
  });
  el.onclick = () => (bannerItem === rec ? focusRecommended({ openPanelOnMobile: true }) : selectCluster(bannerItem));
}

init();
