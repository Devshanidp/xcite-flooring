// X-Cite Flooring — admin app. All data is stored in this browser (localStorage).

// ---------- Default rate card (rates derived from X-Cite Flooring invoice) ----------
const DEFAULT_RATES = [
  // Italian
  ['Italian', 'Floor fitting', 85],
  ['Italian', 'Skirting fitting', 85],
  ['Italian', 'Moulding', 85],
  ['Italian', 'Beading', 85],
  ['Italian', 'Polish', 85],
  ['Italian', 'Riser', 170],
  ['Italian', 'Step / front step fitting', 170],
  ['Italian', 'Moulding (step/stair)', 170],
  ['Italian', 'Double moulding', 170],
  ['Italian', 'Double Italian fitting', 170],
  // Marble
  ['Marble', 'Floor fitting', 40],
  ['Marble', 'Skirting', 40],
  ['Marble', 'Moulding', 40],
  ['Marble', 'Double moulding', 80],
  ['Marble', 'Beading', 20],
  // Granite
  ['Granite', 'Floor fitting', 40],
  ['Granite', 'Riser', 80],
  ['Granite', 'Moulding', 40],
  ['Granite', 'Double moulding', 80],
  ['Granite', 'Beading', 40],
  ['Granite', 'Outdoor granite fitting', 80],
  ['Granite', 'Round / curved', 80],
  ['Granite', 'Ramp fitting', 80],
  // Tile & Bathroom
  ['Tile & Bathroom', 'Wall tiles', 50],
  ['Tile & Bathroom', 'Floor tiles', 50],
  ['Tile & Bathroom', 'Skirting', 50],
  ['Tile & Bathroom', '45° angle cut (per rft)', 100],
  ['Tile & Bathroom', 'Running feet / corner (per rft)', 50],
  ['Tile & Bathroom', 'Beading (per rft)', 50],
  // Stair
  ['Stair', 'Stair fitting', 170],
  ['Stair', 'Landing', 80],
  ['Stair', 'Riser', 170],
  ['Stair', 'Moulding', 170],
  ['Stair', 'Beading', 40],
  ['Stair', 'Skirting fitting', 85],
  ['Stair', 'Moulding (skirting)', 80],
  // Cladding
  ['Cladding', 'Cladding / Gladding', 120],
  ['Cladding', 'Pool side cladding', 120],
  // Outdoor & Exterior
  ['Outdoor & Exterior', 'Charupadi / verandah', 80],
  ['Outdoor & Exterior', 'Outside steps', 70],
  ['Outdoor & Exterior', 'Riser (outside steps)', 70],
  ['Outdoor & Exterior', 'Moulding (outside steps)', 70],
  ['Outdoor & Exterior', 'Skirting (outside)', 70],
  ['Outdoor & Exterior', 'Back step', 80],
  ['Outdoor & Exterior', 'Front step', 170],
  ['Outdoor & Exterior', 'Plant box riser', 170],
  ['Outdoor & Exterior', 'Washing area floor', 40],
  ['Outdoor & Exterior', 'Washing area wall', 40],
  ['Outdoor & Exterior', 'Garden granite fitting', 80],
  // Other
  ['Other', 'Store room tiles', 50],
  ['Other', 'Kitchen wall tiles', 50],
  ['Other', 'Work area wall tiles', 50],
  ['Other', 'Kotta stone polish', 80],
  ['Other', 'Athangudi tile', 40],
  ['Other', 'Floor plastering', 15],
];

const DEFAULT_SETTINGS = {
  company: 'X-CITE FLOORING',
  tagline: 'The innovative Flooring Solutions',
  phone: '8075438181',
  advance: 50000,
  terms: 'Water, Electricity and Accommodation should be provided by the client.\nAdvance of ₹50,000 must be given before the work is started.',
  username: 'admin',
  password: 'xcite2024',
};

// ---------- Storage ----------
const KEY = 'xcite-data-v1';
let db = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d) return d;
  } catch (e) {}
  return {
    rates: DEFAULT_RATES.map(([category, name, rate]) => ({ id: uid(), category, name, rate, unit: name.includes('rft') ? 'rft' : 'sq.ft' })),
    visits: [], quotes: [], jobs: [], workers: [],
    settings: { ...DEFAULT_SETTINGS },
    counters: { quote: 0, job: 0 },
  };
}
// ---------- Supabase ----------
const SB_URL = 'https://honpejmrhibyxdkesrjd.supabase.co';
const SB_KEY = 'sb_publishable_5rWP0kEmZWPA7X5Iaqy1Pg_jH_C8lqG';
let sb = null;
let syncState = 'idle';   // idle | syncing | ok | error
let lastSyncTime = null;

let lastSavedJSON = '';
let pendingRemote = null;
function initSB() {
  try { sb = window.supabase?.createClient(SB_URL, SB_KEY) || null; } catch (e) { sb = null; }
  if (!sb) return;
  // Live sync: any change from another device is pushed here instantly
  sb.channel('xcite-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'xcite_data', filter: 'id=eq.main' },
      payload => { if (payload.new?.data) applyRemote(payload.new.data); })
    .subscribe(status => { if (status === 'SUBSCRIBED') setSyncDot('ok'); });
  // Catch up when the tab/app comes back to the foreground or reconnects
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cloudLoad(); });
  window.addEventListener('online', () => cloudLoad());
  setInterval(() => { if (!document.hidden) cloudLoad(); }, 60000);
}
function applyRemote(data) {
  const json = JSON.stringify(data);
  if (json === lastSavedJSON || json === JSON.stringify(db)) return;   // our own echo / no change
  const modalOpen = !document.getElementById('modal')?.classList.contains('hidden');
  if (modalOpen) { pendingRemote = data; return; }   // don't wipe a form the user is filling
  pendingRemote = null;
  db = data;
  localStorage.setItem(KEY, json);
  lastSyncTime = new Date();
  setSyncDot('ok');
  render();
}

function setSyncDot(state) {
  syncState = state;
  const el = document.getElementById('sync-dot');
  if (!el) return;
  el.className = 'sync-dot ' + state;
  el.title = { idle: 'Connecting…', syncing: 'Syncing…', ok: 'Synced ✓', error: 'Sync failed — offline mode' }[state] || '';
}

async function cloudSave() {
  if (!sb) return;
  setSyncDot('syncing');
  try {
    lastSavedJSON = JSON.stringify(db);
    const { error } = await sb.from('xcite_data').upsert({ id: 'main', data: db, updated_at: new Date().toISOString() }, { onConflict: 'id' });
    if (error) throw error;
    lastSyncTime = new Date();
    setSyncDot('ok');
  } catch (e) {
    console.warn('Cloud save failed:', e.message);
    setSyncDot('error');
  }
}

async function cloudLoad() {
  if (!sb) return;
  setSyncDot('syncing');
  try {
    const { data, error } = await sb.from('xcite_data').select('data').eq('id', 'main').maybeSingle();
    if (error) throw error;
    if (data?.data) {
      applyRemote(data.data);
      lastSyncTime = new Date();
      setSyncDot('ok');
    } else {
      await cloudSave();   // first run — push local data up
    }
  } catch (e) {
    console.warn('Cloud load failed:', e.message);
    setSyncDot('error');
  }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(db));
  cloudSave();   // async background sync, never blocks UI
}

// ---------- Helpers ----------
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '₹' + (Math.round(Number(n) || 0)).toLocaleString('en-IN');
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const num = v => Number(v) || 0;
const byId = (list, id) => db[list].find(x => x.id === id);
const badge = s => `<span class="badge ${esc(s).replace(/ /g, '-')}">${esc(s)}</span>`;

function itemsTotal(items) { return items.reduce((s, it) => s + num(it.qty) * num(it.rate), 0); }
function quoteTotal(q) { return Math.max(0, itemsTotal(q.items) - num(q.discount)); }
function jobPaid(j) { return j.payments.reduce((s, p) => s + num(p.amount), 0); }
const EXP_TYPES = ['Labour', 'Material', 'Transport', 'Food', 'Other'];
function jobCost(j) { return (j.expenses || []).reduce((s, e) => s + num(e.amount), 0); }
function jobProfit(j) { return num(j.total) - jobCost(j); }
const pctOf = (a, b) => b ? Math.round(a / b * 100) : 0;

function buildCustomerMap() {
  const map = new Map();
  const normalize = p => String(p || '').replace(/\D/g, '').slice(-10);
  const ckey = (phone, name) => normalize(phone) || (name || '').toLowerCase().trim();
  const upsert = (phone, name, address) => {
    const k = ckey(phone, name); if (!k) return null;
    if (!map.has(k)) map.set(k, { key: k, phone: phone || '', name: name || '', address: address || '', visits: [], quotes: [], jobs: [] });
    const c = map.get(k);
    if (name && name.length > c.name.length) c.name = name;
    if (address && !c.address) c.address = address;
    if (phone && !c.phone) c.phone = phone;
    return c;
  };
  db.visits.forEach(v => { const c = upsert(v.phone, v.name, v.address); if (c) c.visits.push(v); });
  db.quotes.forEach(q => { const c = upsert(q.client.phone, q.client.name, q.client.address); if (c) c.quotes.push(q); });
  db.jobs.forEach(j => { const c = upsert(j.client.phone, j.client.name, j.client.address); if (c) c.jobs.push(j); });
  return map;
}

function waLink(phone, text) {
  let p = String(phone || '').replace(/\D/g, '');
  if (p.length === 10) p = '91' + p;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

function openModal(html) { $('#modal-box').innerHTML = html; $('#modal').classList.remove('hidden'); window.scrollTo(0, 0); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modal-box').innerHTML = ''; if (pendingRemote) applyRemote(pendingRemote); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

function formData(form) {
  const o = {};
  new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
  return o;
}

// ---------- Navigation ----------
const TABS = [
  ['home',      'ri-home-5-line',           'Home'],
  ['visits',    'ri-map-pin-line',           'Visits'],
  ['quotes',    'ri-file-list-3-line',       'Quotes'],
  ['jobs',      'ri-tools-line',             'Jobs'],
  ['dues',      'ri-money-rupee-circle-line','Dues'],
  ['crm',       'ri-contacts-book-line',     'CRM'],
  ['reminders', 'ri-notification-3-line',    'Remind'],
  ['reports',   'ri-pie-chart-2-line',       'Reports'],
  ['workers',   'ri-user-settings-line',     'Workers'],
  ['rates',     'ri-price-tag-3-line',       'Rates'],
];
let tab = location.hash.slice(1) || 'home';
let filter = 'all';
let search = '';

function go(t) { tab = t; filter = 'all'; search = ''; location.hash = t; render(); }
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t && t !== tab) { tab = t; render(); } });

function render() {
  $('#tabs').innerHTML = TABS.map(([k, i, l]) =>
    `<button class="${tab === k ? 'on' : ''}" onclick="go('${k}')"><span class="i"><i class="${i}"></i></span>${l}</button>`).join('');
  const views = { home: viewHome, visits: viewVisits, quotes: viewQuotes, jobs: viewJobs, crm: viewCRM, reminders: viewReminders, dues: viewDues, reports: viewReports, workers: viewWorkers, rates: viewRates, settings: viewSettings };
  $('#view').innerHTML = (views[tab] || viewHome)();
}

function chips(options) {
  return `<div class="chips">${['all', ...options].map(o =>
    `<button class="${filter === o ? 'on' : ''}" onclick="filter='${o}';render()">${o}</button>`).join('')}</div>`;
}
function searchBox(ph) {
  return `<input class="search" placeholder="${ph}" value="${esc(search)}" oninput="search=this.value;renderList()">`;
}
let renderList = () => {};
function matches(obj) {
  if (!search) return true;
  return JSON.stringify(obj).toLowerCase().includes(search.toLowerCase());
}

