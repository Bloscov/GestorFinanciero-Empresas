const { sql, getPool, createRequest, withTransaction, insertRow } = require("./db");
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

function splitDescription(desc) {
  const text = String(desc || "").trim();
  if (!text) return { title: "Movimiento", sub: "SQL Server" };
  const sepIdx = text.indexOf(" | ");
  if (sepIdx === -1) return { title: text, sub: "SQL Server" };
  return {
    title: text.slice(0, sepIdx).trim() || "Movimiento",
    sub: text.slice(sepIdx + 3).trim() || "SQL Server"
  };
}

function formatAccountNumber(id) {
  return `•••• ${String(id).padStart(4, "0").slice(-4)}`;
}

async function ensureDefaultRole(tx) {
  const req = createRequest(tx);
  const existing = await req.query(
    "SELECT TOP 1 IdRol FROM dbo.Rol ORDER BY CASE WHEN LOWER(Nombre) LIKE '%admin%' THEN 0 ELSE 1 END, IdRol ASC"
  );
  if (existing.recordset.length > 0) {
    return existing.recordset[0].IdRol;
  }
  return insertRow(tx, "Rol", "IdRol", {
    Nombre: { value: "Administrador", type: sql.VarChar(60) }
  });
}

async function ensureCategory(tx, categoryName, type) {
  const cleanName = String(categoryName || "").trim() || "Otros gastos";
  const req = createRequest(tx);
  req.input("nombre", sql.VarChar(120), cleanName);
  const res = await req.query(
    "SELECT TOP 1 IdCategoria FROM dbo.Categoria WHERE LOWER(Nombre) = LOWER(@nombre)"
  );
  if (res.recordset.length > 0) {
    return res.recordset[0].IdCategoria;
  }
  return insertRow(tx, "Categoria", "IdCategoria", {
    Nombre: { value: cleanName, type: sql.VarChar(120) },
    Tipo: { value: normalizeTxType(type), type: sql.VarChar(30) }
  });
}

async function findOrCreateEntity(tx, tableName, idCol, name) {
  const cleanName = String(name || "").trim();
  const req = createRequest(tx);
  req.input("nombre", sql.VarChar(150), cleanName);
  const res = await req.query(
    `SELECT TOP 1 [${idCol}] AS Id FROM [dbo].[${tableName}] WHERE LOWER(Nombre) = LOWER(@nombre)`
  );
  if (res.recordset.length > 0) {
    return res.recordset[0].Id;
  }
  return insertRow(tx, tableName, idCol, {
    Nombre: { value: cleanName, type: sql.VarChar(150) }
  });
}

async function listUsersSummary() {
  const pool = await getPool();
  const res = await createRequest(pool).query(
    "SELECT IdUsuario, Nombre, Correo FROM dbo.Usuario ORDER BY IdUsuario ASC"
  );
  return res.recordset.map((u) => ({
    id: u.IdUsuario,
    email: u.Correo,
    company: u.Nombre
  }));
}

async function findUserByEmail(email) {
  const pool = await getPool();
  const req = createRequest(pool);
  req.input("correo", sql.VarChar(150), String(email || "").trim().toLowerCase());
  const res = await req.query(
    "SELECT TOP 1 IdUsuario, IdRol, Nombre, Correo, PasswordHash FROM dbo.Usuario WHERE LOWER(Correo) = @correo"
  );
  return res.recordset[0] || null;
}

async function findUserById(userId) {
  const pool = await getPool();
  const req = createRequest(pool);
  req.input("id", sql.Int, Number(userId));
  const res = await req.query(
    "SELECT TOP 1 IdUsuario, IdRol, Nombre, Correo FROM dbo.Usuario WHERE IdUsuario = @id"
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
    const checkReq = createRequest(tx);
    checkReq.input("correo", sql.VarChar(150), cleanEmail);
    const dup = await checkReq.query(
      "SELECT TOP 1 IdUsuario FROM dbo.Usuario WHERE LOWER(Correo) = @correo"
    );
    if (dup.recordset.length > 0) {
      throw new Error("Ese correo ya está registrado.");
    }

    const roleId = await ensureDefaultRole(tx);
    const userId = await insertRow(tx, "Usuario", "IdUsuario", {
      IdRol: { value: roleId, type: sql.Int },
      Nombre: { value: cleanCompany, type: sql.VarChar(150) },
      Correo: { value: cleanEmail, type: sql.VarChar(150) },
      PasswordHash: { value: hashPassword(cleanPassword), type: sql.VarChar(255) }
    });

    if (cleanBalance > 0) {
      await insertRow(tx, "Cuenta", "IdCuenta", {
        Nombre: { value: `Cuenta Principal ${cleanCompany}`, type: sql.VarChar(150) },
        TipoCuenta: { value: "Cuenta de Cheques", type: sql.VarChar(80) },
        SaldoInicial: { value: cleanBalance, type: sql.Decimal(18, 2) }
      });
    }

    return {
      IdUsuario: userId,
      IdRol: roleId,
      Nombre: cleanCompany,
      Correo: cleanEmail
    };
  });
}

