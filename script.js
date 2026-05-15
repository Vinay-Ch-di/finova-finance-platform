/**
 * FINOVA — Personal Finance Tracker
 * script.js — All app logic
 */

'use strict';

/* ═══════════════════════════════════════════
   CONSTANTS & CONFIG
═══════════════════════════════════════════ */
const STORAGE_KEYS = {
  USER:         'finova_user',
  TRANSACTIONS: 'finova_transactions',
  BUDGET:       'finova_budget',
  SETTINGS:     'finova_settings',
  GOALS:        'finova_goals',
  SESSION:      'finova_session',
};

const CATEGORIES = [
  { id: 'food',       label: 'Food & Dining',  icon: '🍔', color: '#F97316' },
  { id: 'travel',     label: 'Travel',          icon: '✈️',  color: '#3B82F6' },
  { id: 'bills',      label: 'Bills & Utilities',icon: '💡', color: '#8B5CF6' },
  { id: 'shopping',   label: 'Shopping',        icon: '🛍️',  color: '#EC4899' },
  { id: 'health',     label: 'Health',          icon: '💊',  color: '#EF4444' },
  { id: 'education',  label: 'Education',       icon: '📚',  color: '#0EA5E9' },
  { id: 'entertain',  label: 'Entertainment',   icon: '🎬',  color: '#A855F7' },
  { id: 'salary',     label: 'Salary',          icon: '💼',  color: '#059669' },
  { id: 'freelance',  label: 'Freelance',       icon: '💻',  color: '#06B6D4' },
  { id: 'investment', label: 'Investment',      icon: '📈',  color: '#10B981' },
  { id: 'gift',       label: 'Gift',            icon: '🎁',  color: '#F59E0B' },
  { id: 'other',      label: 'Other',           icon: '📦',  color: '#6B7280' },
];

const CURRENCIES = [
  { code: '₹', name: 'INR - Indian Rupee' },
  { code: '$', name: 'USD - US Dollar' },
  { code: '€', name: 'EUR - Euro' },
  { code: '£', name: 'GBP - British Pound' },
  { code: '¥', name: 'JPY - Japanese Yen' },
  { code: '₩', name: 'KRW - Korean Won' },
  { code: 'A$', name: 'AUD - Australian Dollar' },
];

/* Chart color palette */
const CHART_COLORS = [
  '#059669','#3B82F6','#8B5CF6','#F97316','#EC4899',
  '#EF4444','#0EA5E9','#A855F7','#F59E0B','#06B6D4','#10B981','#6B7280'
];

/* ═══════════════════════════════════════════
   APP STATE
═══════════════════════════════════════════ */
let AppState = {
  currentSection: 'dashboard',
  transactions:   [],
  budget:         { monthly: 0, categories: {} },
  settings:       { currency: '₹', darkMode: false },
  user:           null,
  goals:          [],
  charts:         {},         // stores Chart.js instances
  editingTxnId:   null,       // id of transaction being edited
  txnFilter:      { type: 'all', category: 'all', search: '', month: '' },
};

/* ═══════════════════════════════════════════
   STORAGE HELPERS
═══════════════════════════════════════════ */
const Store = {
  get:    (key)      => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set:    (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch(e) { console.error('Storage error', e); } },
  remove: (key)      => localStorage.removeItem(key),
  clear:  ()         => Object.values(STORAGE_KEYS).forEach(k => localStorage.removeItem(k)),
};

/* ═══════════════════════════════════════════
   AUTH
═══════════════════════════════════════════ */
const Auth = {
  /** Returns true if valid session exists */
  isLoggedIn() {
    const session = Store.get(STORAGE_KEYS.SESSION);
    return session && session.expires > Date.now();
  },

  /** Try login. Returns true on success. */
  login(username, password, remember) {
    const users = Store.get(STORAGE_KEYS.USER) || [];
    // Check for existing user
    const user = users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === btoa(password));
    if (!user) return false;
    const expiry = remember ? Date.now() + 30 * 24 * 60 * 60 * 1000 : Date.now() + 8 * 60 * 60 * 1000;
    Store.set(STORAGE_KEYS.SESSION, { username: user.username, expires: expiry });
    return true;
  },

  /** Register new user */
  register(username, password) {
    const users = Store.get(STORAGE_KEYS.USER) || [];
    if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) return false;
    users.push({ username, password: btoa(password), createdAt: Date.now() });
    Store.set(STORAGE_KEYS.USER, users);
    return true;
  },

  /** Get current logged-in username */
  currentUser() {
    const session = Store.get(STORAGE_KEYS.SESSION);
    return session ? session.username : null;
  },

  logout() {
    Store.remove(STORAGE_KEYS.SESSION);
    window.location.href = 'index.html';
  },
};

/* ═══════════════════════════════════════════
   TRANSACTION MANAGER
═══════════════════════════════════════════ */
const Txns = {
  load() {
    AppState.transactions = Store.get(STORAGE_KEYS.TRANSACTIONS) || [];
  },

  save() {
    Store.set(STORAGE_KEYS.TRANSACTIONS, AppState.transactions);
  },

  add(data) {
    const txn = {
      id:        'txn_' + Date.now() + '_' + Math.random().toString(36).slice(2,7),
      amount:    parseFloat(data.amount),
      type:      data.type,       // 'income' | 'expense'
      category:  data.category,
      date:      data.date,
      notes:     data.notes || '',
      createdAt: Date.now(),
    };
    AppState.transactions.unshift(txn);
    this.save();
    return txn;
  },

  update(id, data) {
    const idx = AppState.transactions.findIndex(t => t.id === id);
    if (idx === -1) return false;
    AppState.transactions[idx] = {
      ...AppState.transactions[idx],
      amount:   parseFloat(data.amount),
      type:     data.type,
      category: data.category,
      date:     data.date,
      notes:    data.notes || '',
      updatedAt: Date.now(),
    };
    this.save();
    return true;
  },

  delete(id) {
    AppState.transactions = AppState.transactions.filter(t => t.id !== id);
    this.save();
  },

  /** Filtered list based on AppState.txnFilter */
  filtered() {
    let list = [...AppState.transactions];
    const f = AppState.txnFilter;

    if (f.type !== 'all')     list = list.filter(t => t.type === f.type);
    if (f.category !== 'all') list = list.filter(t => t.category === f.category);
    if (f.month)              list = list.filter(t => t.date && t.date.startsWith(f.month));
    if (f.search) {
      const q = f.search.toLowerCase();
      list = list.filter(t =>
        (t.notes && t.notes.toLowerCase().includes(q)) ||
        catLabel(t.category).toLowerCase().includes(q) ||
        String(t.amount).includes(q)
      );
    }
    return list;
  },

  /** Stats for current month */
  monthStats() {
    const now   = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    const txns  = AppState.transactions.filter(t => t.date && t.date.startsWith(month));
    const income  = txns.filter(t => t.type === 'income').reduce((s,t) => s + t.amount, 0);
    const expense = txns.filter(t => t.type === 'expense').reduce((s,t) => s + t.amount, 0);
    return { income, expense, balance: income - expense };
  },

  /** All-time stats */
  allStats() {
    const income  = AppState.transactions.filter(t => t.type === 'income').reduce((s,t) => s + t.amount, 0);
    const expense = AppState.transactions.filter(t => t.type === 'expense').reduce((s,t) => s + t.amount, 0);
    return { income, expense, balance: income - expense };
  },

  /** Category breakdown for expenses */
  categoryBreakdown() {
    const expenses = AppState.transactions.filter(t => t.type === 'expense');
    const map = {};
    expenses.forEach(t => { map[t.category] = (map[t.category] || 0) + t.amount; });
    return Object.entries(map).sort((a,b) => b[1]-a[1]);
  },

  /** Monthly income & expense for last 6 months */
  monthlyTrend() {
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d    = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key  = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      const label = d.toLocaleDateString('en', { month: 'short', year: '2-digit' });
      const txns  = AppState.transactions.filter(t => t.date && t.date.startsWith(key));
      months.push({
        label,
        income:  txns.filter(t => t.type==='income').reduce((s,t)=>s+t.amount,0),
        expense: txns.filter(t => t.type==='expense').reduce((s,t)=>s+t.amount,0),
      });
    }
    return months;
  },
};

/* ═══════════════════════════════════════════
   BUDGET MANAGER
═══════════════════════════════════════════ */
const Budget = {
  load() {
    AppState.budget = Store.get(STORAGE_KEYS.BUDGET) || { monthly: 0, categories: {} };
  },
  save() {
    Store.set(STORAGE_KEYS.BUDGET, AppState.budget);
  },
  setMonthly(amount) {
    AppState.budget.monthly = parseFloat(amount) || 0;
    this.save();
  },
  setCatBudget(cat, amount) {
    AppState.budget.categories[cat] = parseFloat(amount) || 0;
    this.save();
  },

  /** Expenses this month */
  monthExpenses() {
    const now   = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    return AppState.transactions
      .filter(t => t.type === 'expense' && t.date && t.date.startsWith(month))
      .reduce((s,t) => s + t.amount, 0);
  },

  /** Per-category expenses this month */
  catExpenses() {
    const now   = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    const map   = {};
    AppState.transactions
      .filter(t => t.type === 'expense' && t.date && t.date.startsWith(month))
      .forEach(t => { map[t.category] = (map[t.category]||0) + t.amount; });
    return map;
  },
};

