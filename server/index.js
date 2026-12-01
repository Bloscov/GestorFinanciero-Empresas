const path = require("path");
const express = require("express");
const { loadEnvFile } = require("./env");
const { getPool } = require("./db");
const { createToken, verifyToken } = require("./auth");
const repo = require("./erpRepository");

loadEnvFile();

const app = express();
const ROOT_DIR = path.join(__dirname, "..");
const PORT = Number(process.env.PORT || 3000);
const userPreferences = new Map();

app.use(express.json());
app.use(express.static(ROOT_DIR));

app.get("/", (_req, res) => {
  res.redirect("/pages/index.html");
});

function getAuthPayload(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  return verifyToken(header.slice(7).trim());
}

function requireAuth(req, res, next) {
  const payload = getAuthPayload(req);
  if (!payload || !payload.userId) {
    return res.status(401).json({ message: "Sesión no iniciada o token inválido." });
  }
  req.userId = payload.userId;
  next();
}

function getPrefs(userId) {
  return userPreferences.get(userId) || {
    activeView: "dashboard",
    activeObTab: "receivables",
    period: "Mes"
  };
}

app.get("/api/health", async (_req, res) => {
  try {
    const pool = await getPool();
    await pool.request().query("SELECT 1 AS ok");
    res.json({ ok: true, database: process.env.DB_DATABASE || "FINANCEGEST" });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

app.get("/api/auth/me", async (req, res, next) => {
  try {
    const payload = getAuthPayload(req);
    if (!payload || !payload.userId) {
      return res.json({ user: null, accountsSummary: [] });
    }
    const session = await repo.getSessionPayload(payload.userId, getPrefs(payload.userId));
    res.json(session);
  } catch (err) {
    next(err);
  }
});

app.get("/api/companies", async (_req, res, next) => {
  try {
    const users = await repo.listUsersSummary();
    res.json(users.map(({ email, company }) => ({ email, company })));
  } catch (err) {
    next(err);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const user = await repo.authenticateUser(email, password);
    const token = createToken({ userId: user.IdUsuario, email: user.Correo });
    const session = await repo.getSessionPayload(user.IdUsuario, getPrefs(user.IdUsuario));
    res.json({ token, user: session.user });
  } catch (err) {
    res.status(401).json({ message: err.message });
  }
});

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const user = await repo.registerUser(req.body || {});
    const token = createToken({ userId: user.IdUsuario, email: user.Correo });
    const session = await repo.getSessionPayload(user.IdUsuario, getPrefs(user.IdUsuario));
    res.status(201).json({ token, user: session.user });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.post("/api/auth/logout", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/auth/switch", requireAuth, async (req, res, next) => {
  try {
    const target = await repo.findUserByEmail(req.body?.email);
    if (!target) {
      return res.status(404).json({ message: "Cuenta no encontrada." });
    }
    const token = createToken({ userId: target.IdUsuario, email: target.Correo });
    const session = await repo.getSessionPayload(target.IdUsuario, getPrefs(target.IdUsuario));
    res.json({ token, user: session.user });
  } catch (err) {
    next(err);
  }
});

app.patch("/api/company/preferences", requireAuth, (req, res) => {
  const current = getPrefs(req.userId);
  const { activeView, activeObTab, period } = req.body || {};
  const nextPrefs = {
    activeView: activeView !== undefined ? activeView : current.activeView,
    activeObTab: activeObTab !== undefined ? activeObTab : current.activeObTab,
    period: period !== undefined ? period : current.period
  };
  userPreferences.set(req.userId, nextPrefs);
  res.json(nextPrefs);
});

app.patch("/api/company/simulation", requireAuth, async (req, res, next) => {
  try {
    const simulation = await repo.saveSimulationForUser(req.userId, req.body || {});
    res.json(simulation);
  } catch (err) {
    next(err);
  }
});

app.post("/api/transactions", requireAuth, async (req, res, next) => {
  try {
    const result = await repo.createTransaction(req.userId, req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete("/api/transactions/:id", requireAuth, async (req, res, next) => {
  try {
    const result = await repo.deleteTransaction(req.userId, req.params.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.post("/api/bank-accounts", requireAuth, async (req, res, next) => {
  try {
    const result = await repo.createBankAccount(req.userId, req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.post("/api/obligations", requireAuth, async (req, res, next) => {
  try {
    const kind = req.body?.kind === "payable" ? "payable" : "receivable";
    const current = getPrefs(req.userId);
    userPreferences.set(req.userId, {
      ...current,
      activeObTab: kind === "payable" ? "payables" : "receivables"
    });
    const result = await repo.createObligation(req.userId, req.body || {});
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.post("/api/obligations/:id/settle", requireAuth, async (req, res, next) => {
  try {
    const result = await repo.settleObligation(req.userId, {
      kind: req.body?.kind,
      id: req.params.id,
      accountId: req.body?.accountId
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.post("/api/company/reset", requireAuth, (_req, res) => {
  res.status(400).json({
    message: "El reinicio automático está deshabilitado en modo SQL Server para proteger tus datos."
  });
});

app.use((err, _req, res, _next) => {
  console.error("[ERP API Error]", err);
  res.status(500).json({ message: err.message || "Error interno del servidor." });
});

app.listen(PORT, () => {
  console.log(`Servidor ERP ejecutándose en http://localhost:${PORT}/pages/index.html`);
});
