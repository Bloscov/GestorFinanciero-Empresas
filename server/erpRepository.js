const { getPool, createRequest, withTransaction, insertRow } = require("./db");
const { hashPassword, verifyPassword } = require("./auth");
const config = require("../js/config");

function roundMoney(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  const sign = num < 0 ? -1 : 1;
  const rounded = (Math.round((Math.abs(num) + Number.EPSILON) * 100) / 100) * sign;
  return rounded === 0 ? 0 : rounded;
}

function getTodayISO() {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isValidISODate(str) {
  return typeof str === "string" && /^\d{4}-\d{2}-\d{2}$/.test(str.trim());
}

function normalizeTxType(raw) {
  const lower = String(raw || "").trim().toLowerCase();
  if (["income", "ingreso", "ingresos"].includes(lower)) return "income";
  if (["capital", "aportacion", "aportación"].includes(lower)) return "capital";
  return "expense";
}

function normalizeMode(raw) {
  return String(raw || "").trim().toLowerCase() === "personal" ? "personal" : "empresa";
}

function splitDescription(desc) {
  const text = String(desc || "").trim();
  if (!text) return { title: "Movimiento", sub: "MySQL" };
  const sepIdx = text.indexOf(" | ");
  if (sepIdx === -1) return { title: text, sub: "MySQL" };
  return {
    title: text.slice(0, sepIdx).trim() || "Movimiento",
    sub: text.slice(sepIdx + 3).trim() || "MySQL"
  };
}

function formatAccountNumber(id) {
  return `•••• ${String(id).padStart(4, "0").slice(-4)}`;
}

async function ensureDefaultRole(tx) {
  const req = createRequest(tx);
  const existing = await req.query(
    "SELECT IdRol FROM `Rol` ORDER BY CASE WHEN LOWER(Nombre) LIKE '%admin%' THEN 0 ELSE 1 END, IdRol ASC LIMIT 1"
  );
  if (existing.recordset.length > 0) {
    return existing.recordset[0].IdRol;
  }
  return insertRow(tx, "Rol", "IdRol", {
    Nombre: "Administrador"
  });
}

async function ensureCategory(tx, categoryName, type) {
  const cleanName = String(categoryName || "").trim() || "Otros gastos";
  const req = createRequest(tx);
  const res = await req.query(
    "SELECT IdCategoria FROM `Categoria` WHERE LOWER(Nombre) = LOWER(?) LIMIT 1",
    [cleanName]
  );
  if (res.recordset.length > 0) {
    return res.recordset[0].IdCategoria;
  }
  return insertRow(tx, "Categoria", "IdCategoria", {
    Nombre: cleanName,
    Tipo: normalizeTxType(type)
  });
}

async function findOrCreateEntity(tx, tableName, idCol, name) {
  const cleanName = String(name || "").trim();
  const req = createRequest(tx);
  const res = await req.query(
    `SELECT \`${idCol}\` AS Id FROM \`${tableName}\` WHERE LOWER(Nombre) = LOWER(?) LIMIT 1`,
    [cleanName]
  );
  if (res.recordset.length > 0) {
    return res.recordset[0].Id;
  }
  return insertRow(tx, tableName, idCol, {
    Nombre: cleanName
  });
}

async function listUsersSummary() {
  const pool = await getPool();
  const res = await createRequest(pool).query(
    "SELECT IdUsuario, Nombre, Correo FROM `Usuario` ORDER BY IdUsuario ASC"
  );
  return res.recordset.map((u) => ({
    id: u.IdUsuario,
    email: u.Correo,
    company: u.Nombre
  }));
}

async function findUserByEmail(email) {
  const pool = await getPool();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const res = await createRequest(pool).query(
    "SELECT IdUsuario, IdRol, Nombre, Correo, PasswordHash FROM `Usuario` WHERE LOWER(Correo) = ? LIMIT 1",
    [cleanEmail]
  );
  return res.recordset[0] || null;
}

async function findUserById(userId) {
  const pool = await getPool();
  const res = await createRequest(pool).query(
    "SELECT IdUsuario, IdRol, Nombre, Correo FROM `Usuario` WHERE IdUsuario = ? LIMIT 1",
    [Number(userId)]
  );
  return res.recordset[0] || null;
}

async function authenticateUser(email, password) {
  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.PasswordHash)) {
    throw new Error("Correo o contraseña incorrectos.");
  }
  return user;
}