/* ═══════════════════════════════════════════
   GOALS MANAGER
═══════════════════════════════════════════ */
const Goals = {
  load() {
    AppState.goals = Store.get(STORAGE_KEYS.GOALS) || [];
  },
  save() {
    Store.set(STORAGE_KEYS.GOALS, AppState.goals);
  },
  add(data) {
    const goal = {
      id:      'goal_' + Date.now(),
      name:    data.name,
      target:  parseFloat(data.target),
      current: parseFloat(data.current) || 0,
      icon:    data.icon || '💰',
      date:    data.date || null,
      createdAt: Date.now(),
    };
    AppState.goals.push(goal);
    this.save();
    return goal;
  },
  update(id, amount) {
    const goal = AppState.goals.find(g => g.id === id);
    if (goal) {
      goal.current += parseFloat(amount);
      this.save();
    }
  },
  delete(id) {
    AppState.goals = AppState.goals.filter(g => g.id !== id);
    this.save();
  }
};

/* ═══════════════════════════════════════════
   SETTINGS
═══════════════════════════════════════════ */
const Settings = {
  load() {
    AppState.settings = Store.get(STORAGE_KEYS.SETTINGS) || { currency: '₹', darkMode: false };
  },
  save() {
    Store.set(STORAGE_KEYS.SETTINGS, AppState.settings);
  },
  setCurrency(c) { AppState.settings.currency = c; this.save(); },
  setDarkMode(v) {
    AppState.settings.darkMode = v;
    document.documentElement.setAttribute('data-theme', v ? 'dark' : '');
    this.save();
  },
};

/* ═══════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════ */
const fmt = {
  money: (n) => `${AppState.settings.currency}${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  date:  (d) => d ? new Date(d).toLocaleDateString('en', { day:'numeric', month:'short', year:'numeric' }) : '—',
  monthYear: (d) => d ? new Date(d).toLocaleDateString('en', { month:'long', year:'numeric' }) : '—',
};

function catMeta(id)   { return CATEGORIES.find(c => c.id === id) || CATEGORIES[CATEGORIES.length-1]; }
function catLabel(id)  { return catMeta(id).label; }
function catIcon(id)   { return catMeta(id).icon; }
function catColor(id)  { return catMeta(id).color; }

function el(id) { return document.getElementById(id); }

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function currentMonthISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
}

/* ═══════════════════════════════════════════
   TOAST NOTIFICATIONS
═══════════════════════════════════════════ */
function showToast(msg, type = 'success', title = '') {
  const icons = { success:'fa-circle-check', error:'fa-circle-xmark', warning:'fa-triangle-exclamation', info:'fa-circle-info' };
  const container = el('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fa-solid ${icons[type] || icons.info} toast-icon"></i>
    <div class="toast-text">
      ${title ? `<div class="toast-title">${title}</div>` : ''}
      <div>${msg}</div>
    </div>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast-removing');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

/* ═══════════════════════════════════════════
   MODAL
═══════════════════════════════════════════ */
function openModal(id)  { const m = el(id); if(m) m.classList.add('open'); }
function closeModal(id) { const m = el(id); if(m) m.classList.remove('open'); }

/* Close modals clicking overlay */
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
    AppState.editingTxnId = null;
    resetTxnForm();
  }
});

/* ═══════════════════════════════════════════
   SECTION NAVIGATION
═══════════════════════════════════════════ */
function showSection(name) {
  // Update nav items
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.toggle('active', n.dataset.section === name);
  });

  // Update sections
  document.querySelectorAll('.section').forEach(s => {
    s.classList.toggle('active', s.id === `section-${name}`);
  });

  // Update topbar title
  const titles = { dashboard:'Dashboard', transactions:'Transactions', budget:'Budget Planner', reports:'Reports', profile:'Profile', goals:'Savings Goals', ai:'AI Advisor' };
  const titleEl = el('topbarTitle');
  if (titleEl) titleEl.textContent = titles[name] || name;

  AppState.currentSection = name;

  // Render section content
  if (name === 'dashboard')    renderDashboard();
  if (name === 'transactions') renderTransactions();
  if (name === 'budget')       renderBudget();
  if (name === 'reports')      renderReports();
  if (name === 'profile')      renderProfile();
  if (name === 'goals')        renderGoals();

  if (name === 'ai') {
    if (!AIKey.exists()) {
      el('aiKeyBanner')?.classList.add('show');
    } else {
      el('aiKeyBanner')?.classList.remove('show');
    }
  }

  // Close mobile sidebar
  if (window.innerWidth <= 768) closeMobileSidebar();
}

/* ═══════════════════════════════════════════
   SIDEBAR (MOBILE)
═══════════════════════════════════════════ */
function openMobileSidebar() {
  document.querySelector('.sidebar')?.classList.add('open');
  document.querySelector('.mobile-nav-overlay')?.classList.add('open');
}
function closeMobileSidebar() {
  document.querySelector('.sidebar')?.classList.remove('open');
  document.querySelector('.mobile-nav-overlay')?.classList.remove('open');
}

/* ═══════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════ */
function renderDashboard() {
  const stats = Txns.allStats();
  const month = Txns.monthStats();
  const currency = AppState.settings.currency;

  /* Stat cards */
  setText('statBalance',  fmt.money(stats.balance));
  setText('statIncome',   fmt.money(stats.income));
  setText('statExpense',  fmt.money(stats.expense));

  const saved = stats.income > 0 ? ((stats.income - stats.expense) / stats.income * 100).toFixed(0) : 0;
  setText('statSavings', `${saved}%`);

  /* Month label */
  setText('dashMonthLabel', new Date().toLocaleDateString('en', { month: 'long', year: 'numeric' }));

  /* Month stats */
  setText('monthIncome',  fmt.money(month.income));
  setText('monthExpense', fmt.money(month.expense));
  setText('monthBalance', fmt.money(month.balance));

  /* Recent transactions */
  renderRecentTxns();

  /* Dashboard chart (monthly trend) */
  renderDashChart();
}

function renderRecentTxns() {
  const container = el('recentTxns');
  if (!container) return;
  const recent = AppState.transactions.slice(0, 6);
  if (recent.length === 0) {
    container.innerHTML = emptyState('fa-receipt', 'No Transactions Yet', 'Add your first income or expense to get started.');
    return;
  }
  container.innerHTML = recent.map(txnRowHtml).join('');
}

function txnRowHtml(t) {
  const cat = catMeta(t.category);
  const sign = t.type === 'income' ? '+' : '-';
  return `
    <div class="transaction-item">
      <div class="txn-cat-icon" style="background:${cat.color}22;font-size:20px">${cat.icon}</div>
      <div class="txn-info">
        <div class="txn-name">${cat.label}${t.notes ? ` — ${escHtml(t.notes.slice(0,30))}` : ''}</div>
        <div class="txn-meta">${fmt.date(t.date)}</div>
      </div>
      <div class="txn-amount ${t.type}">${sign}${fmt.money(t.amount)}</div>
    </div>`;
}

function renderDashChart() {
  const ctx = el('dashChart');
  if (!ctx) return;
  const data = Txns.monthlyTrend();

  if (AppState.charts.dash) AppState.charts.dash.destroy();

  AppState.charts.dash = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: data.map(d => d.label),
      datasets: [
        {
          label: 'Income',
          data: data.map(d => d.income),
          backgroundColor: 'rgba(5,150,105,0.75)',
          borderRadius: 6,
          borderSkipped: false,
        },
        {
          label: 'Expenses',
          data: data.map(d => d.expense),
          backgroundColor: 'rgba(239,68,68,0.7)',
          borderRadius: 6,
          borderSkipped: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: getCSSVar('--text-muted'), font: { family: 'Plus Jakarta Sans', size: 11 } } },
        y: { grid: { color: getCSSVar('--divider') }, ticks: { color: getCSSVar('--text-muted'), font: { family: 'Plus Jakarta Sans', size: 11 }, callback: v => `${AppState.settings.currency}${v>=1000?`${(v/1000).toFixed(0)}k`:v}` } },
      },
    },
  });
}

/* ═══════════════════════════════════════════
   TRANSACTIONS PAGE
═══════════════════════════════════════════ */
function renderTransactions() {
  const list = Txns.filtered();
  const container = el('txnList');
  if (!container) return;

  /* Update badge count */
  const badge = document.querySelector('.nav-item[data-section="transactions"] .nav-badge');
  if (badge) badge.textContent = AppState.transactions.length;

  if (list.length === 0) {
    container.innerHTML = `<div>${emptyState('fa-magnifying-glass', 'No Results', 'Try adjusting your filters or add new transactions.')}</div>`;
    return;
  }

  container.innerHTML = list.map(t => {
    const cat = catMeta(t.category);
    const sign = t.type === 'income' ? '+' : '-';
    return `
      <div class="txn-row" data-id="${t.id}">
        <div class="txn-cat-icon" style="background:${cat.color}22;font-size:18px;width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;">${cat.icon}</div>
        <div class="txn-info">
          <div class="txn-name">${cat.label}</div>
          <div class="txn-meta">${t.notes ? escHtml(t.notes.slice(0,40)) : ''} ${t.notes?'·':''} ${fmt.date(t.date)}</div>
        </div>
        <div class="txn-date-col" style="font-size:12px;color:var(--text-muted);">${fmt.date(t.date)}</div>
        <div class="txn-amount ${t.type}">${sign}${fmt.money(t.amount)}</div>
        <div class="txn-actions" style="display:flex;gap:6px;">
          <button class="btn-icon" onclick="editTxn('${t.id}')" title="Edit"><i class="fa-solid fa-pen-to-square fa-xs"></i></button>
          <button class="btn-icon danger" onclick="confirmDeleteTxn('${t.id}')" title="Delete"><i class="fa-solid fa-trash-can fa-xs"></i></button>
        </div>
      </div>`;
  }).join('');
}

/* ═══════════════════════════════════════════
   ADD / EDIT TRANSACTION MODAL
═══════════════════════════════════════════ */
function openAddTxnModal(prefillType = null) {
  AppState.editingTxnId = null;
  resetTxnForm();
  if (prefillType) setTxnType(prefillType);
  el('modalTitle').textContent = 'Add Transaction';
  el('txnDate').value = todayISO();
  openModal('txnModal');
}

function editTxn(id) {
  const t = AppState.transactions.find(x => x.id === id);
  if (!t) return;
  AppState.editingTxnId = id;

  el('modalTitle').textContent = 'Edit Transaction';
  el('txnAmount').value   = t.amount;
  el('txnCategory').value = t.category;
  el('txnDate').value     = t.date;
  el('txnNotes').value    = t.notes;
  setTxnType(t.type);
  openModal('txnModal');
}

function setTxnType(type) {
  el('txnType').value = type;
  document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`.type-btn.${type}`)?.classList.add('active');
}

function resetTxnForm() {
  const form = el('txnForm');
  if (form) form.reset();
  setTxnType('expense');
  el('txnDate').value = todayISO();
}

function saveTxn() {
  const amount   = parseFloat(el('txnAmount').value);
  const type     = el('txnType').value;
  const category = el('txnCategory').value;
  const date     = el('txnDate').value;
  const notes    = el('txnNotes').value.trim();

  // Validation
  if (!amount || amount <= 0) { showToast('Please enter a valid amount.', 'error'); return; }
  if (!category)              { showToast('Please select a category.', 'error'); return; }
  if (!date)                  { showToast('Please select a date.', 'error'); return; }

  if (AppState.editingTxnId) {
    Txns.update(AppState.editingTxnId, { amount, type, category, date, notes });
    showToast('Transaction updated!', 'success');
  } else {
    Txns.add({ amount, type, category, date, notes });
    showToast('Transaction added!', 'success');
  }

  closeModal('txnModal');
  AppState.editingTxnId = null;
  refreshAll();

  // Budget alert check
  if (type === 'expense') checkBudgetAlert();
}

function checkBudgetAlert() {
  const budget = AppState.budget.monthly;
  if (!budget) return;
  const spent  = Budget.monthExpenses();
  const pct    = spent / budget;
  if (pct >= 1)   showToast(`⚠️ You've exceeded your monthly budget of ${fmt.money(budget)}!`, 'error', 'Budget Exceeded');
  else if (pct >= 0.8) showToast(`You've used ${Math.round(pct*100)}% of your monthly budget.`, 'warning', 'Budget Warning');
}

