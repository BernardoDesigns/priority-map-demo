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
let unprioritizedRecords = [];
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
  return text.replace(/\b[A-Z]{2,}\b/g, match => {
    const expanded = ACRONYMS[match];
    if (!expanded || expanded === match) return match;
    return expanded;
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

async function loadAllFeedback() {
  const rows = await allFeedbackRecords();
  return rows.slice().sort((a, b) =>
    new Date(b.request_date) - new Date(a.request_date));
}

/* ── Data mapping ── */

function buildSignal(feedbackMap, notionIds) {
  if (!notionIds || !notionIds.length) return '';
  const records = notionIds.flatMap(nid => feedbackMap[nid] || []);
  if (!records.length) return 'Customer feedback pending sync.';
  const seen = new Set();
  const parts = [];
  records.forEach(r => {
    const desc = polishGrammar(expandAcronyms(r.request_description || r.subject || ''));
    if (desc && !seen.has(desc)) {
      seen.add(desc);
      const who = expandCustomerName(r.customer_name || r.prospect_name || '');
      parts.push(who
        ? '<span class="signal-customer">' + who + '</span> ' + desc
        : desc);
    }
  });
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
    return w.charAt(0).toUpperCase() + w.slice(1);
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

function openCategoryListPanel(category) {
  panelMode = 'category';
  // Clear any selected-dot treatment and the recommended glow — this is a category-level view
  document.querySelectorAll('.dot-selected').forEach(d => {
    d.classList.remove('dot-selected');
    d.style.boxShadow = '';
  });
  const recommended = D.find(i => i._recommended);
  if (recommended) {
    const recDot = document.getElementById('d' + recommended.id);
    if (recDot) recDot.style.boxShadow = '';
  }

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
    divider.innerHTML = '<span class="panel-divider-label">Other items in this category</span><div class="panel-divider"></div>';
    bodyEl.appendChild(divider);
  }

  siblings.forEach(item => {
    bodyEl.appendChild(buildItemCard(item, c));
  });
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
  const accountsTag = item.accounts
    ? '<span class="tag">' + item.accounts + ' account' + (item.accounts !== 1 ? 's' : '') + ' asking</span>'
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
        ${accountsTag}
        <span class="tag">${TIER[item.t] || '—'}</span>
        <span class="tag">effort: ${item.effort}</span>
        <span class="tag">impact: ${item.impact}</span>
        <span class="tag">${quadrant(item.x, item.y)}</span>
      </div>
    </div>
    ${removeBtn}
  </div>
  <div class="card-body">
    ${overrideBlock}
    <div><div class="detail-label">Why this matters</div><div class="detail-text">${item.trust}</div></div>
    <div><div class="detail-label">Customer signal</div><div class="detail-text">${item.sig}</div></div>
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
  renderBaseBody = renderUnprioritizedBody;
  resetSearchInput();
  renderBaseBody();
  openPanel();
}

function renderUnprioritizedBody() {
  const titleEl = document.getElementById('panel-title');
  const countEl = document.getElementById('panel-count');
  const bodyEl = document.getElementById('panel-body');

  titleEl.textContent = 'Unprioritized Customer Feedback';
  countEl.textContent = unprioritizedRecords.length + ' item'
    + (unprioritizedRecords.length !== 1 ? 's' : '') + ' not yet prioritized';

  bodyEl.innerHTML = '';

  if (!unprioritizedRecords.length) {
    bodyEl.innerHTML = '<p style="color:var(--text3);font-size:13px">All feedback has been prioritized.</p>';
    return;
  }

  unprioritizedRecords.forEach(r => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = buildUnprioritizedCardHTML(r);
    wireUnprioritizedCard(card, r);
    bodyEl.appendChild(card);
  });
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
  countEl.textContent = 'Find any issue across every category';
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
  return [
    r.subject,
    r.request_description,
    r.customer_name,
    r.prospect_name,
    expandCustomerName(r.customer_name || r.prospect_name || ''),
    r.priority,
    r.status,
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

  // Unprioritized group last
  const unprioritizedMatches = unprioritizedRecords.filter(r =>
    !q || searchableTextForUnprioritized(r).includes(q)
  );

  const totalMatches = groups.reduce((n, g) => n + g.items.length, 0) + unprioritizedMatches.length;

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

  if (unprioritizedMatches.length) {
    const header = document.createElement('div');
    header.className = 'search-group-header';
    header.innerHTML = `<span class="search-group-dot" style="background:var(--text3)"></span>
      <span class="search-group-label">Unprioritized</span>
      <span class="search-group-count">${unprioritizedMatches.length}</span>`;
    resultsEl.appendChild(header);
    unprioritizedMatches.forEach(r => {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = buildUnprioritizedCardHTML(r);
      wireUnprioritizedCard(card, r);
      resultsEl.appendChild(card);
    });
  }
}

function buildUnprioritizedCardHTML(r) {
  const who = expandCustomerName(r.customer_name || r.prospect_name || '');
  const desc = expandAcronyms(r.request_description || r.subject || '');
  const tags = [];
  if (r.priority) tags.push(r.priority);
  if (r.status) tags.push(r.status);
  if (r.products && r.products.length) tags.push(...r.products);

  const categoryOptions = SK
    .map(s => `<option value="${s}">${categoryLabel(s)}</option>`)
    .join('');

  return `<div class="card-top">
    <div class="item-num item-num-empty" aria-hidden="true"></div>
    <div style="flex:1;min-width:0">
      <div class="item-title">${r.subject || 'Untitled'}</div>
      <div class="tags">${tags.map(t => '<span class="tag">' + t + '</span>').join('')}</div>
    </div>
  </div>
  <div class="card-body">
    <div><div class="detail-label">Request</div><div class="detail-text">${desc}</div></div>
    <div><div class="detail-label">Source</div><div class="detail-text">${who || 'No customer attributed'}</div></div>
  </div>
  <div class="promote-row">
    <select class="promote-select" data-action="category">
      <option value="" disabled selected>Make this a priority</option>
      ${categoryOptions}
    </select>
    <span class="promote-confirm"></span>
  </div>`;
}

function wireUnprioritizedCard(cardEl, record) {
  const select = cardEl.querySelector('[data-action="category"]');
  const confirm = cardEl.querySelector('.promote-confirm');

  select.addEventListener('change', () => {
    const category = select.value;
    if (!category) return;
    select.disabled = true;
    confirm.textContent = 'Adding to ' + categoryLabel(category) + '...';
    confirm.classList.add('visible');
    promoteToPriority(record, category, cardEl);
  });
}

function updateUnprioritizedCount() {
  const n = unprioritizedRecords.length;
  const countEl = document.getElementById('panel-count');
  if (countEl) countEl.textContent = n + ' item' + (n !== 1 ? 's' : '') + ' not yet prioritized';
  const upBtn = document.getElementById('unprioritized-btn');
  if (upBtn) {
    upBtn.textContent = 'Unprioritized (' + n + ')';
    upBtn.style.display = n ? '' : 'none';
  }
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

function promoteToPriority(record, category, cardEl) {
  const nextOrder = (D.length ? Math.max(...D.map(i => i.id)) : 0) + 1;
  const { effort, impact } = inferScores(category);

  const feedbackMap = {};
  feedbackMap[record.notion_id] = [record];
  const newItem = {
    id: nextOrder,
    s: category,
    t: tierFromScores(effort, impact),
    x: effort * 10,
    y: 100 - (impact * 10),
    title: record.subject || 'Untitled',
    effort: effortLabel(effort),
    impact: impactLabel(impact),
    sig: buildSignal(feedbackMap, [record.notion_id]),
    trust: polishGrammar(record.request_benefit || ''),
    urgent: false,
    accounts: (record.customer_name || record.prospect_name) ? 1 : 0,
    manual: true,
    _record: record,
  };
  D.push(newItem);

  // Remove from unprioritized list
  const idx = unprioritizedRecords.indexOf(record);
  if (idx > -1) unprioritizedRecords.splice(idx, 1);

  // Animate card out of panel
  cardEl.style.transition = 'opacity .3s, transform .3s';
  cardEl.style.opacity = '0';
  cardEl.style.transform = 'translateX(20px)';
  setTimeout(() => {
    cardEl.remove();
    updateUnprioritizedCount();
  }, 300);

  // Re-render dots and filters. Session-only — nothing persists across reload.
  mkFilters(document.getElementById('hfilters'));
  renderDots();
}

function removeFromPriority(item) {
  const idx = D.indexOf(item);
  if (idx > -1) D.splice(idx, 1);

  // Return the record to the unprioritized list
  if (item._record) unprioritizedRecords.push(item._record);
  updateUnprioritizedCount();

  mkFilters(document.getElementById('hfilters'));
  renderDots();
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
    else if (active === '__unprioritized__') show = false;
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
function dotSize(item) {
  const counts = D.filter(i => !i.manual).map(i => i.accounts || 1);
  const lo = counts.length ? Math.min(...counts) : 1;
  const hi = Math.max(...counts, lo + 1);
  const n = Math.max(lo, Math.min(hi, item.accounts || 1));
  const t = (Math.sqrt(n) - Math.sqrt(lo)) / (Math.sqrt(hi) - Math.sqrt(lo));
  return Math.round(DOT_MIN + t * (DOT_MAX - DOT_MIN));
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
        + ';color:' + c
        + ';z-index:' + (100 - dotSize(item));
    } else {
      d.style.cssText = 'left:' + pos.x + '%;top:' + pos.y + '%;background:' + c
        + ';z-index:' + (100 - dotSize(item))
        + (item._recommended ? ';box-shadow:0 0 0 6px ' + c + '33' : '');
    }
    const size = dotSize(item);
    d.style.width = size + 'px';
    d.style.height = size + 'px';
    const n = item.accounts || 0;
    d.dataset.title = item.title + (n ? '  ·  ' + n + ' account' + (n !== 1 ? 's' : '') : '')
      + (item.urgent ? '  ·  ' + item.urgentBy + ' override' : '');
    if (item.urgent) {
      const flag = document.createElement('span');
      flag.className = 'dot-flag';
      flag.setAttribute('aria-hidden', 'true');
      d.appendChild(flag);
    }
    d.setAttribute('role', 'button');
    d.setAttribute('tabindex', '0');
    d.setAttribute('aria-label', d.dataset.title);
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

/* ── Data-as-of eyebrow ──
 * Fixed to the newest request in the synthetic dataset, not today's date,
 * so the page never claims the data is fresher than it is.
 */
const DATA_AS_OF = 'June 17, 2026';
const eyebrow = document.getElementById('hero-eyebrow');
if (eyebrow) {
  eyebrow.textContent = 'Data as of ' + DATA_AS_OF + '  /  Clustered from Atrium customer feedback';
}

/* ── Init ── */

async function init() {
  const [clusters, cascades] = await Promise.all([loadClusters(), loadCascades()]);

  clusters.forEach(c => {
    if (CATEGORY_MERGE[c.surface]) c.surface = CATEGORY_MERGE[c.surface];
  });

  const allNotionIds = [...new Set(clusters.flatMap(c => c.notion_ids || []))];
  const feedbackMap = await loadFeedback(allNotionIds);
  D = clusters.map(c => mapClusterToItem(c, feedbackMap));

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

  // Load unprioritized records into memory
  const allFeedback = await loadAllFeedback();
  const prioritizedSet = new Set(allNotionIds);
  unprioritizedRecords = allFeedback.filter(r => !prioritizedSet.has(r.notion_id));

  // Show the unprioritized button in the toolbar
  const upBtn = document.getElementById('unprioritized-btn');
  if (upBtn && unprioritizedRecords.length) {
    upBtn.textContent = 'Unprioritized (' + unprioritizedRecords.length + ')';
    upBtn.style.display = '';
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
      <span>The map's own pick is <button type="button" class="override-link" data-go="map">${MAP_PICK.title}</button>, the best impact for the effort. ${item.urgentReason}</span>
    </div>`;
  } else if (!isRec && item.urgent) {
    note = `<div class="alert-override">
      <span class="override-pill">${item.urgentBy} override</span>
      <span>${item.urgentReason}</span>
    </div>`;
  } else if (!isRec && item === MAP_PICK && rec) {
    note = `<div class="alert-override alert-note">
      <span class="override-pill override-pill-quiet">Map's pick</span>
      <span>The best impact for the effort on the map. A PM override puts <button type="button" class="override-link" data-go="rec">${rec.title}</button> ahead of it.</span>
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
      e.stopPropagation();
      if (b.dataset.go === 'map') selectCluster(MAP_PICK);
      else focusRecommended({ openPanelOnMobile: true });
    };
  });
  el.onclick = () => (bannerItem === rec ? focusRecommended({ openPanelOnMobile: true }) : selectCluster(bannerItem));
}

init();