async function registerUser({ company, email, password, initialBalance }) {
  const cleanCompany = String(company || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPassword = String(password || "");
  const cleanBalance = Math.max(0, roundMoney(initialBalance));

  if (!cleanCompany || !cleanEmail || !cleanPassword) {
    throw new Error("Completa todos los campos requeridos.");
  }

  return withTransaction(async (tx) => {
    const dup = await createRequest(tx).query(
      "SELECT IdUsuario FROM `Usuario` WHERE LOWER(Correo) = ? LIMIT 1",
      [cleanEmail]
    );
    if (dup.recordset.length > 0) {
      throw new Error("Ese correo ya está registrado.");
    }

    const roleId = await ensureDefaultRole(tx);
    const userId = await insertRow(tx, "Usuario", "IdUsuario", {
      IdRol: roleId,
      Nombre: cleanCompany,
      Correo: cleanEmail,
      PasswordHash: hashPassword(cleanPassword)
    });

    await insertRow(tx, "Cuenta", "IdCuenta", {
      IdUsuario: Number(userId),
      Nombre: `Cuenta Principal ${cleanCompany}`,
      TipoCuenta: "Cuenta de Cheques",
      SaldoInicial: cleanBalance
    });

    return {
      IdUsuario: userId,
      IdRol: roleId,
      Nombre: cleanCompany,
      Correo: cleanEmail
    };
  });
}

async function getAccounts(txOrPool, userId) {
  const uid = Number(userId);
  const res = await createRequest(txOrPool).query(
    `
    SELECT
      c.IdCuenta,
      c.Nombre,
      c.TipoCuenta,
      IFNULL(c.SaldoInicial, 0) AS SaldoInicial,
      IFNULL(c.SaldoInicial, 0) + IFNULL((
        SELECT SUM(
          CASE
            WHEN LOWER(t.Tipo) IN ('income', 'ingreso', 'ingresos', 'capital', 'aportacion', 'aportación') THEN t.Monto
            WHEN LOWER(t.Tipo) IN ('expense', 'gasto', 'gastos', 'egreso') THEN -t.Monto
            ELSE 0
          END
        )
        FROM \`Transaccion\` t
        WHERE t.IdCuenta = c.IdCuenta AND t.IdUsuario = ?
      ), 0) + IFNULL((
        SELECT SUM(t2.Monto)
        FROM \`Transaccion\` t2
        WHERE t2.IdCuentaDestino = c.IdCuenta AND t2.IdUsuario = ?
      ), 0) AS BalanceActual
    FROM \`Cuenta\` c
    WHERE c.IdUsuario = ?
    ORDER BY c.IdCuenta ASC
    `,
    [uid, uid, uid]
  );

  return res.recordset.map((row) => ({
    id: String(row.IdCuenta),
    name: row.Nombre,
    type: row.TipoCuenta,
    isCredit: config.isCreditAccountType(row.TipoCuenta),
    number: formatAccountNumber(row.IdCuenta),
    balance: roundMoney(row.BalanceActual),
    currency: "MXN"
  }));
}

async function getTransactions(txOrPool, userId) {
  const uid = Number(userId);
  const res = await createRequest(txOrPool).query(
    `
    SELECT
      t.IdTransaccion,
      t.IdCuenta,
      c.Nombre AS CuentaNombre,
      cat.Nombre AS CategoriaNombre,
      t.Tipo,
      t.Monto,
      t.Descripcion,
      DATE_FORMAT(t.Fecha, '%Y-%m-%d') AS FechaISO
    FROM \`Transaccion\` t
    LEFT JOIN \`Cuenta\` c ON c.IdCuenta = t.IdCuenta
    LEFT JOIN \`Categoria\` cat ON cat.IdCategoria = t.IdCategoria
    WHERE t.IdUsuario = ?
    ORDER BY t.Fecha DESC, t.IdTransaccion DESC
    `,
    [uid]
  );

  return res.recordset.map((row) => {
    const type = normalizeTxType(row.Tipo);
    const parsed = splitDescription(row.Descripcion);
    return {
      id: String(row.IdTransaccion),
      title: parsed.title,
      sub: parsed.sub,
      type,
      category: row.CategoriaNombre || (type === "income" ? "Ventas B2B" : "Otros gastos"),
      accountId: String(row.IdCuenta),
      accountName: row.CuentaNombre || "Cuenta",
      date: row.FechaISO || getTodayISO(),
      amount: roundMoney(row.Monto)
    };
  });
}

async function getReceivables(txOrPool, userId) {
  const uid = Number(userId);
  const res = await createRequest(txOrPool).query(
    `
    SELECT
      r.IdCxC,
      cl.Nombre AS ClienteNombre,
      r.Concepto,
      r.Monto,
      DATE_FORMAT(r.FechaVencimiento, '%Y-%m-%d') AS FechaVencimientoISO,
      IFNULL(r.Estado, 'Pendiente') AS Estado,
      IFNULL(r.ModoPerfil, 'empresa') AS ModoPerfil
    FROM \`CuentaPorCobrar\` r
    INNER JOIN \`Cliente\` cl ON cl.IdCliente = r.IdCliente
    WHERE r.IdUsuario = ?
    ORDER BY r.IdCxC DESC
    `,
    [uid]
  );

  return res.recordset.map((row) => ({
    id: String(row.IdCxC),
    client: row.ClienteNombre,
    concept: row.Concepto || "",
    dueDate: row.FechaVencimientoISO || getTodayISO(),
    amount: roundMoney(row.Monto),
    status: row.Estado,
    profileMode: normalizeMode(row.ModoPerfil)
  }));
}

async function getPayables(txOrPool, userId) {
  const uid = Number(userId);
  const res = await createRequest(txOrPool).query(
    `
    SELECT
      p.IdCxP,
      pr.Nombre AS ProveedorNombre,
      p.Concepto,
      p.Monto,
      DATE_FORMAT(p.FechaVencimiento, '%Y-%m-%d') AS FechaVencimientoISO,
      IFNULL(p.Estado, 'Pendiente') AS Estado,
      IFNULL(p.ModoPerfil, 'empresa') AS ModoPerfil
    FROM \`CuentaPorPagar\` p
    INNER JOIN \`Proveedor\` pr ON pr.IdProveedor = p.IdProveedor
    WHERE p.IdUsuario = ?
    ORDER BY p.IdCxP DESC
    `,
    [uid]
  );

  return res.recordset.map((row) => ({
    id: String(row.IdCxP),
    vendor: row.ProveedorNombre,
    concept: row.Concepto || "",
    dueDate: row.FechaVencimientoISO || getTodayISO(),
    amount: roundMoney(row.Monto),
    status: row.Estado,
    profileMode: normalizeMode(row.ModoPerfil)
  }));
}

async function getSimulationForUser(txOrPool, userId) {
  const res = await createRequest(txOrPool).query(
    `
    SELECT Descripcion
    FROM \`Escenario\`
    WHERE IdUsuario = ? AND Nombre = 'SimulacionActual'
    ORDER BY IdEscenario DESC
    LIMIT 1
    `,
    [Number(userId)]
  );
  if (res.recordset.length === 0 || !res.recordset[0].Descripcion) {
    return Object.assign({}, config.DEFAULT_SIMULATION);
  }
  try {
    const parsed = JSON.parse(res.recordset[0].Descripcion);
    return Object.assign({}, config.DEFAULT_SIMULATION, parsed);
  } catch {
    return Object.assign({}, config.DEFAULT_SIMULATION);
  }
}

async function saveSimulationForUser(userId, simulationPatch) {
  return withTransaction(async (tx) => {
    const current = await getSimulationForUser(tx, userId);
    const updated = Object.assign({}, current, simulationPatch || {});
    const json = JSON.stringify(updated);

    const existing = await createRequest(tx).query(
      `
      SELECT IdEscenario
      FROM \`Escenario\`
      WHERE IdUsuario = ? AND Nombre = 'SimulacionActual'
      LIMIT 1
      `,
      [Number(userId)]
    );

    if (existing.recordset.length > 0) {
      await createRequest(tx).query(
        "UPDATE `Escenario` SET Descripcion = ? WHERE IdEscenario = ?",
        [json, existing.recordset[0].IdEscenario]
      );
    } else {
      await insertRow(tx, "Escenario", "IdEscenario", {
        IdUsuario: Number(userId),
        Nombre: "SimulacionActual",
        Descripcion: json,
        FechaCreacion: getTodayISO()
      });
    }

    return updated;
  });
}

async function getSessionPayload(userId, prefs = {}) {
  const user = await findUserById(userId);
  if (!user) return { user: null, accountsSummary: [] };

  const pool = await getPool();
  const [accountsSummary, accounts, transactions, receivables, payables, simulation] =
    await Promise.all([
      listUsersSummary(),
      getAccounts(pool, user.IdUsuario),
      getTransactions(pool, user.IdUsuario),
      getReceivables(pool, user.IdUsuario),
      getPayables(pool, user.IdUsuario),
      getSimulationForUser(pool, user.IdUsuario)
    ]);

  return {
    user: {
      email: user.Correo,
      company: user.Nombre,
      initialBalance: 0,
      data: {
        activeView: prefs.activeView || "dashboard",
        activeObTab: prefs.activeObTab || "receivables",
        period: prefs.period || "Mes",
        accounts,
        transactions,
        receivables,
        payables,
        simulation
      }
    },
    accountsSummary: accountsSummary.map(({ email, company }) => ({ email, company }))
  };
}

async function createTransaction(userId, { title, sub, type, category, accountId, date, amount }) {
  const cleanTitle = String(title || "").trim();
  const cleanSub = String(sub || "").trim();
  const cleanAmount = roundMoney(amount);
  const cleanType = normalizeTxType(type);
  const validDate = isValidISODate(date) ? date.trim() : getTodayISO();

  if (!cleanTitle || cleanAmount <= 0) {
    throw new Error("Concepto y monto válido son obligatorios.");
  }

  return withTransaction(async (tx) => {
    const accounts = await getAccounts(tx, userId);
    const targetAccount =
      accounts.find((a) => a.id === String(accountId)) || accounts[0];
    if (!targetAccount) {
      throw new Error("Crea una cuenta bancaria antes de registrar movimientos.");
    }

    const categoryId = await ensureCategory(tx, category, cleanType);
    const storedDesc =
      cleanSub && cleanSub !== "Registro manual" ? `${cleanTitle} | ${cleanSub}` : cleanTitle;

    const txId = await insertRow(tx, "Transaccion", "IdTransaccion", {
      IdCuenta: Number(targetAccount.id),
      IdCuentaDestino: null,
      IdCategoria: categoryId,
      IdUsuario: Number(userId),
      Tipo: cleanType,
      Monto: cleanAmount,
      Descripcion: storedDesc,
      Fecha: validDate
    });

    return {
      transaction: {
        id: String(txId),
        title: cleanTitle,
        sub: cleanSub || "MySQL",
        type: cleanType,
        category,
        accountId: targetAccount.id,
        accountName: targetAccount.name,
        date: validDate,
        amount: cleanAmount
      }
    };
  });
}

async function deleteTransaction(userId, txId) {
  const numericId = Number(txId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error("Identificador de movimiento inválido.");
  }
  const pool = await getPool();
  const res = await createRequest(pool).query(
    "DELETE FROM `Transaccion` WHERE IdTransaccion = ? AND IdUsuario = ?",
    [numericId, Number(userId)]
  );
  if ((res.rowsAffected[0] || 0) === 0) {
    throw new Error("El movimiento ya no existe.");
  }
  return { deletedId: String(numericId) };
}

async function createBankAccount(userId, { name, type, number, balance }) {
  const cleanName = String(name || "").trim();
  const cleanLast4 = String(number || "").replace(/\D/g, "").slice(-4);
  if (!cleanName || cleanLast4.length !== 4) {
    throw new Error("Ingresa un nombre válido y 4 dígitos numéricos.");
  }
  const cleanType = String(type || "Cuenta de Cheques").trim();
  const cleanBalance = roundMoney(balance);

  const accountId = await insertRow(await getPool(), "Cuenta", "IdCuenta", {
    IdUsuario: Number(userId),
    Nombre: cleanName,
    TipoCuenta: cleanType,
    SaldoInicial: cleanBalance
  });

  return {
    account: {
      id: String(accountId),
      name: cleanName,
      type: cleanType,
      isCredit: config.isCreditAccountType(cleanType),
      number: `•••• ${cleanLast4}`,
      balance: cleanBalance,
      currency: "MXN"
    }
  };
}

async function createObligation(userId, { kind, entity, concept, dueDate, amount, profileMode }) {
  const cleanEntity = String(entity || "").trim();
  const cleanConcept = String(concept || "").trim();
  const cleanAmount = roundMoney(amount);
  const validDate = isValidISODate(dueDate) ? dueDate.trim() : getTodayISO();
  const mode = normalizeMode(profileMode);

  if (!cleanEntity || !cleanConcept || cleanAmount <= 0) {
    throw new Error("Completa los datos de la obligación con un monto válido.");
  }

  return withTransaction(async (tx) => {
    if (kind === "receivable") {
      const clientId = await findOrCreateEntity(tx, "Cliente", "IdCliente", cleanEntity);
      const id = await insertRow(tx, "CuentaPorCobrar", "IdCxC", {
        IdUsuario: Number(userId),
        IdCliente: clientId,
        Concepto: cleanConcept,
        Monto: cleanAmount,
        FechaVencimiento: validDate,
        Estado: "Pendiente",
        ModoPerfil: mode
      });
      return {
        obligation: {
          id: String(id),
          client: cleanEntity,
          concept: cleanConcept,
          dueDate: validDate,
          amount: cleanAmount,
          status: "Pendiente",
          profileMode: mode
        }
      };
    }

    const vendorId = await findOrCreateEntity(tx, "Proveedor", "IdProveedor", cleanEntity);
    const id = await insertRow(tx, "CuentaPorPagar", "IdCxP", {
      IdUsuario: Number(userId),
      IdProveedor: vendorId,
      Concepto: cleanConcept,
      Monto: cleanAmount,
      FechaVencimiento: validDate,
      Estado: "Pendiente",
      ModoPerfil: mode
    });
    return {
      obligation: {
        id: String(id),
        vendor: cleanEntity,
        concept: cleanConcept,
        dueDate: validDate,
        amount: cleanAmount,
        status: "Pendiente",
        profileMode: mode
      }
    };
  });
}

async function settleObligation(userId, { kind, id, accountId }) {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error("Obligación inválida.");
  }

  const isReceivable = kind === "receivable";
  const doneStatus = isReceivable ? "Cobrado" : "Pagado";

  return withTransaction(async (tx) => {
    const accounts = await getAccounts(tx, userId);
    const targetAccount =
      accounts.find((a) => a.id === String(accountId)) || accounts[0];
    if (!targetAccount) {
      throw new Error("No hay cuentas bancarias disponibles.");
    }

    let entityName = "";
    let concept = "";
    let amount = 0;

    if (isReceivable) {
      const res = await createRequest(tx).query(
        `
        SELECT r.IdCxC, r.Concepto, r.Monto, r.Estado, c.Nombre AS EntityName
        FROM \`CuentaPorCobrar\` r
        INNER JOIN \`Cliente\` c ON c.IdCliente = r.IdCliente
        WHERE r.IdCxC = ? AND r.IdUsuario = ?
        `,
        [numericId, Number(userId)]
      );
      const row = res.recordset[0];
      if (!row || row.Estado === doneStatus) {
        throw new Error("La obligación ya fue conciliada.");
      }
      entityName = row.EntityName;
      concept = row.Concepto || "";
      amount = roundMoney(row.Monto);

      await createRequest(tx).query(
        "UPDATE `CuentaPorCobrar` SET Estado = ? WHERE IdCxC = ? AND IdUsuario = ?",
        [doneStatus, numericId, Number(userId)]
      );
    } else {
      const res = await createRequest(tx).query(
        `
        SELECT p.IdCxP, p.Concepto, p.Monto, p.Estado, pr.Nombre AS EntityName
        FROM \`CuentaPorPagar\` p
        INNER JOIN \`Proveedor\` pr ON pr.IdProveedor = p.IdProveedor
        WHERE p.IdCxP = ? AND p.IdUsuario = ?
        `,
        [numericId, Number(userId)]
      );
      const row = res.recordset[0];
      if (!row || row.Estado === doneStatus) {
        throw new Error("La obligación ya fue conciliada.");
      }
      entityName = row.EntityName;
      concept = row.Concepto || "";
      amount = roundMoney(row.Monto);

      await createRequest(tx).query(
        "UPDATE `CuentaPorPagar` SET Estado = ? WHERE IdCxP = ? AND IdUsuario = ?",
        [doneStatus, numericId, Number(userId)]
      );
    }

    const txType = isReceivable ? "income" : "expense";
    const categoryName = isReceivable ? "Ventas B2B" : "Operación";
    const categoryId = await ensureCategory(tx, categoryName, txType);
    const today = getTodayISO();
    const title = isReceivable
      ? `Cobro ${entityName} — ${concept}`
      : `Pago ${entityName} — ${concept}`;
    const sub = isReceivable ? "Cuenta por cobrar conciliada" : "Obligación cubierta";

    const txId = await insertRow(tx, "Transaccion", "IdTransaccion", {
      IdCuenta: Number(targetAccount.id),
      IdCuentaDestino: null,
      IdCategoria: categoryId,
      IdUsuario: Number(userId),
      Tipo: txType,
      Monto: amount,
      Descripcion: `${title} | ${sub}`,
      Fecha: today
    });

    return {
      obligation: { id: String(numericId), status: doneStatus },
      transaction: { id: String(txId), title, sub, type: txType, category: categoryName, amount }
    };
  });
}

module.exports = {
  listUsersSummary,
  findUserByEmail,
  authenticateUser,
  registerUser,
  getSessionPayload,
  saveSimulationForUser,
  createTransaction,
  deleteTransaction,
  createBankAccount,
  createObligation,
  settleObligation
};