/* ═══════════════════════════════════════════
   DELETE TRANSACTION
═══════════════════════════════════════════ */
function confirmDeleteTxn(id) {
  const t = AppState.transactions.find(x => x.id === id);
  if (!t) return;
  const cat = catMeta(t.category);
  el('confirmMsg').textContent = `Delete ${cat.label} transaction of ${fmt.money(t.amount)}?`;
  el('confirmDeleteBtn').onclick = () => { deleteTxn(id); closeModal('confirmModal'); };
  openModal('confirmModal');
}

function deleteTxn(id) {
  Txns.delete(id);
  showToast('Transaction deleted.', 'info');
  refreshAll();
}

/* ═══════════════════════════════════════════
   BUDGET PAGE
═══════════════════════════════════════════ */
function renderBudget() {
  const budget  = AppState.budget.monthly;
  const spent   = Budget.monthExpenses();
  const remaining = budget - spent;
  const pct     = budget ? Math.min(spent / budget, 1) : 0;

  /* Hero card */
  setText('budgetAmount', budget ? fmt.money(budget) : 'Not set');
  setText('budgetSpent',  fmt.money(spent));
  setText('budgetRemaining', remaining >= 0 ? fmt.money(remaining) : `-${fmt.money(Math.abs(remaining))}`);
  setText('budgetPct',  budget ? `${Math.round(pct*100)}% used` : 'Set a budget to track');

  const fill = el('budgetFill');
  if (fill) {
    fill.style.width = `${pct * 100}%`;
    fill.className   = 'progress-fill' + (pct >= 1 ? ' danger' : pct >= 0.8 ? ' warning' : '');
  }

  /* Budget form pre-fill */
  if (el('budgetInput')) el('budgetInput').value = budget || '';

  /* Category budgets */
  renderCatBudgets();
}

function renderCatBudgets() {
  const container = el('catBudgets');
  if (!container) return;
  const catExp = Budget.catExpenses();

  const expenseCats = CATEGORIES.filter(c => !['salary','freelance','investment'].includes(c.id));
  container.innerHTML = expenseCats.map(cat => {
    const catBudget = AppState.budget.categories[cat.id] || 0;
    const catSpent  = catExp[cat.id] || 0;
    const catPct    = catBudget ? Math.min(catSpent / catBudget, 1) : 0;
    const over      = catBudget && catSpent > catBudget;
    return `
      <div class="budget-cat-item">
        <div class="budget-cat-header">
          <div class="budget-cat-name">
            <span style="font-size:18px">${cat.icon}</span>
            ${cat.label}
          </div>
          <div class="budget-cat-amounts">
            <span>${fmt.money(catSpent)}</span>
            ${catBudget ? ` / ${fmt.money(catBudget)}` : ' / No limit'}
          </div>
        </div>
        ${catBudget ? `
        <div class="bar-track">
          <div class="bar-fill ${over?'over':catPct>=0.8?'warn':''}" style="width:${catPct*100}%"></div>
        </div>` : `
        <div style="display:flex;gap:8px;align-items:center;margin-top:8px;">
          <input type="number" class="dash-input" style="flex:1;padding:8px 12px;font-size:13px" placeholder="Set budget for this category..." min="0" id="catBudget_${cat.id}" value="${catBudget||''}">
          <button class="btn btn-primary btn-sm" onclick="saveCatBudget('${cat.id}')">Set</button>
        </div>`}
        ${catBudget ? `<div style="margin-top:8px;display:flex;gap:8px;align-items:center;"><input type="number" class="dash-input" style="flex:1;padding:8px 12px;font-size:13px" placeholder="Update budget..." min="0" id="catBudget_${cat.id}"><button class="btn btn-outline btn-sm" onclick="saveCatBudget('${cat.id}')">Update</button></div>` : ''}
      </div>`;
  }).join('');
}

function saveMonthlyBudget() {
  const val = parseFloat(el('budgetInput')?.value);
  if (!val || val <= 0) { showToast('Enter a valid budget amount.', 'error'); return; }
  Budget.setMonthly(val);
  showToast('Monthly budget saved!', 'success');
  renderBudget();
  checkBudgetAlert();
}

function saveCatBudget(catId) {
  const val = parseFloat(el(`catBudget_${catId}`)?.value);
  if (!val || val <= 0) { showToast('Enter a valid budget amount.', 'error'); return; }
  Budget.setCatBudget(catId, val);
  showToast(`Budget set for ${catLabel(catId)}!`, 'success');
  renderBudget();
}

/* ═══════════════════════════════════════════
   REPORTS PAGE
═══════════════════════════════════════════ */
function renderReports() {
  renderPieChart();
  renderBarChart();
  renderCompChart();
}

function renderPieChart() {
  const ctx = el('pieChart');
  if (!ctx) return;
  const breakdown = Txns.categoryBreakdown();

  if (AppState.charts.pie) AppState.charts.pie.destroy();

  if (breakdown.length === 0) {
    ctx.parentElement.innerHTML = emptyState('fa-chart-pie', 'No Expense Data', 'Add some expenses to see category breakdown.');
    return;
  }

  AppState.charts.pie = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: breakdown.map(([id]) => catLabel(id)),
      datasets: [{
        data:            breakdown.map(([,v]) => v),
        backgroundColor: breakdown.map(([id]) => catColor(id)),
        borderWidth: 2,
        borderColor: getCSSVar('--card'),
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { font: { family: 'Plus Jakarta Sans', size: 11 }, color: getCSSVar('--text-muted'), padding: 16 },
        },
        tooltip: {
          callbacks: {
            label: ctx => ` ${fmt.money(ctx.raw)}`,
          },
        },
      },
    },
  });
}

function renderBarChart() {
  const ctx = el('barChart');
  if (!ctx) return;
  const trend = Txns.monthlyTrend();

  if (AppState.charts.bar) AppState.charts.bar.destroy();

  AppState.charts.bar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: trend.map(d => d.label),
      datasets: [{
        label: 'Monthly Expenses',
        data: trend.map(d => d.expense),
        backgroundColor: trend.map(d => 'rgba(239,68,68,0.7)'),
        borderRadius: 6,
        borderSkipped: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { color: getCSSVar('--text-muted'), font: { family: 'Plus Jakarta Sans', size: 11 } } },
        y: { grid: { color: getCSSVar('--divider') }, ticks: { color: getCSSVar('--text-muted'), font: { family: 'Plus Jakarta Sans', size: 11 }, callback: v => `${AppState.settings.currency}${v>=1000?(v/1000).toFixed(0)+'k':v}` } },
      },
    },
  });
}

