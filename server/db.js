const mysql = require("mysql2/promise");

let poolPromise = null;

function buildMysqlConfig() {
  return {
    host: (process.env.DB_HOST || "127.0.0.1").trim(),
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE || "financegest_db",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  };
}

async function getPool() {
  if (!process.env.DB_USER || process.env.DB_PASSWORD === undefined) {
    throw new Error("Configura DB_USER y DB_PASSWORD en el archivo .env para conectar con MySQL.");
  }
  if (!poolPromise) {
    const pool = mysql.createPool(buildMysqlConfig());
    poolPromise = pool
      .getConnection()
      .then((conn) => {
        conn.release();
        return pool;
      })
      .catch((err) => {
        poolPromise = null;
        throw err;
      });
  }
  return poolPromise;
}

function createRequest(txOrPool) {
  return {
    async query(sqlText, params = []) {
      const target =
        txOrPool && typeof txOrPool.then === "function"
          ? await txOrPool
          : txOrPool || (await getPool());
      const [rows] = await target.execute(sqlText, params);
      return {
        recordset: Array.isArray(rows) ? rows : [],
        rowsAffected: [rows && typeof rows.affectedRows === "number" ? rows.affectedRows : 0]
      };
    }
  };
}

async function withTransaction(fn) {
  const pool = await getPool();
  const conn = await pool.getConnection();
  await conn.beginTransaction();
  try {
    const result = await fn(conn);
    await conn.commit();
    conn.release();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => null);
    conn.release();
    throw err;
  }
}

function unwrapField(val) {
  if (val && typeof val === "object" && "value" in val) {
    return val.value;
  }
  return val;
}

async function insertRow(txOrPool, tableName, _idColumn, fields) {
  const entries = Object.entries(fields);
  const cols = entries.map(([col]) => `\`${col}\``).join(", ");
  const placeholders = entries.map(() => "?").join(", ");
  const params = entries.map(([, val]) => unwrapField(val));
  const query = `INSERT INTO \`${tableName}\` (${cols}) VALUES (${placeholders})`;

  if (txOrPool && typeof txOrPool.beginTransaction === "function") {
    const [res] = await txOrPool.execute(query, params);
    return res.insertId;
  }

  const pool = await getPool();
  const [res] = await pool.execute(query, params);
  return res.insertId;
}

module.exports = {
  getPool,
  createRequest,
  withTransaction,
  insertRow
};
