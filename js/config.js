(function (root) {
  const ERP = (root.ERP = root.ERP || {});

  const PROFILE_MODES = {
    empresa: {
      key: "empresa",
      label: "Empresa",
      subtitle: "Control financiero y flujo operativo para negocios",
      identityLabel: "Nombre de la empresa",
      accountTypes: [
        { value: "Cuenta de Cheques", isCredit: false },
        { value: "Cuenta de Ahorro", isCredit: false },
        { value: "Fondo de Inversión", isCredit: false },
        { value: "Caja Chica", isCredit: false },
        { value: "Tarjeta de Crédito", isCredit: true }
      ],
      categories: {
        income: [
          "Ventas B2B",
          "Consultoría",
          "Suscripciones SaaS",
          "Servicios",
          "Otros ingresos"
        ],
        expense: [
          "Nómina",
          "Software",
          "Operación",
          "Marketing",
          "Impuestos",
          "Otros gastos"
        ],
        capital: ["Aportación de Capital"]
      },
      obligationsTitle: "Cuentas por Cobrar / Pagar",
      simulatorTitle: "Simulador de Flujo y Runway"
    },
    personal: {
      key: "personal",
      label: "Personal",
      subtitle: "Organización de ingresos, gastos diarios y metas de ahorro",
      identityLabel: "Tu nombre o perfil",
      accountTypes: [
        { value: "Débito / Nómina", isCredit: false },
        { value: "Efectivo", isCredit: false },
        { value: "Apartado / Ahorro", isCredit: false },
        { value: "Tarjeta de Crédito", isCredit: true }
      ],
      categories: {
        income: ["Sueldo", "Freelance / Extra", "Reembolsos", "Otros ingresos"],
        expense: [
          "Comida / Súper",
          "Renta / Servicios",
          "Transporte",
          "Entretenimiento",
          "Salud",
          "Otros gastos"
        ],
        capital: ["Ahorro / Meta"]
      },
      obligationsTitle: "Pagos Fijos y Pendientes",
      simulatorTitle: "Simulador de Presupuesto y Ahorro"
    }
  };

  const config = {
    API_MODE: "http",
    API_BASE_URL: "/api",
    AUTH_STORAGE_KEY: "sin_nombre_erp_auth_v3",
    TOKEN_STORAGE_KEY: "sin_nombre_erp_token_v3",
    PROFILE_STORAGE_KEY: "sin_nombre_erp_profile_mode_v1",
    DEFAULT_PROFILE: "empresa",
    PROFILE_MODES,

    PERIODS: ["Día", "Semana", "Mes", "Trimestre", "Año"],

    CATEGORIES: PROFILE_MODES.empresa.categories,
    ACCOUNT_TYPES: PROFILE_MODES.empresa.accountTypes,

    DEFAULT_SIMULATION: {
      expenseChangePct: 0,
      salesChangePct: 0,
      priceIncreasePct: 0,
      extraPayroll: 0,
      newDebt: 0,
      loanRatePct: 18,
      loanTermMonths: 12,
      horizonMonths: 1
    }
  };

  config.getProfileMode = function getProfileMode(modeKey) {
    const key = String(modeKey || config.DEFAULT_PROFILE).trim().toLowerCase();
    return PROFILE_MODES[key] || PROFILE_MODES[config.DEFAULT_PROFILE];
  };

  config.isCreditAccountType = function isCreditAccountType(typeName, modeKey) {
    const profile = config.getProfileMode(modeKey);
    const allTypes = [
      ...(profile.accountTypes || []),
      ...config.ACCOUNT_TYPES
    ];
    const found = allTypes.find((t) =>
      typeof t === "string" ? t === typeName : t.value === typeName
    );
    return Boolean(found && typeof found === "object" && found.isCredit);
  };

  ERP.config = config;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = config;
  }
})(typeof window !== "undefined" ? window : globalThis);