function renderCompChart() {
  const ctx = el('compChart');
  if (!ctx) return;
  const trend = Txns.monthlyTrend();

  if (AppState.charts.comp) AppState.charts.comp.destroy();

  AppState.charts.comp = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.map(d => d.label),
      datasets: [
        {
          label: 'Income',
          data: trend.map(d => d.income),
          borderColor: '#059669',
          backgroundColor: 'rgba(5,150,105,0.1)',
          fill: true,
          tension: 0.4,
          borderWidth: 2.5,
          pointBackgroundColor: '#059669',
          pointRadius: 4,
        },
        {
          label: 'Expenses',
          data: trend.map(d => d.expense),
          borderColor: '#EF4444',
          backgroundColor: 'rgba(239,68,68,0.08)',
          fill: true,
          tension: 0.4,
          borderWidth: 2.5,
          pointBackgroundColor: '#EF4444',
          pointRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { font: { family: 'Plus Jakarta Sans', size: 12 }, color: getCSSVar('--text-muted'), usePointStyle: true },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: getCSSVar('--text-muted'), font: { family: 'Plus Jakarta Sans', size: 11 } } },
        y: { grid: { color: getCSSVar('--divider') }, ticks: { color: getCSSVar('--text-muted'), font: { family: 'Plus Jakarta Sans', size: 11 }, callback: v => `${AppState.settings.currency}${v>=1000?(v/1000).toFixed(0)+'k':v}` } },
      },
    },
  });
}

