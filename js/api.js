/* =========================================================
   SIN NOMBRE ERP — CAPA DE SERVICIOS API (LOCAL + ASP.NET CORE READY)
   ========================================================= */
(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const config = ERP.config;
  const utils = ERP.utils;

  function dateInPastMonth(refISO, monthsAgo, targetDay) {
    const dt = utils.parseISODate(refISO);
    const base = new Date(dt.getFullYear(), dt.getMonth() - monthsAgo, 1);
    const maxDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const clampedDay = Math.min(targetDay, maxDay);
    return utils.toISODate(new Date(base.getFullYear(), base.getMonth(), clampedDay));
  }

  /**
   * Genera el estado inicial de una empresa con fechas ISO reales.
   */
  function createCompanyState(companyName, initialBalance = 250000, isDemo = false) {
    const today = utils.getTodayISO();
    const todayDay = utils.parseISODate(today).getDate();
    const cleanBalance = utils.roundMoney(initialBalance);

    if (isDemo) {
      const transactions = [
        {
          id: "tx-1",
          title: "Pago Factura #F-1042 — Grupo Alfa",
          sub: "Transferencia SPEI",
          type: "income",
          category: "Ventas B2B",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: today,
          amount: 95400
        },
        {
          id: "tx-2",
          title: "Amazon Web Services (AWS)",
          sub: "Cargo recurrente nube",
          type: "expense",
          category: "Software",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: utils.shiftDaysISO(today, -1),
          amount: 18250
        },
        {
          id: "tx-3",
          title: "Consultoría Arquitectura Cloud",
          sub: "Proyecto Fase 2",
          type: "income",
          category: "Consultoría",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: utils.shiftDaysISO(today, -3),
          amount: 74000
        },
        {
          id: "tx-4",
          title: "Dispersión Nómina Quincenal",
          sub: "12 colaboradores",
          type: "expense",
          category: "Nómina",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: utils.shiftDaysISO(today, -5),
          amount: 142000
        },
        {
          id: "tx-5",
          title: "Suscripción Anual — NorteSys",
          sub: "Contrato SaaS",
          type: "income",
          category: "Suscripciones SaaS",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: dateInPastMonth(today, 0, Math.min(11, todayDay)),
          amount: 168000
        },
        {
          id: "tx-6",
          title: "Renta Oficina & Servicios",
          sub: "Parque Corporativo",
          type: "expense",
          category: "Operación",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: dateInPastMonth(today, 0, Math.min(5, todayDay)),
          amount: 64200
        },
        // Histórico real de 5 meses previos para comparativas y gráfica dinámica
        {
          id: "tx-h1",
          title: "Renovación Contratos Q3",
          sub: "Facturación mensual",
          type: "income",
          category: "Ventas B2B",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: dateInPastMonth(today, 1, 18),
          amount: 289000
        },
        {
          id: "tx-h2",
          title: "Nómina y Operación Mensual",
          sub: "Cierre operativo",
          type: "expense",
          category: "Nómina",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: dateInPastMonth(today, 1, 15),
          amount: 196000
        },
        {
          id: "tx-h3",
          title: "Implementación ERP — Delta",
          sub: "Transferencia SPEI",
          type: "income",
          category: "Consultoría",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: dateInPastMonth(today, 2, 20),
          amount: 312000
        },
        {
          id: "tx-h4",
          title: "Nómina e Infraestructura Cloud",
          sub: "Gasto consolidado",
          type: "expense",
          category: "Nómina",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: dateInPastMonth(today, 2, 15),
          amount: 205000
        },
        {
          id: "tx-h5",
          title: "Licencias Corporativas SaaS",
          sub: "Cobro recurrente",
          type: "income",
          category: "Suscripciones SaaS",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: dateInPastMonth(today, 3, 14),
          amount: 248000
        },
        {
          id: "tx-h6",
          title: "Operación, Software y Nómina",
          sub: "Gasto mensual",
          type: "expense",
          category: "Operación",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: dateInPastMonth(today, 3, 12),
          amount: 188000
        },
        {
          id: "tx-h7",
          title: "Servicios Gestionados B2B",
          sub: "Cartera empresarial",
          type: "income",
          category: "Servicios",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: dateInPastMonth(today, 4, 22),
          amount: 265000
        },
        {
          id: "tx-h8",
          title: "Nómina y Campaña Digital",
          sub: "Operación y marketing",
          type: "expense",
          category: "Marketing",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: dateInPastMonth(today, 4, 15),
          amount: 181000
        },
        {
          id: "tx-h9",
          title: "Facturación Inicial Semestre",
          sub: "Ventas B2B",
          type: "income",
          category: "Ventas B2B",
          accountId: "acc-1",
          accountName: "BBVA Empresarial",
          date: dateInPastMonth(today, 5, 19),
          amount: 234000
        },
        {
          id: "tx-h10",
          title: "Nómina y Servicios Base",
          sub: "Gastos fijos",
          type: "expense",
          category: "Nómina",
          accountId: "acc-2",
          accountName: "Santander PyME",
          date: dateInPastMonth(today, 5, 15),
          amount: 172000
        }
      ];

      // Ordenar cronológicamente más reciente primero
      transactions.sort((a, b) => b.date.localeCompare(a.date));

      return {
        activeView: "dashboard",
        activeObTab: "receivables",
        period: "Mes",
        accounts: [
          {
            id: "acc-1",
            name: "BBVA Empresarial",
            type: "Cuenta de Cheques",
            isCredit: false,
            number: "•••• 4821",
            balance: 684500.0,
            currency: "MXN"
          },
          {
            id: "acc-2",
            name: "Santander PyME",
            type: "Cuenta de Cheques",
            isCredit: false,
            number: "•••• 9104",
            balance: 392400.0,
            currency: "MXN"
          },
          {
            id: "acc-3",
            name: "Banorte Reserva",
            type: "Cuenta de Ahorro",
            isCredit: false,
            number: "•••• 3319",
            balance: 172000.0,
            currency: "MXN"
          }
        ],
        transactions,
        receivables: [
          {
            id: "rc-1",
            client: "Grupo Alfa",
            concept: "Factura #F-1048 — Soporte Q4",
            dueDate: utils.shiftDaysISO(today, 4),
            amount: 86500,
            status: "Pendiente"
          },
          {
            id: "rc-2",
            client: "Logística del Valle",
            concept: "Factura #F-1049 — Licencia anual",
            dueDate: utils.shiftDaysISO(today, 9),
            amount: 62000,
            status: "Pendiente"
          },
          {
            id: "rc-3",
            client: "Comercializadora Sur",
            concept: "Factura #F-1035 — Implementación",
            dueDate: utils.shiftDaysISO(today, -12),
            amount: 115000,
            status: "Cobrado",
            paidAt: utils.shiftDaysISO(today, -10)
          }
        ],
        payables: [
          {
            id: "py-1",
            vendor: "CloudFlare & Hosting",
            concept: "Servicios de red mensuales",
            dueDate: utils.shiftDaysISO(today, 2),
            amount: 19200,
            status: "Pendiente"
          },
          {
            id: "py-2",
            vendor: "Despacho Contable Fiscal",
            concept: "Cierre mensual y nómina",
            dueDate: utils.shiftDaysISO(today, 5),
            amount: 24500,
            status: "Pendiente"
          },
          {
            id: "py-3",
            vendor: "Microsoft 365 Business",
            concept: "Licencias equipo",
            dueDate: utils.shiftDaysISO(today, -8),
            amount: 14800,
            status: "Pagado",
            paidAt: utils.shiftDaysISO(today, -9)
          }
        ],
        simulation: Object.assign({}, config.DEFAULT_SIMULATION)
      };
    }

    const primaryAccountName = `Cuenta Principal ${companyName}`;
    const transactions =
      cleanBalance > 0
        ? [
            {
              id: "tx-init",
              title: "Aportación inicial de capital",
              sub: "Apertura de cuenta",
              type: "capital",
              category: "Aportación de Capital",
              accountId: "acc-1",
              accountName: primaryAccountName,
              date: today,
              amount: cleanBalance
            }
          ]
        : [];

    return {
      activeView: "dashboard",
      activeObTab: "receivables",
      period: "Mes",
      accounts: [
        {
          id: "acc-1",
          name: primaryAccountName,
          type: "Cuenta de Cheques",
          isCredit: false,
          number: "•••• 1001",
          balance: cleanBalance,
          currency: "MXN"
        }
      ],
      transactions,
      receivables: [],
      payables: [],
      simulation: Object.assign({}, config.DEFAULT_SIMULATION)
    };
  }

  function createDefaultAuthStore() {
    return {
      currentUserEmail: null,
      users: [
        {
          email: "admin@tecnocloud.mx",
          password: "123456",
          company: "TecnoCloud S.A.",
          initialBalance: 0,
          data: createCompanyState("TecnoCloud S.A.", 0, true)
        },
        {
          email: "finanzas@nortesys.mx",
          password: "123456",
          company: "NorteSys Corp.",
          initialBalance: 540000,
          data: createCompanyState("NorteSys Corp.", 540000, false)
        }
      ]
    };
  }

  function normalizeUserRecord(user) {
    if (!user.data) {
      user.data = createCompanyState(user.company || "Empresa", user.initialBalance ?? 250000, false);
    }
    user.data.simulation = Object.assign({}, config.DEFAULT_SIMULATION, user.data.simulation || {});
    if (!Array.isArray(user.data.accounts)) user.data.accounts = [];
    if (!Array.isArray(user.data.transactions)) user.data.transactions = [];
    if (!Array.isArray(user.data.receivables)) user.data.receivables = [];
    if (!Array.isArray(user.data.payables)) user.data.payables = [];
    return user;
  }

  let localStore = loadLocalStore();

  function loadLocalStore() {
    try {
      const raw = localStorage.getItem(config.AUTH_STORAGE_KEY);
      if (!raw) return createDefaultAuthStore();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
        return createDefaultAuthStore();
      }
      parsed.users = parsed.users.map(normalizeUserRecord);
      return parsed;
    } catch {
      return createDefaultAuthStore();
    }
  }

  function saveLocalStore() {
    localStorage.setItem(config.AUTH_STORAGE_KEY, JSON.stringify(localStore));
  }

  function getActiveLocalUser() {
    if (!localStore.currentUserEmail) return null;
    return localStore.users.find((u) => u.email === localStore.currentUserEmail) || null;
  }

  /**
   * Adaptador HTTP listo para conectarse a ASP.NET Core Web API con JWT.
   * Activable configurando ERP.config.API_MODE = "http".
   */
  async function httpRequest(path, options = {}) {
    const token = localStorage.getItem(config.TOKEN_STORAGE_KEY);
    const headers = Object.assign(
      { "Content-Type": "application/json" },
      token ? { Authorization: `Bearer ${token}` } : {},
      options.headers || {}
    );

    const response = await fetch(`${config.API_BASE_URL}${path}`, Object.assign({}, options, { headers }));
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    if (!response.ok) {
      const msg = (payload && payload.message) || `Error HTTP ${response.status}`;
      throw new Error(msg);
    }
    return payload;
  }

  function isHttpMode() {
    return config.API_MODE === "http";
  }

  /* ---------------- INTERFAZ PÚBLICA ASYNC ---------------- */
  const api = {
    async getSession() {
      if (isHttpMode()) {
        return httpRequest("/auth/me", { method: "GET" });
      }
      const user = getActiveLocalUser();
      if (!user) return { user: null, accountsSummary: [] };
      return {
        user: {
          email: user.email,
          company: user.company,
          initialBalance: user.initialBalance,
          data: user.data
        },
        accountsSummary: localStore.users.map((u) => ({
          email: u.email,
          company: u.company
        }))
      };
    },

    async listUsers() {
      if (isHttpMode()) {
        return httpRequest("/companies", { method: "GET" });
      }
      return localStore.users.map((u) => ({
        email: u.email,
        company: u.company
      }));
    },

    async login(email, password) {
      if (isHttpMode()) {
        const res = await httpRequest("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password })
        });
        if (res && res.token) {
          localStorage.setItem(config.TOKEN_STORAGE_KEY, res.token);
        }
        return res;
      }

      const cleanEmail = String(email || "").trim().toLowerCase();
      const found = localStore.users.find(
        (u) => u.email.toLowerCase() === cleanEmail && u.password === password
      );
      if (!found) {
        throw new Error("Correo o contraseña incorrectos.");
      }
      localStore.currentUserEmail = found.email;
      saveLocalStore();
      return { user: found };
    },

    async register({ company, email, password, initialBalance }) {
      if (isHttpMode()) {
        const res = await httpRequest("/auth/register", {
          method: "POST",
          body: JSON.stringify({ company, email, password, initialBalance })
        });
        if (res && res.token) {
          localStorage.setItem(config.TOKEN_STORAGE_KEY, res.token);
        }
        return res;
      }

      const cleanCompany = String(company || "").trim();
      const cleanEmail = String(email || "").trim().toLowerCase();
      const cleanBalance = Math.max(0, utils.roundMoney(initialBalance));

      if (!cleanCompany || !cleanEmail) {
        throw new Error("Completa todos los campos requeridos.");
      }
      if (localStore.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
        throw new Error("Ese correo ya está registrado.");
      }

      const newUser = {
        email: cleanEmail,
        password: String(password || ""),
        company: cleanCompany,
        initialBalance: cleanBalance,
        data: createCompanyState(cleanCompany, cleanBalance, false)
      };

      localStore.users.push(newUser);
      localStore.currentUserEmail = cleanEmail;
      saveLocalStore();
      return { user: newUser };
    },

    async logout() {
      if (isHttpMode()) {
        localStorage.removeItem(config.TOKEN_STORAGE_KEY);
        return httpRequest("/auth/logout", { method: "POST" }).catch(() => null);
      }
      localStore.currentUserEmail = null;
      saveLocalStore();
      return { ok: true };
    },

    async switchAccount(email) {
      if (isHttpMode()) {
        return httpRequest("/auth/switch", {
          method: "POST",
          body: JSON.stringify({ email })
        });
      }
      const found = localStore.users.find((u) => u.email === email);
      if (!found) throw new Error("Cuenta no encontrada.");
      localStore.currentUserEmail = found.email;
      saveLocalStore();
      return { user: found };
    },

    async updatePreferences(prefs) {
      if (isHttpMode()) {
        return httpRequest("/company/preferences", {
          method: "PATCH",
          body: JSON.stringify(prefs)
        });
      }
      const user = getActiveLocalUser();
      if (!user) return null;
      if (prefs.activeView !== undefined) user.data.activeView = prefs.activeView;
      if (prefs.activeObTab !== undefined) user.data.activeObTab = prefs.activeObTab;
      if (prefs.period !== undefined) user.data.period = prefs.period;
      saveLocalStore();
      return user.data;
    },

    async updateSimulation(simulationPatch) {
      if (isHttpMode()) {
        return httpRequest("/company/simulation", {
          method: "PATCH",
          body: JSON.stringify(simulationPatch)
        });
      }
      const user = getActiveLocalUser();
      if (!user) return null;
      user.data.simulation = Object.assign({}, user.data.simulation, simulationPatch);
      saveLocalStore();
      return user.data.simulation;
    },

    async createTransaction({ title, sub, type, category, accountId, date, amount }) {
      if (isHttpMode()) {
        return httpRequest("/transactions", {
          method: "POST",
          body: JSON.stringify({ title, sub, type, category, accountId, date, amount })
        });
      }
      const user = getActiveLocalUser();
      if (!user) throw new Error("Sesión no iniciada.");

      const cleanTitle = String(title || "").trim();
      const cleanAmount = utils.roundMoney(amount);
      if (!cleanTitle || cleanAmount <= 0) {
        throw new Error("Concepto y monto válido son obligatorios.");
      }

      const acc =
        user.data.accounts.find((a) => a.id === accountId) || user.data.accounts[0];
      if (!acc) throw new Error("Crea una cuenta bancaria antes de registrar movimientos.");

      const delta = type === "expense" ? -cleanAmount : cleanAmount;
      acc.balance = utils.roundMoney(acc.balance + delta);

      const tx = {
        id: utils.generateId("tx"),
        title: cleanTitle,
        sub: String(sub || "").trim() || "Registro manual",
        type,
        category,
        accountId: acc.id,
        accountName: acc.name,
        date: utils.parseISODate(date) ? date : utils.getTodayISO(),
        amount: cleanAmount
      };

      user.data.transactions.unshift(tx);
      user.data.transactions.sort((a, b) => b.date.localeCompare(a.date));
      saveLocalStore();
      return { transaction: tx, account: acc };
    },

    async deleteTransaction(txId) {
      if (isHttpMode()) {
        return httpRequest(`/transactions/${encodeURIComponent(txId)}`, {
          method: "DELETE"
        });
      }
      const user = getActiveLocalUser();
      if (!user) throw new Error("Sesión no iniciada.");

      const idx = user.data.transactions.findIndex((t) => t.id === txId);
      if (idx === -1) throw new Error("El movimiento ya no existe.");

      const tx = user.data.transactions[idx];
      const acc =
        user.data.accounts.find((a) => a.id === tx.accountId) ||
        user.data.accounts.find((a) => a.name === tx.accountName || a.name === tx.account);

      if (acc) {
        const revertDelta = tx.type === "expense" ? tx.amount : -tx.amount;
        acc.balance = utils.roundMoney(acc.balance + revertDelta);
      }

      user.data.transactions.splice(idx, 1);
      saveLocalStore();
      return { deletedId: txId };
    },

    async createBankAccount({ name, type, number, balance }) {
      if (isHttpMode()) {
        return httpRequest("/bank-accounts", {
          method: "POST",
          body: JSON.stringify({ name, type, number, balance })
        });
      }
      const user = getActiveLocalUser();
      if (!user) throw new Error("Sesión no iniciada.");

      const cleanName = String(name || "").trim();
      const cleanLast4 = String(number || "").replace(/\D/g, "").slice(-4);
      if (!cleanName || cleanLast4.length !== 4) {
        throw new Error("Ingresa un nombre válido y 4 dígitos numéricos.");
      }

      const acc = {
        id: utils.generateId("acc"),
        name: cleanName,
        type,
        isCredit: config.isCreditAccountType(type),
        number: `•••• ${cleanLast4}`,
        balance: utils.roundMoney(balance),
        currency: "MXN"
      };

      user.data.accounts.push(acc);
      saveLocalStore();
      return { account: acc };
    },

    async createObligation({ kind, entity, concept, dueDate, amount }) {
      if (isHttpMode()) {
        return httpRequest("/obligations", {
          method: "POST",
          body: JSON.stringify({ kind, entity, concept, dueDate, amount })
        });
      }
      const user = getActiveLocalUser();
      if (!user) throw new Error("Sesión no iniciada.");

      const cleanEntity = String(entity || "").trim();
      const cleanConcept = String(concept || "").trim();
      const cleanAmount = utils.roundMoney(amount);
      if (!cleanEntity || !cleanConcept || cleanAmount <= 0) {
        throw new Error("Completa los datos de la obligación con un monto válido.");
      }

      const validDate = utils.parseISODate(dueDate) ? dueDate : utils.getTodayISO();
      let record;
      if (kind === "receivable") {
        record = {
          id: utils.generateId("rc"),
          client: cleanEntity,
          concept: cleanConcept,
          dueDate: validDate,
          amount: cleanAmount,
          status: "Pendiente"
        };
        user.data.receivables.unshift(record);
        user.data.activeObTab = "receivables";
      } else {
        record = {
          id: utils.generateId("py"),
          vendor: cleanEntity,
          concept: cleanConcept,
          dueDate: validDate,
          amount: cleanAmount,
          status: "Pendiente"
        };
        user.data.payables.unshift(record);
        user.data.activeObTab = "payables";
      }

      saveLocalStore();
      return { obligation: record };
    },

    async settleObligation({ kind, id, accountId }) {
      if (isHttpMode()) {
        return httpRequest(`/obligations/${encodeURIComponent(id)}/settle`, {
          method: "POST",
          body: JSON.stringify({ kind, accountId })
        });
      }
      const user = getActiveLocalUser();
      if (!user) throw new Error("Sesión no iniciada.");

      const isReceivable = kind === "receivable";
      const list = isReceivable ? user.data.receivables : user.data.payables;
      const item = list.find((entry) => entry.id === id);
      const doneStatus = isReceivable ? "Cobrado" : "Pagado";

      if (!item || item.status === doneStatus) {
        throw new Error("La obligación ya fue conciliada.");
      }

      const acc =
        user.data.accounts.find((a) => a.id === accountId) || user.data.accounts[0];
      if (!acc) throw new Error("No hay cuentas bancarias disponibles.");

      const today = utils.getTodayISO();
      item.status = doneStatus;
      item.paidAt = today;
      item.settledAccountId = acc.id;

      const delta = isReceivable ? item.amount : -item.amount;
      acc.balance = utils.roundMoney(acc.balance + delta);

      const tx = {
        id: utils.generateId("tx"),
        title: isReceivable
          ? `Cobro ${item.client} — ${item.concept}`
          : `Pago ${item.vendor} — ${item.concept}`,
        sub: isReceivable ? "Cuenta por cobrar conciliada" : "Obligación cubierta",
        type: isReceivable ? "income" : "expense",
        category: isReceivable ? "Ventas B2B" : "Operación",
        accountId: acc.id,
        accountName: acc.name,
        date: today,
        amount: item.amount,
        obligationId: item.id
      };

      user.data.transactions.unshift(tx);
      user.data.transactions.sort((a, b) => b.date.localeCompare(a.date));
      saveLocalStore();
      return { obligation: item, transaction: tx };
    },

    async resetCurrentCompany() {
      if (isHttpMode()) {
        return httpRequest("/company/reset", { method: "POST" });
      }
      const user = getActiveLocalUser();
      if (!user) throw new Error("Sesión no iniciada.");

      const isTechDemo = user.email === "admin@tecnocloud.mx";
      const baseBalance = user.initialBalance ?? 250000;
      user.data = createCompanyState(user.company, baseBalance, isTechDemo);
      saveLocalStore();
      return { user };
    }
  };

  api.createCompanyState = createCompanyState;
  ERP.api = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
