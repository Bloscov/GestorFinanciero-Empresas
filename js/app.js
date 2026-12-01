(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const config = ERP.config;
  const utils = ERP.utils;
  const finance = ERP.finance;
  const api = ERP.api;
  const charts = ERP.charts;
  const ui = ERP.ui;

  const ACCOUNT_MODE_MAP_KEY = "sin_nombre_erp_account_modes_v1";
  const LAST_ACCOUNT_BY_MODE_KEY = "sin_nombre_erp_last_account_by_mode_v1";
  const OB_MODE_MAP_PREFIX = "sin_nombre_erp_ob_modes_v1:";

  let currentSession = {
    user: null,
    accountsSummary: []
  };

  function normalizeModeKey(mode) {
    return String(mode || "").trim().toLowerCase() === "personal" ? "personal" : "empresa";
  }

  function normalizeUserKey(user) {
    if (!user) return "";
    return String(user.email || user.id || user.company || "").trim().toLowerCase();
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function readStorageJson(key) {
    try {
      const raw = root.localStorage ? root.localStorage.getItem(key) : null;
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeStorageJson(key, obj) {
    try {
      if (root.localStorage) {
        root.localStorage.setItem(key, JSON.stringify(obj || {}));
      }
    } catch {
      // Ignorar restricciones de storage
    }
  }

  function getObModeStorageKey() {
    const uKey = normalizeUserKey(currentSession.user) || "default";
    return `${OB_MODE_MAP_PREFIX}${uKey}`;
  }

  function loadObModeMap() {
    return readStorageJson(getObModeStorageKey());
  }

  function saveObModeMap(map) {
    writeStorageJson(getObModeStorageKey(), map || {});
  }

  function setObligationMode(id, modeKey) {
    if (id == null) return;
    const map = loadObModeMap();
    map[String(id)] = normalizeModeKey(modeKey);
    saveObModeMap(map);
  }

  function inferModeFromAccount(accountObj) {
    if (!accountObj) return "empresa";
    const email = String(accountObj.email || "").trim().toLowerCase();
    const map = readStorageJson(ACCOUNT_MODE_MAP_KEY);
    if (email && map[email]) {
      return normalizeModeKey(map[email]);
    }
    const explicitMode =
      accountObj.profileMode ||
      accountObj.mode ||
      (accountObj.data && accountObj.data.profileMode);
    if (explicitMode) {
      return normalizeModeKey(explicitMode);
    }
    const name = String(accountObj.company || "").toLowerCase();
    const businessKeywords = [
      "s.a", "sa ", "s.a.", "corp", "inc", "ltda", "s.c", "srl",
      "empresa", "cloud", "sys", "tech", "grupo", "logística", "logistica",
      "comercial", "servicios", "consultoría", "consultoria"
    ];
    if (businessKeywords.some((kw) => name.includes(kw))) {
      return "empresa";
    }
    return "empresa";
  }

  function linkEmailToMode(email, modeKey) {
    if (!email) return;
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedMode = normalizeModeKey(modeKey);

    const map = readStorageJson(ACCOUNT_MODE_MAP_KEY);
    map[normalizedEmail] = normalizedMode;
    writeStorageJson(ACCOUNT_MODE_MAP_KEY, map);

    const lastByMode = readStorageJson(LAST_ACCOUNT_BY_MODE_KEY);
    lastByMode[normalizedMode] = normalizedEmail;
    writeStorageJson(LAST_ACCOUNT_BY_MODE_KEY, lastByMode);
  }

  function getActiveProfile() {
    if (ui && typeof ui.getActiveProfileMode === "function") {
      return ui.getActiveProfileMode();
    }
    return config.getProfileMode
      ? config.getProfileMode("empresa")
      : { key: "empresa", label: "Empresa" };
  }

  function getActiveProfileKey() {
    return normalizeModeKey(getActiveProfile().key);
  }

  function getActiveCategories() {
    const profile = getActiveProfile();
    return (profile && profile.categories) || config.CATEGORIES;
  }

  function belongsToActiveUser(record, activeUserKey) {
    if (!record || !activeUserKey) return true;
    const recordOwner = String(
      record.ownerEmail ||
        record.userEmail ||
        record.owner_email ||
        record.user_email ||
        record.userId ||
        record.user_id ||
        ""
    )
      .trim()
      .toLowerCase();
    if (!recordOwner) return true;
    return recordOwner === activeUserKey;
  }

  function getState() {
    const user = currentSession.user;
    if (!user || !user.data) return null;

    const activeUserKey = normalizeUserKey(user);
    const rawAccounts = Array.isArray(user.data.accounts) ? user.data.accounts : [];
    const rawTransactions = Array.isArray(user.data.transactions) ? user.data.transactions : [];
    const rawReceivables = Array.isArray(user.data.receivables) ? user.data.receivables : [];
    const rawPayables = Array.isArray(user.data.payables) ? user.data.payables : [];

    const accounts = rawAccounts.filter((acc) => belongsToActiveUser(acc, activeUserKey));
    const validAccountIds = new Set(accounts.map((a) => String(a.id)));
    const validAccountNames = new Set(
      accounts.map((a) => String(a.name || "").trim().toLowerCase()).filter(Boolean)
    );

    const transactions = rawTransactions.filter((tx) => {
      if (!belongsToActiveUser(tx, activeUserKey)) return false;
      const hasAccId = tx.accountId != null && String(tx.accountId) !== "";
      const hasAccName = tx.accountName || tx.account;
      if (hasAccId && validAccountIds.size > 0) {
        if (validAccountIds.has(String(tx.accountId))) return true;
        if (hasAccName && validAccountNames.has(String(hasAccName).trim().toLowerCase())) return true;
        return false;
      }
      return true;
    });

    const receivables = rawReceivables.filter((r) => belongsToActiveUser(r, activeUserKey));
    const payables = rawPayables.filter((p) => belongsToActiveUser(p, activeUserKey));

    return Object.assign({}, user.data, {
      accounts,
      transactions,
      receivables,
      payables,
      simulation: Object.assign({}, config.DEFAULT_SIMULATION, user.data.simulation || {})
    });
  }

  function getObligationProfileKey(item) {
    const map = loadObModeMap();
    if (item && item.id != null && map[String(item.id)]) {
      return normalizeModeKey(map[String(item.id)]);
    }
    const raw = (item && (item.profileMode || item.profile_mode || item.mode)) || "empresa";
    return normalizeModeKey(raw);
  }

  function getScopedObligations(list, modeKey = getActiveProfileKey()) {
    const target = normalizeModeKey(modeKey);
    return (Array.isArray(list) ? list : []).filter(
      (item) => getObligationProfileKey(item) === target
    );
  }

  function getScopedMetrics(state, baseMetrics, modeKey = getActiveProfileKey()) {
    const recList = getScopedObligations(state.receivables, modeKey);
    const payList = getScopedObligations(state.payables, modeKey);
    const refISO = baseMetrics.referenceISO || utils.getTodayISO();

    const pendingRec = recList.filter(
      (r) => finance.getObligationDisplayStatus(r, refISO) !== "Cobrado"
    );
    const settledRec = recList.filter(
      (r) => finance.getObligationDisplayStatus(r, refISO) === "Cobrado"
    );
    const pendingPay = payList.filter(
      (p) => finance.getObligationDisplayStatus(p, refISO) !== "Pagado"
    );
    const settledPay = payList.filter(
      (p) => finance.getObligationDisplayStatus(p, refISO) === "Pagado"
    );

    const pendingReceivables = pendingRec.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const settledReceivables = settledRec.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const totalReceivables = pendingReceivables + settledReceivables;

    const pendingPayables = pendingPay.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const settledPayables = settledPay.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalPayables = pendingPayables + settledPayables;

    const accountsTotal = (state.accounts || []).reduce((sum, a) => sum + (Number(a.balance) || 0), 0);

    return Object.assign({}, baseMetrics, {
      totalBalance: Number.isFinite(baseMetrics.totalBalance) ? baseMetrics.totalBalance : accountsTotal,
      pendingReceivables,
      pendingReceivablesCount: pendingRec.length,
      overdueReceivablesCount: pendingRec.filter(
        (r) => finance.getObligationDisplayStatus(r, refISO) === "Vencida"
      ).length,
      receivablesProgressPct:
        totalReceivables > 0 ? Math.round((settledReceivables / totalReceivables) * 100) : 0,
      pendingPayables,
      pendingPayablesCount: pendingPay.length,
      overduePayablesCount: pendingPay.filter(
        (p) => finance.getObligationDisplayStatus(p, refISO) === "Vencida"
      ).length,
      payablesProgressPct:
        totalPayables > 0 ? Math.round((settledPayables / totalPayables) * 100) : 0
    });
  }

  async function refreshSessionAndRender(forcedModeKey) {
    currentSession = await api.getSession();
    if (currentSession.user) {
      currentSession.accountsSummary = [
        {
          email: currentSession.user.email,
          company: currentSession.user.company
        }
      ];
      const resolvedMode = forcedModeKey
        ? normalizeModeKey(forcedModeKey)
        : inferModeFromAccount(currentSession.user);
      linkEmailToMode(currentSession.user.email, resolvedMode);
      if (ui && typeof ui.setActiveProfileMode === "function") {
        ui.setActiveProfileMode(resolvedMode);
      }
    } else {
      currentSession.accountsSummary = [];
    }
    updateAuthUI();
  }

  function updateAuthUI() {
    const user = currentSession.user;
    const authScreen = document.getElementById("auth-screen");
    const appShell = document.getElementById("app-shell");
    const activeProfile = getActiveProfile();

    if (ui && typeof ui.applyProfileModeUI === "function") {
      ui.applyProfileModeUI(activeProfile.key);
    }

    if (!user) {
      authScreen.classList.remove("hidden");
      appShell.classList.add("hidden");
      renderCompanySwitcherList();
      return;
    }

    authScreen.classList.add("hidden");
    appShell.classList.remove("hidden");

    setText("sidebar-company-avatar", utils.getInitials(user.company));
    setText("sidebar-company-name", user.company);
    setText("sidebar-company-email", user.email);
    setText("topbar-company-name", user.company);

    renderCompanySwitcherList();
    applyActiveViewToDOM((user.data && user.data.activeView) || "dashboard");
    renderCurrentView();
  }

  function renderCompanySwitcherList() {
    const container = document.getElementById("company-accounts-list");
    if (!container) return;

    const currentUser = currentSession.user;
    if (!currentUser) {
      container.innerHTML = "";
      return;
    }

    const modeTag = inferModeFromAccount(currentUser) === "personal" ? "Personal" : "Empresa";
    container.innerHTML = `
      <button
        type="button"
        class="dropdown-account-item active"
        role="menuitem"
        data-switch-email="${utils.escapeHtml(currentUser.email)}"
      >
        <span>${utils.escapeHtml(currentUser.company)} <small style="opacity:.65">(${modeTag})</small></span>
        <span aria-hidden="true">✓</span>
      </button>
    `;
  }

  function setCompanyDropdownOpen(open) {
    const dropdown = document.getElementById("company-dropdown");
    const trigger = document.getElementById("btn-company-switcher");
    if (dropdown) dropdown.classList.toggle("open", open);
    if (trigger) trigger.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function switchAuthTab(tabName) {
    document.querySelectorAll(".auth-tab").forEach((btn) => {
      const isSelected = btn.dataset.authTab === tabName;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
    });
    document.getElementById("login-form")?.classList.toggle("active", tabName === "login");
    document.getElementById("register-form")?.classList.toggle("active", tabName === "register");
    setText("login-error", "");
    setText("register-error", "");
  }

  async function handleForceLogout(targetTab = "login", showMsg = true) {
    try {
      await api.logout();
    } catch {
      // Continuar con limpieza local aunque falle la red
    }
    currentSession = { user: null, accountsSummary: [] };
    ui.closeAllModals();
    setCompanyDropdownOpen(false);
    updateAuthUI();
    switchAuthTab(targetTab);
    if (showMsg && ui && typeof ui.showToast === "function") {
      ui.showToast("Sesión cerrada correctamente", "info");
    }
  }

  function applyActiveViewToDOM(viewName) {
    document.querySelectorAll(".sidebar-nav .nav-item").forEach((link) => {
      const isCurrent = link.getAttribute("href")?.replace("#", "") === viewName;
      link.classList.toggle("active", isCurrent);
      if (isCurrent) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    document.querySelectorAll(".app-view").forEach((view) => {
      view.classList.toggle("active", view.id === `view-${viewName}`);
    });
  }

  async function setActiveView(viewName) {
    const state = getState();
    if (!state) return;

    state.activeView = viewName;
    if (currentSession.user && currentSession.user.data) {
      currentSession.user.data.activeView = viewName;
    }
    applyActiveViewToDOM(viewName);
    renderCurrentView();
    await api.updatePreferences({ activeView: viewName, activeObTab: state.activeObTab });
  }

  async function setActiveObTab(tabName) {
    const state = getState();
    if (!state) return;

    state.activeObTab = tabName;
    if (currentSession.user && currentSession.user.data) {
      currentSession.user.data.activeObTab = tabName;
    }
    syncObTabsUI(tabName);
    await api.updatePreferences({ activeObTab: tabName });
  }

  function syncObTabsUI(tabName) {
    document.querySelectorAll(".module-tab").forEach((btn) => {
      const isCurrent = btn.dataset.obPanel === tabName;
      btn.classList.toggle("active", isCurrent);
      btn.setAttribute("aria-selected", isCurrent ? "true" : "false");
    });
    document.querySelectorAll(".ob-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `ob-panel-${tabName}`);
    });
  }

  function populateAccountSelects() {
    const state = getState();
    if (!state) return;
    const accounts = state.accounts || [];

    const txAccountEl = document.getElementById("new-tx-account");
    if (txAccountEl) {
      const prev = txAccountEl.value;
      txAccountEl.innerHTML = accounts
        .map((acc) => `<option value="${utils.escapeHtml(acc.id)}">${utils.escapeHtml(acc.name)}</option>`)
        .join("");
      if (accounts.some((a) => String(a.id) === String(prev))) txAccountEl.value = prev;
    }

    const filterAccountEl = document.getElementById("tx-filter-account");
    if (filterAccountEl) {
      const prev = filterAccountEl.value || "all";
      filterAccountEl.innerHTML =
        '<option value="all">Todas las cuentas</option>' +
        accounts
          .map((acc) => `<option value="${utils.escapeHtml(acc.id)}">${utils.escapeHtml(acc.name)}</option>`)
          .join("");
      if (prev === "all" || accounts.some((a) => String(a.id) === String(prev))) {
        filterAccountEl.value = prev;
      }
    }

    const obSettleEl = document.getElementById("ob-settle-account");
    if (obSettleEl) {
      const prev = obSettleEl.value;
      obSettleEl.innerHTML = accounts
        .map((acc) => `<option value="${utils.escapeHtml(acc.id)}">${utils.escapeHtml(acc.name)}</option>`)
        .join("");
      if (accounts.some((a) => String(a.id) === String(prev))) {
        obSettleEl.value = prev;
      } else if (accounts.length > 0) {
        obSettleEl.value = accounts[0].id;
      }
    }
  }

  function populateCategoryFilter() {
    const state = getState();
    const filterCatEl = document.getElementById("tx-filter-category");
    if (!state || !filterCatEl) return;

    const cats = getActiveCategories();
    const prev = filterCatEl.value || "all";
    const categorySet = new Set([
      ...(cats.income || []),
      ...(cats.expense || []),
      ...(cats.capital || []),
      ...(config.CATEGORIES.income || []),
      ...(config.CATEGORIES.expense || []),
      ...(config.CATEGORIES.capital || [])
    ]);
    state.transactions.forEach((tx) => {
      if (tx.category) categorySet.add(tx.category);
    });

    const sorted = Array.from(categorySet).sort((a, b) => a.localeCompare(b, "es"));
    filterCatEl.innerHTML =
      '<option value="all">Todas las categorías</option>' +
      sorted.map((cat) => `<option value="${utils.escapeHtml(cat)}">${utils.escapeHtml(cat)}</option>`).join("");

    if (prev === "all" || categorySet.has(prev)) {
      filterCatEl.value = prev;
    }
  }

  function syncTxModalCategories() {
    const typeEl = document.getElementById("new-tx-type");
    const catEl = document.getElementById("new-tx-category");
    if (!typeEl || !catEl) return;

    const cats = getActiveCategories();
    const list = cats[typeEl.value] || cats.expense || [];
    catEl.innerHTML = list
      .map((cat) => `<option value="${utils.escapeHtml(cat)}">${utils.escapeHtml(cat)}</option>`)
      .join("");
  }

  function renderCurrentView() {
    const state = getState();
    if (!state) return;

    const baseMetrics = finance.getFinancialMetrics(state);
    const metrics = getScopedMetrics(state, baseMetrics, getActiveProfileKey());

    document.querySelectorAll(".period-filter .filter-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.period === state.period);
    });

    populateAccountSelects();
    populateCategoryFilter();

    switch (state.activeView) {
      case "simulador":
        renderSimulator(state, metrics);
        break;
      case "cuentas":
        renderAccounts(state, metrics);
        break;
      case "transacciones":
        renderTransactions(state);
        break;
      case "obligaciones":
        renderObligations(state, metrics);
        break;
      case "dashboard":
      default:
        renderDashboard(state, metrics);
        break;
    }
  }

  function applyTrendBadge(el, pct, invertColor = false) {
    if (!el) return;
    if (pct === null || pct === undefined || Number.isNaN(pct)) {
      el.textContent = "Sin histórico";
      el.className = "kpi-trend neutral";
      return;
    }
    el.textContent = `${pct > 0 ? "+" : ""}${pct}%`;
    if (pct === 0) {
      el.className = "kpi-trend neutral";
      return;
    }
    const isGood = invertColor ? pct < 0 : pct > 0;
    el.className = `kpi-trend ${isGood ? "positive" : "negative"}`;
  }

  function renderDashboard(state, m) {
    const banner = document.getElementById("dashboard-alert-banner");
    if (banner && m.healthAlert) {
      banner.className = `alert-banner alert-${m.healthAlert.level}`;
      setText("alert-icon", m.healthAlert.icon);
      setText("alert-title", m.healthAlert.title);
      setText("alert-message", m.healthAlert.message);
      const alertLink = document.getElementById("alert-link");
      if (alertLink) {
        alertLink.textContent = m.healthAlert.ctaText;
        alertLink.setAttribute("href", m.healthAlert.ctaHref);
        if (m.healthAlert.ctaObTab) {
          alertLink.dataset.obTab = m.healthAlert.ctaObTab;
        } else {
          delete alertLink.dataset.obTab;
        }
      }
    }

    setText("kpi-balance-value", utils.formatMoney(m.totalBalance));
    const balBadge = document.getElementById("kpi-balance-badge");
    if (balBadge) {
      if (m.creditDebt > 0) {
        balBadge.textContent = `Deuda TC: ${utils.formatMoney(m.creditDebt)}`;
        balBadge.className = "kpi-trend negative";
      } else {
        balBadge.textContent = `${state.accounts.length} ${state.accounts.length === 1 ? "cuenta" : "cuentas"}`;
        balBadge.className = "kpi-trend neutral";
      }
    }
    setText(
      "kpi-accounts-count",
      m.creditDebt > 0
        ? `Patrimonio neto: ${utils.formatMoney(m.netWorth)} (tras deuda TC)`
        : `Distribuido en ${state.accounts.length} cuenta(s) activa(s)`
    );

    setText("kpi-income-value", utils.formatMoney(m.periodIncome));
    applyTrendBadge(document.getElementById("kpi-income-trend"), m.incomeTrendPct, false);
    setText(
      "kpi-income-subtext",
      `Periodo: ${state.period} • Prom. ${utils.formatMoney(m.monthlyAvgIncome)}/mes`
    );

    setText("kpi-expense-value", utils.formatMoney(m.periodExpense));
    applyTrendBadge(document.getElementById("kpi-expense-trend"), m.expenseTrendPct, true);
    setText(
      "kpi-margin-text",
      m.operatingMarginPct !== null
        ? `Margen neto: ${m.operatingMarginPct}%`
        : "Margen neto: --"
    );

    const flowEl = document.getElementById("kpi-flow-value");
    if (flowEl) {
      flowEl.textContent = utils.formatMoney(m.netCashFlow, true);
      flowEl.classList.toggle("positive-text", m.netCashFlow > 0);
      flowEl.classList.toggle("negative-text", m.netCashFlow < 0);
    }

    const flowBadge = document.getElementById("kpi-flow-badge");
    if (flowBadge) {
      if (m.netCashFlow > 0) {
        flowBadge.textContent = "Superávit";
        flowBadge.className = "kpi-trend positive";
      } else if (m.netCashFlow < 0) {
        flowBadge.textContent = "Déficit";
        flowBadge.className = "kpi-trend negative";
      } else {
        flowBadge.textContent = "Equilibrio";
        flowBadge.className = "kpi-trend neutral";
      }
    }

    let runwayText = "Runway mensual: sin egresos registrados";
    if (m.isSelfSustaining) {
      runwayText = `Autosustentable (gasto prom: ${utils.formatMoney(m.monthlyAvgExpense)}/mes)`;
    } else if (m.netRunwayMonths !== null) {
      runwayText = `Runway neto: ${m.netRunwayMonths} meses (bruto: ${m.grossRunwayMonths} m)`;
    }
    setText("kpi-runway-text", runwayText);

    const buckets = finance.getChartBuckets(state, state.period);
    charts.renderIncomeExpenseChart(
      document.getElementById("dashboard-bar-chart"),
      document.getElementById("chart-subtitle"),
      state.period,
      buckets
    );

    setText("ob-receivables-amount", utils.formatMoney(m.pendingReceivables));
    const recBar = document.getElementById("ob-receivables-bar");
    if (recBar) recBar.style.width = `${m.receivablesProgressPct}%`;
    setText(
      "ob-receivables-meta",
      `${m.pendingReceivablesCount} pendiente(s)${m.overdueReceivablesCount ? ` • ${m.overdueReceivablesCount} vencida(s)` : ""} • ${m.receivablesProgressPct}% cobrado`
    );

    setText("ob-payables-amount", utils.formatMoney(m.pendingPayables));
    const payBar = document.getElementById("ob-payables-bar");
    if (payBar) payBar.style.width = `${m.payablesProgressPct}%`;
    setText(
      "ob-payables-meta",
      `${m.pendingPayablesCount} pendiente(s)${m.overduePayablesCount ? ` • ${m.overduePayablesCount} vencida(s)` : ""} • ${m.payablesProgressPct}% pagado`
    );

    if (!m.expenseBreakdown.hasExpenses) {
      setText("flow-summary-line", "Sin gastos registrados en el periodo");
    } else {
      const topCats = m.expenseBreakdown.items
        .slice(0, 3)
        .map((it) => `${it.category} (${it.pct}%)`)
        .join(" • ");
      setText("flow-summary-line", topCats);
    }

    const dashTxBody = document.getElementById("dashboard-tx-body");
    if (dashTxBody) {
      const recent = state.transactions.slice(0, 5);
      dashTxBody.innerHTML =
        recent.length > 0
          ? recent.map((tx) => renderTxRow(tx, false)).join("")
          : ui.renderEmptyRow(5, "No hay movimientos registrados todavía.");
    }
  }

  function renderTxRow(tx, includeActions = false) {
    const iconMeta = ui.getTypeIconMeta(tx.type);
    const badgeClass =
      tx.type === "income"
        ? "badge-income"
        : tx.type === "capital"
          ? "badge-info"
          : "badge-neutral";
    const amountPrefix = tx.type === "expense" ? "-" : "+";
    const amountClass =
      tx.type === "income" ? "positive-text" : tx.type === "expense" ? "" : "warning-text";
    const accountLabel = tx.accountName || tx.account || "Cuenta";

    return `
      <tr>
        <td>
          <div class="tx-entity">
            <span class="tx-icon ${iconMeta.cssClass}" aria-hidden="true">${iconMeta.symbol}</span>
            <div>
              <strong>${utils.escapeHtml(tx.title)}</strong>
              <span class="tx-sub">${utils.escapeHtml(tx.sub || "Operación")}</span>
            </div>
          </div>
        </td>
        <td><span class="badge ${badgeClass}">${utils.escapeHtml(tx.category)}</span></td>
        <td>${utils.escapeHtml(accountLabel)}</td>
        <td>${utils.escapeHtml(utils.formatDateEs(tx.date))}</td>
        <td class="text-right mono ${amountClass}">${amountPrefix}${utils.escapeHtml(utils.formatMoney(tx.amount))}</td>
        ${
          includeActions
            ? `<td class="text-right"><button type="button" class="btn-danger-ghost" data-delete-tx="${utils.escapeHtml(tx.id)}">Eliminar</button></td>`
            : ""
        }
      </tr>
    `;
  }

  function renderSimulator(state, m) {
    const simInputs = Object.assign({}, config.DEFAULT_SIMULATION, state.simulation || {});

    const syncSlider = (inputId, labelId) => {
      const input = document.getElementById(inputId);
      const label = document.getElementById(labelId);
      if (!input) return;
      const val = Number(simInputs[input.dataset.simKey]) || 0;
      input.value = val;
      if (label) label.textContent = `${val > 0 ? "+" : ""}${val}%`;
    };

    syncSlider("sim-expense-pct", "sim-expense-pct-val");
    syncSlider("sim-sales-pct", "sim-sales-pct-val");
    syncSlider("sim-price-pct", "sim-price-pct-val");

    const setInputVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };

    setInputVal("sim-horizon", simInputs.horizonMonths);
    setInputVal("sim-extra-payroll", simInputs.extraPayroll);
    setInputVal("sim-new-debt", simInputs.newDebt);
    setInputVal("sim-loan-term", simInputs.loanTermMonths);
    setInputVal("sim-loan-rate", simInputs.loanRatePct);

    const sim = finance.getSimulatedMetrics(state, m);

    setText(
      "sim-results-subtitle",
      `Proyección a ${sim.horizonMonths} ${sim.horizonMonths === 1 ? "mes" : "meses"} contra escenario base (prom. mensual)`
    );
    setText("sim-base-balance", utils.formatMoney(sim.baseProjectedBalance));
    setText("sim-proj-balance", utils.formatMoney(sim.simCashBalance));

    const deltaEl = document.getElementById("sim-delta-balance");
    if (deltaEl) {
      deltaEl.textContent = utils.formatMoney(sim.deltaCashVsBase, true);
      deltaEl.className = `mono ${
        sim.deltaCashVsBase > 0
          ? "positive-text"
          : sim.deltaCashVsBase < 0
            ? "negative-text"
            : ""
      }`;
    }

    setText("sim-proj-income", utils.formatMoney(sim.simMonthlyIncome));
    setText("sim-proj-operating-expense", utils.formatMoney(sim.simMonthlyOperatingExpense));
    setText("sim-debt-payment", utils.formatMoney(sim.monthlyDebtPayment));

    const flowEl = document.getElementById("sim-proj-flow");
    if (flowEl) {
      flowEl.textContent = utils.formatMoney(sim.simMonthlyNetFlow, true);
      flowEl.className = `mono ${
        sim.simMonthlyNetFlow > 0
          ? "positive-text"
          : sim.simMonthlyNetFlow < 0
            ? "negative-text"
            : ""
      }`;
    }

    const netPosEl = document.getElementById("sim-net-position");
    if (netPosEl) {
      netPosEl.textContent = utils.formatMoney(sim.simNetPosition);
      netPosEl.className = `mono ${
        sim.simNetPosition > sim.baseProjectedBalance
          ? "positive-text"
          : sim.simNetPosition < sim.baseProjectedBalance
            ? "negative-text"
            : ""
      }`;
    }

    const maxVal = Math.max(sim.baseProjectedBalance, sim.simCashBalance, 1);
    const barReal = document.getElementById("sim-bar-real");
    const barProj = document.getElementById("sim-bar-proj");

    if (barReal) {
      barReal.style.width = `${Math.min(100, Math.max(4, Math.round((Math.max(0, sim.baseProjectedBalance) / maxVal) * 100)))}%`;
    }
    if (barProj) {
      barProj.style.width = `${Math.min(100, Math.max(4, Math.round((Math.max(0, sim.simCashBalance) / maxVal) * 100)))}%`;
      barProj.classList.toggle("danger", sim.simMonthlyNetFlow < 0 || sim.simCashBalance < 0);
    }

    const verdict = document.getElementById("sim-verdict-banner");
    if (verdict) {
      verdict.className = `sim-verdict alert-${sim.verdictLevel}`;
      verdict.textContent = sim.verdictText;
    }
  }

  function renderAccounts(state, m) {
    setText("accounts-total-balance", utils.formatMoney(m.totalBalance));

    const grid = document.getElementById("accounts-grid");
    if (!grid) return;

    if (state.accounts.length === 0) {
      grid.innerHTML =
        '<div class="chart-empty-state">No hay cuentas registradas. Agrega una cuenta para comenzar.</div>';
      return;
    }

    const activeKey = getActiveProfileKey();
    grid.innerHTML = state.accounts
      .map((acc) => {
        const isCredit = acc.isCredit || config.isCreditAccountType(acc.type, activeKey);
        const statusLabel = isCredit ? "Tarjeta / Crédito" : "Liquidez activa";
        return `
          <article class="kpi-card">
            <div class="kpi-header">
              <span class="kpi-label">${utils.escapeHtml(acc.type)}</span>
              <span class="badge badge-neutral">${utils.escapeHtml(acc.number)}</span>
            </div>
            <h3 class="account-card-title">${utils.escapeHtml(acc.name)}</h3>
            <div class="kpi-value mono ${acc.balance < 0 ? "negative-text" : ""}">${utils.formatMoney(acc.balance)}</div>
            <div class="kpi-subtext">Moneda: ${utils.escapeHtml(acc.currency)} • ${statusLabel}</div>
          </article>
        `;
      })
      .join("");
  }

  function getFilteredTransactions(state = getState()) {
    if (!state) return [];

    const filterType = document.getElementById("tx-filter-type")?.value || "all";
    const filterCat = document.getElementById("tx-filter-category")?.value || "all";
    const filterAccId = document.getElementById("tx-filter-account")?.value || "all";
    const searchTerm = (document.getElementById("tx-search-input")?.value || "")
      .toLowerCase()
      .trim();

    const selectedAcc = state.accounts.find((a) => String(a.id) === String(filterAccId));

    return state.transactions.filter((tx) => {
      const matchesType = filterType === "all" || tx.type === filterType;
      const matchesCat = filterCat === "all" || tx.category === filterCat;
      const matchesAcc =
        filterAccId === "all" ||
        String(tx.accountId) === String(filterAccId) ||
        (selectedAcc && (tx.accountName === selectedAcc.name || tx.account === selectedAcc.name));
      const accText = (tx.accountName || tx.account || "").toLowerCase();
      const matchesText =
        !searchTerm ||
        tx.title.toLowerCase().includes(searchTerm) ||
        (tx.sub || "").toLowerCase().includes(searchTerm) ||
        tx.category.toLowerCase().includes(searchTerm) ||
        accText.includes(searchTerm);

      return matchesType && matchesCat && matchesAcc && matchesText;
    });
  }

  function renderTransactions(state = getState()) {
    const tbody = document.getElementById("all-tx-body");
    if (!tbody) return;

    const filtered = getFilteredTransactions(state);
    tbody.innerHTML =
      filtered.length > 0
        ? filtered.map((tx) => renderTxRow(tx, true)).join("")
        : ui.renderEmptyRow(6, "No hay movimientos que coincidan con los filtros aplicados.");
  }

  function renderObligations(state, m) {
    const activeModeKey = getActiveProfileKey();
    setText("tab-receivables-total", utils.formatMoney(m.pendingReceivables));
    setText("tab-payables-total", utils.formatMoney(m.pendingPayables));
    syncObTabsUI(state.activeObTab || "receivables");

    const statusFilter = document.getElementById("ob-filter-status")?.value || "all";
    const matchesStatus = (displayStatus, isSettled) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "settled") return isSettled;
      return displayStatus === statusFilter;
    };

    const scopedReceivables = getScopedObligations(state.receivables, activeModeKey);
    const scopedPayables = getScopedObligations(state.payables, activeModeKey);

    const recBody = document.getElementById("receivables-body");
    if (recBody) {
      const recRows = scopedReceivables
        .map((item) => ({
          item,
          displayStatus: finance.getObligationDisplayStatus(item, m.referenceISO)
        }))
        .filter(({ displayStatus }) => matchesStatus(displayStatus, displayStatus === "Cobrado"));

      recBody.innerHTML =
        recRows.length > 0
          ? recRows
              .map(
                ({ item, displayStatus }) => `
              <tr>
                <td><strong>${utils.escapeHtml(item.client)}</strong></td>
                <td>${utils.escapeHtml(item.concept)}</td>
                <td>${utils.escapeHtml(utils.formatDateEs(item.dueDate))}</td>
                <td><span class="badge ${ui.getStatusBadgeClass(displayStatus)}">${utils.escapeHtml(displayStatus)}</span></td>
                <td class="text-right mono">${utils.escapeHtml(utils.formatMoney(item.amount))}</td>
                <td class="text-right">
                  ${
                    displayStatus !== "Cobrado"
                      ? `<button type="button" class="btn-secondary" data-settle-receivable="${utils.escapeHtml(item.id)}">Registrar cobro</button>`
                      : `<span class="tx-sub">Conciliado</span>`
                  }
                </td>
              </tr>
            `
              )
              .join("")
          : ui.renderEmptyRow(6, "No hay registros por cobrar en esta vista.");
    }

    const payBody = document.getElementById("payables-body");
    if (payBody) {
      const payRows = scopedPayables
        .map((item) => ({
          item,
          displayStatus: finance.getObligationDisplayStatus(item, m.referenceISO)
        }))
        .filter(({ displayStatus }) => matchesStatus(displayStatus, displayStatus === "Pagado"));

      payBody.innerHTML =
        payRows.length > 0
          ? payRows
              .map(
                ({ item, displayStatus }) => `
              <tr>
                <td><strong>${utils.escapeHtml(item.vendor)}</strong></td>
                <td>${utils.escapeHtml(item.concept)}</td>
                <td>${utils.escapeHtml(utils.formatDateEs(item.dueDate))}</td>
                <td><span class="badge ${ui.getStatusBadgeClass(displayStatus)}">${utils.escapeHtml(displayStatus)}</span></td>
                <td class="text-right mono">${utils.escapeHtml(utils.formatMoney(item.amount))}</td>
                <td class="text-right">
                  ${
                    displayStatus !== "Pagado"
                      ? `<button type="button" class="btn-secondary" data-settle-payable="${utils.escapeHtml(item.id)}">Pagar ahora</button>`
                      : `<span class="tx-sub">Liquidado</span>`
                  }
                </td>
              </tr>
            `
              )
              .join("")
          : ui.renderEmptyRow(6, "No hay registros por pagar en esta vista.");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const initialMode = getActiveProfile().key;
    if (ui && typeof ui.setActiveProfileMode === "function") {
      ui.setActiveProfileMode(initialMode);
    }

    document.querySelectorAll("[data-profile-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modeKey = normalizeModeKey(btn.dataset.profileMode);
        if (currentSession.user) {
          linkEmailToMode(currentSession.user.email, modeKey);
        }
        if (ui && typeof ui.setActiveProfileMode === "function") {
          ui.setActiveProfileMode(modeKey);
        }
        renderCompanySwitcherList();
        syncTxModalCategories();
        populateCategoryFilter();
        renderCurrentView();
        const label = modeKey === "personal" ? "Finanzas Personales" : "Empresa";
        ui.showToast(`Modo cambiado a ${label}`, "info");
      });
    });

    document.getElementById("reg-profile-mode")?.addEventListener("change", (e) => {
      const modeKey = e.target.value;
      if (ui && typeof ui.setActiveProfileMode === "function") {
        ui.setActiveProfileMode(modeKey);
      }
    });

    document.querySelectorAll(".auth-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchAuthTab(btn.dataset.authTab));
    });

    document.querySelectorAll(".demo-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const emailEl = document.getElementById("login-email");
        const passEl = document.getElementById("login-password");
        if (emailEl) emailEl.value = chip.dataset.demoEmail || "";
        if (passEl) passEl.value = "123456";
      });
    });

    document.getElementById("login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const email = document.getElementById("login-email").value.trim();
        const password = document.getElementById("login-password").value;
        await api.login(email, password);
        e.target.reset();
        setText("login-error", "");
        await refreshSessionAndRender();
        ui.showToast(`Bienvenido a ${currentSession.user?.company || "tu cuenta"}`, "success");
      } catch (err) {
        setText("login-error", err.message || "Error al iniciar sesión.");
      }
    });

    document.getElementById("register-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const selectedMode = normalizeModeKey(
          document.getElementById("reg-profile-mode")?.value || "empresa"
        );
        const company = document.getElementById("reg-company").value.trim();
        const email = document.getElementById("reg-email").value.trim();
        const password = document.getElementById("reg-password").value;
        const initialBalance = parseFloat(document.getElementById("reg-balance").value) || 0;
        linkEmailToMode(email, selectedMode);
        await api.register({ company, email, password, initialBalance });
        e.target.reset();
        setText("register-error", "");
        await refreshSessionAndRender(selectedMode);
        ui.showToast(`Cuenta creada para ${company}`, "success");
      } catch (err) {
        setText("register-error", err.message || "Error al registrar la cuenta.");
      }
    });

    document.getElementById("btn-company-switcher")?.addEventListener("click", () => {
      const dropdown = document.getElementById("company-dropdown");
      setCompanyDropdownOpen(!dropdown?.classList.contains("open"));
    });

    document.getElementById("company-accounts-list")?.addEventListener("click", () => {
      setCompanyDropdownOpen(false);
    });

    document.getElementById("btn-add-login-account")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleForceLogout("register", false);
    });

    document.getElementById("btn-logout")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleForceLogout("login", true);
    });

    document.addEventListener("click", (e) => {
      if (e.target.closest("#btn-logout")) {
        e.preventDefault();
        handleForceLogout("login", true);
        return;
      }
      if (e.target.closest("#btn-add-login-account")) {
        e.preventDefault();
        handleForceLogout("register", false);
        return;
      }
      if (!e.target.closest(".company-switcher-wrap")) {
        setCompanyDropdownOpen(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        ui.closeAllModals();
        setCompanyDropdownOpen(false);
      }
    });

    document.addEventListener("click", (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      const targetView = link.getAttribute("href").replace("#", "");
      if (!document.getElementById(`view-${targetView}`)) return;

      e.preventDefault();
      const state = getState();
      if (state && link.dataset.obTab) {
        state.activeObTab = link.dataset.obTab;
      }
      setActiveView(targetView);
    });

    document.querySelectorAll(".module-tab").forEach((btn) => {
      btn.addEventListener("click", () => setActiveObTab(btn.dataset.obPanel));
    });

    document.querySelectorAll(".period-filter .filter-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const state = getState();
        if (!state) return;
        state.period = btn.dataset.period;
        if (currentSession.user && currentSession.user.data) {
          currentSession.user.data.period = state.period;
        }
        renderCurrentView();
        await api.updatePreferences({ period: state.period });
      });
    });

    document.getElementById("btn-open-modal")?.addEventListener("click", () => {
      populateAccountSelects();
      const dateEl = document.getElementById("new-tx-date");
      if (dateEl) dateEl.value = utils.getTodayISO();
      syncTxModalCategories();
      ui.openModal("tx-modal");
    });

    document.getElementById("new-tx-type")?.addEventListener("change", syncTxModalCategories);

    document.getElementById("btn-open-account-modal")?.addEventListener("click", () => {
      if (ui && typeof ui.applyProfileModeUI === "function") {
        ui.applyProfileModeUI(getActiveProfile().key);
      }
      ui.openModal("account-modal");
    });

    document.getElementById("btn-open-ob-modal")?.addEventListener("click", () => {
      const state = getState();
      const kindEl = document.getElementById("new-ob-kind");
      const dateEl = document.getElementById("new-ob-date");
      if (kindEl && state) {
        kindEl.value = state.activeObTab === "payables" ? "payable" : "receivable";
      }
      if (dateEl) dateEl.value = utils.getTodayISO();
      ui.openModal("ob-modal");
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => ui.closeModal(btn.dataset.closeModal));
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) ui.closeModal(backdrop.id);
      });
    });

    document.getElementById("new-tx-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api.createTransaction({
          title: document.getElementById("new-tx-title").value,
          sub: document.getElementById("new-tx-sub").value,
          type: document.getElementById("new-tx-type").value,
          category: document.getElementById("new-tx-category").value,
          accountId: document.getElementById("new-tx-account").value,
          date: document.getElementById("new-tx-date").value,
          amount: parseFloat(document.getElementById("new-tx-amount").value)
        });
        e.target.reset();
        ui.closeModal("tx-modal");
        await refreshSessionAndRender();
        ui.showToast("Movimiento registrado correctamente", "success");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    document.getElementById("all-tx-body")?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-delete-tx]");
      if (!btn) return;
      if (!window.confirm("¿Eliminar este movimiento y revertir su efecto en el saldo?")) {
        return;
      }
      try {
        await api.deleteTransaction(btn.dataset.deleteTx);
        await refreshSessionAndRender();
        ui.showToast("Movimiento eliminado y saldo actualizado", "info");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    document.getElementById("btn-export-csv")?.addEventListener("click", () => {
      const rows = getFilteredTransactions();
      if (rows.length === 0) {
        ui.showToast("No hay movimientos para exportar.", "warning");
        return;
      }
      const headers = ["Fecha", "Concepto", "Nota", "Tipo", "Categoría", "Cuenta", "Monto (MXN)"];
      const csvRows = rows.map((tx) => [
        tx.date,
        tx.title,
        tx.sub || "",
        tx.type === "income" ? "Ingreso" : tx.type === "expense" ? "Gasto" : "Ahorro / Capital",
        tx.category,
        tx.accountName || tx.account || "",
        tx.type === "expense" ? -tx.amount : tx.amount
      ]);
      const companySlug = (currentSession.user?.company || "perfil")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      utils.downloadCSV(`transacciones-${companySlug}-${utils.getTodayISO()}.csv`, headers, csvRows);
      ui.showToast(`Exportados ${rows.length} movimientos a CSV`, "success");
    });

    document.getElementById("new-account-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api.createBankAccount({
          name: document.getElementById("new-acc-name").value,
          type: document.getElementById("new-acc-type").value,
          number: document.getElementById("new-acc-number").value,
          balance: parseFloat(document.getElementById("new-acc-balance").value) || 0
        });
        e.target.reset();
        ui.closeModal("account-modal");
        await refreshSessionAndRender();
        ui.showToast("Cuenta agregada", "success");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    document.getElementById("new-ob-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const activeMode = getActiveProfileKey();
        const kind = document.getElementById("new-ob-kind").value;
        const created = await api.createObligation({
          kind,
          entity: document.getElementById("new-ob-entity").value,
          concept: document.getElementById("new-ob-concept").value,
          dueDate: document.getElementById("new-ob-date").value,
          amount: parseFloat(document.getElementById("new-ob-amount").value),
          profileMode: activeMode
        });

        await refreshSessionAndRender(activeMode);

        const state = getState();
        if (state) {
          const targetList = kind === "payable" ? state.payables : state.receivables;
          const match =
            (created && created.id != null && targetList.find((x) => String(x.id) === String(created.id))) ||
            targetList[0];
          if (match && match.id != null) {
            setObligationMode(match.id, activeMode);
          }
          renderCurrentView();
        }

        e.target.reset();
        ui.closeModal("ob-modal");
        ui.showToast("Registro guardado", "success");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    document.getElementById("receivables-body")?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-settle-receivable]");
      if (!btn) return;
      try {
        const accountId = document.getElementById("ob-settle-account")?.value;
        await api.settleObligation({
          kind: "receivable",
          id: btn.dataset.settleReceivable,
          accountId
        });
        await refreshSessionAndRender();
        ui.showToast("Cobro registrado e ingreso actualizado", "success");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    document.getElementById("payables-body")?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-settle-payable]");
      if (!btn) return;
      try {
        const accountId = document.getElementById("ob-settle-account")?.value;
        await api.settleObligation({
          kind: "payable",
          id: btn.dataset.settlePayable,
          accountId
        });
        await refreshSessionAndRender();
        ui.showToast("Pago registrado y descontado de la cuenta", "success");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    ["tx-filter-type", "tx-filter-category", "tx-filter-account"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", () => renderTransactions());
    });
    document.getElementById("tx-search-input")?.addEventListener("input", () => renderTransactions());
    document.getElementById("ob-filter-status")?.addEventListener("change", () => {
      const state = getState();
      if (state) {
        const baseMetrics = finance.getFinancialMetrics(state);
        renderObligations(state, getScopedMetrics(state, baseMetrics, getActiveProfileKey()));
      }
    });

    document.querySelectorAll("[data-sim-key]").forEach((ctrl) => {
      const eventName = ctrl.tagName === "SELECT" ? "change" : "input";
      ctrl.addEventListener(eventName, async (e) => {
        const state = getState();
        if (!state) return;
        const key = e.target.dataset.simKey;
        const val = parseFloat(e.target.value);
        state.simulation[key] = Number.isFinite(val) ? val : 0;
        if (currentSession.user && currentSession.user.data) {
          currentSession.user.data.simulation = Object.assign(
            {},
            currentSession.user.data.simulation || {},
            { [key]: state.simulation[key] }
          );
        }
        const baseMetrics = finance.getFinancialMetrics(state);
        renderSimulator(state, getScopedMetrics(state, baseMetrics, getActiveProfileKey()));
        await api.updateSimulation({ [key]: state.simulation[key] });
      });
    });

    document.getElementById("btn-reset-sim")?.addEventListener("click", async () => {
      const state = getState();
      if (!state) return;
      state.simulation = Object.assign({}, config.DEFAULT_SIMULATION);
      if (currentSession.user && currentSession.user.data) {
        currentSession.user.data.simulation = Object.assign({}, config.DEFAULT_SIMULATION);
      }
      const baseMetrics = finance.getFinancialMetrics(state);
      renderSimulator(state, getScopedMetrics(state, baseMetrics, getActiveProfileKey()));
      await api.updateSimulation(state.simulation);
      ui.showToast("Variables del simulador restablecidas", "info");
    });

    document.getElementById("btn-reset-demo")?.addEventListener("click", async () => {
      const company = currentSession.user?.company || "este perfil";
      if (
        !window.confirm(
          `¿Seguro que deseas reiniciar todos los datos de ${company}? Se perderán los movimientos agregados manualmente.`
        )
      ) {
        return;
      }
      try {
        await api.resetCurrentCompany();
        await refreshSessionAndRender();
        ui.showToast(`Datos de ${company} restablecidos`, "info");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    refreshSessionAndRender().catch((err) => {
      ui.showToast(err.message || "Error al inicializar el sistema", "error");
    });
  });
})(typeof window !== "undefined" ? window : globalThis);
