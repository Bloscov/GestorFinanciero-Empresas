/* =========================================================
   SIN NOMBRE ERP — CONTROLADOR PRINCIPAL SPA
   ========================================================= */
(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const config = ERP.config;
  const utils = ERP.utils;
  const finance = ERP.finance;
  const api = ERP.api;
  const charts = ERP.charts;
  const ui = ERP.ui;

  let currentSession = {
    user: null,
    accountsSummary: []
  };

  function getState() {
    return currentSession.user ? currentSession.user.data : null;
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  /* ---------------- SESIÓN Y CAMBIO DE EMPRESAS ---------------- */
  async function refreshSessionAndRender() {
    currentSession = await api.getSession();
    updateAuthUI();
  }

  function updateAuthUI() {
    const user = currentSession.user;
    const authScreen = document.getElementById("auth-screen");
    const appShell = document.getElementById("app-shell");

    if (!user) {
      authScreen.classList.remove("hidden");
      appShell.classList.add("hidden");
      return;
    }

    authScreen.classList.add("hidden");
    appShell.classList.remove("hidden");

    setText("sidebar-company-avatar", utils.getInitials(user.company));
    setText("sidebar-company-name", user.company);
    setText("sidebar-company-email", user.email);
    setText("topbar-company-name", user.company);

    renderCompanySwitcherList();
    applyActiveViewToDOM(user.data.activeView || "dashboard");
    renderCurrentView();
  }

  function renderCompanySwitcherList() {
    const container = document.getElementById("company-accounts-list");
    if (!container) return;

    const currentEmail = currentSession.user ? currentSession.user.email : null;
    const list = currentSession.accountsSummary || [];

    container.innerHTML = list
      .map((u) => {
        const isActive = u.email === currentEmail;
        return `
          <button
            type="button"
            class="dropdown-account-item ${isActive ? "active" : ""}"
            role="menuitem"
            data-switch-email="${utils.escapeHtml(u.email)}"
          >
            <span>${utils.escapeHtml(u.company)}</span>
            <span aria-hidden="true">${isActive ? "✓" : ""}</span>
          </button>
        `;
      })
      .join("");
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

  /* ---------------- NAVEGACIÓN Y SINCRONIZACIÓN DE SELECTS ---------------- */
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
    applyActiveViewToDOM(viewName);
    renderCurrentView();
    await api.updatePreferences({ activeView: viewName, activeObTab: state.activeObTab });
  }

  async function setActiveObTab(tabName) {
    const state = getState();
    if (!state) return;

    state.activeObTab = tabName;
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
      if (accounts.some((a) => a.id === prev)) txAccountEl.value = prev;
    }

    const filterAccountEl = document.getElementById("tx-filter-account");
    if (filterAccountEl) {
      const prev = filterAccountEl.value || "all";
      filterAccountEl.innerHTML =
        '<option value="all">Todas las cuentas</option>' +
        accounts
          .map((acc) => `<option value="${utils.escapeHtml(acc.id)}">${utils.escapeHtml(acc.name)}</option>`)
          .join("");
      if (prev === "all" || accounts.some((a) => a.id === prev)) {
        filterAccountEl.value = prev;
      }
    }

    const obSettleEl = document.getElementById("ob-settle-account");
    if (obSettleEl) {
      const prev = obSettleEl.value;
      obSettleEl.innerHTML = accounts
        .map((acc) => `<option value="${utils.escapeHtml(acc.id)}">${utils.escapeHtml(acc.name)}</option>`)
        .join("");
      if (accounts.some((a) => a.id === prev)) {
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

    const prev = filterCatEl.value || "all";
    const categorySet = new Set([
      ...config.CATEGORIES.income,
      ...config.CATEGORIES.expense,
      ...config.CATEGORIES.capital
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

    const list = config.CATEGORIES[typeEl.value] || config.CATEGORIES.expense;
    catEl.innerHTML = list
      .map((cat) => `<option value="${utils.escapeHtml(cat)}">${utils.escapeHtml(cat)}</option>`)
      .join("");
  }

  /* ---------------- RENDERIZADO DE VISTAS ---------------- */
  function renderCurrentView() {
    const state = getState();
    if (!state) return;

    const metrics = finance.getFinancialMetrics(state);

    document.querySelectorAll(".period-filter .filter-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.period === state.period);
    });

    populateAccountSelects();
    populateCategoryFilter();

    switch (state.activeView) {
      case "simulador":
        renderSimulator(metrics);
        break;
      case "cuentas":
        renderAccounts(metrics);
        break;
      case "transacciones":
        renderTransactions();
        break;
      case "obligaciones":
        renderObligations(metrics);
        break;
      case "dashboard":
      default:
        renderDashboard(metrics);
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

  function renderDashboard(m) {
    const state = getState();

    // Banner inteligente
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

    // KPI 1: Liquidez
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

    // KPI 2: Ingresos
    setText("kpi-income-value", utils.formatMoney(m.periodIncome));
    applyTrendBadge(document.getElementById("kpi-income-trend"), m.incomeTrendPct, false);
    setText(
      "kpi-income-subtext",
      `Periodo: ${state.period} • Prom. ${utils.formatMoney(m.monthlyAvgIncome)}/mes`
    );

    // KPI 3: Gastos
    setText("kpi-expense-value", utils.formatMoney(m.periodExpense));
    applyTrendBadge(document.getElementById("kpi-expense-trend"), m.expenseTrendPct, true);
    setText(
      "kpi-margin-text",
      m.operatingMarginPct !== null
        ? `Margen operativo neto: ${m.operatingMarginPct}%`
        : "Margen operativo neto: --"
    );

    // KPI 4: Flujo Neto + Runway mensual fijo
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

    let runwayText = "Runway mensual: sin egresos operativos";
    if (m.isSelfSustaining) {
      runwayText = `Autosustentable (gasto prom: ${utils.formatMoney(m.monthlyAvgExpense)}/mes)`;
    } else if (m.netRunwayMonths !== null) {
      runwayText = `Runway neto: ${m.netRunwayMonths} meses (bruto: ${m.grossRunwayMonths} m)`;
    }
    setText("kpi-runway-text", runwayText);

    // Gráfica dinámica
    const buckets = finance.getChartBuckets(state, state.period);
    charts.renderIncomeExpenseChart(
      document.getElementById("dashboard-bar-chart"),
      document.getElementById("chart-subtitle"),
      state.period,
      buckets
    );

    // Compromisos financieros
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

    // Movimientos recientes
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

  function renderSimulator(m) {
    const state = getState();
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

  function renderAccounts(m) {
    const state = getState();
    setText("accounts-total-balance", utils.formatMoney(m.totalBalance));

    const grid = document.getElementById("accounts-grid");
    if (!grid) return;

    if (state.accounts.length === 0) {
      grid.innerHTML =
        '<div class="chart-empty-state">No hay cuentas bancarias registradas. Agrega una cuenta para comenzar.</div>';
      return;
    }

    grid.innerHTML = state.accounts
      .map((acc) => {
        const isCredit = acc.isCredit || config.isCreditAccountType(acc.type);
        const statusLabel = isCredit ? "Línea de crédito" : "Liquidez activa";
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

  function getFilteredTransactions() {
    const state = getState();
    if (!state) return [];

    const filterType = document.getElementById("tx-filter-type")?.value || "all";
    const filterCat = document.getElementById("tx-filter-category")?.value || "all";
    const filterAccId = document.getElementById("tx-filter-account")?.value || "all";
    const searchTerm = (document.getElementById("tx-search-input")?.value || "")
      .toLowerCase()
      .trim();

    const selectedAcc = state.accounts.find((a) => a.id === filterAccId);

    return state.transactions.filter((tx) => {
      const matchesType = filterType === "all" || tx.type === filterType;
      const matchesCat = filterCat === "all" || tx.category === filterCat;
      const matchesAcc =
        filterAccId === "all" ||
        tx.accountId === filterAccId ||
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

  function renderTransactions() {
    const tbody = document.getElementById("all-tx-body");
    if (!tbody) return;

    const filtered = getFilteredTransactions();
    tbody.innerHTML =
      filtered.length > 0
        ? filtered.map((tx) => renderTxRow(tx, true)).join("")
        : ui.renderEmptyRow(6, "No hay movimientos que coincidan con los filtros aplicados.");
  }

  function renderObligations(m) {
    const state = getState();
    setText("tab-receivables-total", utils.formatMoney(m.pendingReceivables));
    setText("tab-payables-total", utils.formatMoney(m.pendingPayables));
    syncObTabsUI(state.activeObTab || "receivables");

    const statusFilter = document.getElementById("ob-filter-status")?.value || "all";
    const matchesStatus = (displayStatus, isSettled) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "settled") return isSettled;
      return displayStatus === statusFilter;
    };

    const recBody = document.getElementById("receivables-body");
    if (recBody) {
      const recRows = state.receivables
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
          : ui.renderEmptyRow(6, "No hay cuentas por cobrar en esta vista.");
    }

    const payBody = document.getElementById("payables-body");
    if (payBody) {
      const payRows = state.payables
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
          : ui.renderEmptyRow(6, "No hay cuentas por pagar en esta vista.");
    }
  }

  /* ---------------- EVENTOS ---------------- */
  document.addEventListener("DOMContentLoaded", () => {
    // Tabs de Login / Registro
    document.querySelectorAll(".auth-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchAuthTab(btn.dataset.authTab));
    });

    // Chips demo
    document.querySelectorAll(".demo-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const emailEl = document.getElementById("login-email");
        const passEl = document.getElementById("login-password");
        if (emailEl) emailEl.value = chip.dataset.demoEmail || "";
        if (passEl) passEl.value = "123456";
      });
    });

    // Login
    document.getElementById("login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const email = document.getElementById("login-email").value.trim();
        const password = document.getElementById("login-password").value;
        await api.login(email, password);
        e.target.reset();
        setText("login-error", "");
        await refreshSessionAndRender();
        ui.showToast(`Bienvenido a ${currentSession.user?.company || "tu ERP"}`, "success");
      } catch (err) {
        setText("login-error", err.message || "Error al iniciar sesión.");
      }
    });

    // Registro
    document.getElementById("register-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const company = document.getElementById("reg-company").value.trim();
        const email = document.getElementById("reg-email").value.trim();
        const password = document.getElementById("reg-password").value;
        const initialBalance = parseFloat(document.getElementById("reg-balance").value) || 0;
        await api.register({ company, email, password, initialBalance });
        e.target.reset();
        setText("register-error", "");
        await refreshSessionAndRender();
        ui.showToast(`Cuenta creada para ${company}`, "success");
      } catch (err) {
        setText("register-error", err.message || "Error al registrar la cuenta.");
      }
    });

    // Dropdown cambiar cuenta
    document.getElementById("btn-company-switcher")?.addEventListener("click", () => {
      const dropdown = document.getElementById("company-dropdown");
      setCompanyDropdownOpen(!dropdown?.classList.contains("open"));
    });

    document.getElementById("company-accounts-list")?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-switch-email]");
      if (!btn) return;
      try {
        await api.switchAccount(btn.dataset.switchEmail);
        setCompanyDropdownOpen(false);
        await refreshSessionAndRender();
        ui.showToast(`Cambiaste a ${currentSession.user?.company}`, "info");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    document.getElementById("btn-add-login-account")?.addEventListener("click", async () => {
      await api.logout();
      setCompanyDropdownOpen(false);
      await refreshSessionAndRender();
      switchAuthTab("register");
    });

    document.getElementById("btn-logout")?.addEventListener("click", async () => {
      await api.logout();
      setCompanyDropdownOpen(false);
      await refreshSessionAndRender();
      switchAuthTab("login");
      ui.showToast("Sesión cerrada", "info");
    });

    // Cerrar dropdown al hacer clic fuera
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".company-switcher-wrap")) {
        setCompanyDropdownOpen(false);
      }
    });

    // Cerrar modales y dropdown con Escape
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        ui.closeAllModals();
        setCompanyDropdownOpen(false);
      }
    });

    // Navegación SPA (sidebar + enlaces internos como "Simular escenario" / "Gestionar")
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

    // Tabs del módulo Obligaciones
    document.querySelectorAll(".module-tab").forEach((btn) => {
      btn.addEventListener("click", () => setActiveObTab(btn.dataset.obPanel));
    });

    // Filtro de periodo
    document.querySelectorAll(".period-filter .filter-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const state = getState();
        if (!state) return;
        state.period = btn.dataset.period;
        renderCurrentView();
        await api.updatePreferences({ period: state.period });
      });
    });

    // Abrir / cerrar modales
    document.getElementById("btn-open-modal")?.addEventListener("click", () => {
      populateAccountSelects();
      const dateEl = document.getElementById("new-tx-date");
      if (dateEl) dateEl.value = utils.getTodayISO();
      syncTxModalCategories();
      ui.openModal("tx-modal");
    });

    document.getElementById("new-tx-type")?.addEventListener("change", syncTxModalCategories);

    document.getElementById("btn-open-account-modal")?.addEventListener("click", () => {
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

    // Crear movimiento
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

    // Eliminar movimiento (delegado)
    document.getElementById("all-tx-body")?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-delete-tx]");
      if (!btn) return;
      if (!window.confirm("¿Eliminar este movimiento y revertir su efecto en el saldo bancario?")) {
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

    // Exportar CSV de transacciones filtradas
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
        tx.type === "income" ? "Ingreso" : tx.type === "expense" ? "Gasto" : "Capital",
        tx.category,
        tx.accountName || tx.account || "",
        tx.type === "expense" ? -tx.amount : tx.amount
      ]);
      const companySlug = (currentSession.user?.company || "empresa")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      utils.downloadCSV(`transacciones-${companySlug}-${utils.getTodayISO()}.csv`, headers, csvRows);
      ui.showToast(`Exportados ${rows.length} movimientos a CSV`, "success");
    });

    // Nueva cuenta bancaria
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
        ui.showToast("Cuenta bancaria agregada", "success");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    // Nueva obligación
    document.getElementById("new-ob-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api.createObligation({
          kind: document.getElementById("new-ob-kind").value,
          entity: document.getElementById("new-ob-entity").value,
          concept: document.getElementById("new-ob-concept").value,
          dueDate: document.getElementById("new-ob-date").value,
          amount: parseFloat(document.getElementById("new-ob-amount").value)
        });
        e.target.reset();
        ui.closeModal("ob-modal");
        await refreshSessionAndRender();
        ui.showToast("Obligación registrada", "success");
      } catch (err) {
        ui.showToast(err.message, "error");
      }
    });

    // Liquidar obligaciones (delegado)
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
        ui.showToast("Cobro conciliado e ingreso registrado", "success");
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

    // Filtros transacciones y obligaciones
    ["tx-filter-type", "tx-filter-category", "tx-filter-account"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", renderTransactions);
    });
    document.getElementById("tx-search-input")?.addEventListener("input", renderTransactions);
    document.getElementById("ob-filter-status")?.addEventListener("change", () => {
      const state = getState();
      if (state) renderObligations(finance.getFinancialMetrics(state));
    });

    // Simulador
    document.querySelectorAll("[data-sim-key]").forEach((ctrl) => {
      const eventName = ctrl.tagName === "SELECT" ? "change" : "input";
      ctrl.addEventListener(eventName, async (e) => {
        const state = getState();
        if (!state) return;
        const key = e.target.dataset.simKey;
        const val = parseFloat(e.target.value);
        state.simulation[key] = Number.isFinite(val) ? val : 0;
        renderSimulator(finance.getFinancialMetrics(state));
        await api.updateSimulation({ [key]: state.simulation[key] });
      });
    });

    document.getElementById("btn-reset-sim")?.addEventListener("click", async () => {
      const state = getState();
      if (!state) return;
      state.simulation = Object.assign({}, config.DEFAULT_SIMULATION);
      renderSimulator(finance.getFinancialMetrics(state));
      await api.updateSimulation(state.simulation);
      ui.showToast("Variables del simulador restablecidas", "info");
    });

    // Reiniciar datos de empresa con confirmación
    document.getElementById("btn-reset-demo")?.addEventListener("click", async () => {
      const company = currentSession.user?.company || "esta empresa";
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
