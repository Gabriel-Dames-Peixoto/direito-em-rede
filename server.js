import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import mysql from "mysql2/promise";

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_ROOT = path.join(PROJECT_ROOT, "public");
const DEFAULT_DATABASE_PATH = path.join(PROJECT_ROOT, "data", "direito-em-rede.db");
const MAX_BODY_BYTES = 32_768;
const RATE_WINDOW_MS = 60_000;
const MAX_REPORTS_PER_SOURCE = 12;
const MAX_REPORT_ATTEMPTS = 240;

const envPath = path.join(PROJECT_ROOT, ".env");
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

export const OPTIONS = Object.freeze({
  violationTypes: [
    "privacidade",
    "cyberbullying",
    "ciberataque",
    "discurso-odio",
    "liberdade-expressao",
    "exclusao-digital",
    "fraude",
    "desinformacao",
    "outro"
  ],
  platformCategories: [
    "rede-social",
    "mensagens",
    "jogos",
    "trabalho-estudo",
    "site-email",
    "outro"
  ],
  ageRanges: [
    "18-25",
    "26-30",
    "31-38",
    "38-45",
    "46-55",
    "acima-55",
    "nao-informado"
  ],
  internetPeriods: ["manha", "tarde", "noite", "madrugada"],
  usageReasons: ["trabalho", "estudo", "entretenimento", "comunicacao", "servicos"],
  mostUsedApps: ["mensagens", "videos", "trabalho", "cursos", "jogos", "redes-sociais"],
  reportingKnowledge: ["sim", "nao", "nao-tenho-certeza"],
  supportStatus: ["sim", "nao", "prefiro-nao-informar"],
  priorKnowledge: ["sim", "em-parte", "nao"],
  siteFeedback: ["sim", "em-parte", "nao"],
  impactLevels: ["baixo", "moderado", "alto", "nao-informado"]
});

const FORBIDDEN_FIELDS = new Set([
  "name",
  "nome",
  "email",
  "phone",
  "telefone",
  "address",
  "endereco",
  "location",
  "localizacao",
  "description",
  "descricao",
  "ip"
]);

const REPORT_FIELDS = new Set([
  "violationType", "platformCategory", "ageRange", "internetPeriod",
  "usageReasons", "mostUsedApps", "knowsReportingChannels", "soughtSupport",
  "priorRightsKnowledge", "likedSite", "siteRating", "impactLevel", "privacyConsent"
]);

const MIME_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".webmanifest", "application/manifest+json; charset=utf-8"]
]);

function optionSet(name) {
  return new Set(OPTIONS[name]);
}

const OPTION_SETS = Object.fromEntries(
  Object.keys(OPTIONS).map((name) => [name, optionSet(name)])
);

