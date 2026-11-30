(function (root) {
  const ERP = (root.ERP = root.ERP || {});

  const config = {
    API_MODE: "http",
    API_BASE_URL: "/api",
    AUTH_STORAGE_KEY: "sin_nombre_erp_auth_v3",
    TOKEN_STORAGE_KEY: "sin_nombre_erp_token_v3",

    PERIODS: ["Día", "Semana", "Mes", "Trimestre", "Año"],

    CATEGORIES: {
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

    ACCOUNT_TYPES: [
      { value: "Cuenta de Cheques", isCredit: false },
      { value: "Cuenta de Ahorro", isCredit: false },
      { value: "Fondo de Inversión", isCredit: false },
      { value: "Caja Chica", isCredit: false },
      { value: "Tarjeta de Crédito", isCredit: true }
    ],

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

  config.isCreditAccountType = function isCreditAccountType(typeName) {
    const found = config.ACCOUNT_TYPES.find((t) => t.value === typeName);
    return Boolean(found && found.isCredit);
  };

  ERP.config = config;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = config;
  }
})(typeof window !== "undefined" ? window : globalThis);