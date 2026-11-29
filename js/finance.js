/* =========================================================
   SIN NOMBRE ERP — MOTOR FINANCIERO Y SIMULACIÓN PURA
   ========================================================= */
(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const utils = ERP.utils || (typeof require === "function" ? require("./utils") : null);
  const config = ERP.config || (typeof require === "function" ? require("./config") : null);

  function getRefISO(referenceISO) {
    return referenceISO && utils.parseISODate(referenceISO)
      ? referenceISO
      : utils.getTodayISO();
  }

  function isCreditAccount(acc) {
    if (!acc) return false;
    if (acc.isCredit === true) return true;
    return Boolean(config && config.isCreditAccountType && config.isCreditAccountType(acc.type));
  }

  /**
   * Calcula rangos ISO reales (actual y anterior) según el periodo seleccionado.
   */
  function getPeriodRanges(period, referenceISO) {
    const ref = getRefISO(referenceISO);
    const refDate = utils.parseISODate(ref);
    const y = refDate.getFullYear();
    const m = refDate.getMonth();

    switch (period) {
      case "Día":
        return {
          current: { start: ref, end: ref },
          previous: { start: utils.shiftDaysISO(ref, -1), end: utils.shiftDaysISO(ref, -1) }
        };

      case "Semana":
        return {
          current: { start: utils.shiftDaysISO(ref, -6), end: ref },
          previous: { start: utils.shiftDaysISO(ref, -13), end: utils.shiftDaysISO(ref, -7) }
        };

      case "Trimestre": {
        const curStart = utils.getMonthBounds(y, m - 2).start;
        const curEnd = utils.getMonthBounds(y, m).end;
        const prevStart = utils.getMonthBounds(y, m - 5).start;
        const prevEnd = utils.getMonthBounds(y, m - 3).end;
        return {
          current: { start: curStart, end: curEnd },
          previous: { start: prevStart, end: prevEnd }
        };
      }

      case "Año": {
        const curStart = utils.getMonthBounds(y, m - 11).start;
        const curEnd = utils.getMonthBounds(y, m).end;
        const prevStart = utils.getMonthBounds(y, m - 23).start;
        const prevEnd = utils.getMonthBounds(y, m - 12).end;
        return {
          current: { start: curStart, end: curEnd },
          previous: { start: prevStart, end: prevEnd }
        };
      }

      case "Mes":
      default: {
        const current = utils.getMonthBounds(y, m);
        const previous = utils.getMonthBounds(y, m - 1);
        return { current, previous };
      }
    }
  }

  /**
   * Determina el estado mostrado de una obligación (detecta vencidas automáticamente).
   */
  function getObligationDisplayStatus(item, referenceISO) {
    if (!item) return "Pendiente";
    if (item.status === "Cobrado" || item.status === "Pagado") return item.status;
    const ref = getRefISO(referenceISO);
    if (typeof item.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate) && item.dueDate < ref) {
      return "Vencida";
    }
    return "Pendiente";
  }

  /**
   * Calcula la cuota mensual (amortización francesa) de un crédito.
   */
  function calculateMonthlyLoanPayment(principal, annualRatePct, termMonths) {
    const p = Number(principal) || 0;
    const rate = Number(annualRatePct) || 0;
    const n = Math.floor(Number(termMonths) || 0);
    if (p <= 0 || n <= 0) return 0;
    if (rate <= 0) return utils.roundMoney(p / n);

    const r = rate / 100 / 12;
    const factor = Math.pow(1 + r, n);
    return utils.roundMoney(p * ((r * factor) / (factor - 1)));
  }

  /**
   * Suma ingresos y gastos operativos (excluye movimientos de capital/transferencia) en un rango ISO.
   */
  function summarizeRange(transactions, startISO, endISO) {
    let income = 0;
    let expense = 0;
    const expenseByCategory = Object.create(null);

    for (const tx of transactions) {
      if (!tx || typeof tx.date !== "string") continue;
      if (tx.date < startISO || tx.date > endISO) continue;
      const amt = Number(tx.amount) || 0;
      if (amt <= 0) continue;

      if (tx.type === "income") {
        income += amt;
      } else if (tx.type === "expense") {
        expense += amt;
        const cat = tx.category || "Otros gastos";
        expenseByCategory[cat] = (expenseByCategory[cat] || 0) + amt;
      }
    }

    const rIncome = utils.roundMoney(income);
    const rExpense = utils.roundMoney(expense);
    return {
      income: rIncome,
      expense: rExpense,
      net: utils.roundMoney(rIncome - rExpense),
      expenseByCategory
    };
  }

  function computeTrendPct(current, previous, useAbsPrevious = false) {
    const denom = useAbsPrevious ? Math.abs(previous) : previous;
    if (denom <= 0) return null;
    return utils.roundMoney(((current - previous) / denom) * 100);
  }

  /**
   * Calcula todas las métricas financieras consolidadas de la empresa.
   */
  function getFinancialMetrics(state, referenceISO) {
    const ref = getRefISO(referenceISO);
    const refDate = utils.parseISODate(ref);
    const accounts = Array.isArray(state?.accounts) ? state.accounts : [];
    const transactions = Array.isArray(state?.transactions) ? state.transactions : [];
    const receivables = Array.isArray(state?.receivables) ? state.receivables : [];
    const payables = Array.isArray(state?.payables) ? state.payables : [];

    // 1. Liquidez disponible vs deuda en tarjetas de crédito
    let liquidBalance = 0;
    let creditDebt = 0;
    for (const acc of accounts) {
      const bal = Number(acc.balance) || 0;
      if (isCreditAccount(acc)) {
        if (bal < 0) creditDebt += Math.abs(bal);
      } else {
        liquidBalance += bal;
      }
    }
    liquidBalance = utils.roundMoney(liquidBalance);
    creditDebt = utils.roundMoney(creditDebt);
    const totalBalance = liquidBalance;
    const netWorth = utils.roundMoney(liquidBalance - creditDebt);

    // 2. Periodo actual vs periodo anterior
    const ranges = getPeriodRanges(state?.period || "Mes", ref);
    const curSum = summarizeRange(transactions, ranges.current.start, ranges.current.end);
    const prevSum = summarizeRange(transactions, ranges.previous.start, ranges.previous.end);

    const periodIncome = curSum.income;
    const periodExpense = curSum.expense;
    const netCashFlow = curSum.net;

    const incomeTrendPct = computeTrendPct(periodIncome, prevSum.income);
    const expenseTrendPct = computeTrendPct(periodExpense, prevSum.expense);
    const flowTrendPct = computeTrendPct(netCashFlow, prevSum.net, true);
    const operatingMarginPct =
      periodIncome > 0 ? utils.roundMoney((netCashFlow / periodIncome) * 100) : null;

    // 3. Línea base mensual fija (promedio sobre meses con actividad en los últimos 3 meses calendario)
    const activeMonths = [];
    for (let offset = 0; offset < 3; offset++) {
      const bounds = utils.getMonthBounds(refDate.getFullYear(), refDate.getMonth() - offset);
      const mSum = summarizeRange(transactions, bounds.start, bounds.end);
      if (mSum.income > 0 || mSum.expense > 0) {
        activeMonths.push(mSum);
      }
    }

    const monthlyAvgIncome =
      activeMonths.length > 0
        ? utils.roundMoney(activeMonths.reduce((acc, m) => acc + m.income, 0) / activeMonths.length)
        : 0;
    const monthlyAvgExpense =
      activeMonths.length > 0
        ? utils.roundMoney(activeMonths.reduce((acc, m) => acc + m.expense, 0) / activeMonths.length)
        : 0;
    const monthlyNetBurn = utils.roundMoney(monthlyAvgExpense - monthlyAvgIncome);

    const grossRunwayMonths =
      monthlyAvgExpense > 0
        ? utils.roundMoney(Math.max(0, totalBalance) / monthlyAvgExpense)
        : null;
    const netRunwayMonths =
      monthlyNetBurn > 0
        ? utils.roundMoney(Math.max(0, totalBalance) / monthlyNetBurn)
        : null;
    const isSelfSustaining = monthlyAvgExpense > 0 && monthlyNetBurn <= 0;

    // 4. Compromisos financieros (CxC y CxP)
    let pendingReceivables = 0;
    let collectedReceivables = 0;
    let pendingReceivablesCount = 0;
    let overdueReceivablesCount = 0;

    for (const r of receivables) {
      const amt = Number(r.amount) || 0;
      const st = getObligationDisplayStatus(r, ref);
      if (st === "Cobrado") {
        collectedReceivables += amt;
      } else {
        pendingReceivables += amt;
        pendingReceivablesCount += 1;
        if (st === "Vencida") overdueReceivablesCount += 1;
      }
    }

    let pendingPayables = 0;
    let paidPayables = 0;
    let pendingPayablesCount = 0;
    let overduePayablesCount = 0;

    for (const p of payables) {
      const amt = Number(p.amount) || 0;
      const st = getObligationDisplayStatus(p, ref);
      if (st === "Pagado") {
        paidPayables += amt;
      } else {
        pendingPayables += amt;
        pendingPayablesCount += 1;
        if (st === "Vencida") overduePayablesCount += 1;
      }
    }

    pendingReceivables = utils.roundMoney(pendingReceivables);
    collectedReceivables = utils.roundMoney(collectedReceivables);
    const totalReceivables = utils.roundMoney(pendingReceivables + collectedReceivables);
    const receivablesProgressPct =
      totalReceivables > 0 ? Math.round((collectedReceivables / totalReceivables) * 100) : 0;

    pendingPayables = utils.roundMoney(pendingPayables);
    paidPayables = utils.roundMoney(paidPayables);
    const totalPayables = utils.roundMoney(pendingPayables + paidPayables);
    const payablesProgressPct =
      totalPayables > 0 ? Math.round((paidPayables / totalPayables) * 100) : 0;

    // 5. Distribución del gasto del periodo
    let expenseBreakdown = { hasExpenses: false, total: 0, items: [] };
    if (periodExpense > 0) {
      const entries = Object.entries(curSum.expenseByCategory).sort((a, b) => b[1] - a[1]);
      const items = entries.map(([category, amount]) => ({
        category,
        amount: utils.roundMoney(amount),
        pct: Math.round((amount / periodExpense) * 100)
      }));
      if (items.length > 0) {
        const sumPct = items.reduce((acc, it) => acc + it.pct, 0);
        const diff = 100 - sumPct;
        if (diff !== 0) {
          items[0].pct = Math.max(0, items[0].pct + diff);
        }
      }
      expenseBreakdown = { hasExpenses: true, total: periodExpense, items };
    }

    // 6. Alerta inteligente de liquidez y compromisos
    let healthAlert;
    if (totalBalance < 0 || overduePayablesCount > 0) {
      healthAlert = {
        level: "danger",
        icon: "🚨",
        title: overduePayablesCount > 0 ? "Compromisos vencidos por pagar:" : "Liquidez en negativo:",
        message:
          overduePayablesCount > 0
            ? `Tienes ${overduePayablesCount} cuenta(s) por pagar vencida(s) (${utils.formatMoney(pendingPayables)} pendientes en total).`
            : `Tu balance disponible es ${utils.formatMoney(totalBalance)}. Evalúa recortar egresos o inyectar liquidez.`,
        ctaText: overduePayablesCount > 0 ? "Ir a obligaciones →" : "Simular escenario →",
        ctaHref: overduePayablesCount > 0 ? "#obligaciones" : "#simulador",
        ctaObTab: overduePayablesCount > 0 ? "payables" : null
      };
    } else if (netCashFlow < 0 || (pendingPayables > 0 && pendingPayables > totalBalance * 0.5)) {
      healthAlert = {
        level: "warn",
        icon: "⚠️",
        title: netCashFlow < 0 ? "Flujo negativo en el periodo:" : "Alta carga próxima de pagos:",
        message:
          netCashFlow < 0
            ? `Los gastos (${utils.formatMoney(periodExpense)}) superan a los ingresos (${utils.formatMoney(periodIncome)}) en el periodo actual.`
            : `Tus cuentas por pagar (${utils.formatMoney(pendingPayables)}) superan el 50% de tu liquidez disponible.`,
        ctaText: "Simular escenario →",
        ctaHref: "#simulador",
        ctaObTab: null
      };
    } else if (transactions.length === 0 || (periodIncome === 0 && periodExpense === 0 && totalBalance === 0)) {
      healthAlert = {
        level: "ok",
        icon: "⚡",
        title: "Espacio listo para operar:",
        message: "Registra tus primeros ingresos, gastos o facturas para activar tus indicadores en tiempo real.",
        ctaText: "Simular escenario →",
        ctaHref: "#simulador",
        ctaObTab: null
      };
    } else {
      const obPart =
        pendingReceivables > 0
          ? `Tienes ${utils.formatMoney(pendingReceivables)} por cobrar frente a ${utils.formatMoney(pendingPayables)} por pagar.`
          : `Tus obligaciones por pagar suman ${utils.formatMoney(pendingPayables)} con respaldo de liquidez.`;
      healthAlert = {
        level: "ok",
        icon: "⚡",
        title: "Proyección de liquidez saludable:",
        message: obPart,
        ctaText: "Simular escenario →",
        ctaHref: "#simulador",
        ctaObTab: null
      };
    }

    return {
      referenceISO: ref,
      ranges,
      liquidBalance,
      creditDebt,
      totalBalance,
      netWorth,
      periodIncome,
      periodExpense,
      netCashFlow,
      prevIncome: prevSum.income,
      prevExpense: prevSum.expense,
      incomeTrendPct,
      expenseTrendPct,
      flowTrendPct,
      operatingMarginPct,
      monthlyAvgIncome,
      monthlyAvgExpense,
      monthlyNetBurn,
      grossRunwayMonths,
      netRunwayMonths,
      isSelfSustaining,
      pendingReceivables,
      collectedReceivables,
      totalReceivables,
      receivablesProgressPct,
      pendingReceivablesCount,
      overdueReceivablesCount,
      pendingPayables,
      paidPayables,
      totalPayables,
      payablesProgressPct,
      pendingPayablesCount,
      overduePayablesCount,
      expenseBreakdown,
      healthAlert
    };
  }

  /**
   * Genera las cubetas dinámicas de la gráfica Ingresos vs. Gastos según el periodo.
   */
  function getChartBuckets(state, period, referenceISO) {
    const ref = getRefISO(referenceISO);
    const refDate = utils.parseISODate(ref);
    const transactions = Array.isArray(state?.transactions) ? state.transactions : [];
    const buckets = [];

    if (period === "Día") {
      for (let offset = -6; offset <= 0; offset++) {
        const iso = utils.shiftDaysISO(ref, offset);
        const sum = summarizeRange(transactions, iso, iso);
        buckets.push({
          label: utils.formatDayShortEs(iso),
          tooltipTitle: utils.formatDateEs(iso),
          income: sum.income,
          expense: sum.expense,
          net: sum.net,
          isActive: offset === 0
        });
      }
      return buckets;
    }

    if (period === "Semana") {
      for (let i = 3; i >= 0; i--) {
        const end = utils.shiftDaysISO(ref, -i * 7);
        const start = utils.shiftDaysISO(end, -6);
        const sum = summarizeRange(transactions, start, end);
        buckets.push({
          label: i === 0 ? "Actual" : `Sem -${i}`,
          tooltipTitle: `${utils.formatDayShortEs(start)} – ${utils.formatDayShortEs(end)}`,
          income: sum.income,
          expense: sum.expense,
          net: sum.net,
          isActive: i === 0
        });
      }
      return buckets;
    }

    const totalMonths = period === "Año" ? 12 : 6;
    for (let offset = -(totalMonths - 1); offset <= 0; offset++) {
      const dt = new Date(refDate.getFullYear(), refDate.getMonth() + offset, 1);
      const y = dt.getFullYear();
      const m = dt.getMonth();
      const bounds = utils.getMonthBounds(y, m);
      const sum = summarizeRange(transactions, bounds.start, bounds.end);
      const label = utils.formatMonthShortEs(y, m);
      buckets.push({
        label,
        tooltipTitle: `${label} ${y}`,
        income: sum.income,
        expense: sum.expense,
        net: sum.net,
        isActive: offset === 0
      });
    }

    return buckets;
  }

  /**
   * Simulador financiero "What-If" con base mensual, deuda amortizada y horizonte temporal.
   */
  function getSimulatedMetrics(state, realMetrics) {
    const defaults = (config && config.DEFAULT_SIMULATION) || {
      expenseChangePct: 0,
      salesChangePct: 0,
      priceIncreasePct: 0,
      extraPayroll: 0,
      newDebt: 0,
      loanRatePct: 18,
      loanTermMonths: 12,
      horizonMonths: 1
    };

    const sim = Object.assign({}, defaults, state?.simulation || {});
    const baseMonthlyIncome = Number(realMetrics?.monthlyAvgIncome) || 0;
    const baseMonthlyExpense = Number(realMetrics?.monthlyAvgExpense) || 0;
    const currentBalance = Number(realMetrics?.totalBalance) || 0;

    const horizonMonths = Math.max(1, Math.floor(Number(sim.horizonMonths) || 1));
    const salesFactor = 1 + (Number(sim.salesChangePct) || 0) / 100;
    const priceFactor = 1 + (Number(sim.priceIncreasePct) || 0) / 100;
    const expenseFactor = 1 + (Number(sim.expenseChangePct) || 0) / 100;
    const extraPayroll = Math.max(0, Number(sim.extraPayroll) || 0);
    const newDebt = Math.max(0, Number(sim.newDebt) || 0);
    const loanRatePct = Math.max(0, Number(sim.loanRatePct) || 0);
    const loanTermMonths = Math.max(1, Math.floor(Number(sim.loanTermMonths) || 12));

    const simMonthlyIncome = utils.roundMoney(baseMonthlyIncome * salesFactor * priceFactor);
    const monthlyDebtPayment = calculateMonthlyLoanPayment(newDebt, loanRatePct, loanTermMonths);
    const simMonthlyOperatingExpense = utils.roundMoney(baseMonthlyExpense * expenseFactor + extraPayroll);
    const simMonthlyExpense = utils.roundMoney(simMonthlyOperatingExpense + monthlyDebtPayment);

    const simMonthlyNetFlow = utils.roundMoney(simMonthlyIncome - simMonthlyExpense);
    const baseMonthlyNetFlow = utils.roundMoney(baseMonthlyIncome - baseMonthlyExpense);

    const baseProjectedBalance = utils.roundMoney(currentBalance + baseMonthlyNetFlow * horizonMonths);
    const simCashBalance = utils.roundMoney(currentBalance + simMonthlyNetFlow * horizonMonths + newDebt);

    // Saldo insoluto del crédito tras horizonMonths cuotas pagadas
    let remainingDebt = 0;
    if (newDebt > 0) {
      if (horizonMonths >= loanTermMonths) {
        remainingDebt = 0;
      } else {
        let debtBal = newDebt;
        const r = loanRatePct / 100 / 12;
        for (let i = 0; i < horizonMonths; i++) {
          const interest = r > 0 ? debtBal * r : 0;
          const principalPaid = Math.min(debtBal, monthlyDebtPayment - interest);
          debtBal = Math.max(0, debtBal - principalPaid);
        }
        remainingDebt = utils.roundMoney(debtBal);
      }
    }

    const simNetPosition = utils.roundMoney(simCashBalance - remainingDebt);
    const deltaCashVsBase = utils.roundMoney(simCashBalance - baseProjectedBalance);
    const deltaNetPositionVsBase = utils.roundMoney(simNetPosition - baseProjectedBalance);

    // Veredicto realista
    let verdictLevel = "ok";
    let verdictText =
      "✅ Escenario favorable: fortalece o mantiene tu liquidez y flujo mensual sin alterar los registros reales.";

    if (simMonthlyNetFlow < 0 || simCashBalance < 0) {
      verdictLevel = "danger";
      verdictText =
        "⚠️ Escenario de riesgo: tus egresos mensuales simulados (incluyendo deuda) generan déficit de flujo o caja negativa.";
    } else if (
      (newDebt > 0 &&
        ((simMonthlyIncome > 0 && monthlyDebtPayment > simMonthlyIncome * 0.25) ||
          deltaNetPositionVsBase < 0)) ||
      deltaCashVsBase < 0
    ) {
      verdictLevel = "warn";
      verdictText =
        newDebt > 0
          ? `📉 Precaución por apalancamiento: el crédito inyecta liquidez, pero la cuota (${utils.formatMoney(monthlyDebtPayment)}/mes) e intereses reducen tu posición neta.`
          : "📉 Impacto moderado: el flujo mensual sigue positivo, pero reduces tu saldo proyectado frente al escenario base.";
    }

    return {
      horizonMonths,
      baseMonthlyIncome,
      baseMonthlyExpense,
      baseMonthlyNetFlow,
      baseProjectedBalance,
      simMonthlyIncome,
      simMonthlyOperatingExpense,
      monthlyDebtPayment,
      simMonthlyExpense,
      simMonthlyNetFlow,
      simCashBalance,
      remainingDebt,
      simNetPosition,
      deltaCashVsBase,
      deltaNetPositionVsBase,
      verdictLevel,
      verdictText
    };
  }

  const finance = {
    getPeriodRanges,
    getObligationDisplayStatus,
    calculateMonthlyLoanPayment,
    getFinancialMetrics,
    getChartBuckets,
    getSimulatedMetrics
  };

  ERP.finance = finance;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = finance;
  }
})(typeof window !== "undefined" ? window : globalThis);