async function getAccounts(txOrPool) {
  const res = await createRequest(txOrPool).query(`
    SELECT
      c.IdCuenta,
      c.Nombre,
      c.TipoCuenta,
      ISNULL(c.SaldoInicial, 0) AS SaldoInicial,
      ISNULL(c.SaldoInicial, 0) + ISNULL((
        SELECT SUM(
          CASE
            WHEN LOWER(t.Tipo) IN ('income', 'ingreso', 'ingresos', 'capital', 'aportacion', 'aportación') THEN t.Monto
            WHEN LOWER(t.Tipo) IN ('expense', 'gasto', 'gastos', 'egreso') THEN -t.Monto
            ELSE 0
          END
        )
        FROM dbo.Transaccion t
        WHERE t.IdCuenta = c.IdCuenta
      ), 0) + ISNULL((
        SELECT SUM(t2.Monto)
        FROM dbo.Transaccion t2
        WHERE t2.IdCuentaDestino = c.IdCuenta
      ), 0) AS BalanceActual
    FROM dbo.Cuenta c
    ORDER BY c.IdCuenta ASC
  `);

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

async function getTransactions(txOrPool) {
  const res = await createRequest(txOrPool).query(`
    SELECT
      t.IdTransaccion,
      t.IdCuenta,
      c.Nombre AS CuentaNombre,
      cat.Nombre AS CategoriaNombre,
      t.Tipo,
      t.Monto,
      t.Descripcion,
      CONVERT(VARCHAR(10), t.Fecha, 23) AS FechaISO
    FROM dbo.Transaccion t
    LEFT JOIN dbo.Cuenta c ON c.IdCuenta = t.IdCuenta
    LEFT JOIN dbo.Categoria cat ON cat.IdCategoria = t.IdCategoria
    ORDER BY t.Fecha DESC, t.IdTransaccion DESC
  `);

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

async function getReceivables(txOrPool) {
  const res = await createRequest(txOrPool).query(`
    SELECT
      r.IdCxC,
      cl.Nombre AS ClienteNombre,
      r.Concepto,
      r.Monto,
      CONVERT(VARCHAR(10), r.FechaVencimiento, 23) AS FechaVencimientoISO,
      ISNULL(r.Estado, 'Pendiente') AS Estado
    FROM dbo.CuentaPorCobrar r
    INNER JOIN dbo.Cliente cl ON cl.IdCliente = r.IdCliente
    ORDER BY r.IdCxC DESC
  `);

  return res.recordset.map((row) => ({
    id: String(row.IdCxC),
    client: row.ClienteNombre,
    concept: row.Concepto || "",
    dueDate: row.FechaVencimientoISO || getTodayISO(),
    amount: roundMoney(row.Monto),
    status: row.Estado
  }));
}

async function getPayables(txOrPool) {
  const res = await createRequest(txOrPool).query(`
    SELECT
      p.IdCxP,
      pr.Nombre AS ProveedorNombre,
      p.Concepto,
      p.Monto,
      CONVERT(VARCHAR(10), p.FechaVencimiento, 23) AS FechaVencimientoISO,
      ISNULL(p.Estado, 'Pendiente') AS Estado
    FROM dbo.CuentaPorPagar p
    INNER JOIN dbo.Proveedor pr ON pr.IdProveedor = p.IdProveedor
    ORDER BY p.IdCxP DESC
  `);

  return res.recordset.map((row) => ({
    id: String(row.IdCxP),
    vendor: row.ProveedorNombre,
    concept: row.Concepto || "",
    dueDate: row.FechaVencimientoISO || getTodayISO(),
    amount: roundMoney(row.Monto),
    status: row.Estado
  }));
}

async function getSimulationForUser(txOrPool, userId) {
  const req = createRequest(txOrPool);
  req.input("userId", sql.Int, Number(userId));
  const res = await req.query(`
    SELECT TOP 1 Descripcion
    FROM dbo.Escenario
    WHERE IdUsuario = @userId AND Nombre = 'SimulacionActual'
    ORDER BY IdEscenario DESC
  `);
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

    const checkReq = createRequest(tx);
    checkReq.input("userId", sql.Int, Number(userId));
    const existing = await checkReq.query(`
      SELECT TOP 1 IdEscenario
      FROM dbo.Escenario
      WHERE IdUsuario = @userId AND Nombre = 'SimulacionActual'
    `);

    if (existing.recordset.length > 0) {
      const updReq = createRequest(tx);
      updReq.input("id", sql.Int, existing.recordset[0].IdEscenario);
      updReq.input("desc", sql.VarChar(sql.MAX), json);
      await updReq.query("UPDATE dbo.Escenario SET Descripcion = @desc WHERE IdEscenario = @id");
    } else {
      await insertRow(tx, "Escenario", "IdEscenario", {
        IdUsuario: { value: Number(userId), type: sql.Int },
        Nombre: { value: "SimulacionActual", type: sql.VarChar(100) },
        Descripcion: { value: json, type: sql.VarChar(sql.MAX) },
        FechaCreacion: { value: getTodayISO(), type: sql.Date }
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
      getAccounts(pool),
      getTransactions(pool),
      getReceivables(pool),
      getPayables(pool),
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
    const accounts = await getAccounts(tx);
    const targetAccount =
      accounts.find((a) => a.id === String(accountId)) || accounts[0];
    if (!targetAccount) {
      throw new Error("Crea una cuenta bancaria antes de registrar movimientos.");
    }

    const categoryId = await ensureCategory(tx, category, cleanType);
    const storedDesc =
      cleanSub && cleanSub !== "Registro manual" ? `${cleanTitle} | ${cleanSub}` : cleanTitle;

    const txId = await insertRow(tx, "Transaccion", "IdTransaccion", {
      IdCuenta: { value: Number(targetAccount.id), type: sql.Int },
      IdCuentaDestino: { value: null, type: sql.Int },
      IdCategoria: { value: categoryId, type: sql.Int },
      IdUsuario: { value: Number(userId), type: sql.Int },
      Tipo: { value: cleanType, type: sql.VarChar(30) },
      Monto: { value: cleanAmount, type: sql.Decimal(18, 2) },
      Descripcion: { value: storedDesc, type: sql.VarChar(255) },
      Fecha: { value: validDate, type: sql.Date }
    });

    return {
      transaction: {
        id: String(txId),
        title: cleanTitle,
        sub: cleanSub || "SQL Server",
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

async function deleteTransaction(txId) {
  const numericId = Number(txId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error("Identificador de movimiento inválido.");
  }
  const pool = await getPool();
  const req = createRequest(pool);
  req.input("id", sql.Int, numericId);
  const res = await req.query("DELETE FROM dbo.Transaccion WHERE IdTransaccion = @id");
  if ((res.rowsAffected[0] || 0) === 0) {
    throw new Error("El movimiento ya no existe.");
  }
  return { deletedId: String(numericId) };
}

async function createBankAccount({ name, type, number, balance }) {
  const cleanName = String(name || "").trim();
  const cleanLast4 = String(number || "").replace(/\D/g, "").slice(-4);
  if (!cleanName || cleanLast4.length !== 4) {
    throw new Error("Ingresa un nombre válido y 4 dígitos numéricos.");
  }
  const cleanType = String(type || "Cuenta de Cheques").trim();
  const cleanBalance = roundMoney(balance);

  const accountId = await insertRow(await getPool(), "Cuenta", "IdCuenta", {
    Nombre: { value: cleanName, type: sql.VarChar(150) },
    TipoCuenta: { value: cleanType, type: sql.VarChar(80) },
    SaldoInicial: { value: cleanBalance, type: sql.Decimal(18, 2) }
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

async function createObligation({ kind, entity, concept, dueDate, amount }) {
  const cleanEntity = String(entity || "").trim();
  const cleanConcept = String(concept || "").trim();
  const cleanAmount = roundMoney(amount);
  const validDate = isValidISODate(dueDate) ? dueDate.trim() : getTodayISO();

  if (!cleanEntity || !cleanConcept || cleanAmount <= 0) {
    throw new Error("Completa los datos de la obligación con un monto válido.");
  }

  return withTransaction(async (tx) => {
    if (kind === "receivable") {
      const clientId = await findOrCreateEntity(tx, "Cliente", "IdCliente", cleanEntity);
      const id = await insertRow(tx, "CuentaPorCobrar", "IdCxC", {
        IdCliente: { value: clientId, type: sql.Int },
        Concepto: { value: cleanConcept, type: sql.VarChar(255) },
        Monto: { value: cleanAmount, type: sql.Decimal(18, 2) },
        FechaVencimiento: { value: validDate, type: sql.Date },
        Estado: { value: "Pendiente", type: sql.VarChar(40) }
      });
      return {
        obligation: {
          id: String(id),
          client: cleanEntity,
          concept: cleanConcept,
          dueDate: validDate,
          amount: cleanAmount,
          status: "Pendiente"
        }
      };
    }

    const vendorId = await findOrCreateEntity(tx, "Proveedor", "IdProveedor", cleanEntity);
    const id = await insertRow(tx, "CuentaPorPagar", "IdCxP", {
      IdProveedor: { value: vendorId, type: sql.Int },
      Concepto: { value: cleanConcept, type: sql.VarChar(255) },
      Monto: { value: cleanAmount, type: sql.Decimal(18, 2) },
      FechaVencimiento: { value: validDate, type: sql.Date },
      Estado: { value: "Pendiente", type: sql.VarChar(40) }
    });
    return {
      obligation: {
        id: String(id),
        vendor: cleanEntity,
        concept: cleanConcept,
        dueDate: validDate,
        amount: cleanAmount,
        status: "Pendiente"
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
    const accounts = await getAccounts(tx);
    const targetAccount =
      accounts.find((a) => a.id === String(accountId)) || accounts[0];
    if (!targetAccount) {
      throw new Error("No hay cuentas bancarias disponibles.");
    }

    let entityName = "";
    let concept = "";
    let amount = 0;

    if (isReceivable) {
      const qReq = createRequest(tx);
      qReq.input("id", sql.Int, numericId);
      const res = await qReq.query(`
        SELECT r.IdCxC, r.Concepto, r.Monto, r.Estado, c.Nombre AS EntityName
        FROM dbo.CuentaPorCobrar r
        INNER JOIN dbo.Cliente c ON c.IdCliente = r.IdCliente
        WHERE r.IdCxC = @id
      `);
      const row = res.recordset[0];
      if (!row || row.Estado === doneStatus) {
        throw new Error("La obligación ya fue conciliada.");
      }
      entityName = row.EntityName;
      concept = row.Concepto || "";
      amount = roundMoney(row.Monto);

      const uReq = createRequest(tx);
      uReq.input("id", sql.Int, numericId);
      uReq.input("estado", sql.VarChar(40), doneStatus);
      await uReq.query("UPDATE dbo.CuentaPorCobrar SET Estado = @estado WHERE IdCxC = @id");
    } else {
      const qReq = createRequest(tx);
      qReq.input("id", sql.Int, numericId);
      const res = await qReq.query(`
        SELECT p.IdCxP, p.Concepto, p.Monto, p.Estado, pr.Nombre AS EntityName
        FROM dbo.CuentaPorPagar p
        INNER JOIN dbo.Proveedor pr ON pr.IdProveedor = p.IdProveedor
        WHERE p.IdCxP = @id
      `);
      const row = res.recordset[0];
      if (!row || row.Estado === doneStatus) {
        throw new Error("La obligación ya fue conciliada.");
      }
      entityName = row.EntityName;
      concept = row.Concepto || "";
      amount = roundMoney(row.Monto);

      const uReq = createRequest(tx);
      uReq.input("id", sql.Int, numericId);
      uReq.input("estado", sql.VarChar(40), doneStatus);
      await uReq.query("UPDATE dbo.CuentaPorPagar SET Estado = @estado WHERE IdCxP = @id");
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
      IdCuenta: { value: Number(targetAccount.id), type: sql.Int },
      IdCuentaDestino: { value: null, type: sql.Int },
      IdCategoria: { value: categoryId, type: sql.Int },
      IdUsuario: { value: Number(userId), type: sql.Int },
      Tipo: { value: txType, type: sql.VarChar(30) },
      Monto: { value: amount, type: sql.Decimal(18, 2) },
      Descripcion: { value: `${title} | ${sub}`, type: sql.VarChar(255) },
      Fecha: { value: today, type: sql.Date }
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
