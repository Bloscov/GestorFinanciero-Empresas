/* =========================================================
   SIN NOMBRE ERP — RENDERIZADO DE GRÁFICAS DINÁMICAS
   ========================================================= */
(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const utils = ERP.utils;

  const SUBTITLES_BY_PERIOD = {
    Día: "Últimos 7 días (cifras reales en MXN)",
    Semana: "Últimas 4 semanas (cifras reales en MXN)",
    Mes: "Últimos 6 meses calendario (cifras reales en MXN)",
    Trimestre: "Últimos 6 meses — vista comparativa (cifras reales en MXN)",
    Año: "Últimos 12 meses calendario (cifras reales en MXN)"
  };

  /**
   * Renderiza la gráfica comparativa Ingresos vs. Gastos con tooltips dinámicos.
   */
  function renderIncomeExpenseChart(containerEl, subtitleEl, period, buckets) {
    if (subtitleEl) {
      subtitleEl.textContent = SUBTITLES_BY_PERIOD[period] || SUBTITLES_BY_PERIOD.Mes;
    }
    if (!containerEl) return;

    if (!Array.isArray(buckets) || buckets.length === 0) {
      containerEl.innerHTML =
        '<div class="chart-empty-state">No hay datos disponibles para mostrar.</div>';
      return;
    }

    const hasData = buckets.some((b) => b.income > 0 || b.expense > 0);
    if (!hasData) {
      containerEl.innerHTML =
        '<div class="chart-empty-state">Aún no hay ingresos ni gastos operativos registrados para este rango.</div>';
      return;
    }

    const maxVal = Math.max(
      ...buckets.map((b) => Math.max(Number(b.income) || 0, Number(b.expense) || 0)),
      1
    );

    containerEl.innerHTML = buckets
      .map((bucket) => {
        const incPct =
          bucket.income > 0 ? Math.max(4, Math.round((bucket.income / maxVal) * 100)) : 0;
        const expPct =
          bucket.expense > 0 ? Math.max(4, Math.round((bucket.expense / maxVal) * 100)) : 0;

        return `
          <div class="bar-group ${bucket.isActive ? "active" : ""}" tabindex="0" aria-label="${utils.escapeHtml(bucket.tooltipTitle)}: Ingresos ${utils.escapeHtml(utils.formatMoney(bucket.income))}, Gastos ${utils.escapeHtml(utils.formatMoney(bucket.expense))}">
            <div class="bar-tooltip" role="tooltip">
              <strong>${utils.escapeHtml(bucket.tooltipTitle)}</strong>
              <div>Ingresos: <span class="mono">${utils.escapeHtml(utils.formatMoney(bucket.income))}</span></div>
              <div>Gastos: <span class="mono">${utils.escapeHtml(utils.formatMoney(bucket.expense))}</span></div>
              <div>Neto: <span class="mono ${bucket.net >= 0 ? "tooltip-pos" : "tooltip-neg"}">${utils.escapeHtml(utils.formatMoney(bucket.net, true))}</span></div>
            </div>
            <div class="bars">
              <div class="bar income" style="height: ${incPct}%;"></div>
              <div class="bar expense" style="height: ${expPct}%;"></div>
            </div>
            <span class="bar-label">${utils.escapeHtml(bucket.label)}</span>
          </div>
        `;
      })
      .join("");
  }

  ERP.charts = {
    renderIncomeExpenseChart
  };
})(typeof window !== "undefined" ? window : globalThis);
