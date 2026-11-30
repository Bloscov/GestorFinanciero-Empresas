const sql = require("mssql");

let poolPromise = null;
const identityCache = new Map();

function buildSqlConfig() {
  const rawServer = (process.env.DB_SERVER || "DESKTOP-1N66I68").trim();
  const slashIdx = rawServer.indexOf("\\");
  const server = slashIdx >= 0 ? rawServer.slice(0, slashIdx) : rawServer;
  const instanceName = slashIdx >= 0 ? rawServer.slice(slashIdx + 1) : undefined;

  const config = {
    server,
    database: process.env.DB_DATABASE || "FINANCEGEST",
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: {
      encrypt: process.env.DB_ENCRYPT === "true",
      trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== "false"
    }
  };

  if (instanceName) {
    config.options.instanceName = instanceName;
    if (process.env.DB_PORT) {
      config.port = Number(process.env.DB_PORT);
    }
  } else {
    config.port = Number(process.env.DB_PORT || 1433);
  }

  return config;
}

async function getPool() {
  if (!process.env.DB_USER || !process.env.DB_PASSWORD) {
    throw new Error("Configura DB_USER y DB_PASSWORD en el archivo .env para conectar con SQL Server.");
  }
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(buildSqlConfig());
    poolPromise = pool.connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

function createRequest(txOrPool) {
  return new sql.Request(txOrPool);
}

async function withTransaction(fn) {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback().catch(() => null);
    throw err;
  }
}

async function isIdentityColumn(txOrPool, tableName, idColumn) {
  const cacheKey = `${tableName}.${idColumn}`;
  if (identityCache.has(cacheKey)) {
    return identityCache.get(cacheKey);
  }
  const req = createRequest(txOrPool);
  req.input("fullName", sql.VarChar(128), `dbo.${tableName}`);
  req.input("colName", sql.VarChar(128), idColumn);
  const res = await req.query(
    "SELECT COLUMNPROPERTY(OBJECT_ID(@fullName), @colName, 'IsIdentity') AS IsIdentity"
  );
  const flag = res.recordset[0]?.IsIdentity === 1;
  identityCache.set(cacheKey, flag);
  return flag;
}

function bindField(req, paramName, field) {
  if (field && typeof field === "object" && "value" in field && "type" in field) {
    req.input(paramName, field.type, field.value);
  } else {
    req.input(paramName, field);
  }
}

async function insertRow(txOrPool, tableName, idColumn, fields) {
  const executeInsert = async (tx) => {
    const isIdentity = await isIdentityColumn(tx, tableName, idColumn);
    const entries = Object.entries(fields);
    const req = createRequest(tx);

    if (isIdentity) {
      const cols = entries.map(([col]) => `[${col}]`).join(", ");
      const params = entries.map(([col, val], idx) => {
        const p = `p${idx}`;
        bindField(req, p, val);
        return `@${p}`;
      });
      const query = `
        INSERT INTO [dbo].[${tableName}] (${cols})
        OUTPUT INSERTED.[${idColumn}] AS NewId
        VALUES (${params.join(", ")})
      `;
      const result = await req.query(query);
      return result.recordset[0].NewId;
    }

    const nextReq = createRequest(tx);
    const nextRes = await nextReq.query(
      `SELECT ISNULL(MAX([${idColumn}]), 0) + 1 AS NextId FROM [dbo].[${tableName}] WITH (UPDLOCK, HOLDLOCK)`
    );
    const nextId = nextRes.recordset[0].NextId;

    req.input("newId", sql.Int, nextId);
    const cols = [`[${idColumn}]`, ...entries.map(([col]) => `[${col}]`)].join(", ");
    const params = [
      "@newId",
      ...entries.map(([, val], idx) => {
        const p = `p${idx}`;
        bindField(req, p, val);
        return `@${p}`;
      })
    ].join(", ");

    await req.query(`INSERT INTO [dbo].[${tableName}] (${cols}) VALUES (${params})`);
    return nextId;
  };

  if (txOrPool instanceof sql.Transaction) {
    return executeInsert(txOrPool);
  }
  return withTransaction(executeInsert);
}

module.exports = {
  sql,
  getPool,
  createRequest,
  withTransaction,
  insertRow
};
