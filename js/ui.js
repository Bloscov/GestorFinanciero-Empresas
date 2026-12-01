(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const utils = ERP.utils;
  const config = ERP.config || {};

  const TOAST_ICONS = {
    success: "✓",
    warning: "!",
    error: "✕",
    info: "i"
  };

  function getActiveProfileMode() {
    const storageKey = config.PROFILE_STORAGE_KEY || "sin_nombre_erp_profile_mode_v1";
    let saved = null;
    try {
      saved = root.localStorage ? root.localStorage.getItem(storageKey) : null;
    } catch {
      saved = null;
    }
    if (typeof config.getProfileMode === "function") {
      return config.getProfileMode(saved || config.DEFAULT_PROFILE || "empresa");
    }
    const modes = config.PROFILE_MODES || {};
    return modes[saved] || modes.empresa || { key: "empresa", label: "Empresa" };
  }

  function setActiveProfileMode(modeKey) {
    const key = String(modeKey || "empresa").trim().toLowerCase() === "personal"
      ? "personal"
      : "empresa";
    const storageKey = config.PROFILE_STORAGE_KEY || "sin_nombre_erp_profile_mode_v1";
    try {
      if (root.localStorage) {
        root.localStorage.setItem(storageKey, key);
      }
    } catch {
      // Ignorar restricciones de storage
    }
    applyProfileModeUI(key);
    return getActiveProfileMode();
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el && typeof text === "string") {
      el.textContent = text;
    }
  }

  function populateSelectOptions(selectEl, items, includeAllOption) {
    if (!selectEl) return;
    const currentVal = selectEl.value;
    selectEl.innerHTML = "";

    if (includeAllOption) {
      const allOpt = document.createElement("option");
      allOpt.value = "all";
      allOpt.textContent = includeAllOption;
      selectEl.appendChild(allOpt);
    }

    (items || []).forEach((item) => {
      const value = typeof item === "string" ? item : item.value;
      const label = typeof item === "string" ? item : item.label || item.value;
      const opt = document.createElement("option");
      opt.value = value;
      opt.textContent = label;
      selectEl.appendChild(opt);
    });

    if (currentVal && Array.from(selectEl.options).some((o) => o.value === currentVal)) {
      selectEl.value = currentVal;
    }
  }

  function syncCategorySelects(modeKey, txType) {
    const profile = typeof config.getProfileMode === "function"
      ? config.getProfileMode(modeKey)
      : getActiveProfileMode();
    const cats = profile.categories || config.CATEGORIES || {};

    const newTxCatSelect = document.getElementById("new-tx-category");
    const activeType = txType || (document.getElementById("new-tx-type")?.value || "income");
    const typeCats = cats[activeType] || cats.expense || [];
    populateSelectOptions(newTxCatSelect, typeCats, null);

    const filterCatSelect = document.getElementById("tx-filter-category");
    const combinedCats = Array.from(
      new Set([
        ...(cats.income || []),
        ...(cats.expense || []),
        ...(cats.capital || [])
      ])
    );
    populateSelectOptions(filterCatSelect, combinedCats, "Todas las categorías");
  }

  function applyProfileModeUI(modeKey) {
    const profile = typeof config.getProfileMode === "function"
      ? config.getProfileMode(modeKey)
      : getActiveProfileMode();
    const isPersonal = profile.key === "personal";

    document.querySelectorAll("[data-profile-mode]").forEach((btn) => {
      const active = btn.getAttribute("data-profile-mode") === profile.key;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    setText(
      "auth-subtitle",
      isPersonal
        ? "Organización de ingresos, gastos diarios y metas personales"
        : "Control financiero y flujo operativo para empresas"
    );
    setText(
      "reg-identity-label",
      isPersonal ? "Tu nombre o perfil" : "Nombre de la empresa"
    );
    const regCompanyInput = document.getElementById("reg-company");
    if (regCompanyInput) {
      regCompanyInput.placeholder = isPersonal
        ? "Ej. Héctor — Finanzas Personales"
        : "Ej. Logística Norte S.A.";
    }
    setText(
      "reg-balance-label",
      isPersonal ? "Saldo inicial disponible ($ MXN)" : "Saldo inicial bancario ($ MXN)"
    );

    setText(
      "sidebar-profile-badge",
      isPersonal ? "MODO PERSONAL" : "MODO EMPRESA"
    );
    setText(
      "topbar-subtitle",
      isPersonal
        ? "Control de ingresos, gastos y metas personales"
        : "Estado consolidado y análisis en tiempo real"
    );

    setText(
      "kpi-expense-label",
      isPersonal ? "Gastos del Periodo" : "Gastos Operativos"
    );
    setText(
      "nav-obligaciones-label",
      isPersonal ? "Cobros y Pagos" : "Obligaciones"
    );
    setText(
      "dashboard-obligations-title",
      isPersonal ? "Cobros y Pagos Pendientes" : "Compromisos Financieros"
    );
    setText(
      "dashboard-obligations-subtitle",
      isPersonal ? "Servicios, suscripciones y préstamos" : "Cartera activa y vencimientos"
    );
    setText(
      "ob-receivables-label",
      isPersonal ? "Por Cobrar (Préstamos / Reembolsos)" : "Cuentas por Cobrar"
    );
    setText(
      "ob-payables-label",
      isPersonal ? "Por Pagar (Servicios / Tarjetas)" : "Cuentas por Pagar"
    );
    setText(
      "obligations-view-title",
      isPersonal ? "Cobros y Pagos Pendientes" : "Módulo de Obligaciones"
    );
    setText(
      "obligations-view-subtitle",
      isPersonal
        ? "Administra tus pagos fijos, suscripciones o dinero por cobrar"
        : "Administra tus cuentas por cobrar y cuentas por pagar desde un solo lugar"
    );
    setText(
      "tab-receivables-label",
      isPersonal ? "Por Cobrar" : "Cuentas por Cobrar"
    );
    setText(
      "tab-payables-label",
      isPersonal ? "Por Pagar" : "Cuentas por Pagar"
    );
    setText("th-rec-entity", isPersonal ? "Persona / Origen" : "Cliente");
    setText("th-pay-entity", isPersonal ? "Servicio / Comercio" : "Proveedor");
    setText("ob-kind-rec-opt", isPersonal ? "Por Cobrar (Me deben)" : "Cuenta por Cobrar (Cliente)");
    setText("ob-kind-pay-opt", isPersonal ? "Por Pagar (Deuda / Servicio)" : "Cuenta por Pagar (Proveedor)");
    setText(
      "ob-entity-label",
      isPersonal ? "Persona, servicio o comercio" : "Cliente o Proveedor"
    );
    setText(
      "ob-concept-label",
      isPersonal ? "Concepto (ej. Luz, Internet, Préstamo)" : "Concepto / Factura"
    );

    setText(
      "new-tx-capital-option",
      isPersonal ? "Ahorro / Apartado" : "Aportación de Capital"
    );

    setText(
      "sim-controls-title",
      isPersonal ? "Variables de Tu Presupuesto" : "Variables del Escenario"
    );
    setText(
      "sim-expense-pct-label",
      isPersonal ? "Variación en gastos mensuales" : "Variación en gastos operativos"
    );
    setText(
      "sim-sales-pct-label",
      isPersonal ? "Variación en ingresos mensuales" : "Variación en volumen de ventas"
    );
    setText(
      "sim-price-pct-label",
      isPersonal ? "Ajuste de ingresos extra" : "Ajuste de precio promedio"
    );
    setText(
      "sim-extra-payroll-label",
      isPersonal ? "Gasto fijo adicional mensual ($ MXN / mes)" : "Contratación / Nómina adicional mensual ($ MXN / mes)"
    );
    setText(
      "sim-new-debt-label",
      isPersonal ? "Préstamo o compra a plazos ($ MXN)" : "Adquisición de crédito o deuda ($ MXN)"
    );

    const accTypeSelect = document.getElementById("new-acc-type");
    const accTypes = (profile.accountTypes || config.ACCOUNT_TYPES || []).map((t) =>
      typeof t === "string" ? t : t.value
    );
    populateSelectOptions(accTypeSelect, accTypes, null);

    syncCategorySelects(profile.key);
  }

  function showToast(message, variant = "info", durationMs = 3200) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast toast-${variant}`;
    toast.setAttribute("role", "status");
    const icon = TOAST_ICONS[variant] || TOAST_ICONS.info;

    toast.innerHTML = `
      <span class="toast-icon" aria-hidden="true">${icon}</span>
      <span class="toast-msg">${utils.escapeHtml(message)}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add("leaving");
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 220);
    }, durationMs);
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    if (modalId === "tx-modal") {
      syncCategorySelects(getActiveProfileMode().key);
    } else if (modalId === "account-modal") {
      applyProfileModeUI(getActiveProfileMode().key);
    }
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");

    const firstField = modal.querySelector("input, select, button:not(.modal-close)");
    if (firstField) {
      requestAnimationFrame(() => firstField.focus());
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-backdrop.open").forEach((modal) => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    });
  }

  function renderEmptyRow(colspan, message) {
    return `
      <tr class="empty-state-row">
        <td colspan="${Number(colspan) || 1}">${utils.escapeHtml(message)}</td>
      </tr>
    `;
  }

  function getStatusBadgeClass(status) {
    if (status === "Cobrado" || status === "Pagado") return "badge-income";
    if (status === "Vencida") return "badge-danger";
    if (status === "Pendiente") return "badge-warning";
    return "badge-neutral";
  }

  function getTypeIconMeta(type) {
    if (type === "income") return { symbol: "↓", cssClass: "in" };
    if (type === "capital") return { symbol: "◈", cssClass: "cap" };
    return { symbol: "↑", cssClass: "out" };
  }

  ERP.ui = {
    getActiveProfileMode,
    setActiveProfileMode,
    applyProfileModeUI,
    syncCategorySelects,
    showToast,
    openModal,
    closeModal,
    closeAllModals,
    renderEmptyRow,
    getStatusBadgeClass,
    getTypeIconMeta
  };
})(typeof window !== "undefined" ? window : globalThis);