/* ═══════════════════════════════════════════
   GOALS PAGE
═══════════════════════════════════════════ */
function renderGoals() {
  const container = el('goalsGrid');
  if (!container) return;

  if (AppState.goals.length === 0) {
    container.innerHTML = emptyState('fa-bullseye', 'No Goals Yet', 'Start saving for something special. Create your first goal!');
    return;
  }

  container.innerHTML = AppState.goals.map(g => {
    const pct = Math.min((g.current / g.target) * 100, 100);
    const remaining = g.target - g.current;
    return `
      <div class="card goal-card animate-fade" style="padding: 20px;">
        <div class="goal-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="goal-icon-circle" style="font-size: 24px; background: var(--bg-2); width: 48px; height: 48px; display: flex; align-items: center; justify-content: center; border-radius: 50%;">${g.icon}</div>
            <div class="goal-info">
              <div class="goal-name" style="font-weight: 700; font-size: 16px;">${escHtml(g.name)}</div>
              <div class="goal-target" style="font-size: 12px; color: var(--text-muted);">Target: ${fmt.money(g.target)}</div>
            </div>
          </div>
          <button class="btn-icon danger" onclick="confirmDeleteGoal('${g.id}')" title="Delete Goal"><i class="fa-solid fa-trash-can fa-xs"></i></button>
        </div>
        <div class="goal-progress-wrap" style="margin-bottom: 16px;">
          <div class="goal-progress-bar" style="background: var(--bg-2); height: 8px; border-radius: 4px; overflow: hidden; margin-bottom: 8px;">
            <div class="goal-progress-fill" style="width: ${pct}%; background: var(--primary); height: 100%; border-radius: 4px; transition: width 0.3s ease;"></div>
          </div>
          <div class="goal-progress-stats" style="display:flex; justify-content:space-between; font-size: 12px; color: var(--text-muted); font-weight: 600;">
            <span>${Math.round(pct)}%</span>
            <span>${fmt.money(g.current)} / ${fmt.money(g.target)}</span>
          </div>
        </div>
        <div class="goal-footer" style="display:flex; justify-content:space-between; align-items:center;">
          <div class="goal-remaining" style="font-size: 13px; font-weight: 600; color: ${remaining > 0 ? 'var(--text-muted)' : 'var(--success)'};">${remaining > 0 ? `Needs ${fmt.money(remaining)} more` : 'Goal Reached! 🎉'}</div>
          <button class="btn btn-primary btn-sm" onclick="openAddSavingsModal('${g.id}', '${escHtml(g.name).replace(/'/g, "\\'")}')">
            <i class="fa-solid fa-plus"></i> Add
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function openAddGoalModal() {
  el('goalForm').reset();
  el('goalModalTitle').textContent = 'Create Savings Goal';
  openModal('goalModal');
}

function saveGoal() {
  const name = el('goalName').value.trim();
  const target = parseFloat(el('goalTarget').value);
  const current = parseFloat(el('goalCurrent').value) || 0;
  const icon = el('goalIcon').value.trim();
  const date = el('goalDate').value;

  if (!name || isNaN(target) || target <= 0) {
    showToast('Please fill in all required fields.', 'error');
    return;
  }

  Goals.add({ name, target, current, icon, date });
  closeModal('goalModal');
  renderGoals();
  showToast('Savings goal created!', 'success');
}

function confirmDeleteGoal(id) {
  el('confirmMsg').textContent = 'Are you sure you want to delete this savings goal?';
  el('confirmDeleteBtn').onclick = () => {
    Goals.delete(id);
    closeModal('confirmModal');
    renderGoals();
    showToast('Goal deleted.', 'info');
  };
  openModal('confirmModal');
}

let activeGoalId = null;
function openAddSavingsModal(id, name) {
  activeGoalId = id;
  el('addSavingsGoalName').textContent = name;
  el('addSavingsAmount').value = '';
  openModal('addSavingsModal');
}

function confirmAddSavings() {
  const amount = parseFloat(el('addSavingsAmount').value);
  if (isNaN(amount) || amount <= 0) {
    showToast('Please enter a valid amount.', 'error');
    return;
  }

  Goals.update(activeGoalId, amount);
  closeModal('addSavingsModal');
  renderGoals();
  showToast('Savings updated!', 'success');
}

/* ═══════════════════════════════════════════
   PROFILE PAGE
═══════════════════════════════════════════ */
function renderProfile() {
  const user = Auth.currentUser();
  const initials = user ? user.slice(0,2).toUpperCase() : '?';

  setText('profileName', user || 'Unknown');
  setText('profileInitials', initials);
  setText('sidebarInitials', initials);
  setText('sidebarUsername', user || '');

  /* Stats */
  const stats = Txns.allStats();
  setText('profileTotalTxns',  AppState.transactions.length);
  setText('profileTotalIncome', fmt.money(stats.income));
  setText('profileTotalExpense', fmt.money(stats.expense));

  /* Dark mode toggle */
  const dmToggle = el('darkModeToggle');
  if (dmToggle) dmToggle.checked = AppState.settings.darkMode;

  /* Currency select */
  const currSel = el('currencySelect');
  if (currSel) currSel.value = AppState.settings.currency;

  /* AI Settings */
  if (typeof initAISettings === 'function') {
    initAISettings();
  }
}

/* ═══════════════════════════════════════════
   DARK MODE
═══════════════════════════════════════════ */
function toggleDarkMode(val) {
  Settings.setDarkMode(val);
  // Rebuild charts if visible
  const s = AppState.currentSection;
  if (s === 'dashboard')  renderDashChart();
  if (s === 'reports')    renderReports();
}

/* ═══════════════════════════════════════════
   EXPORT / IMPORT / RESET
═══════════════════════════════════════════ */
function exportData() {
  const data = {
    exportedAt:   new Date().toISOString(),
    currency:     AppState.settings.currency,
    transactions: AppState.transactions,
    budget:       AppState.budget,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `finova_export_${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Data exported successfully!', 'success');
}

function importData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      if (data.transactions) {
        AppState.transactions = data.transactions;
        Txns.save();
      }
      if (data.budget) {
        AppState.budget = data.budget;
        Budget.save();
      }
      showToast(`Imported ${data.transactions?.length || 0} transactions!`, 'success');
      refreshAll();
    } catch {
      showToast('Invalid file format.', 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

function confirmReset() {
  el('confirmMsg').textContent = 'This will permanently delete ALL transactions and budget data. This cannot be undone!';
  el('confirmDeleteBtn').onclick = () => {
    Store.remove(STORAGE_KEYS.TRANSACTIONS);
    Store.remove(STORAGE_KEYS.BUDGET);
    AppState.transactions = [];
    AppState.budget = { monthly: 0, categories: {} };
    closeModal('confirmModal');
    showToast('All data has been reset.', 'warning');
    refreshAll();
  };
  openModal('confirmModal');
}

/* ═══════════════════════════════════════════
   REFRESH ALL UI
═══════════════════════════════════════════ */
function refreshAll() {
  const s = AppState.currentSection;
  if (s === 'dashboard')    renderDashboard();
  if (s === 'transactions') renderTransactions();
  if (s === 'budget')       renderBudget();
  if (s === 'reports')      renderReports();
  if (s === 'profile')      renderProfile();
}

/* ═══════════════════════════════════════════
   MISC HELPERS
═══════════════════════════════════════════ */
function setText(id, val) { const e = el(id); if (e) e.textContent = val; }

function emptyState(icon, title, desc) {
  return `<div class="empty-state">
    <i class="fa-solid ${icon}"></i>
    <h3>${title}</h3>
    <p>${desc}</p>
  </div>`;
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function getCSSVar(v) {
  return getComputedStyle(document.documentElement).getPropertyValue(v).trim();
}

/* ═══════════════════════════════════════════
   POPULATE DROPDOWNS
═══════════════════════════════════════════ */
function populateCategoryDropdown() {
  const sel = el('txnCategory');
  if (!sel) return;
  sel.innerHTML = `<option value="">Select category...</option>` +
    CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${c.label}</option>`).join('');
}

function populateCurrencySelect() {
  const sel = el('currencySelect');
  if (!sel) return;
  sel.innerHTML = CURRENCIES.map(c => `<option value="${c.code}" ${c.code===AppState.settings.currency?'selected':''}>${c.code} — ${c.name.split(' - ')[1]}</option>`).join('');
}

function populateFilterSelects() {
  const catFilter = el('filterCategory');
  if (catFilter) {
    catFilter.innerHTML = `<option value="all">All Categories</option>` +
      CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${c.label}</option>`).join('');
  }
}

/* ═══════════════════════════════════════════
   LOGIN PAGE INIT
═══════════════════════════════════════════ */
function initLoginPage() {
  /* If already logged in, go to dashboard */
  if (Auth.isLoggedIn()) { window.location.href = 'dashboard.html'; return; }

  /* Seed demo user if no users exist */
  if (!(Store.get(STORAGE_KEYS.USER) || []).length) {
    Auth.register('demo', 'demo123');
  }

  const form          = el('loginForm');
  const errorEl       = el('loginError');
  const togglePw      = el('togglePw');
  const pwInput       = el('loginPassword');
  
  const toggleFormBtn = el('toggleFormBtn');
  const toggleFormText = el('toggleFormText');
  const formTitle     = el('formTitle');
  const formSubtitle  = el('formSubtitle');
  const submitBtn     = el('submitBtn');
  const googleBtn     = el('googleLoginBtn');

  let isSignUpMode = false;

  /* Toggle password visibility */
  if (togglePw && pwInput) {
    togglePw.addEventListener('click', () => {
      const isText = pwInput.type === 'text';
      pwInput.type = isText ? 'password' : 'text';
      togglePw.querySelector('i').className = `fa-solid ${isText ? 'fa-eye' : 'fa-eye-slash'}`;
    });
  }

  /* Toggle between Sign In and Sign Up */
  if (toggleFormBtn) {
    toggleFormBtn.addEventListener('click', () => {
      isSignUpMode = !isSignUpMode;
      if (isSignUpMode) {
        formTitle.textContent = 'Create an account';
        formSubtitle.textContent = 'Join FINOVA to manage your finances';
        submitBtn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Sign Up';
        toggleFormText.textContent = 'Already have an account?';
        toggleFormBtn.textContent = 'Sign in';
      } else {
        formTitle.textContent = 'Welcome back';
        formSubtitle.textContent = 'Sign in to manage your finances';
        submitBtn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i> Sign In';
        toggleFormText.textContent = "Don't have an account?";
        toggleFormBtn.textContent = 'Sign up';
      }
    });
  }

  /* Google Login Mock */
  if (googleBtn) {
    googleBtn.addEventListener('click', () => {
      window.location.href = 'google-login.html';
    });
  }

  if (form) {
    form.addEventListener('submit', e => {
      e.preventDefault();
      const username = el('loginUsername').value.trim();
      const password = el('loginPassword').value;
      const remember = el('rememberMe')?.checked;

      if (!username || !password) {
        showLoginError('Please enter username and password.');
        return;
      }

      if (isSignUpMode) {
        const registered = Auth.register(username, password);
        if (!registered) {
          showLoginError('Username already exists. Please choose another.');
          return;
        }
        Auth.login(username, password, remember);
        window.location.href = 'dashboard.html';
      } else {
        const success = Auth.login(username, password, remember);
        if (success) {
          window.location.href = 'dashboard.html';
        } else {
          showLoginError('Invalid credentials. Please try again.');
        }
      }
    });
  }

  function showLoginError(msg) {
    if (errorEl) {
      errorEl.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> ${msg}`;
      errorEl.classList.add('show');
      setTimeout(() => errorEl.classList.remove('show'), 4000);
    }
  }
}

/* ═══════════════════════════════════════════
   DASHBOARD PAGE INIT
═══════════════════════════════════════════ */
function initDashboardPage() {
  /* Auth guard */
  if (!Auth.isLoggedIn()) { window.location.href = 'index.html'; return; }

  /* Load data */
  Settings.load();
  Txns.load();
  Budget.load();
  Goals.load();

  /* Apply theme */
  document.documentElement.setAttribute('data-theme', AppState.settings.darkMode ? 'dark' : '');

  /* Populate dropdowns */
  populateCategoryDropdown();
  populateCurrencySelect();
  populateFilterSelects();

  /* Set month filter default to current month */
  const monthFilter = el('filterMonth');
  if (monthFilter) monthFilter.value = currentMonthISO();
  AppState.txnFilter.month = currentMonthISO();

  /* Nav clicks */
  document.querySelectorAll('.nav-item[data-section]').forEach(item => {
    item.addEventListener('click', () => showSection(item.dataset.section));
  });

  /* Hamburger */
  el('hamburger')?.addEventListener('click', openMobileSidebar);
  document.querySelector('.mobile-nav-overlay')?.addEventListener('click', closeMobileSidebar);

  /* FAB — open add modal */
  el('fab')?.addEventListener('click', () => openAddTxnModal());

  /* Add transaction modal buttons */
  document.querySelectorAll('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => setTxnType(btn.dataset.type));
  });
  el('saveTxnBtn')?.addEventListener('click', saveTxn);
  el('cancelTxnBtn')?.addEventListener('click', () => { closeModal('txnModal'); resetTxnForm(); AppState.editingTxnId = null; });

  /* Confirm modal */
  el('cancelConfirmBtn')?.addEventListener('click', () => closeModal('confirmModal'));

  /* Transaction filters */
  document.querySelectorAll('.filter-chip[data-type]').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.filter-chip[data-type]').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      AppState.txnFilter.type = chip.dataset.type;
      renderTransactions();
    });
  });

  el('filterCategory')?.addEventListener('change', e => {
    AppState.txnFilter.category = e.target.value;
    renderTransactions();
  });

  el('filterMonth')?.addEventListener('change', e => {
    AppState.txnFilter.month = e.target.value;
    renderTransactions();
  });

  el('clearFiltersBtn')?.addEventListener('click', () => {
    AppState.txnFilter = { type: 'all', category: 'all', search: '', month: '' };
    document.querySelectorAll('.filter-chip[data-type]').forEach(c => c.classList.toggle('active', c.dataset.type === 'all'));
    if (el('filterCategory')) el('filterCategory').value = 'all';
    if (el('filterMonth'))    el('filterMonth').value    = '';
    if (el('searchInput'))    el('searchInput').value    = '';
    renderTransactions();
  });

  el('searchInput')?.addEventListener('input', e => {
    AppState.txnFilter.search = e.target.value;
    renderTransactions();
  });

  /* Budget */
  el('saveBudgetBtn')?.addEventListener('click', saveMonthlyBudget);

  /* Profile / Settings */
  el('darkModeToggle')?.addEventListener('change', e => toggleDarkMode(e.target.checked));
  el('currencySelect')?.addEventListener('change', e => {
    Settings.setCurrency(e.target.value);
    refreshAll();
    showToast('Currency updated!', 'success');
  });
  el('exportBtn')?.addEventListener('click', exportData);
  el('importBtn')?.addEventListener('click', () => el('importFile')?.click());
  el('importFile')?.addEventListener('change', importData);
  el('resetBtn')?.addEventListener('click', confirmReset);
  el('logoutBtn')?.addEventListener('click', Auth.logout);
  el('navLogout')?.addEventListener('click', Auth.logout);

  /* Savings Goals */
  el('saveGoalBtn')?.addEventListener('click', saveGoal);
  el('confirmAddSavingsBtn')?.addEventListener('click', confirmAddSavings);

  /* Profile Updates */
  el('saveProfileBtn')?.addEventListener('click', () => {
    const newUsername = el('updateUsername').value.trim();
    if (!newUsername) return;
    
    const users = Store.get(STORAGE_KEYS.USER) || [];
    const currentUser = Auth.currentUser();
    const userIdx = users.findIndex(u => u.username === currentUser);
    
    if (userIdx !== -1) {
      if (users.some(u => u.username === newUsername && u.username !== currentUser)) {
        showToast('Username already exists.', 'error');
        return;
      }
      users[userIdx].username = newUsername;
      Store.set(STORAGE_KEYS.USER, users);
      
      const session = Store.get(STORAGE_KEYS.SESSION);
      session.username = newUsername;
      Store.set(STORAGE_KEYS.SESSION, session);
      
      renderProfile();
      showToast('Username updated!', 'success');
      el('updateUsername').value = '';
    }
  });

  el('savePasswordBtn')?.addEventListener('click', () => {
    const newPassword = el('updatePassword').value;
    if (!newPassword || newPassword.length < 4) {
      showToast('Password must be at least 4 characters.', 'error');
      return;
    }
    
    const users = Store.get(STORAGE_KEYS.USER) || [];
    const currentUser = Auth.currentUser();
    const userIdx = users.findIndex(u => u.username === currentUser);
    
    if (userIdx !== -1) {
      users[userIdx].password = btoa(newPassword);
      Store.set(STORAGE_KEYS.USER, users);
      showToast('Password updated successfully!', 'success');
      el('updatePassword').value = '';
    }
  });

  /* AI Init */
  el('refreshInsightsBtn')?.addEventListener('click', refreshDashboardInsights);
  if (typeof loadChatHistory === 'function') {
    loadChatHistory();
  }

  /* Quick add income/expense buttons on dashboard */
  el('addIncomeBtn')?.addEventListener('click', () => openAddTxnModal('income'));
  el('addExpenseBtn')?.addEventListener('click', () => openAddTxnModal('expense'));

  /* Topbar add btn */
  el('topbarAddBtn')?.addEventListener('click', () => openAddTxnModal());

  /* Show dashboard first */
  showSection('dashboard');

  /* Update sidebar user info */
  setText('sidebarUsername', Auth.currentUser() || '');
  const user = Auth.currentUser();
  setText('sidebarInitials', user ? user.slice(0,2).toUpperCase() : '?');
}

/* ═══════════════════════════════════════════
   PAGE DETECTION & BOOT
═══════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  const page = document.body.dataset.page;
  if (page === 'login')     initLoginPage();
  if (page === 'dashboard') initDashboardPage();
});

/* ═══════════════════════════════════════════
   SMART LOCAL AI ENGINE — FINOVA
   No API key needed. Runs entirely in browser.
═══════════════════════════════════════════ */

const AI_CHAT_HISTORY_KEY = 'finova_chat_history';

/* ─── Build financial context summary ─── */
function buildFinancialContext() {
  const stats   = Txns.allStats();
  const month   = Txns.monthStats();
  const budget  = AppState.budget;
  const spent   = Budget.monthExpenses();
  const catBreak = Txns.categoryBreakdown().slice(0, 8);
  const trend   = Txns.monthlyTrend();
  const recent  = AppState.transactions.slice(0, 15);
  const cur     = AppState.settings.currency;

  const monthName = new Date().toLocaleDateString('en', { month: 'long', year: 'numeric' });

  return `
FINOVA USER FINANCIAL DATA (${monthName}):

ALL-TIME SUMMARY:
- Total Balance: ${cur}${stats.balance.toFixed(2)}
- Total Income: ${cur}${stats.income.toFixed(2)}
- Total Expenses: ${cur}${stats.expense.toFixed(2)}
- Savings Rate: ${stats.income > 0 ? ((stats.income - stats.expense) / stats.income * 100).toFixed(1) : 0}%
- Total Transactions: ${AppState.transactions.length}

THIS MONTH:
- Income: ${cur}${month.income.toFixed(2)}
- Expenses: ${cur}${month.expense.toFixed(2)}
- Net: ${cur}${month.balance.toFixed(2)}

BUDGET:
- Monthly Budget: ${budget.monthly ? cur + budget.monthly.toFixed(2) : 'Not set'}
- Spent this month: ${cur}${spent.toFixed(2)}
- Budget remaining: ${budget.monthly ? cur + (budget.monthly - spent).toFixed(2) : 'N/A'}
- Budget used: ${budget.monthly ? Math.round(spent / budget.monthly * 100) + '%' : 'N/A'}

TOP EXPENSE CATEGORIES (all-time):
${catBreak.map(([id, amt]) => `- ${catLabel(id)}: ${cur}${amt.toFixed(2)}`).join('\n') || '- No expense data yet'}

6-MONTH TREND:
${trend.map(m => `- ${m.label}: Income ${cur}${m.income.toFixed(2)}, Expenses ${cur}${m.expense.toFixed(2)}`).join('\n')}

RECENT TRANSACTIONS (last 15):
${recent.map(t => `- [${t.date}] ${t.type === 'income' ? '+' : '-'}${cur}${t.amount.toFixed(2)} | ${catLabel(t.category)}${t.notes ? ' | ' + t.notes : ''}`).join('\n') || '- No transactions yet'}

Currency: ${cur}
`.trim();
}

/* ─── Local AI Analysis Engine ─── */
const LocalAI = {
  _noData(t) { return `## ${t}\n\nNo transaction data yet! Add some income and expenses to get personalized analysis.`; },

  health() {
    const s = Txns.allStats(), m = Txns.monthStats(), cur = AppState.settings.currency;
    if (!AppState.transactions.length) return this._noData('🏥 Financial Health');
    const sr = s.income > 0 ? (s.income - s.expense) / s.income : 0;
    let score = 50;
    if (sr >= 0.3) score += 25; else if (sr >= 0.2) score += 18; else if (sr >= 0.1) score += 10; else if (sr < 0) score -= 20;
    const b = AppState.budget;
    if (b.monthly > 0) { const u = Budget.monthExpenses() / b.monthly; if (u <= 0.7) score += 15; else if (u <= 0.9) score += 8; else if (u > 1) score -= 10; } else score -= 5;
    score = Math.max(0, Math.min(100, score));
    const [rt, em] = score >= 80 ? ['Excellent','🌟'] : score >= 60 ? ['Good','👍'] : score >= 40 ? ['Fair','⚠️'] : ['Needs Work','🔴'];
    const pros = [], cons = [];
    if (sr >= 0.2) pros.push(`Savings rate **${(sr*100).toFixed(1)}%** exceeds the recommended 20%`);
    else cons.push(`Savings rate is **${(sr*100).toFixed(1)}%** — aim for at least 20%`);
    if (s.balance > 0) pros.push(`Positive balance of **${fmt.money(s.balance)}**`); else cons.push(`Negative balance — spending exceeds income`);
    const bd = Txns.categoryBreakdown();
    if (bd.length && s.expense > 0) { const p = (bd[0][1]/s.expense*100).toFixed(0); if (p > 40) cons.push(`**${catLabel(bd[0][0])}** is ${p}% of spending — too concentrated`); else pros.push(`Spending well-distributed across categories`); }
    if (b.monthly > 0) { const pct = Math.round(Budget.monthExpenses()/b.monthly*100); if (pct <= 80) pros.push(`Budget healthy at **${pct}%** used`); else if (pct > 100) cons.push(`**Over budget** — ${pct}% of ${fmt.money(b.monthly)} used`); } else cons.push(`No monthly budget set — set one to track spending`);
    return `## 🏥 Financial Health: ${em} ${rt} (${score}/100)\n\n**Income:** ${fmt.money(s.income)} | **Expenses:** ${fmt.money(s.expense)} | **Balance:** ${fmt.money(s.balance)}\n**Savings Rate:** ${(sr*100).toFixed(1)}% | **This Month:** ${fmt.money(m.expense)} spent\n\n### ✅ Strengths\n${pros.length ? pros.map(x=>'- '+x).join('\n') : '- Keep tracking to build your profile!'}\n\n### ⚠️ Improve\n${cons.length ? cons.map(x=>'- '+x).join('\n') : '- Everything looks great!'}`;
  },

  savings() {
    const s = Txns.allStats(), cur = AppState.settings.currency, bd = Txns.categoryBreakdown();
    if (!bd.length) return this._noData('💰 Savings Optimizer');
    const tips = bd.slice(0, 5).map(([id, amt]) => {
      const pct = (amt / s.expense * 100).toFixed(0);
      const save = Math.round(amt * 0.15);
      return `- **${catLabel(id)}** — ${fmt.money(amt)} (${pct}% of expenses). Try cutting 15% to save **${fmt.money(save)}/month**`;
    });
    const totalSave = bd.slice(0,5).reduce((a,[,v]) => a + Math.round(v*0.15), 0);
    return `## 💰 Savings Optimization Report\n\n**Total Expenses:** ${fmt.money(s.expense)} | **Potential Monthly Savings:** ${fmt.money(totalSave)}\n\n### Top Areas to Cut\n${tips.join('\n')}\n\n### 💡 Quick Wins\n- Set a **monthly budget** and track it weekly\n- Use the **50/30/20 rule**: 50% needs, 30% wants, 20% savings\n- Review subscriptions — cancel anything unused\n- Try a **no-spend challenge** for one category each month`;
  },

  budget() {
    const s = Txns.allStats(), m = Txns.monthStats(), cur = AppState.settings.currency;
    if (!s.income) return this._noData('📋 Budget Recommendations');
    const monthlyInc = m.income || s.income / Math.max(1, new Set(AppState.transactions.map(t=>t.date?.slice(0,7))).size);
    const needs = Math.round(monthlyInc * 0.5), wants = Math.round(monthlyInc * 0.3), save = Math.round(monthlyInc * 0.2);
    const bd = Txns.categoryBreakdown();
    const catRecs = bd.slice(0, 6).map(([id, amt]) => {
      const months = Math.max(1, new Set(AppState.transactions.filter(t=>t.category===id).map(t=>t.date?.slice(0,7))).size);
      const avg = Math.round(amt / months);
      const rec = Math.round(avg * 0.85);
      return `- **${catLabel(id)}**: Avg ${fmt.money(avg)}/mo → Recommended: **${fmt.money(rec)}/mo**`;
    });
    return `## 📋 Smart Budget (50/30/20 Rule)\n\n**Estimated Monthly Income:** ${fmt.money(monthlyInc)}\n\n| Category | Amount | % |\n|----------|--------|---|\n| 🏠 Needs (essentials) | ${fmt.money(needs)} | 50% |\n| 🎉 Wants (lifestyle) | ${fmt.money(wants)} | 30% |\n| 💰 Savings & Investments | ${fmt.money(save)} | 20% |\n\n### Per-Category Recommendations\n${catRecs.join('\n')}\n\n### 💡 Tip\nSet your monthly budget to **${fmt.money(needs + wants)}** in the Budget Planner to stay on track.`;
  },

  forecast() {
    const trend = Txns.monthlyTrend(), cur = AppState.settings.currency;
    if (trend.every(m => m.expense === 0)) return this._noData('📈 Spending Forecast');
    const recent = trend.filter(m => m.expense > 0);
    const avgExp = recent.reduce((a,m) => a + m.expense, 0) / Math.max(1, recent.length);
    const avgInc = recent.reduce((a,m) => a + m.income, 0) / Math.max(1, recent.length);
    const lastTwo = recent.slice(-2);
    const growthRate = lastTwo.length === 2 && lastTwo[0].expense > 0 ? (lastTwo[1].expense - lastTwo[0].expense) / lastTwo[0].expense : 0;
    const predicted = Math.round(avgExp * (1 + growthRate * 0.5));
    const trendDir = growthRate > 0.05 ? '📈 Trending UP' : growthRate < -0.05 ? '📉 Trending DOWN' : '➡️ Stable';
    const bd = Txns.categoryBreakdown();
    const catForecast = bd.slice(0,5).map(([id, amt]) => {
      const months = Math.max(1, new Set(AppState.transactions.filter(t=>t.category===id).map(t=>t.date?.slice(0,7))).size);
      return `- **${catLabel(id)}**: ~${fmt.money(Math.round(amt/months))}/month`;
    });
    return `## 📈 Next Month Forecast\n\n**Predicted Expenses:** ${fmt.money(predicted)}\n**Predicted Income:** ${fmt.money(Math.round(avgInc))}\n**Trend:** ${trendDir} (${growthRate > 0 ? '+' : ''}${(growthRate*100).toFixed(1)}%)\n\n### 6-Month History\n${trend.map(m=>`- ${m.label}: Income ${fmt.money(m.income)}, Expenses ${fmt.money(m.expense)}`).join('\n')}\n\n### Category Forecast\n${catForecast.join('\n')}\n\n### ⚠️ Risks\n${growthRate > 0.1 ? '- Expenses are rising fast — review discretionary spending' : '- No major risks detected'}\n${predicted > avgInc ? '- **Predicted expenses exceed income** — take action now' : ''}`;
  },

  tips() {
    const s = Txns.allStats(), bd = Txns.categoryBreakdown(), cur = AppState.settings.currency;
    if (!AppState.transactions.length) return this._noData('💡 Money Tips');
    const sr = s.income > 0 ? (s.income - s.expense) / s.income : 0;
    const tips = [];
    if (sr < 0.2) tips.push(`**Boost your savings rate** — Currently at ${(sr*100).toFixed(1)}%. Automate transferring 20% of income to savings on payday`);
    if (!AppState.budget.monthly) tips.push(`**Set a monthly budget** — Go to Budget Planner and set a spending limit. People who budget save 2x more`);
    if (bd.length > 0) { const top = bd[0]; tips.push(`**Reduce ${catLabel(top[0])} spending** — It's your #1 expense at ${fmt.money(top[1])}. Try a 10% reduction challenge`); }
    tips.push(`**Track daily** — Log every expense the same day. People who track daily spend 15-20% less`);
    if (s.expense > 0 && bd.find(([id]) => id === 'food')) { const food = bd.find(([id]) => id === 'food'); if (food) tips.push(`**Meal prep Sundays** — Your food spending is ${fmt.money(food[1])}. Cooking at home can save 40-60%`); }
    tips.push(`**Build an emergency fund** — Aim for 3-6 months of expenses (${fmt.money(Math.round(s.expense/Math.max(1,new Set(AppState.transactions.map(t=>t.date?.slice(0,7))).size)*3))} to ${fmt.money(Math.round(s.expense/Math.max(1,new Set(AppState.transactions.map(t=>t.date?.slice(0,7))).size)*6))})`);
    tips.push(`**Use the 24-hour rule** — Wait a day before any purchase over ${fmt.money(Math.round(s.expense * 0.05))} to avoid impulse buying`);
    return `## 💡 Personalized Money Tips\n\n${tips.slice(0,6).map((t,i) => `${i+1}. ${t}`).join('\n\n')}`;
  },

  goals() {
    const s = Txns.allStats(), cur = AppState.settings.currency;
    if (!s.income) return this._noData('🎯 Goal Planner');
    const monthlyNet = s.income > 0 ? (s.income - s.expense) / Math.max(1, new Set(AppState.transactions.map(t=>t.date?.slice(0,7))).size) : 0;
    const monthlySave = Math.max(Math.round(monthlyNet * 0.5), 1);
    const avgMonthlyExp = s.expense / Math.max(1, new Set(AppState.transactions.map(t=>t.date?.slice(0,7))).size);
    const emergency = Math.round(avgMonthlyExp * 3);
    const invest = Math.round(avgMonthlyExp * 6);
    return `## 🎯 Recommended Savings Goals\n\n### 1. 🛡️ Emergency Fund\n- **Target:** ${fmt.money(emergency)} (3 months of expenses)\n- **Monthly saving:** ${fmt.money(monthlySave)}\n- **Timeline:** ~${Math.ceil(emergency/monthlySave)} months\n\n### 2. 📈 Investment Seed Fund\n- **Target:** ${fmt.money(invest)} (6 months of expenses)\n- **Monthly saving:** ${fmt.money(Math.round(monthlySave*0.6))}\n- **Timeline:** ~${Math.ceil(invest/(monthlySave*0.6))} months\n\n### 3. 🎁 Reward Fund (10% of savings)\n- **Target:** ${fmt.money(Math.round(monthlySave*3))}\n- **Monthly saving:** ${fmt.money(Math.round(monthlySave*0.1))}\n- **Purpose:** Guilt-free spending on things you enjoy\n\n### 💡 Pro Tip\nCreate these goals in the **Savings Goals** section and track your progress visually!`;
  },

  /** Chat response — keyword-based with real data */
  chat(msg) {
    const s = Txns.allStats(), m = Txns.monthStats(), cur = AppState.settings.currency, q = msg.toLowerCase();
    const bd = Txns.categoryBreakdown(), sr = s.income > 0 ? (s.income-s.expense)/s.income : 0;

    if (/^(hi|hello|hey|good\s?(morning|evening|afternoon)|howdy)/i.test(q))
      return `Hello! 👋 I'm your FINOVA AI advisor. I analyze your financial data locally — no internet needed!\n\nTry asking:\n- "How is my financial health?"\n- "Where am I spending the most?"\n- "How can I save more?"\n- "What's my balance?"\n- "Budget advice"\n- "Give me tips"`;

    if (/what can you|help|what do you/i.test(q))
      return `I can help with:\n- **Balance & overview** — "What's my balance?"\n- **Spending analysis** — "Where does my money go?"\n- **Savings advice** — "How to save more?"\n- **Budget help** — "Am I on budget?"\n- **Financial health** — "Rate my finances"\n- **Tips** — "Give me money tips"\n- **Forecast** — "Predict next month"`;

    if (!AppState.transactions.length)
      return `You don't have any transactions yet! Add some income and expenses first, then I can give you personalized insights. 📊`;

    if (/balance|how much.*have|net worth|total$/i.test(q))
      return `**Your Balance:** ${fmt.money(s.balance)}\n\n- Total Income: ${fmt.money(s.income)}\n- Total Expenses: ${fmt.money(s.expense)}\n- Savings Rate: **${(sr*100).toFixed(1)}%**\n- This Month: ${fmt.money(m.income)} in, ${fmt.money(m.expense)} out`;

    if (/spend|expense|where.*money|cost|most/i.test(q)) {
      if (!bd.length) return `No expense data recorded yet.`;
      return `**Your Top Spending Categories:**\n\n${bd.slice(0,6).map(([id,amt],i)=>`${i+1}. ${catMeta(id).icon} **${catLabel(id)}** — ${fmt.money(amt)} (${(amt/s.expense*100).toFixed(0)}%)`).join('\n')}\n\nTotal Expenses: **${fmt.money(s.expense)}**`;
    }

    if (/save|saving|cut|reduce/i.test(q)) return this.savings();
    if (/budget|limit|plan/i.test(q)) return this.budget();
    if (/health|score|rate|assess/i.test(q)) return this.health();
    if (/forecast|predict|next month|future/i.test(q)) return this.forecast();
    if (/tip|advice|suggest|recommend/i.test(q)) return this.tips();
    if (/goal|target|aim/i.test(q)) return this.goals();

    if (/income|earn|salary/i.test(q))
      return `**Your Income Summary:**\n- Total Income: ${fmt.money(s.income)}\n- This Month: ${fmt.money(m.income)}\n- Avg Monthly: ${fmt.money(Math.round(s.income / Math.max(1, new Set(AppState.transactions.map(t=>t.date?.slice(0,7))).size)))}`;

    if (/this month|current month/i.test(q))
      return `**${new Date().toLocaleDateString('en',{month:'long',year:'numeric'})}:**\n- Income: ${fmt.money(m.income)}\n- Expenses: ${fmt.money(m.expense)}\n- Net: **${fmt.money(m.balance)}**${AppState.budget.monthly ? `\n- Budget: ${fmt.money(Budget.monthExpenses())} of ${fmt.money(AppState.budget.monthly)} used (${Math.round(Budget.monthExpenses()/AppState.budget.monthly*100)}%)` : ''}`;

    if (/trend|history|month/i.test(q)) {
      const t = Txns.monthlyTrend();
      return `**6-Month Trend:**\n\n${t.map(m=>`- ${m.label}: Income ${fmt.money(m.income)}, Expenses ${fmt.money(m.expense)}`).join('\n')}`;
    }

    // Default fallback
    return `Here's a quick summary of your finances:\n\n- **Balance:** ${fmt.money(s.balance)}\n- **Income:** ${fmt.money(s.income)} | **Expenses:** ${fmt.money(s.expense)}\n- **Savings Rate:** ${(sr*100).toFixed(1)}%\n- **Top Category:** ${bd.length ? catLabel(bd[0][0]) + ' — ' + fmt.money(bd[0][1]) : 'N/A'}\n\nTry asking about your **health score**, **savings tips**, **budget advice**, or **spending forecast**!`;
  },

  /** Generate 4 dashboard insight chips */
  insights() {
    const s = Txns.allStats(), bd = Txns.categoryBreakdown();
    const sr = s.income > 0 ? (s.income-s.expense)/s.income : 0;
    const chips = [];
    if (!AppState.transactions.length) return [{ type:'INFO', text:'Add transactions to see AI-powered insights about your finances.' }];
    if (sr >= 0.25) chips.push({ type:'GOOD', text:`Great savings rate of ${(sr*100).toFixed(0)}% — well above the 20% target!` });
    else if (sr >= 0.1) chips.push({ type:'INFO', text:`Savings rate is ${(sr*100).toFixed(0)}%. Push toward 20% for better health.` });
    else chips.push({ type:'WARN', text:`Savings rate is only ${(sr*100).toFixed(0)}% — aim for at least 20%.` });
    if (AppState.budget.monthly > 0) {
      const pct = Math.round(Budget.monthExpenses() / AppState.budget.monthly * 100);
      if (pct > 100) chips.push({ type:'ALERT', text:`Over budget! ${pct}% of ${fmt.money(AppState.budget.monthly)} used.` });
      else if (pct > 80) chips.push({ type:'WARN', text:`${pct}% of budget used — ${fmt.money(AppState.budget.monthly - Budget.monthExpenses())} left.` });
      else chips.push({ type:'GOOD', text:`Budget on track — only ${pct}% used.` });
    } else { chips.push({ type:'INFO', text:'Set a monthly budget in Budget Planner to track spending.' }); }
    if (bd.length > 0) {
      const pct = s.expense > 0 ? (bd[0][1]/s.expense*100).toFixed(0) : 0;
      chips.push({ type: pct > 40 ? 'WARN' : 'INFO', text:`Top expense: ${catLabel(bd[0][0])} at ${fmt.money(bd[0][1])} (${pct}%).` });
    }
    const trend = Txns.monthlyTrend().filter(m => m.expense > 0);
    if (trend.length >= 2) {
      const last = trend[trend.length-1], prev = trend[trend.length-2];
      if (prev.expense > 0) { const ch = ((last.expense-prev.expense)/prev.expense*100).toFixed(0); chips.push({ type: ch>10?'WARN':ch<-5?'GOOD':'INFO', text:`Spending ${ch>0?'up':'down'} ${Math.abs(ch)}% vs last month.` }); }
    } else { chips.push({ type:'INFO', text:`${AppState.transactions.length} transactions tracked. Keep logging!` }); }
    return chips.slice(0, 4);
  }
};

/* ═══════════════════════════════════════════
   CHATBOT
═══════════════════════════════════════════ */
let chatHistory = [];
let chatOpen = false;
let chatBusy = false;

function loadChatHistory() {
  try { chatHistory = JSON.parse(localStorage.getItem(AI_CHAT_HISTORY_KEY)) || []; } catch { chatHistory = []; }
}
function saveChatHistory() {
  if (chatHistory.length > 40) chatHistory = chatHistory.slice(-40);
  localStorage.setItem(AI_CHAT_HISTORY_KEY, JSON.stringify(chatHistory));
}
function toggleChatbot() {
  chatOpen = !chatOpen;
  el('chatbotPanel')?.classList.toggle('open', chatOpen);
  if (chatOpen) { loadChatHistory(); renderChatMessages(); setTimeout(() => el('chatbotInput')?.focus(), 300); if (chatHistory.length > 0) el('chatbotSuggestions').style.display = 'none'; }
}
function openChatbot() { chatOpen = false; toggleChatbot(); }

function renderChatMessages() {
  const container = el('chatbotMessages');
  if (!container) return;
  if (chatHistory.length === 0) {
    container.innerHTML = `<div class="chat-welcome"><i class="fa-solid fa-robot"></i><h4>Hi! I'm your FINOVA AI Advisor</h4><p>I analyze your financial data locally — no internet needed! Ask me about your spending, savings, or budget.</p></div>`;
    return;
  }
  container.innerHTML = chatHistory.map(msg => `<div class="chat-msg ${msg.role==='user'?'user':'ai'}">${msg.role==='assistant'?'<div class="chatbot-avatar-sm"><i class="fa-solid fa-robot fa-xs"></i></div>':''}<div class="chat-bubble">${msg.role==='assistant'?renderMarkdown(msg.content):escHtml(msg.content)}</div></div>`).join('');
  container.scrollTop = container.scrollHeight;
}

function renderMarkdown(text) {
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
    .replace(/`(.+?)`/g,'<span class="chat-code">$1</span>')
    .replace(/^### (.+)$/gm,'<strong style="font-size:13px;display:block;margin-top:10px;margin-bottom:4px;">$1</strong>')
    .replace(/^## (.+)$/gm,'<strong style="font-size:14px;display:block;margin-top:12px;margin-bottom:6px;">$1</strong>')
    .replace(/^- (.+)$/gm,'<div style="padding:2px 0 2px 14px;position:relative;"><span style="position:absolute;left:0;color:var(--accent);">•</span>$1</div>')
    .replace(/\n\n/g,'<br><br>').replace(/\n/g,'<br>');
}

function handleChatKeydown(e) { if (e.key==='Enter'&&!e.shiftKey) { e.preventDefault(); sendChatMessage(); } }
function autoResizeTextarea(el) { el.style.height='auto'; el.style.height=Math.min(el.scrollHeight,100)+'px'; }

async function sendChatMessage() {
  if (chatBusy) return;
  const input = el('chatbotInput');
  const text = input?.value.trim();
  if (!text) return;
  input.value = '';
  input.style.height = 'auto';
  chatHistory.push({ role: 'user', content: text });
  renderChatMessages();
  el('chatbotSuggestions').style.display = 'none';
  chatBusy = true;
  el('chatbotTyping').style.display = 'flex';
  el('chatbotSendBtn').disabled = true;
  el('chatbotMessages').scrollTop = el('chatbotMessages').scrollHeight;
  await new Promise(r => setTimeout(r, 400));
  const reply = LocalAI.chat(text);
  chatHistory.push({ role: 'assistant', content: reply });
  saveChatHistory();
  el('chatbotTyping').style.display = 'none';
  chatBusy = false;
  el('chatbotSendBtn').disabled = false;
  renderChatMessages();
}

function sendSuggestion(text) { const input = el('chatbotInput'); if (input) { input.value = text; sendChatMessage(); } }
function clearChatHistory() { chatHistory = []; saveChatHistory(); renderChatMessages(); el('chatbotSuggestions').style.display = ''; showToast('Chat history cleared.', 'info'); }

/* ═══════════════════════════════════════════
   AI ANALYSIS ACTIONS
═══════════════════════════════════════════ */
const AI_TITLES = { health:'🏥 Financial Health Assessment', savings:'💰 Savings Optimization Report', budget:'📋 Smart Budget Recommendations', forecast:'📈 Spending Forecast', tips:'💡 Personalized Money Tips', goals:'🎯 Savings Goal Planner' };

async function runAIAnalysis(type) {
  const panel = el('aiResultPanel'), content = el('aiResultContent'), title = el('aiResultTitle');
  if (!panel || !content) return;
  title.textContent = AI_TITLES[type] || 'AI Analysis';
  panel.style.display = 'block';
  content.innerHTML = '<div class="ai-loading"><div class="ai-loading-bar" style="width:80%"></div><div class="ai-loading-bar" style="width:60%"></div><div class="ai-loading-bar" style="width:90%"></div></div>';
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  await new Promise(r => setTimeout(r, 300));
  const reply = LocalAI[type] ? LocalAI[type]() : 'Analysis type not found.';
  content.innerHTML = renderAIResponse(reply);
  chatHistory.push({ role: 'user', content: `Run ${AI_TITLES[type]||type} analysis` });
  chatHistory.push({ role: 'assistant', content: reply });
  saveChatHistory();
}

function renderAIResponse(text) {
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h3>$1</h3>')
    .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
    .replace(/`(.+?)`/g,'<span class="ai-highlight">$1</span>')
    .replace(/^- (.+)$/gm,'<li>$1</li>')
    .replace(/(<li>[\s\S]+?<\/li>)/g, m => '<ul>'+m+'</ul>')
    .replace(/<\/ul>\s*<ul>/g,'')
    .replace(/\n\n/g,'<br><br>').replace(/\n/g,'<br>');
}

function copyAIResult() {
  const c = el('aiResultContent'); if (!c) return;
  navigator.clipboard.writeText(c.innerText).then(() => showToast('Copied!','success')).catch(() => showToast('Could not copy.','warning'));
}

/* ═══════════════════════════════════════════
   AI DASHBOARD INSIGHTS
═══════════════════════════════════════════ */
function refreshDashboardInsights() {
  const body = el('aiInsightsBody');
  if (!body) return;
  const chips = LocalAI.insights();
  const tm = { GOOD:'good', WARN:'warn', INFO:'info', ALERT:'alert' };
  const im = { GOOD:'fa-circle-check', WARN:'fa-triangle-exclamation', INFO:'fa-circle-info', ALERT:'fa-circle-exclamation' };
  body.innerHTML = '<div class="ai-insights-list">' + chips.map(c =>
    `<div class="ai-insight-chip ${tm[c.type]||'info'}"><i class="fa-solid ${im[c.type]||'fa-circle-info'}"></i><span>${escHtml(c.text)}</span></div>`
  ).join('') + '</div>';
}

// Window exports
window.el = el;
window.openChatbot = openChatbot;
window.toggleChatbot = toggleChatbot;
window.sendChatMessage = sendChatMessage;
window.sendSuggestion = sendSuggestion;
window.clearChatHistory = clearChatHistory;
window.runAIAnalysis = runAIAnalysis;
window.copyAIResult = copyAIResult;
window.handleChatKeydown = handleChatKeydown;
window.autoResizeTextarea = autoResizeTextarea;