// ---------- Home ----------
function dueReminders() {
  const now = today();
  return [
    ...db.visits.filter(v => v.followUp && v.followUp <= now && v.status !== 'cancelled' && v.status !== 'quoted'),
    ...db.quotes.filter(q => q.followUp && q.followUp <= now && q.status !== 'accepted' && q.status !== 'rejected'),
  ];
}

function viewHome() {
  const activeJobs = db.jobs.filter(j => j.status !== 'completed' && j.status !== 'cancelled');
  const pendingBal = db.jobs.filter(j => j.status !== 'cancelled').reduce((s, j) => s + Math.max(0, j.total - jobPaid(j)), 0);
  const upcoming = db.visits.filter(v => v.status === 'new' && v.date >= today()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 5);
  const month = today().slice(0, 7);
  const received = db.jobs.flatMap(j => j.payments).filter(p => (p.date || '').startsWith(month)).reduce((s, p) => s + num(p.amount), 0);
  const due = dueReminders();
  return `
    <h2>Dashboard <button class="btn sec sm" onclick="go('settings')">⚙️ Settings</button></h2>
    ${due.length ? `<div class="alert-bar" onclick="go('reminders')">🔔 ${due.length} follow-up reminder${due.length > 1 ? 's' : ''} due — tap to view</div>` : ''}
    <div class="stats">
      <div class="stat"><b>${upcoming.length}</b><span>Upcoming Visits</span></div>
      <div class="stat"><b>${db.quotes.filter(q => q.status === 'draft' || q.status === 'sent').length}</b><span>Open Quotes</span></div>
      <div class="stat"><b>${activeJobs.length}</b><span>Active Jobs</span></div>
      <div class="stat"><b>${money(received)}</b><span>Received This Month</span></div>
      <div class="stat click" onclick="go('dues')"><b>${money(pendingBal)}</b><span>Balance to Collect ›</span></div>
    </div>
    <div class="btns" style="margin-bottom:12px">
      <button class="btn" onclick="editVisit()">+ Site visit</button>
      <button class="btn" onclick="editQuote()">+ Quote / Estimate</button>
    </div>
    <h3>Upcoming site visits</h3>
    ${upcoming.length ? upcoming.map(visitCard).join('') : '<div class="card mut">No upcoming visits</div>'}
    <h3>Active jobs</h3>
    ${activeJobs.length ? activeJobs.map(jobCard).join('') : '<div class="card mut">No active jobs</div>'}`;
}

// ---------- Site visits ----------
const VISIT_STATUS = ['new', 'visited', 'quoted', 'cancelled'];

function visitCard(v) {
  return `<div class="card click" onclick="editVisit('${v.id}')">
    <div class="row">
      <span class="big">${esc(v.name)}</span>${badge(v.status)}
    </div>
    <div class="card-meta">
      <span><i class="ri-calendar-line"></i>${fmtDate(v.date)}${v.time ? ' ' + v.time : ''}</span>
      <span><i class="ri-phone-line"></i>${esc(v.phone)}</span>
      ${v.service ? `<span><i class="ri-settings-3-line"></i>${esc(v.service)}${v.area ? ' · ' + esc(v.area) + ' sq.ft' : ''}</span>` : ''}
      ${v.phone ? `<a class="meta-wa" href="#" onclick="event.preventDefault();event.stopPropagation();shareVisitCard('${v.id}')" title="Share on WhatsApp"><i class="ri-whatsapp-line"></i></a>` : ''}
    </div>
  </div>`;
}

function viewVisits() {
  renderList = () => {
    const list = db.visits.filter(v => (filter === 'all' || v.status === filter) && matches(v))
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    $('#list').innerHTML = list.length ? list.map(visitCard).join('') : '<div class="empty">No site visits</div>';
  };
  setTimeout(renderList);
  return `<h2>Site Visits
    <div class="export-row">
      <button class="btn sm" onclick="editVisit()"><i class="ri-add-line"></i> New</button>
      <button class="btn sm sec" onclick="exportVisitsCSV()" title="Export Excel"><i class="ri-file-excel-2-line"></i> Excel</button>
      <button class="btn sm sec" onclick="printVisitsList()" title="Print / PDF"><i class="ri-printer-line"></i> PDF</button>
    </div></h2>
    ${chips(VISIT_STATUS)}${searchBox('Search name, phone, place…')}<div id="list"></div>`;
}