export function openDatabase(databasePath = DEFAULT_DATABASE_PATH) {
  if (databasePath !== ":memory:") {
    mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  const database = new DatabaseSync(databasePath);
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      violation_type TEXT NOT NULL,
      platform_category TEXT NOT NULL,
      age_range TEXT NOT NULL,
      internet_period TEXT NOT NULL,
      usage_reasons TEXT NOT NULL,
      most_used_apps TEXT NOT NULL,
      knows_reporting_channels TEXT NOT NULL,
      sought_support TEXT NOT NULL,
      prior_rights_knowledge TEXT NOT NULL DEFAULT 'nao-informado',
      liked_site TEXT NOT NULL DEFAULT 'nao-informado',
      site_rating INTEGER NOT NULL DEFAULT 0,
      impact_level TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reports_created_at
      ON reports (created_at);
    CREATE INDEX IF NOT EXISTS idx_reports_violation_type
      ON reports (violation_type);
  `);

  const reportColumns = new Set(
    database.prepare("PRAGMA table_info(reports)").all().map((column) => column.name)
  );
  const missingColumns = [
    ["prior_rights_knowledge", "TEXT NOT NULL DEFAULT 'nao-informado'"],
    ["liked_site", "TEXT NOT NULL DEFAULT 'nao-informado'"],
    ["site_rating", "INTEGER NOT NULL DEFAULT 0"]
  ];
  for (const [name, definition] of missingColumns) {
    if (!reportColumns.has(name)) {
      database.exec(`ALTER TABLE reports ADD COLUMN ${name} ${definition};`);
    }
  }
  return database;
}

function validateChoice(value, optionName, label, errors) {
  if (typeof value !== "string" || !OPTION_SETS[optionName].has(value)) {
    errors[label] = "Selecione uma opcao valida.";
  }
}

function validateMultiChoice(value, optionName, label, errors) {
  if (!Array.isArray(value) || value.length === 0) {
    errors[label] = "Selecione pelo menos uma opcao.";
    return;
  }

  const uniqueValues = new Set(value);
  if (
    uniqueValues.size !== value.length ||
    value.length > OPTION_SETS[optionName].size ||
    value.some((item) => typeof item !== "string" || !OPTION_SETS[optionName].has(item))
  ) {
    errors[label] = "A selecao contem valores invalidos.";
  }
}

export function validateReport(payload) {
  const errors = {};
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { valid: false, errors: { form: "Envie os dados do formulario." } };
  }

  const forbidden = Object.keys(payload).find((key) => FORBIDDEN_FIELDS.has(key.toLowerCase()));
  if (forbidden) {
    errors.form = "O relato nao pode conter dados pessoais nem texto livre.";
  } else if (Object.keys(payload).some((key) => !REPORT_FIELDS.has(key))) {
    errors.form = "A resposta contém campos que não fazem parte do questionário.";
  }

  validateChoice(payload.violationType, "violationTypes", "violationType", errors);
  validateChoice(payload.platformCategory, "platformCategories", "platformCategory", errors);
  validateChoice(payload.ageRange, "ageRanges", "ageRange", errors);
  validateChoice(payload.internetPeriod, "internetPeriods", "internetPeriod", errors);
  validateMultiChoice(payload.usageReasons, "usageReasons", "usageReasons", errors);
  validateMultiChoice(payload.mostUsedApps, "mostUsedApps", "mostUsedApps", errors);
  validateChoice(
    payload.knowsReportingChannels,
    "reportingKnowledge",
    "knowsReportingChannels",
    errors
  );
  validateChoice(payload.soughtSupport, "supportStatus", "soughtSupport", errors);
  validateChoice(
    payload.priorRightsKnowledge,
    "priorKnowledge",
    "priorRightsKnowledge",
    errors
  );
  validateChoice(payload.likedSite, "siteFeedback", "likedSite", errors);
  if (!Number.isInteger(payload.siteRating) || payload.siteRating < 1 || payload.siteRating > 5) {
    errors.siteRating = "Escolha uma nota de 1 a 5.";
  }
  validateChoice(payload.impactLevel, "impactLevels", "impactLevel", errors);

  if (payload.privacyConsent !== true) {
    errors.privacyConsent = "Confirme a participacao anonima e voluntaria.";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

function createReportRecord(payload) {
  return {
    id: randomUUID(),
    violationType: payload.violationType,
    platformCategory: payload.platformCategory,
    ageRange: payload.ageRange,
    internetPeriod: payload.internetPeriod,
    usageReasons: JSON.stringify(payload.usageReasons),
    mostUsedApps: JSON.stringify(payload.mostUsedApps),
    knowsReportingChannels: payload.knowsReportingChannels,
    soughtSupport: payload.soughtSupport,
    priorRightsKnowledge: payload.priorRightsKnowledge,
    likedSite: payload.likedSite,
    siteRating: payload.siteRating,
    impactLevel: payload.impactLevel,
    createdAt: new Date().toISOString()
  };
}

export function insertReport(database, payload) {
  const report = createReportRecord(payload);

  database.prepare(`
    INSERT INTO reports (
      id, violation_type, platform_category, age_range, internet_period,
      usage_reasons, most_used_apps, knows_reporting_channels,
      sought_support, prior_rights_knowledge, liked_site, site_rating,
      impact_level, created_at
    ) VALUES (
      :id, :violationType, :platformCategory, :ageRange, :internetPeriod,
      :usageReasons, :mostUsedApps, :knowsReportingChannels,
      :soughtSupport, :priorRightsKnowledge, :likedSite, :siteRating,
      :impactLevel, :createdAt
    )
  `).run(report);

  return { id: report.id, createdAt: report.createdAt };
}

function countBy(rows, field) {
  const counts = new Map();
  for (const row of rows) {
    const key = row[field];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort(
      (first, second) =>
        second.count - first.count || String(first.label).localeCompare(String(second.label))
    );
}

function countJsonValues(rows, field) {
  const flattened = [];
  for (const row of rows) {
    let values = [];
    try {
      values = Array.isArray(row[field]) ? row[field] : JSON.parse(row[field]);
    } catch {
      values = [];
    }
    for (const value of values) {
      flattened.push({ value });
    }
  }
  return countBy(flattened, "value");
}

function createDailyTrend(rows, days = 14) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const result = [];
  const indexByDate = new Map();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - offset);
    const key = date.toISOString().slice(0, 10);
    indexByDate.set(key, result.length);
    result.push({ date: key, count: 0 });
  }

  for (const row of rows) {
    const key = row.created_at instanceof Date
      ? row.created_at.toISOString().slice(0, 10)
      : String(row.created_at).slice(0, 10);
    const index = indexByDate.get(key);
    if (index !== undefined) {
      result[index].count += 1;
    }
  }
  return result;
}

function summarizeRows(rows) {
  const normalizedRows = rows.map((row) => ({
    ...row,
    site_rating: Number(row.site_rating ?? 0),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
  }));

  const total = normalizedRows.length;
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const last30Days = normalizedRows.filter((row) => Date.parse(row.created_at) >= thirtyDaysAgo).length;
  const byViolationType = countBy(normalizedRows, "violation_type");
  const soughtSupportCount = normalizedRows.filter((row) => row.sought_support === "sim").length;
  const ratedRows = normalizedRows.filter((row) => row.site_rating >= 1 && row.site_rating <= 5);
  const averageSiteRating = ratedRows.length
    ? Math.round((ratedRows.reduce((sum, row) => sum + row.site_rating, 0) / ratedRows.length) * 10) / 10
    : null;

  return {
    total,
    last30Days,
    topViolationType: byViolationType[0]?.label ?? null,
    supportRate: total === 0 ? 0 : Math.round((soughtSupportCount / total) * 100),
    averageSiteRating,
    siteRatingCount: ratedRows.length,
    byViolationType,
    byPlatformCategory: countBy(normalizedRows, "platform_category"),
    byAgeRange: countBy(normalizedRows, "age_range"),
    byInternetPeriod: countBy(normalizedRows, "internet_period"),
    byReportingKnowledge: countBy(normalizedRows, "knows_reporting_channels"),
    byPriorRightsKnowledge: countBy(normalizedRows, "prior_rights_knowledge"),
    byLikedSite: countBy(normalizedRows, "liked_site"),
    bySiteRating: countBy(
      normalizedRows.filter((row) => row.site_rating !== 0),
      "site_rating"
    ),
    byImpactLevel: countBy(normalizedRows, "impact_level"),
    byMostUsedApp: countJsonValues(normalizedRows, "most_used_apps"),
    byUsageReason: countJsonValues(normalizedRows, "usage_reasons"),
    dailyTrend: createDailyTrend(normalizedRows)
  };
}

export function getDashboardSummary(database) {
  const rows = database.prepare(`
    SELECT
      violation_type,
      platform_category,
      age_range,
      internet_period,
      usage_reasons,
      most_used_apps,
      knows_reporting_channels,
      sought_support,
      prior_rights_knowledge,
      liked_site,
      site_rating,
      impact_level,
      created_at
    FROM reports
    ORDER BY created_at ASC
  `).all();

  return summarizeRows(rows);
}

function sendJson(response, statusCode, body) {
  const serialized = JSON.stringify(body);
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(serialized),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(serialized);
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let receivedBytes = 0;
    let oversized = false;

    request.on("data", (chunk) => {
      if (oversized) return;
      receivedBytes += chunk.length;
      if (receivedBytes > MAX_BODY_BYTES) {
        oversized = true;
        chunks.length = 0;
        reject(Object.assign(new Error("Payload muito grande."), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });

    request.on("end", () => {
      if (oversized) return;
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error("JSON invalido."), { statusCode: 400 }));
      }
    });

    request.on("error", reject);
  });
}

function createReportRateLimiter() {
  const attempts = new Map();
  let key = randomBytes(32);
  let total = 0;
  let resetsAt = Date.now() + RATE_WINDOW_MS;

  const timer = setInterval(() => {
    attempts.clear();
    key = randomBytes(32);
    total = 0;
    resetsAt = Date.now() + RATE_WINDOW_MS;
  }, RATE_WINDOW_MS).unref();

  return {
    retryAfter(remoteAddress) {
      // Usa apenas o endereço do socket. Cabeçalhos do cliente não são confiáveis.
      const source = createHmac("sha256", key).update(remoteAddress ?? "").digest("hex");
      const count = attempts.get(source) ?? 0;
      if (total >= MAX_REPORT_ATTEMPTS || count >= MAX_REPORTS_PER_SOURCE) {
        return Math.max(1, Math.ceil((resetsAt - Date.now()) / 1000));
      }
      attempts.set(source, count + 1);
      total += 1;
      return 0;
    },
    close() {
      clearInterval(timer);
      attempts.clear();
    }
  };
}

const API_ORIGINS = new Set([
  "https://gabriel-dames-peixoto.github.io",
  "capacitor://localhost",
  "http://localhost",
  "https://localhost"
]);

function setSecurityHeaders(response) {
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
  );
}

function setApiCorsHeaders(request, response) {
  const origin = request.headers.origin;
  const remoteAddress = request.socket.remoteAddress;
  const isLoopbackRequest = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remoteAddress);
  const isLocalFileRequest = origin === "null" && isLoopbackRequest;
  response.setHeader("Vary", "Origin");
  if (!origin || (!API_ORIGINS.has(origin) && !isLocalFileRequest)) return;

  response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
}

function serveStaticFile(request, response, publicRoot, pathname) {
  let relativePath;
  try {
    relativePath = decodeURIComponent(pathname === "/" ? "index.html" : pathname.slice(1));
  } catch {
    sendJson(response, 400, { error: "Endereco invalido." });
    return;
  }

  const resolvedRoot = path.resolve(publicRoot);
  const resolvedPath = path.resolve(resolvedRoot, relativePath);
  if (resolvedPath !== resolvedRoot && !resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    sendJson(response, 403, { error: "Acesso negado." });
    return;
  }

  if (!existsSync(resolvedPath) || !statSync(resolvedPath).isFile()) {
    sendJson(response, 404, { error: "Recurso nao encontrado." });
    return;
  }

  const size = statSync(resolvedPath).size;
  const contentType = MIME_TYPES.get(path.extname(resolvedPath).toLowerCase()) ?? "application/octet-stream";
  response.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": size,
    "Cache-Control": pathname === "/sw.js" ? "no-cache" : "public, max-age=300"
  });

  if (request.method === "HEAD") {
    response.end();
    return;
  }
  createReadStream(resolvedPath).pipe(response);
}

function createSqliteRepository(databasePath) {
  const database = openDatabase(databasePath);
  return {
    driver: "sqlite",
    client: database,
    async ready() {},
    async insert(payload) {
      return insertReport(database, payload);
    },
    async summary() {
      return getDashboardSummary(database);
    },
    async close() {
      database.close();
    }
  };
}

function createMySqlRepository() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number.parseInt(process.env.DB_PORT ?? "3306", 10),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "direito_em_rede",
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: true,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0
  });

  const readyPromise = (async () => {
    await pool.execute(`CREATE TABLE IF NOT EXISTS reports (
      id CHAR(36) PRIMARY KEY,
      violation_type VARCHAR(40) NOT NULL,
      platform_category VARCHAR(40) NOT NULL,
      age_range VARCHAR(20) NOT NULL,
      internet_period VARCHAR(20) NOT NULL,
      usage_reasons JSON NOT NULL,
      most_used_apps JSON NOT NULL,
      knows_reporting_channels VARCHAR(30) NOT NULL,
      sought_support VARCHAR(30) NOT NULL,
      prior_rights_knowledge VARCHAR(20) NOT NULL DEFAULT 'nao-informado',
      liked_site VARCHAR(20) NOT NULL DEFAULT 'nao-informado',
      site_rating TINYINT UNSIGNED NOT NULL DEFAULT 0,
      impact_level VARCHAR(20) NOT NULL,
      created_at DATETIME(3) NOT NULL,
      INDEX idx_reports_created_at (created_at),
      INDEX idx_reports_violation_type (violation_type)
    )`);

    for (const definition of [
      "prior_rights_knowledge VARCHAR(20) NOT NULL DEFAULT 'nao-informado'",
      "liked_site VARCHAR(20) NOT NULL DEFAULT 'nao-informado'",
      "site_rating TINYINT UNSIGNED NOT NULL DEFAULT 0"
    ]) {
      try {
        await pool.execute(`ALTER TABLE reports ADD COLUMN ${definition}`);
      } catch (error) {
        if (error?.code !== "ER_DUP_FIELDNAME") throw error;
      }
    }
  })();

  return {
    driver: "mysql",
    client: pool,
    async ready() {
      await readyPromise;
    },
    async insert(payload) {
      await readyPromise;
      const report = createReportRecord(payload);
      const mysqlCreatedAt = report.createdAt.slice(0, 23).replace("T", " ");
      await pool.execute(`
        INSERT INTO reports (
          id, violation_type, platform_category, age_range, internet_period,
          usage_reasons, most_used_apps, knows_reporting_channels,
          sought_support, prior_rights_knowledge, liked_site, site_rating,
          impact_level, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        report.id,
        report.violationType,
        report.platformCategory,
        report.ageRange,
        report.internetPeriod,
        report.usageReasons,
        report.mostUsedApps,
        report.knowsReportingChannels,
        report.soughtSupport,
        report.priorRightsKnowledge,
        report.likedSite,
        report.siteRating,
        report.impactLevel,
        mysqlCreatedAt
      ]);
      return { id: report.id, createdAt: report.createdAt };
    },
    async summary() {
      await readyPromise;
      const [rows] = await pool.query(`
        SELECT
          violation_type,
          platform_category,
          age_range,
          internet_period,
          usage_reasons,
          most_used_apps,
          knows_reporting_channels,
          sought_support,
          prior_rights_knowledge,
          liked_site,
          site_rating,
          impact_level,
          created_at
        FROM reports
        ORDER BY created_at ASC
      `);
      return summarizeRows(rows);
    },
    async close() {
      await pool.end();
    }
  };
}