function editVisit(id) {
  const v = id ? byId('visits', id) : { date: today(), time: '', status: 'new' };
  const services = [...new Set(db.rates.map(r => r.category))];
  openModal(`
    <h2>${id ? 'Site Visit' : 'New Site Visit'} <button class="btn sec sm" onclick="closeModal()">✕</button></h2>
    <form id="f">
      <label>Customer name *</label><input name="name" required value="${esc(v.name)}">
      <div class="grid2">
        <div><label>Phone *</label><input name="phone" type="tel" required value="${esc(v.phone)}"></div>
        <div><label>Status</label><select name="status">${VISIT_STATUS.map(s => `<option ${v.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div><label>Visit date</label><input name="date" type="date" value="${esc(v.date)}"></div>
        <div><label>Time</label><input name="time" type="time" value="${esc(v.time)}"></div>
      </div>
      <label>Site address</label><textarea name="address">${esc(v.address)}</textarea>
      <div class="grid2">
        <div><label>Service needed</label><input name="service" list="svc" value="${esc(v.service)}">
          <datalist id="svc">${services.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
        <div><label>Approx area (sq.ft)</label><input name="area" type="number" value="${esc(v.area)}"></div>
      </div>
      <label>Notes / measurements</label><textarea name="notes">${esc(v.notes)}</textarea>
      <label>Follow-up reminder date</label><input name="followUp" type="date" value="${esc(v.followUp)}">
      <div class="btns">
        <button class="btn">Save</button>
        ${id ? `<button type="button" class="btn sec" onclick="quoteFromVisit('${id}')">Create quote</button>
          <a class="btn sec" href="tel:${esc(v.phone)}">📞 Call</a>
          <a class="btn sec" target="_blank" href="https://maps.google.com/?q=${encodeURIComponent(v.address || '')}">🗺️ Map</a>
          <button type="button" class="btn red" onclick="del('visits','${id}')">Delete</button>` : ''}
      </div>
    </form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const d = formData(e.target);
    if (id) Object.assign(v, d); else db.visits.push({ id: uid(), created: today(), ...d });
    save(); closeModal(); render();
  };
}

function quoteFromVisit(id) {
  const v = byId('visits', id);
  v.status = 'quoted'; save();
  editQuote(null, { client: { name: v.name, phone: v.phone, address: v.address }, visitId: id, notes: v.notes || '' });
}

function del(list, id) {
  if (!confirm('Delete this record?')) return;
  db[list] = db[list].filter(x => x.id !== id);
  save(); closeModal(); render();
}

// ---------- Quotes / Estimates ----------
const QUOTE_STATUS = ['draft', 'sent', 'accepted', 'rejected'];

function quoteAdvTotal(q) {
  const list = q.advances || (q.advance && num(q.advance.amount) ? [q.advance] : []);
  return list.reduce((s, a) => s + num(a.amount), 0);
}
function quoteCard(q) {
  const adv = quoteAdvTotal(q);
  const total = quoteTotal(q);
  const bal = total - adv;
  return `<div class="card click" onclick="editQuote('${q.id}')">
    <div class="row">
      <div><div class="big">${esc(q.client.name)}</div><div class="mut" style="margin-top:2px"><i class="ri-phone-line"></i> ${esc(q.client.phone)||'—'}</div></div>
      <div style="text-align:right">${badge(q.status)}<div class="amount-tag">${money(total)}</div></div>
    </div>
    <div class="card-meta">
      <span><i class="ri-file-list-3-line"></i>Q-${q.no}</span>
      <span><i class="ri-calendar-line"></i>${fmtDate(q.date)}</span>
      <span><i class="ri-stack-line"></i>${q.items.length} item${q.items.length !== 1 ? 's' : ''}</span>
      ${adv ? `<span class="meta-green"><i class="ri-money-dollar-circle-line"></i>Advance ${money(adv)}</span>` : ''}
      ${adv ? `<span class="meta-blue">Balance ${money(bal)}</span>` : ''}
      <a class="meta-wa" href="#" onclick="event.preventDefault();event.stopPropagation();shareQuote('${q.id}')" title="Share on WhatsApp"><i class="ri-whatsapp-line"></i></a>
    </div>
  </div>`;
}

function viewQuotes() {
  renderList = () => {
    const list = db.quotes.filter(q => (filter === 'all' || q.status === filter) && matches(q)).sort((a, b) => b.no - a.no);
    $('#list').innerHTML = list.length ? list.map(quoteCard).join('') : '<div class="empty">No quotes yet</div>';
  };
  setTimeout(renderList);
  return `<h2>Quotes & Estimates
    <div class="export-row">
      <button class="btn sm" onclick="editQuote()"><i class="ri-add-line"></i> New</button>
      <button class="btn sm sec" onclick="exportQuotesCSV()" title="Export Excel"><i class="ri-file-excel-2-line"></i> Excel</button>
      <button class="btn sm sec" onclick="printQuotesList()" title="Print / PDF"><i class="ri-printer-line"></i> PDF</button>
    </div></h2>
    ${chips(QUOTE_STATUS)}${searchBox('Search customer, phone…')}<div id="list"></div>`;
}

let draft = null; // quote being edited

function rateOptions(selected) {
  const cats = [...new Set(db.rates.map(r => r.category))];
  return `<option value="">— custom item —</option>` + cats.map(c =>
    `<optgroup label="${esc(c)}">${db.rates.filter(r => r.category === c).map(r =>
      `<option value="${r.id}" ${r.id === selected ? 'selected' : ''}>${esc(r.name)} (${money(r.rate)})</option>`).join('')}</optgroup>`).join('');
}

function editQuote(id, preset) {
  const q = id ? byId('quotes', id) : null;
  draft = JSON.parse(JSON.stringify(q || {
    date: today(), status: 'draft', discount: 0, notes: '', followUp: '', advances: [],
    client: { name: '', phone: '', address: '' },
    items: [{ rateId: '', name: '', qty: '', rate: '', unit: 'sq.ft' }],
    ...preset,
  }));
  // migrate old single-advance to array
  if (!draft.advances) {
    draft.advances = draft.advance && num(draft.advance.amount) ? [{ id: uid(), ...draft.advance }] : [];
    delete draft.advance;
  }
  const job = q && db.jobs.find(j => j.quoteId === q.id);
  openModal(`
    <h2>${q ? 'Quote Q-' + q.no : 'New Quote / Estimate'} <button class="btn sec sm" onclick="closeModal()">✕</button></h2>
    <div class="grid2">
      <div><label>Customer name *</label><input id="qn" value="${esc(draft.client.name)}"></div>
      <div><label>Phone</label><input id="qp" type="tel" value="${esc(draft.client.phone)}"></div>
      <div><label>Date</label><input id="qd" type="date" value="${esc(draft.date)}"></div>
      <div><label>Status</label><select id="qs">${QUOTE_STATUS.map(s => `<option ${draft.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div>
    <label>Site address</label><textarea id="qa">${esc(draft.client.address)}</textarea>
    <h3>Work items</h3>
    <div class="items-scroll"><table class="items" id="items"></table></div>
    <button class="btn sec sm" style="margin-top:10px" onclick="addItem()"><i class="ri-add-line"></i> Add item</button>
    <div class="summary-box" style="margin-top:14px">
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:8px">
        <div style="flex:1"><label style="margin:0 0 4px">Discount (₹)</label><input id="qdisc" type="number" value="${esc(draft.discount)}" oninput="draft.discount=this.value;drawTotal()"></div>
      </div>
      <div id="qtotal"></div>
    </div>
    <label>Notes (shown on quote)</label><textarea id="qnotes">${esc(draft.notes)}</textarea>
    <label>Follow-up reminder date</label><input id="qfu" type="date" value="${esc(draft.followUp)}">
    <div class="adv-box">
      <b>💰 Advance Payments</b>
      <div style="overflow-x:auto;margin-top:8px"><table id="adv-table"></table></div>
      <div class="grid-pay" style="margin-top:10px">
        <div><label style="margin-top:0">Date</label><input id="advdate" type="date" value="${today()}"></div>
        <div><label style="margin-top:0">Amount (₹)</label><input id="advamt" type="number" placeholder="0"></div>
        <div><label style="margin-top:0">Mode</label><select id="advmode"><option>Cash</option><option>UPI</option><option>Bank</option><option>Cheque</option></select></div>
        <div><label style="margin-top:0">Note</label><input id="advnote" value="Advance"></div>
        <div class="pay-add-btn"><button class="btn sm" onclick="addAdvance()" type="button"><i class="ri-add-line"></i> Add</button></div>
      </div>
    </div>
    <div class="btns">
      <button class="btn" onclick="saveQuote('${id || ''}')">Save</button>
      ${q ? `
        <button class="btn sec" onclick="saveQuote('${id}', true);printDoc('quote','${id}')">🖨️ Print / PDF</button>
        <button class="btn sec" onclick="saveQuote('${id}', true);shareQuote('${id}')">💬 WhatsApp</button>
        ${job ? `<button class="btn sec" onclick="closeModal();go('jobs');editJob('${job.id}')">Open job J-${job.no}</button>`
              : `<button class="btn sec" onclick="saveQuote('${id}', true);jobFromQuote('${id}')">✅ Convert to job</button>`}
        <button class="btn red" onclick="del('quotes','${id}')">Delete</button>` : ''}
    </div>`);
  drawItems();
  drawAdvances();
}

function drawAdvances() {
  const tbl = document.getElementById('adv-table');
  if (!tbl) return;
  const list = draft.advances || [];
  const total = list.reduce((s, a) => s + num(a.amount), 0);
  tbl.innerHTML = `<tr><th>Date</th><th>Mode</th><th>Note</th><th class="n">Amount</th><th></th></tr>` +
    (list.length ? list.map((a, i) => `<tr>
      <td>${fmtDate(a.date)}</td><td>${esc(a.mode)}</td><td>${esc(a.note)}</td>
      <td class="n">${money(a.amount)}</td>
      <td style="white-space:nowrap">
        <button class="btn sec sm" onclick="editAdvance(${i})" type="button">✏️</button>
        <button class="btn red sm" onclick="delAdvance(${i})" type="button">✕</button>
      </td></tr>`).join('') : `<tr><td colspan="5" class="mut" style="text-align:center;padding:8px">No advances yet</td></tr>`) +
    (total ? `<tr style="font-weight:700"><td colspan="3" style="text-align:right">Total received</td><td class="n">${money(total)}</td><td></td></tr>` : '');
}
function addAdvance() {
  const amount = num($('#advamt').value);
  if (!amount) { alert('Enter advance amount'); return; }
  if (!draft.advances) draft.advances = [];
  draft.advances.push({ id: uid(), date: $('#advdate').value || today(), amount, mode: $('#advmode').value, note: $('#advnote').value.trim() || 'Advance' });
  $('#advamt').value = ''; $('#advnote').value = 'Advance'; $('#advdate').value = today();
  drawAdvances();
}
function delAdvance(i) { draft.advances.splice(i, 1); drawAdvances(); }
function editAdvance(i) {
  const a = draft.advances[i];
  $('#advdate').value = a.date; $('#advamt').value = a.amount; $('#advmode').value = a.mode; $('#advnote').value = a.note;
  draft.advances.splice(i, 1); drawAdvances(); $('#advamt').focus();
}

function drawItems() {
  $('#items').innerHTML = `<tr class="items-head">
    <th class="item-num">#</th>
    <th colspan="2">Service / Description</th>
    <th class="n" style="width:72px">Qty</th>
    <th style="width:62px">Unit</th>
    <th class="n" style="width:82px">Rate ₹</th>
    <th class="n" style="width:96px">Amount</th>
    <th style="width:36px"></th>
  </tr>` +
    draft.items.map((it, i) => `<tr class="item-row">
      <td class="item-num c-num">${i + 1}</td>
      <td class="c-sel" style="padding-right:4px"><select class="item-sel" style="width:100%;min-width:120px" onchange="pickRate(${i}, this.value)">${rateOptions(it.rateId)}</select></td>
      <td class="c-desc"><input class="item-desc" style="width:100%;min-width:120px" value="${esc(it.name)}" placeholder="Description…" oninput="draft.items[${i}].name=this.value"></td>
      <td class="c-qty" data-label="Qty"><input class="inp-sm" style="width:100%" type="number" inputmode="decimal" step="any" value="${esc(it.qty)}" oninput="draft.items[${i}].qty=this.value;drawTotal()"></td>
      <td class="c-unit" data-label="Unit"><input class="inp-sm" style="width:100%" value="${esc(it.unit)}" oninput="draft.items[${i}].unit=this.value"></td>
      <td class="c-rate" data-label="Rate ₹"><input class="inp-sm" style="width:100%" type="number" inputmode="decimal" step="any" value="${esc(it.rate)}" oninput="draft.items[${i}].rate=this.value;drawTotal()"></td>
      <td class="n item-amt c-amt" data-label="Amount" id="amt${i}">${money(num(it.qty) * num(it.rate))}</td>
      <td class="c-del"><button class="btn-icon-del" onclick="draft.items.splice(${i},1);drawItems()" title="Remove row">×</button></td>
    </tr>`).join('');
  drawTotal();
}
function drawTotal() {
  draft.items.forEach((it, i) => { const c = $('#amt' + i); if (c) c.textContent = money(num(it.qty) * num(it.rate)); });
  const sub = itemsTotal(draft.items);
  const disc = num(draft.discount);
  const total = Math.max(0, sub - disc);
  $('#qtotal').innerHTML =
    `<div class="summary-line"><span>Subtotal</span><span>${money(sub)}</span></div>` +
    (disc ? `<div class="summary-line"><span>Discount</span><span>− ${money(disc)}</span></div>` : '') +
    `<div class="summary-total"><span>Total</span><span>${money(total)}</span></div>`;
}
function addItem() { draft.items.push({ rateId: '', name: '', qty: '', rate: '', unit: 'sq.ft' }); drawItems(); }
function pickRate(i, rateId) {
  const r = db.rates.find(x => x.id === rateId);
  const it = draft.items[i];
  it.rateId = rateId;
  if (r) {
    it.name = `${r.category} – ${r.name}`;
    it.rate = r.rate;
    it.unit = r.name.includes('rft') ? 'rft' : r.unit;
  }
  drawItems();
}

function saveQuote(id, keepOpen) {
  draft.client = { name: $('#qn').value.trim(), phone: $('#qp').value.trim(), address: $('#qa').value.trim() };
  draft.date = $('#qd').value; draft.status = $('#qs').value; draft.notes = $('#qnotes').value;
  draft.followUp = $('#qfu').value; draft.discount = num($('#qdisc').value);
  if (!draft.advances) draft.advances = [];
  draft.items = draft.items.filter(it => it.name || num(it.qty) || num(it.rate));
  if (!draft.client.name) { alert('Enter customer name'); return; }
  if (id) Object.assign(byId('quotes', id), draft);
  else { draft.id = uid(); draft.no = ++db.counters.quote; db.quotes.push(draft); id = draft.id; }
  save();
  if (keepOpen) return;
  closeModal(); render();
}

function shareQuote(id) {
  const q = byId('quotes', id), s = db.settings;
  const lines = q.items.map(it => `• ${it.name}: ${it.qty} ${it.unit} × ₹${it.rate} = ${money(num(it.qty) * num(it.rate))}`);
  const adv = quoteAdvTotal(q);
  const text = `*${s.company}* – Quotation Q-${q.no}\nDate: ${fmtDate(q.date)}\nCustomer: ${q.client.name}\n\n${lines.join('\n')}\n` +
    (num(q.discount) ? `Discount: -${money(q.discount)}\n` : '') +
    `*Total: ${money(quoteTotal(q))}*\n` +
    (adv ? `Advance received: ${money(adv)}\nBalance: ${money(quoteTotal(q) - adv)}\n` : '') +
    `\n${q.notes ? q.notes + '\n\n' : ''}${s.terms}\n\n📞 ${s.phone}`;
  if (q.status === 'draft') { q.status = 'sent'; save(); }
  window.open(waLink(q.client.phone, text), '_blank');
}

// ---------- Jobs ----------
const JOB_STATUS = ['scheduled', 'in progress', 'completed', 'cancelled'];

function jobFromQuote(qid) {
  const q = byId('quotes', qid);
  q.status = 'accepted';
  const advList = q.advances?.length ? q.advances : (q.advance && num(q.advance.amount) ? [q.advance] : []);
  const payments = advList.map(a => ({ date: a.date || today(), amount: num(a.amount), mode: a.mode || 'Cash', note: a.note || 'Advance' }));
  const j = {
    id: uid(), no: ++db.counters.job, quoteId: q.id, client: { ...q.client },
    items: JSON.parse(JSON.stringify(q.items)), discount: q.discount, total: quoteTotal(q),
    status: 'scheduled', start: today(), end: '', workers: [], payments, notes: '',
  };
  db.jobs.push(j); save(); closeModal(); go('jobs'); editJob(j.id);
}

function jobCard(j) {
  const paid = jobPaid(j), bal = j.total - paid;
  const pct = j.total ? Math.min(100, Math.round(paid / j.total * 100)) : 0;
  return `<div class="card click" onclick="${tab === 'jobs' ? '' : "go('jobs');"}editJob('${j.id}')">
    <div class="row">
      <div><div class="big">${esc(j.client.name)}</div><div class="mut" style="margin-top:2px"><i class="ri-phone-line"></i> ${esc(j.client.phone)||'—'}</div></div>
      <div style="text-align:right">${badge(j.status)}<div class="amount-tag">${money(j.total)}</div></div>
    </div>
    <div class="card-meta">
      <span><i class="ri-tools-line"></i>J-${j.no}</span>
      <span><i class="ri-calendar-line"></i>${fmtDate(j.start)}</span>
      <span><i class="ri-user-line"></i>${j.workers.length} worker${j.workers.length !== 1 ? 's' : ''}</span>
      ${jobCost(j) ? `<span class="${jobProfit(j) >= 0 ? 'meta-green' : 'meta-red'}"><i class="ri-line-chart-line"></i>Profit ${money(jobProfit(j))}</span>` : ''}
      <a class="meta-wa" href="#" onclick="event.preventDefault();event.stopPropagation();shareJob('${j.id}')" title="Share balance on WhatsApp"><i class="ri-whatsapp-line"></i></a>
    </div>
    <div class="prog-row">
      <div class="prog-info">
        <span class="meta-green"><i class="ri-checkbox-circle-line"></i> Paid ${money(paid)}</span>
        <span class="${bal > 0 ? 'meta-red' : 'meta-green'}">Bal ${money(bal)}</span>
      </div>
      <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
    </div>
  </div>`;
}

function viewJobs() {
  renderList = () => {
    const list = db.jobs.filter(j => (filter === 'all' || j.status === filter) && matches(j)).sort((a, b) => b.no - a.no);
    $('#list').innerHTML = list.length ? list.map(jobCard).join('') : '<div class="empty">No jobs yet. Accept a quote to create a job.</div>';
  };
  setTimeout(renderList);
  return `<h2>Jobs
    <div class="export-row">
      <button class="btn sm sec" onclick="exportJobsCSV()" title="Export Excel"><i class="ri-file-excel-2-line"></i> Excel</button>
      <button class="btn sm sec" onclick="printJobsList()" title="Print / PDF"><i class="ri-printer-line"></i> PDF</button>
    </div></h2>
    ${chips(JOB_STATUS)}${searchBox('Search customer, phone…')}<div id="list"></div>`;
}

function editJob(id) {
  const j = byId('jobs', id);
  const paid = jobPaid(j);
  const advOk = paid >= num(db.settings.advance);
  openModal(`
    <h2>Job J-${j.no} <button class="btn sec sm" onclick="closeModal()">✕</button></h2>
    <div class="card" style="background:var(--primary-light);border-color:#c7d4fb">
      <div class="big">${esc(j.client.name)}</div>
      <div class="card-meta" style="border:none;padding:0;margin-top:6px">
        <span><i class="ri-phone-line"></i>${esc(j.client.phone)}</span>
        ${j.client.address ? `<span><i class="ri-map-pin-line"></i>${esc(j.client.address)}</span>` : ''}
        <span><i class="ri-file-list-3-line"></i>Quote Q-${byId('quotes', j.quoteId)?.no ?? '—'}</span>
      </div>
    </div>
    <div class="grid2">
      <div><label>Status</label><select id="js">${JOB_STATUS.map(s => `<option ${j.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div><label>Job total (₹)</label><input id="jt" type="number" value="${j.total}"></div>
      <div><label>Start date</label><input id="jst" type="date" value="${esc(j.start)}"></div>
      <div><label>End date</label><input id="jen" type="date" value="${esc(j.end)}"></div>
    </div>

    <h3>Workers assigned</h3>
    ${db.workers.length ? db.workers.map(w => `<label style="display:flex;gap:8px;align-items:center;color:var(--text);font-size:14px;font-weight:500;margin:6px 0">
      <input type="checkbox" style="width:auto" class="jw" value="${w.id}" ${j.workers.includes(w.id) ? 'checked' : ''}> ${esc(w.name)} <span class="mut">${esc(w.skill)}</span></label>`).join('')
      : '<div class="mut">No workers added yet — add them in the Workers tab.</div>'}

    <h3>Payments</h3>
    ${!advOk && j.status !== 'cancelled' ? `<div class="alert-bar"><i class="ri-error-warning-line"></i> Advance of ${money(db.settings.advance)} not yet received</div>` : ''}
    <div class="fin-summary">
      <div class="fin-box fin-paid"><div class="fin-label"><i class="ri-checkbox-circle-line"></i> Total Paid</div><div class="fin-val">${money(paid)}</div></div>
      <div class="fin-box fin-bal"><div class="fin-label"><i class="ri-time-line"></i> Balance Due</div><div class="fin-val">${money(j.total - paid)}</div></div>
    </div>
    <div class="items-scroll"><table>
      <tr><th>Date</th><th>Mode</th><th>Note</th><th class="n">Amount</th><th></th></tr>
      ${j.payments.map((p, i) => `<tr><td>${fmtDate(p.date)}</td><td>${esc(p.mode)}</td><td>${esc(p.note)}</td><td class="n item-amt">${money(p.amount)}</td>
        <td><button class="btn-icon-del" onclick="delPayment('${id}',${i})" title="Delete">×</button></td></tr>`).join('')}
    </table></div>
    <div class="grid-pay" style="margin-top:12px">
      <div><label>Date</label><input id="pd" type="date" value="${today()}"></div>
      <div><label>Amount (₹)</label><input id="pa" type="number" placeholder="0"></div>
      <div><label>Mode</label><select id="pm"><option>Cash</option><option>UPI</option><option>Bank</option><option>Cheque</option></select></div>
      <div><label>Note</label><input id="pn" placeholder="Advance / part payment"></div>
      <div class="pay-add-btn"><button class="btn sm" onclick="addPayment('${id}')"><i class="ri-add-line"></i> Add</button></div>
    </div>

    <h3>Expenses &amp; Profit</h3>
    <div class="fin-summary">
      <div class="fin-box fin-bal"><div class="fin-label"><i class="ri-money-rupee-circle-line"></i> Total Cost</div><div class="fin-val">${money(jobCost(j))}</div></div>
      <div class="fin-box ${jobProfit(j) >= 0 ? 'fin-paid' : 'fin-bal'}"><div class="fin-label"><i class="ri-line-chart-line"></i> Profit (${pctOf(jobProfit(j), num(j.total))}%)</div><div class="fin-val">${money(jobProfit(j))}</div></div>
    </div>
    ${(j.expenses || []).length ? `<div class="items-scroll"><table>
      <tr><th>Date</th><th>Type</th><th>Note</th><th class="n">Amount</th><th></th></tr>
      ${j.expenses.map((e, i) => `<tr><td>${fmtDate(e.date)}</td><td>${esc(e.type)}</td><td>${esc(e.note)}</td><td class="n item-amt">${money(e.amount)}</td>
        <td><button class="btn-icon-del" onclick="delExpense('${id}',${i})" title="Delete">×</button></td></tr>`).join('')}
    </table></div>` : '<div class="mut">No expenses yet — add labour, material, transport costs to see profit.</div>'}
    <div class="grid-pay" style="margin-top:12px">
      <div><label>Date</label><input id="ed" type="date" value="${today()}"></div>
      <div><label>Amount (₹)</label><input id="ea" type="number" placeholder="0"></div>
      <div><label>Type</label><select id="et">${EXP_TYPES.map(t => `<option>${t}</option>`).join('')}</select></div>
      <div><label>Note</label><input id="en" placeholder="Worker wages / cement…"></div>
      <div class="pay-add-btn"><button class="btn sm" onclick="addExpense('${id}')"><i class="ri-add-line"></i> Add</button></div>
    </div>

    <label>Job notes</label><textarea id="jnotes">${esc(j.notes)}</textarea>
    <div class="btns">
      <button class="btn" onclick="saveJob('${id}')">Save</button>
      <button class="btn sec" onclick="saveJob('${id}',true);printDoc('invoice','${id}')">🖨️ Invoice / PDF</button>
      <button class="btn sec" onclick="saveJob('${id}',true);shareJob('${id}')">💬 WhatsApp balance</button>
      <button class="btn red" onclick="del('jobs','${id}')">Delete</button>
    </div>`);
}

function saveJob(id, keepOpen) {
  const j = byId('jobs', id);
  j.status = $('#js').value; j.total = num($('#jt').value); j.start = $('#jst').value; j.end = $('#jen').value;
  j.notes = $('#jnotes').value;
  j.workers = [...document.querySelectorAll('.jw:checked')].map(c => c.value);
  save();
  if (!keepOpen) { closeModal(); render(); }
}
function addPayment(id) {
  const amount = num($('#pa').value);
  if (!amount) { alert('Enter amount'); return; }
  saveJob(id, true);
  byId('jobs', id).payments.push({ date: $('#pd').value, amount, mode: $('#pm').value, note: $('#pn').value.trim() });
  save(); editJob(id); render();
}
function delPayment(id, i) {
  if (!confirm('Remove this payment?')) return;
  saveJob(id, true);
  byId('jobs', id).payments.splice(i, 1); save(); editJob(id); render();
}
function addExpense(id) {
  const amount = num($('#ea').value);
  if (!amount) { alert('Enter amount'); return; }
  saveJob(id, true);
  const j = byId('jobs', id);
  (j.expenses ||= []).push({ date: $('#ed').value, amount, type: $('#et').value, note: $('#en').value.trim() });
  save(); editJob(id); render();
}
function delExpense(id, i) {
  if (!confirm('Remove this expense?')) return;
  saveJob(id, true);
  byId('jobs', id).expenses.splice(i, 1); save(); editJob(id); render();
}
function shareJob(id) {
  const j = byId('jobs', id), s = db.settings, paid = jobPaid(j);
  const text = `*${s.company}*\nJob J-${j.no} – ${j.client.name}\nTotal: ${money(j.total)}\nReceived: ${money(paid)}\n*Balance: ${money(j.total - paid)}*\n\nThank you!\n📞 ${s.phone}`;
  window.open(waLink(j.client.phone, text), '_blank');
}

// ---------- Export / Share utilities ----------
function downloadCSV(filename, headers, rows) {
  const csv = [headers, ...rows].map(r =>
    r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')
  ).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename; a.click();
}

function printTable(title, headers, rows) {
  const s = db.settings;
  document.getElementById('print').innerHTML = `<div class="doc">
    <div class="hd"><div class="logo"><b>X-CITE</b> FLOORING</div>
      <div class="tag">${esc(s.tagline)}</div><div class="ph">${esc(s.phone)}</div></div>
    <div class="title">${title.toUpperCase()}</div>
    <p style="text-align:right;font-size:11px;color:#777;margin:0 0 10px">
      Exported: ${new Date().toLocaleString('en-IN')}</p>
    <table>
      <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
      ${rows.map(r => `<tr>${r.map(c => `<td>${c == null ? '' : c}</td>`).join('')}</tr>`).join('')}
    </table>
    <div class="note">Generated by ${esc(s.company)} · ${esc(s.phone)}</div>
  </div>`;
  setTimeout(() => window.print(), 100);
}

function shareVisitCard(id) {
  const v = byId('visits', id), s = db.settings;
  const text = `*${s.company} – Site Visit*\nCustomer: ${v.name}\n📞 ${v.phone}\n📅 ${fmtDate(v.date)}${v.time ? ' ' + v.time : ''}\n📍 ${v.address || ''}\nService: ${v.service || 'TBD'}${v.area ? ' · ' + v.area + ' sq.ft' : ''}\n\n📞 ${s.phone}`;
  window.open(waLink(v.phone, text), '_blank');
}

function exportVisitsCSV() {
  const list = db.visits.filter(v => filter === 'all' || v.status === filter);
  downloadCSV(`xcite-visits-${today()}.csv`,
    ['Name', 'Phone', 'Date', 'Time', 'Status', 'Service', 'Area (sq.ft)', 'Address', 'Notes'],
    list.map(v => [v.name, v.phone, fmtDate(v.date), v.time, v.status, v.service, v.area, v.address, v.notes])
  );
}
function printVisitsList() {
  const list = db.visits.filter(v => filter === 'all' || v.status === filter);
  printTable('Site Visits',
    ['#', 'Name', 'Phone', 'Date', 'Status', 'Service', 'Area'],
    list.map((v, i) => [i + 1, v.name, v.phone, fmtDate(v.date), v.status, v.service, v.area ? v.area + ' sq.ft' : ''])
  );
}

function exportQuotesCSV() {
  const list = db.quotes.filter(q => filter === 'all' || q.status === filter).sort((a, b) => b.no - a.no);
  downloadCSV(`xcite-quotes-${today()}.csv`,
    ['Q-No', 'Customer', 'Phone', 'Date', 'Status', 'Items', 'Total (₹)', 'Advance (₹)', 'Balance (₹)'],
    list.map(q => {
      const total = quoteTotal(q), adv = quoteAdvTotal(q);
      return ['Q-' + q.no, q.client.name, q.client.phone, fmtDate(q.date), q.status, q.items.length, total, adv, total - adv];
    })
  );
}
function printQuotesList() {
  const list = db.quotes.filter(q => filter === 'all' || q.status === filter).sort((a, b) => b.no - a.no);
  printTable('Quotes & Estimates',
    ['Q-No', 'Customer', 'Phone', 'Date', 'Status', 'Total', 'Advance', 'Balance'],
    list.map(q => {
      const total = quoteTotal(q), adv = quoteAdvTotal(q);
      return ['Q-' + q.no, q.client.name, q.client.phone, fmtDate(q.date), q.status, money(total), money(adv), money(total - adv)];
    })
  );
}

function exportJobsCSV() {
  const list = db.jobs.filter(j => filter === 'all' || j.status === filter).sort((a, b) => b.no - a.no);
  downloadCSV(`xcite-jobs-${today()}.csv`,
    ['J-No', 'Customer', 'Phone', 'Start Date', 'Status', 'Total (₹)', 'Paid (₹)', 'Balance (₹)'],
    list.map(j => { const paid = jobPaid(j); return ['J-' + j.no, j.client.name, j.client.phone, fmtDate(j.start), j.status, j.total, paid, j.total - paid]; })
  );
}
function printJobsList() {
  const list = db.jobs.filter(j => filter === 'all' || j.status === filter).sort((a, b) => b.no - a.no);
  printTable('Jobs / Invoices',
    ['J-No', 'Customer', 'Phone', 'Start', 'Status', 'Total', 'Paid', 'Balance'],
    list.map(j => { const paid = jobPaid(j); return ['J-' + j.no, j.client.name, j.client.phone, fmtDate(j.start), j.status, money(j.total), money(paid), money(j.total - paid)]; })
  );
}

function exportReportsCSV() {
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const m = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    const qCount = db.quotes.filter(q => (q.date || '').startsWith(m)).length;
    const jCount = db.jobs.filter(j => (j.start || '').startsWith(m)).length;
    const collected = db.jobs.flatMap(j => j.payments).filter(p => (p.date || '').startsWith(m)).reduce((s, p) => s + num(p.amount), 0);
    months.push([label, qCount, jCount, collected]);
  }
  downloadCSV(`xcite-report-${today()}.csv`,
    ['Month', 'Quotes', 'Jobs Started', 'Amount Collected (₹)'],
    months
  );
}
function printReports() {
  const activeJobs = db.jobs.filter(j => j.status !== 'cancelled');
  const totalValue = activeJobs.reduce((s, j) => s + num(j.total), 0);
  const collected  = activeJobs.reduce((s, j) => s + jobPaid(j), 0);
  const pending    = totalValue - collected;
  const rows = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const m = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    const qCount = db.quotes.filter(q => (q.date || '').startsWith(m)).length;
    const jCount = db.jobs.filter(j => (j.start || '').startsWith(m)).length;
    const col = db.jobs.flatMap(j => j.payments).filter(p => (p.date || '').startsWith(m)).reduce((s, p) => s + num(p.amount), 0);
    rows.push([label, qCount, jCount, money(col)]);
  }
  printTable('Business Reports',
    ['Month', 'Quotes', 'Jobs', 'Collected'],
    [['Total Job Value', '', '', money(totalValue)], ['Collected', '', '', money(collected)], ['Balance Due', '', '', money(pending)], ...rows]
  );
}
function shareReports() {
  const activeJobs = db.jobs.filter(j => j.status !== 'cancelled');
  const totalValue = activeJobs.reduce((s, j) => s + num(j.total), 0);
  const collected  = activeJobs.reduce((s, j) => s + jobPaid(j), 0);
  const convPct = db.quotes.length ? Math.round(db.jobs.length / db.quotes.length * 100) : 0;
  const thisMonth = today().slice(0, 7);
  const monthRec = db.jobs.flatMap(j => j.payments).filter(p => (p.date || '').startsWith(thisMonth)).reduce((s, p) => s + num(p.amount), 0);
  const s = db.settings;
  const text = `*${s.company} – Business Summary*\n` +
    `📊 Total Job Value: ${money(totalValue)}\n💰 Total Collected: ${money(collected)}\n⏳ Balance Due: ${money(totalValue - collected)}\n📈 Quote→Job Rate: ${convPct}%\n📅 Received This Month: ${money(monthRec)}\n\n📞 ${s.phone}`;
  window.open(waLink('', text), '_blank');
}
function shareReminders() {
  const now = today();
  const all = [
    ...db.visits.filter(v => v.followUp && v.status !== 'cancelled' && v.status !== 'quoted')
      .map(v => ({ date: v.followUp, label: v.name, sub: 'Visit' })),
    ...db.quotes.filter(q => q.followUp && q.status !== 'accepted' && q.status !== 'rejected')
      .map(q => ({ date: q.followUp, label: q.client.name, sub: 'Q-' + q.no })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const overdue  = all.filter(x => x.date < now);
  const dueToday = all.filter(x => x.date === now);
  const upcoming = all.filter(x => x.date > now);
  const fmt = list => list.map(x => `• ${x.label} (${x.sub}) – ${fmtDate(x.date)}`).join('\n');
  const s = db.settings;
  let text = `*${s.company} – Follow-up Reminders*\n`;
  if (overdue.length)  text += `\n🔴 Overdue (${overdue.length}):\n${fmt(overdue)}`;
  if (dueToday.length) text += `\n🟡 Due Today (${dueToday.length}):\n${fmt(dueToday)}`;
  if (upcoming.length) text += `\n🟢 Upcoming (${upcoming.length}):\n${fmt(upcoming)}`;
  if (!all.length) text += '\nNo reminders set.';
  text += `\n\n📞 ${s.phone}`;
  window.open(waLink('', text), '_blank');
}

// ---------- Workers ----------
function viewWorkers() {
  const activeJobsFor = w => db.jobs.filter(j => j.workers.includes(w.id) && (j.status === 'scheduled' || j.status === 'in progress'));
  return `<h2>Workers <button class="btn sm" onclick="editWorker()">+ New</button></h2>
    ${db.workers.length ? db.workers.map(w => {
      const jobs = activeJobsFor(w);
      return `<div class="card click" onclick="editWorker('${w.id}')">
        <div class="row"><span class="big">${esc(w.name)}</span><span class="mut">${w.wage ? money(w.wage) + '/day' : ''}</span></div>
        <div class="mut">${esc(w.skill)} · 📞 ${esc(w.phone)}</div>
        <div class="mut">${jobs.length ? 'On: ' + jobs.map(j => `J-${j.no} ${esc(j.client.name)}`).join(', ') : 'Free'}</div>
      </div>`;
    }).join('') : '<div class="empty">No workers yet</div>'}`;
}
function editWorker(id) {
  const w = id ? byId('workers', id) : {};
  openModal(`
    <h2>${id ? 'Worker' : 'New Worker'} <button class="btn sec sm" onclick="closeModal()">✕</button></h2>
    <form id="f">
      <label>Name *</label><input name="name" required value="${esc(w.name)}">
      <div class="grid2">
        <div><label>Phone</label><input name="phone" type="tel" value="${esc(w.phone)}"></div>
        <div><label>Daily wage (₹)</label><input name="wage" type="number" value="${esc(w.wage)}"></div>
      </div>
      <label>Skill</label><input name="skill" placeholder="Marble fitter, polisher, helper…" value="${esc(w.skill)}">
      <div class="btns"><button class="btn">Save</button>
        ${id ? `<a class="btn sec" href="tel:${esc(w.phone)}">📞 Call</a><button type="button" class="btn red" onclick="del('workers','${id}')">Delete</button>` : ''}</div>
    </form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const d = formData(e.target);
    if (id) Object.assign(w, d); else db.workers.push({ id: uid(), ...d });
    save(); closeModal(); render();
  };
}

// ---------- Rate card + quick calculator ----------
function viewRates() {
  const cats = [...new Set(db.rates.map(r => r.category))];
  return `<h2>Rate Card <button class="btn sm" onclick="editRate()">+ Add</button></h2>
    <div class="card">
      <b>Quick estimate</b>
      <div class="grid2">
        <div><label>Service</label><select id="cr" onchange="calc()">${rateOptions(db.rates[0]?.id).replace('<option value="">— custom item —</option>', '')}</select></div>
        <div><label>Area (sq.ft)</label><input id="ca" type="number" oninput="calc()"></div>
      </div>
      <div class="total" id="cres">₹0</div>
    </div>
    ${cats.map(c => `<h3>${esc(c)}</h3><div class="card"><table>
      ${db.rates.filter(r => r.category === c).map(r => `<tr class="click" style="cursor:pointer" onclick="editRate('${r.id}')">
        <td>${esc(r.name)}</td><td class="n">${r.rate ? money(r.rate) + ' / ' + esc(r.unit) : '<span class="mut">On request</span>'}</td></tr>`).join('')}
    </table></div>`).join('')}
    <p class="mut">Tap a rate to edit it. Rates apply to new quotes only.</p>`;
}
function calc() {
  const r = db.rates.find(x => x.id === $('#cr').value);
  const a = num($('#ca').value);
  $('#cres').textContent = r ? `${a} ${r.unit} × ₹${r.rate} = ${money(a * r.rate)}` : '';
}
function editRate(id) {
  const r = id ? byId('rates', id) : { unit: 'sq.ft' };
  const cats = [...new Set(db.rates.map(x => x.category))];
  openModal(`
    <h2>${id ? 'Edit Rate' : 'New Rate'} <button class="btn sec sm" onclick="closeModal()">✕</button></h2>
    <form id="f">
      <label>Category *</label><input name="category" list="cats" required value="${esc(r.category)}">
      <datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <label>Service name *</label><input name="name" required value="${esc(r.name)}">
      <div class="grid2">
        <div><label>Rate (₹)</label><input name="rate" type="number" step="any" value="${esc(r.rate)}"></div>
        <div><label>Unit</label><input name="unit" value="${esc(r.unit)}" placeholder="sq.ft / rft / nos"></div>
      </div>
      <div class="btns"><button class="btn">Save</button>
        ${id ? `<button type="button" class="btn red" onclick="del('rates','${id}')">Delete</button>` : ''}</div>
    </form>`);
  $('#f').onsubmit = e => {
    e.preventDefault();
    const d = formData(e.target); d.rate = num(d.rate);
    if (id) Object.assign(r, d); else db.rates.push({ id: uid(), ...d });
    save(); closeModal(); render();
  };
}

// ---------- Reminders ----------
// ---------- Pending dues ----------
const daysSince = d => d ? Math.max(0, Math.floor((new Date(today()) - new Date(d)) / 86400000)) : null;
function duesList() {
  return db.jobs.filter(j => j.status !== 'cancelled')
    .map(j => {
      const paid = jobPaid(j), bal = num(j.total) - paid;
      const lastPay = j.payments.map(p => p.date).filter(Boolean).sort().pop() || '';
      const since = j.status === 'completed' && j.end ? j.end : j.start;   // dues clock: from completion, else start
      return { j, paid, bal, lastPay, days: daysSince(since) ?? 0, payDays: daysSince(lastPay), remDays: daysSince(j.lastReminder) };
    })
    .filter(x => x.bal > 0)
    .sort((a, b) => b.days - a.days || b.bal - a.bal);
}
function viewDues() {
  const all = duesList();
  const list = all.filter(x => filter === 'all' || (filter === 'completed' ? x.j.status === 'completed' : filter === '30+ days' ? x.days >= 30 : x.j.status !== 'completed'));
  const total = all.reduce((s, x) => s + x.bal, 0);
  const old = all.filter(x => x.days >= 30).reduce((s, x) => s + x.bal, 0);
  const ageCls = d => d >= 30 ? 'meta-red' : d >= 15 ? 'meta-amber' : 'meta-green';
  return `<h2>Pending Dues
    <div class="export-row"><button class="btn sm sec" onclick="exportDuesCSV()"><i class="ri-file-excel-2-line"></i> Excel</button></div></h2>
    <div class="stats">
      <div class="stat" style="border-color:var(--red)"><b style="color:var(--red)">${money(total)}</b><span>Total Due (${all.length} job${all.length !== 1 ? 's' : ''})</span></div>
      <div class="stat"><b>${money(old)}</b><span>Older than 30 days</span></div>
    </div>
    ${chips(['ongoing', 'completed', '30+ days'])}
    ${list.length ? list.map(({ j, paid, bal, lastPay, days, payDays, remDays }) => `<div class="card">
      <div class="row click" onclick="go('jobs');editJob('${j.id}')">
        <div><div class="big">${esc(j.client.name)}</div>
          <div class="mut" style="margin-top:2px">J-${j.no}${j.client.address ? ' · ' + esc(j.client.address) : ''}</div></div>
        <div style="text-align:right"><b style="color:var(--red);font-size:17px">${money(bal)}</b><div class="mut">of ${money(j.total)}</div></div>
      </div>
      <div class="card-meta">
        ${badge(j.status)}
        <span class="${ageCls(days)}"><i class="ri-time-line"></i>${days} day${days !== 1 ? 's' : ''} ${j.status === 'completed' ? 'since done' : 'since start'}</span>
        <span><i class="ri-wallet-3-line"></i>${lastPay ? `Last paid ${payDays === 0 ? 'today' : payDays + 'd ago'}` : 'No payment yet'}</span>
        ${remDays !== null ? `<span><i class="ri-notification-3-line"></i>Reminded ${remDays === 0 ? 'today' : remDays + 'd ago'}</span>` : ''}
      </div>
      <div class="btns" style="margin-top:8px">
        <button class="btn sm" style="background:#25D366;border-color:#25D366" onclick="remindDue('${j.id}')" ${j.client.phone ? '' : 'disabled title="No phone number"'}><i class="ri-whatsapp-line"></i> Send reminder</button>
        ${j.client.phone ? `<a class="btn sm sec" href="tel:${esc(String(j.client.phone).replace(/[^\d+]/g, ''))}"><i class="ri-phone-line"></i> Call</a>` : ''}
      </div>
    </div>`).join('') : '<div class="card" style="color:var(--g)">✅ No pending dues here!</div>'}`;
}
function remindDue(id) {
  const j = byId('jobs', id), s = db.settings, bal = num(j.total) - jobPaid(j);
  const site = j.client.address ? ` at ${j.client.address}` : '';
  const text = `Dear ${j.client.name},

This is a gentle reminder from *${s.company}*.
*Balance ₹${Math.round(bal).toLocaleString('en-IN')} pending* for the flooring work${site} (Job J-${j.no}).

Total: ${money(j.total)}
Received: ${money(jobPaid(j))}

Kindly arrange the payment at the earliest. Thank you!
📞 ${s.phone}`;
  window.open(waLink(j.client.phone, text), '_blank');
  j.lastReminder = today(); save(); render();
}
function exportDuesCSV() {
  const rows = [['Job', 'Customer', 'Phone', 'Address', 'Status', 'Total', 'Paid', 'Balance', 'Days outstanding', 'Last payment', 'Last reminder']];
  duesList().forEach(({ j, paid, bal, lastPay, days }) => rows.push([`J-${j.no}`, j.client.name, j.client.phone, j.client.address, j.status, j.total, paid, bal, days, lastPay, j.lastReminder || '']));
  const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `pending-dues-${today()}.csv`; a.click();
}

function viewReminders() {
  const now = today();
  const waFollow = (phone, name) => waLink(phone,
    `Hi ${name}, this is a follow-up from ${db.settings.company} regarding your flooring enquiry. Please let us know if you have any questions.\n\n📞 ${db.settings.phone}`);

  const allItems = [
    ...db.visits
      .filter(v => v.followUp && v.status !== 'cancelled' && v.status !== 'quoted')
      .map(v => ({ type: 'visit', date: v.followUp, id: v.id, label: v.name, phone: v.phone,
        sub: `📍 Site Visit · ${v.status}${v.service ? ' · ' + v.service : ''}` })),
    ...db.quotes
      .filter(q => q.followUp && q.status !== 'accepted' && q.status !== 'rejected')
      .map(q => ({ type: 'quote', date: q.followUp, id: q.id, label: q.client.name, phone: q.client.phone,
        sub: `🧾 Q-${q.no} · ${money(quoteTotal(q))} · ${q.status}` })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const card = x => {
    const isOverdue = x.date < now, isToday = x.date === now;
    const dot = isOverdue ? '🔴' : isToday ? '🟡' : '🟢';
    return `<div class="card">
      <div class="row">
        <span class="big">${dot} ${esc(x.label)}</span>
        <span class="mut">${fmtDate(x.date)}</span>
      </div>
      <div class="mut">${x.sub}</div>
      <div class="btns" style="margin-top:8px">
        <button class="btn sm sec" onclick="${x.type === 'visit' ? `editVisit('${x.id}')` : `editQuote('${x.id}')`}">Open</button>
        ${x.phone ? `<a class="btn sm sec" href="tel:${esc(x.phone)}">📞 Call</a>
          <a class="btn sm sec" target="_blank" href="${waFollow(x.phone, x.label)}">💬 WhatsApp</a>` : ''}
      </div>
    </div>`;
  };

  const overdue  = allItems.filter(x => x.date < now);
  const dueToday = allItems.filter(x => x.date === now);
  const upcoming = allItems.filter(x => x.date > now);

  const section = (title, list) => list.length
    ? `<h3>${title} (${list.length})</h3>${list.map(card).join('')}` : '';

  return `<h2>Reminders
    <div class="export-row">
      <button class="btn sm sec" onclick="shareReminders()" title="Share on WhatsApp"><i class="ri-whatsapp-line"></i> Share</button>
    </div></h2>
    ${!allItems.length ? `<div class="empty">No reminders yet.<br><span class="mut">Set a follow-up date on any visit or quote.</span></div>` : ''}
    ${section('🔴 Overdue', overdue)}
    ${section('🟡 Due Today', dueToday)}
    ${section('🟢 Upcoming', upcoming)}`;
}

// ---------- Reports ----------
function viewReports() {
  const now = today();
  const activeJobs = db.jobs.filter(j => j.status !== 'cancelled');
  const totalValue     = activeJobs.reduce((s, j) => s + num(j.total), 0);
  const totalCollected = activeJobs.reduce((s, j) => s + jobPaid(j), 0);
  const pendingBal     = totalValue - totalCollected;
  const convPct = db.quotes.length ? Math.round(db.jobs.length / db.quotes.length * 100) : 0;

  // Last 6 months
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const m = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    const qCount  = db.quotes.filter(q => (q.date || '').startsWith(m)).length;
    const jCount  = db.jobs.filter(j => (j.start || '').startsWith(m)).length;
    const collected = db.jobs.flatMap(j => j.payments)
      .filter(p => (p.date || '').startsWith(m)).reduce((s, p) => s + num(p.amount), 0);
    const spent = db.jobs.flatMap(j => j.expenses || [])
      .filter(e => (e.date || '').startsWith(m)).reduce((s, e) => s + num(e.amount), 0);
    months.push({ label, qCount, jCount, collected, spent });
  }

  // Visit funnel
  const vTotal = db.visits.length || 1;
  const funnel = ['new', 'visited', 'quoted', 'cancelled'].map(s => {
    const n = db.visits.filter(v => v.status === s).length;
    return { s, n, pct: Math.round(n / vTotal * 100) };
  });

  // Top pending balances
  const pending = activeJobs
    .map(j => ({ j, bal: j.total - jobPaid(j) }))
    .filter(x => x.bal > 0)
    .sort((a, b) => b.bal - a.bal)
    .slice(0, 8);

  return `<h2>Reports
    <div class="export-row">
      <button class="btn sm sec" onclick="shareReports()" title="Share on WhatsApp"><i class="ri-whatsapp-line"></i> Share</button>
      <button class="btn sm sec" onclick="exportReportsCSV()" title="Export Excel"><i class="ri-file-excel-2-line"></i> Excel</button>
      <button class="btn sm sec" onclick="printReports()" title="Print / PDF"><i class="ri-printer-line"></i> PDF</button>
    </div></h2>
    <div class="stats">
      <div class="stat"><b>${money(totalValue)}</b><span>Total Job Value</span></div>
      <div class="stat"><b>${money(totalCollected)}</b><span>Collected</span></div>
      <div class="stat" style="border-color:var(--red)"><b style="color:var(--red)">${money(pendingBal)}</b><span>Balance Due</span></div>
      <div class="stat"><b>${convPct}%</b><span>Quote → Job Rate</span></div>
    </div>

    <h3>Monthly Activity (last 6 months)</h3>
    <div style="overflow-x:auto"><table>
      <tr><th>Month</th><th class="n">Quotes</th><th class="n">Jobs</th><th class="n">Collected</th><th class="n">Spent</th><th class="n">Net</th></tr>
      ${months.map(m => `<tr>
        <td>${m.label}</td><td class="n">${m.qCount || '–'}</td>
        <td class="n">${m.jCount || '–'}</td>
        <td class="n">${m.collected ? money(m.collected) : '–'}</td>
        <td class="n">${m.spent ? money(m.spent) : '–'}</td>
        <td class="n" style="color:${m.collected - m.spent >= 0 ? 'var(--g)' : 'var(--red)'}">${m.collected || m.spent ? money(m.collected - m.spent) : '–'}</td>
      </tr>`).join('')}
    </table></div>

    <h3>Profit by Job</h3>
    ${(() => {
      const costed = activeJobs.filter(j => jobCost(j) > 0);
      if (!costed.length) return '<div class="card mut">Add expenses inside a job to see its profit here.</div>';
      const tv = costed.reduce((s, j) => s + num(j.total), 0), tc = costed.reduce((s, j) => s + jobCost(j), 0);
      const byType = EXP_TYPES.map(t => [t, costed.flatMap(j => j.expenses).filter(e => e.type === t).reduce((s, e) => s + num(e.amount), 0)]).filter(x => x[1]);
      return `<div class="stats">
          <div class="stat"><b>${money(tc)}</b><span>Total Cost</span></div>
          <div class="stat"><b style="color:${tv - tc >= 0 ? 'var(--g)' : 'var(--red)'}">${money(tv - tc)}</b><span>Profit (${pctOf(tv - tc, tv)}%)</span></div>
        </div>
        <div class="card"><table>${byType.map(([t, a]) => `<tr><td style="width:90px">${t}</td>
          <td><div class="bar-bg"><div class="bar-fill" style="width:${pctOf(a, tc)}%"></div></div></td><td class="n">${money(a)}</td></tr>`).join('')}</table></div>
        <div style="overflow-x:auto"><table>
          <tr><th>Job</th><th class="n">Value</th><th class="n">Cost</th><th class="n">Profit</th><th class="n">%</th></tr>
          ${costed.sort((a, b) => jobProfit(b) - jobProfit(a)).map(j => `<tr class="click" onclick="go('jobs');editJob('${j.id}')">
            <td>${esc(j.client.name)} <span class="mut">J-${j.no}</span></td><td class="n">${money(j.total)}</td><td class="n">${money(jobCost(j))}</td>
            <td class="n" style="color:${jobProfit(j) >= 0 ? 'var(--g)' : 'var(--red)'}"><b>${money(jobProfit(j))}</b></td><td class="n">${pctOf(jobProfit(j), num(j.total))}%</td></tr>`).join('')}
        </table></div>`;
    })()}

    <h3>Site Visits Funnel</h3>
    <div class="card"><table>
      ${funnel.map(f => `<tr>
        <td style="text-transform:capitalize;width:90px">${f.s}</td>
        <td class="n" style="width:40px"><b>${f.n}</b></td>
        <td><div class="bar-bg"><div class="bar-fill" style="width:${f.pct}%"></div></div></td>
        <td class="n mut" style="width:40px">${f.pct}%</td>
      </tr>`).join('')}
    </table></div>

    <h3>Outstanding Balances</h3>
    ${pending.length ? pending.map(({ j, bal }) => `<div class="card click" onclick="go('jobs');editJob('${j.id}')">
      <div class="row"><span>${esc(j.client.name)} <span class="mut">J-${j.no}</span></span><b style="color:var(--red)">${money(bal)}</b></div>
      <div class="mut">${badge(j.status)} · Total ${money(j.total)} · Paid ${money(jobPaid(j))}</div>
    </div>`).join('') : '<div class="card" style="color:var(--g)">✅ All balances cleared!</div>'}`;
}

// ---------- CRM ----------
function viewCRM() {
  const customers = [...buildCustomerMap().values()].sort((a, b) => a.name.localeCompare(b.name));
  renderList = () => {
    const list = customers.filter(c => !search || JSON.stringify(c).toLowerCase().includes(search.toLowerCase()));
    $('#list').innerHTML = list.length ? list.map(c => {
      const activeJobs = c.jobs.filter(j => j.status !== 'cancelled');
      const totalVal  = activeJobs.reduce((s, j) => s + num(j.total), 0);
      const totalPaid = activeJobs.reduce((s, j) => s + jobPaid(j), 0);
      const bal = totalVal - totalPaid;
      const balTag = bal > 0 ? `<b style="color:var(--red)">${money(bal)} due</b>`
                   : totalVal > 0  ? `<span style="color:var(--g)">✅ Cleared</span>` : '';
      return `<div class="card click" onclick="showCRMStatement('${esc(c.key)}')">
        <div class="row"><span class="big">${esc(c.name)}</span>${balTag}</div>
        <div class="mut">📞 ${esc(c.phone)}${c.address ? ' · ' + esc(c.address.split('\n')[0]) : ''}</div>
        <div class="mut">${c.visits.length} visit · ${c.quotes.length} quote · ${c.jobs.length} job
          ${totalVal ? ' · Value ' + money(totalVal) : ''}</div>
      </div>`;
    }).join('') : '<div class="empty">No customers yet</div>';
  };
  setTimeout(renderList);
  return `<h2>Customers / CRM</h2>${searchBox('Search name, phone, address…')}<div id="list"></div>`;
}

function showCRMStatement(key) {
  const c = buildCustomerMap().get(key);
  if (!c) return;
  const activeJobs  = c.jobs.filter(j => j.status !== 'cancelled');
  const totalVal    = activeJobs.reduce((s, j) => s + num(j.total), 0);
  const totalPaid   = activeJobs.reduce((s, j) => s + jobPaid(j), 0);
  const totalQuoted = c.quotes.reduce((s, q) => s + quoteTotal(q), 0);
  const bal = totalVal - totalPaid;
  const workerName = id => { const w = db.workers.find(x => x.id === id); return w ? w.name : id; };

  // Build unified chronological timeline
  const timeline = [
    ...c.visits.map(v => ({ kind: 'visit',  date: v.date  || '', obj: v })),
    ...c.quotes.map(q => ({ kind: 'quote',  date: q.date  || '', obj: q })),
    ...c.jobs  .map(j => ({ kind: 'job',    date: j.start || '', obj: j })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const renderEntry = ({ kind, date, obj }) => {
    if (kind === 'visit') {
      const v = obj;
      return `<div class="tl-entry">
        <div class="tl-dot tl-visit"></div>
        <div class="tl-card">
          <div class="tl-head">
            <span class="tl-type">📍 Site Visit</span>
            <span class="mut">${fmtDate(v.date)}${v.time ? ' ' + v.time : ''}</span>
            ${badge(v.status)}
            <button class="btn sm sec" onclick="closeModal();editVisit('${v.id}')">Edit</button>
          </div>
          ${v.service ? `<div class="mut">${esc(v.service)}${v.area ? ' · ' + v.area + ' sq.ft' : ''}</div>` : ''}
          ${v.address ? `<div class="mut">📍 ${esc(v.address)}</div>` : ''}
          ${v.notes   ? `<div class="mut" style="margin-top:4px">${esc(v.notes)}</div>` : ''}
          ${v.phone   ? `<div class="tl-actions">
            <a class="btn sm sec" href="tel:${esc(v.phone)}">📞 Call</a>
            <a class="btn sm sec" target="_blank" href="${waLink(v.phone,'Hi, following up on your flooring enquiry.\n\n' + db.settings.company + '\n📞 ' + db.settings.phone)}">💬 WhatsApp</a>
          </div>` : ''}
        </div>
      </div>`;
    }

    if (kind === 'quote') {
      const q = obj;
      const qt = quoteTotal(q);
      return `<div class="tl-entry">
        <div class="tl-dot tl-quote"></div>
        <div class="tl-card">
          <div class="tl-head">
            <span class="tl-type">🧾 Estimate</span>
            <b>Q-${q.no}</b>
            <span class="mut">${fmtDate(q.date)}</span>
            ${badge(q.status)}
            <b>${money(qt)}</b>
            <button class="btn sm sec" onclick="closeModal();editQuote('${q.id}')">Edit</button>
          </div>
          <table style="margin-top:8px;width:100%">
            <tr><th>Description</th><th class="n">Measurement</th><th class="n">Amount</th></tr>
            ${q.items.map(it => `<tr>
              <td>${esc(it.name)}</td>
              <td class="n mut">${esc(it.qty)} × ${esc(it.rate)}</td>
              <td class="n">${money(num(it.qty)*num(it.rate))}</td>
            </tr>`).join('')}
            ${num(q.discount) ? `<tr><td class="mut" colspan="2">Discount</td><td class="n mut">−${money(q.discount)}</td></tr>` : ''}
            <tr class="tl-total"><td colspan="2"><b>Total</b></td><td class="n"><b>${money(qt)}</b></td></tr>
          </table>
          ${(() => { const list = q.advances?.length ? q.advances : (q.advance && num(q.advance.amount) ? [q.advance] : []); return list.length ? `<div class="tl-adv">💰 Advance: ${list.map(a => `<b>${money(a.amount)}</b> · ${esc(a.mode)} · ${fmtDate(a.date)}`).join(' &nbsp;|&nbsp; ')} &nbsp;=&nbsp; <b>${money(list.reduce((s,a)=>s+num(a.amount),0))}</b></div>` : ''; })()}
          ${q.notes ? `<div class="mut" style="margin-top:6px">${esc(q.notes)}</div>` : ''}
        </div>
      </div>`;
    }

    if (kind === 'job') {
      const j = obj;
      const paid = jobPaid(j), jbal = j.total - paid;
      const pct  = j.total ? Math.min(100, Math.round(paid / j.total * 100)) : 0;
      return `<div class="tl-entry">
        <div class="tl-dot tl-job"></div>
        <div class="tl-card">
          <div class="tl-head">
            <span class="tl-type">🛠️ Job / Invoice</span>
            <b>J-${j.no}</b>
            <span class="mut">${fmtDate(j.start)}</span>
            ${badge(j.status)}
            <button class="btn sm sec" onclick="closeModal();go('jobs');editJob('${j.id}')">Edit</button>
          </div>
          <table style="margin-top:8px;width:100%">
            <tr><th>Description</th><th class="n">Measurement</th><th class="n">Amount</th></tr>
            ${j.items.map(it => `<tr>
              <td>${esc(it.name)}</td>
              <td class="n mut">${esc(it.qty)} × ${esc(it.rate)}</td>
              <td class="n">${money(num(it.qty)*num(it.rate))}</td>
            </tr>`).join('')}
            <tr class="tl-total"><td colspan="2"><b>Job Total</b></td><td class="n"><b>${money(j.total)}</b></td></tr>
          </table>
          ${j.workers.length ? `<div class="mut" style="margin-top:6px">👷 ${j.workers.map(workerName).join(', ')}</div>` : ''}
          <table style="margin-top:10px;width:100%">
            <tr><th>Payment Date</th><th>Mode</th><th>Note</th><th class="n">Amount</th></tr>
            ${j.payments.length ? j.payments.map(p => `<tr>
              <td>${fmtDate(p.date)}</td><td>${esc(p.mode)}</td><td>${esc(p.note)}</td>
              <td class="n">${money(p.amount)}</td>
            </tr>`).join('') : `<tr><td colspan="4" class="mut">No payments yet</td></tr>`}
          </table>
          <div style="margin-top:8px">
            <div style="background:#e8f5e9;border-radius:4px;height:8px"><div style="background:var(--g);height:8px;border-radius:4px;width:${pct}%"></div></div>
            <div class="row" style="margin-top:4px">
              <span class="mut">Paid ${money(paid)} of ${money(j.total)}</span>
              <b style="color:${jbal>0?'var(--red)':'var(--g)'}">${jbal>0?'Balance '+money(jbal):'✅ Fully paid'}</b>
            </div>
          </div>
          ${j.notes ? `<div class="mut" style="margin-top:6px">${esc(j.notes)}</div>` : ''}
        </div>
      </div>`;
    }
  };

  openModal(`
    <div class="row" style="margin-bottom:8px">
      <h2 style="margin:0">${esc(c.name)}</h2>
      <div style="display:flex;gap:6px">
        <button class="btn sm sec" onclick="printCRMStatement('${esc(key)}')">🖨️ Print</button>
        <button class="btn sm sec" onclick="closeModal()">✕</button>
      </div>
    </div>
    <div class="mut" style="margin-bottom:12px">📞 ${esc(c.phone)}${c.address ? ' · 📍 ' + esc(c.address.split('\n')[0]) : ''}</div>
    <div class="stats" style="margin-bottom:16px">
      <div class="stat"><b>${money(totalQuoted)}</b>Estimated</div>
      <div class="stat"><b>${money(totalVal)}</b>Job value</div>
      <div class="stat"><b>${money(totalPaid)}</b>Collected</div>
      <div class="stat" style="${bal>0?'border-color:var(--red)':''}">
        <b style="color:${bal>0?'var(--red)':'var(--g)'}">${money(bal)}</b>Balance
      </div>
    </div>
    <div class="timeline">
      ${timeline.length ? timeline.map(renderEntry).join('') : '<div class="empty">No records yet</div>'}
    </div>
  `);
}

function printCRMStatement(key) {
  const c = buildCustomerMap().get(key);
  if (!c) return;
  const s = db.settings;
  const activeJobs = c.jobs.filter(j => j.status !== 'cancelled');
  const totalVal  = activeJobs.reduce((s, j) => s + num(j.total), 0);
  const totalPaid = activeJobs.reduce((s, j) => s + jobPaid(j), 0);
  const bal = totalVal - totalPaid;
  const workerName = id => { const w = db.workers.find(x => x.id === id); return w ? w.name : ''; };

  $('#print').innerHTML = `<div class="doc">
    <div class="hd">
      <div class="logo"><b>X-CITE</b> FLOORING</div>
      <div class="tag">${esc(s.tagline)}</div>
      <div class="ph">${esc(s.phone)}</div>
    </div>
    <div class="title">CUSTOMER STATEMENT</div>
    <table style="margin-bottom:14px;border:none"><tr>
      <td style="border:none"><b>${esc(c.name)}</b><br>${esc(c.phone)}${c.address ? '<br>' + esc(c.address) : ''}</td>
      <td style="border:none;text-align:right">Date: ${fmtDate(today())}</td>
    </tr></table>
    <table style="margin-bottom:12px">
      <tr><th>Total Job Value</th><th class="n">${money(totalVal)}</th></tr>
      <tr><th>Total Collected</th><th class="n">${money(totalPaid)}</th></tr>
      <tr class="totrow"><th>Balance Due</th><th class="n">${money(bal)}</th></tr>
    </table>
    ${c.jobs.map(j => {
      const paid = jobPaid(j), jbal = j.total - paid;
      return `<h3 style="margin:16px 0 6px;font-size:14px">Job J-${j.no} · ${fmtDate(j.start)} · ${j.status}</h3>
      ${j.workers.length ? `<p style="margin:0 0 6px;font-size:12px;color:#555">Workers: ${j.workers.map(workerName).join(', ')}</p>` : ''}
      <table>
        <tr><th>#</th><th>Description</th><th class="n">Measurement</th><th class="n">Amount (₹)</th></tr>
        ${j.items.map((it, i) => `<tr><td>${i+1}</td><td>${esc(it.name)}</td><td class="n">${esc(it.qty)} × ${esc(it.rate)}</td><td class="n">${money(num(it.qty)*num(it.rate))}</td></tr>`).join('')}
        <tr class="totrow"><td colspan="3" class="n">Job Total</td><td class="n">${money(j.total)}</td></tr>
      </table>
      <table style="margin-top:6px">
        <tr><th>Payment Date</th><th>Mode</th><th>Note</th><th class="n">Amount</th></tr>
        ${j.payments.map(p => `<tr><td>${fmtDate(p.date)}</td><td>${esc(p.mode)}</td><td>${esc(p.note)}</td><td class="n">${money(p.amount)}</td></tr>`).join('')}
        <tr class="totrow"><td colspan="3" class="n">Balance</td><td class="n">${money(jbal)}</td></tr>
      </table>`;
    }).join('')}
    <div class="note">${esc(s.terms).replace(/\n/g,'<br>')}</div>
    <div class="sign">For ${esc(s.company)}<br><br><br>Authorised Signatory</div>
  </div>`;
  setTimeout(() => window.print(), 100);
}

// ---------- Settings & backup ----------
function viewSettings() {
  const s = db.settings;
  return `<h2>Settings</h2>
    <form id="sf" class="card" onsubmit="event.preventDefault();saveSettings(this)">
      <label>Company name</label><input name="company" value="${esc(s.company)}">
      <label>Tagline</label><input name="tagline" value="${esc(s.tagline)}">
      <div class="grid2">
        <div><label>Phone</label><input name="phone" value="${esc(s.phone)}"></div>
        <div><label>Advance required (₹)</label><input name="advance" type="number" value="${esc(s.advance)}"></div>
      </div>
      <label>Terms (printed on quotes & invoices)</label><textarea name="terms" rows="4">${esc(s.terms)}</textarea>
      <div class="btns"><button class="btn">Save settings</button></div>
    </form>
    <h3>🔐 Login Credentials</h3>
    <div class="card">
      <div class="grid2">
        <div><label>Username</label><input name="username" value="${esc(s.username||'admin')}"></div>
        <div><label>New password <span class="mut">(blank = keep current)</span></label><input name="password" type="password" placeholder="••••••••" autocomplete="new-password"></div>
      </div>
      <div class="btns" style="margin-top:14px"><button class="btn" onclick="event.preventDefault();saveSettings(document.getElementById('sf'))">Save all settings</button></div>
    </div>
    <h3>☁️ Cloud Sync (Supabase)</h3>
    <div class="card">
      <div class="row" style="margin-bottom:10px">
        <span>${syncState === 'ok' ? '✅ Synced' : syncState === 'syncing' ? '🔄 Syncing…' : syncState === 'error' ? '⚠️ Sync failed — working offline' : '⏳ Connecting…'}
          ${lastSyncTime ? `<span class="mut"> · ${lastSyncTime.toLocaleTimeString('en-IN')}</span>` : ''}</span>
        <button class="btn sm sec" onclick="cloudLoad()">🔄 Sync now</button>
      </div>
      <div class="mut" style="font-size:12px">All data auto-syncs to Supabase on every change. Use local backup below as extra safety.</div>
    </div>
    <h3>💾 Local Backup</h3>
    <div class="card">
      <p class="mut">Download a full backup file. Restore it on any device to migrate all data.</p>
      <div class="btns">
        <button class="btn sec" onclick="exportData()">⬇️ Download backup</button>
        <label class="btn sec" style="margin:0;color:var(--g);font-size:14px">⬆️ Restore from file<input type="file" accept=".json" style="display:none" onchange="importData(this.files[0])"></label>
        <button class="btn red" onclick="resetRates()">Reset rate card</button>
      </div>
    </div>`;
}
function saveSettings(f) {
  const data = formData(f);
  if (!data.password) delete data.password; // keep existing if blank
  Object.assign(db.settings, data);
  db.settings.advance = num(db.settings.advance);
  save(); alert('Settings saved');
}
function exportData() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }));
  a.download = `xcite-backup-${today()}.json`; a.click();
}
function importData(file) {
  if (!file) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result);
      if (!d.rates || !d.quotes) throw new Error();
      if (!confirm('Replace all current data with this backup?')) return;
      db = d; save(); render(); alert('Backup restored');
    } catch (e) { alert('Not a valid backup file'); }
  };
  rd.readAsText(file);
}
function resetRates() {
  if (!confirm('Replace the rate card with the original PDF rates?')) return;
  db.rates = DEFAULT_RATES.map(([category, name, rate]) => ({ id: uid(), category, name, rate, unit: name.includes('rft') ? 'rft' : 'sq.ft' }));
  save(); render();
}

// ---------- Printable quote / invoice ----------
function printDoc(type, id) {
  const s = db.settings;
  const isQ = type === 'quote';
  const d = isQ ? byId('quotes', id) : byId('jobs', id);
  const sub = itemsTotal(d.items);
  const total = isQ ? quoteTotal(d) : d.total;
  const paid = isQ ? 0 : jobPaid(d);
  $('#print').innerHTML = `<div class="doc">
    <div class="hd">
      <div class="logo"><b>X-CITE</b> FLOORING</div>
      <div class="tag">${esc(s.tagline)}</div>
      <div class="ph">${esc(s.phone)}</div>
    </div>
    <div class="title">${isQ ? 'QUOTATION / ESTIMATE' : 'INVOICE'}</div>
    <table style="margin-bottom:14px;border:none"><tr>
      <td style="width:60%;border:none"><b>To:</b><br>${esc(d.client.name)}<br>${esc(d.client.phone)}${d.client.address ? '<br>' + esc(d.client.address).replace(/\n/g, '<br>') : ''}</td>
      <td style="border:none;text-align:right"><b>${isQ ? 'Q-' + d.no : 'INV-' + d.no}</b><br>${fmtDate(isQ ? d.date : today())}</td>
    </tr></table>
    <table>
      <tr><th>#</th><th>Description</th><th class="n">Measurement</th><th class="n">Amount (₹)</th></tr>
      ${d.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.name)}</td>
        <td class="n">${esc(it.qty)} × ${esc(it.rate)}</td>
        <td class="n">${money(num(it.qty) * num(it.rate))}</td></tr>`).join('')}
      <tr><td colspan="3" class="n">Subtotal</td><td class="n">${money(sub)}</td></tr>
      ${num(d.discount) ? `<tr><td colspan="3" class="n">Discount</td><td class="n">-${money(d.discount)}</td></tr>` : ''}
      ${!isQ && total !== sub - num(d.discount) ? `<tr class="totrow"><td colspan="3" class="n">Adjusted Total</td><td class="n">${money(total)}</td></tr>` : ''}
      <tr class="totrow"><td colspan="3" class="n">Total</td><td class="n">${money(total)}</td></tr>
      ${isQ ? (() => { const list = d.advances?.length ? d.advances : (d.advance && num(d.advance.amount) ? [d.advance] : []); const advTotal = list.reduce((s,a)=>s+num(a.amount),0); return advTotal ? list.map(a=>`<tr><td colspan="3" class="n">Advance (${esc(a.mode)} ${fmtDate(a.date)})</td><td class="n">${money(a.amount)}</td></tr>`).join('') + `<tr class="totrow"><td colspan="3" class="n">Balance Due</td><td class="n">${money(total-advTotal)}</td></tr>` : ''; })() : ''}
      ${!isQ ? `<tr><td colspan="3" class="n">Received</td><td class="n">${money(paid)}</td></tr>
        <tr class="totrow"><td colspan="3" class="n">Balance Due</td><td class="n">${money(total - paid)}</td></tr>` : ''}
    </table>
    ${d.notes ? `<p>${esc(d.notes).replace(/\n/g, '<br>')}</p>` : ''}
    <div class="note">Note: ${esc(s.terms).replace(/\n/g, '<br>')}</div>
    <div class="sign">For ${esc(s.company)}<br><br><br>Authorised Signatory</div>
  </div>`;
  setTimeout(() => window.print(), 100);
}

// ---------- Auth ----------
function checkAuth() {
  if (sessionStorage.getItem('xcite-auth')) {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    return true;
  }
  document.getElementById('app').classList.add('hidden');
  setTimeout(() => document.getElementById('lu')?.focus(), 150);
  return false;
}
function doLogin() {
  const user = (document.getElementById('lu').value || '').trim();
  const pass = document.getElementById('lp').value || '';
  const s = db.settings;
  if (user === (s.username || 'admin') && pass === (s.password || 'xcite2024')) {
    sessionStorage.setItem('xcite-auth', '1');
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    render(); cloudLoad();
  } else {
    document.getElementById('lerr').textContent = 'Incorrect username or password';
    document.getElementById('lp').value = '';
    document.getElementById('lp').focus();
  }
}
function doLogout() {
  if (!confirm('Sign out of X-Cite Flooring?')) return;
  sessionStorage.removeItem('xcite-auth');
  document.getElementById('login-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
  document.getElementById('lu').value = '';
  document.getElementById('lp').value = '';
  document.getElementById('lerr').textContent = '';
  document.getElementById('lu').focus();
}
function doDemo() {
  sessionStorage.setItem('xcite-auth', 'demo');
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  render(); cloudLoad();
}
function togglePass() {
  const inp = document.getElementById('lp');
  const icon = document.getElementById('eye-icon');
  if (inp.type === 'password') { inp.type = 'text'; icon.className = 'ri-eye-off-line'; }
  else { inp.type = 'password'; icon.className = 'ri-eye-line'; }
}

// ---------- Start ----------
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
initSB();
if (checkAuth()) { render(); cloudLoad(); }