export function createApplication({
  databasePath,
  publicRoot = DEFAULT_PUBLIC_ROOT,
  driver
} = {}) {
  const selectedDriver = driver ?? (databasePath ? "sqlite" : process.env.DB_DRIVER ?? "sqlite");
  if (!["mysql", "sqlite"].includes(selectedDriver)) {
    throw new Error(`Banco de dados nao suportado: ${selectedDriver}`);
  }

  const repository = selectedDriver === "mysql"
    ? createMySqlRepository()
    : createSqliteRepository(databasePath ?? process.env.DB_PATH ?? DEFAULT_DATABASE_PATH);

  const reportRateLimiter = createReportRateLimiter();
  const server = createServer({ headersTimeout: 15_000, requestTimeout: 30_000 }, async (request, response) => {
    setSecurityHeaders(response);
    const requestUrl = new URL(request.url ?? "/", "http://localhost");

    if (requestUrl.pathname.startsWith("/api/")) {
      setApiCorsHeaders(request, response);
      if (request.method === "OPTIONS") {
        response.writeHead(204);
        response.end();
        return;
      }
    }

    if (request.method === "GET" && requestUrl.pathname === "/api/health") {
      try {
        await repository.ready();
        sendJson(response, 200, { status: "ok", privacy: "anonymous-aggregates-only" });
      } catch {
        sendJson(response, 503, { status: "database-unavailable" });
      }
      return;
    }

    if (request.method === "GET" && requestUrl.pathname === "/api/dashboard") {
      try {
        sendJson(response, 200, await repository.summary());
      } catch {
        sendJson(response, 503, { error: "Banco de dados indisponivel." });
      }
      return;
    }

    if (request.method === "POST" && requestUrl.pathname === "/api/reports") {
      const retryAfter = reportRateLimiter.retryAfter(request.socket.remoteAddress);
      if (retryAfter) {
        response.setHeader("Retry-After", retryAfter);
        sendJson(response, 429, { error: "Muitas tentativas de envio. Aguarde um minuto." });
        return;
      }

      const contentType = request.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
      if (contentType !== "application/json") {
        sendJson(response, 415, { error: "Envie os dados em formato JSON." });
        return;
      }
      if (Number(request.headers["content-length"]) > MAX_BODY_BYTES) {
        response.setHeader("Connection", "close");
        sendJson(response, 413, { error: "Payload muito grande." });
        return;
      }

      try {
        const payload = await readJsonBody(request);
        const validation = validateReport(payload);
        if (!validation.valid) {
          sendJson(response, 422, {
            error: "Revise os campos indicados.",
            fields: validation.errors
          });
          return;
        }

        const created = await repository.insert(payload);
        sendJson(response, 201, {
          success: true,
          protocol: created.id.slice(0, 8).toUpperCase(),
          createdAt: created.createdAt
        });
      } catch (error) {
        if (!response.headersSent) {
          if (error.statusCode === 413) response.setHeader("Connection", "close");
          sendJson(response, error.statusCode ?? 500, {
            error: error.statusCode ? error.message : "Nao foi possivel registrar agora."
          });
        }
      }
      return;
    }

    if (["GET", "HEAD"].includes(request.method ?? "")) {
      serveStaticFile(request, response, publicRoot, requestUrl.pathname);
      return;
    }

    sendJson(response, 405, { error: "Metodo nao permitido." });
  });

  return {
    server,
    database: repository.client,
    driver: repository.driver,
    ready: () => repository.ready(),
    close() {
      reportRateLimiter.close();
      if (!server.listening) {
        return repository.close();
      }
      return new Promise((resolve, reject) => {
        server.close(async (error) => {
          try {
            await repository.close();
            if (error) reject(error);
            else resolve();
          } catch (closeError) {
            reject(closeError);
          }
        });
      });
    }
  };
}

const entryPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entryPath) {
  const port = Number.parseInt(process.env.PORT ?? "3000", 10);
  const host = process.env.HOST ?? "127.0.0.1";
  const app = createApplication();
  try {
    await app.ready();
    app.server.listen(port, host, () => {
      const displayHost = host === "0.0.0.0" ? "127.0.0.1" : host;
      console.log(`Direito em Rede disponivel em http://${displayHost}:${port} usando ${app.driver}.`);
    });
  } catch (error) {
    console.error(`Nao foi possivel conectar ao banco (${error.code ?? "erro desconhecido"}).`);
    await app.close();
    process.exitCode = 1;
  }

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
