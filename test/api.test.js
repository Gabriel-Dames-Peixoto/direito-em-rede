import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApplication } from "../server.js";

let app;
let baseUrl;

const validReport = {
  violationType: "cyberbullying",
  platformCategory: "rede-social",
  ageRange: "18-25",
  internetPeriod: "noite",
  usageReasons: ["estudo", "entretenimento"],
  mostUsedApps: ["mensagens", "redes-sociais"],
  knowsReportingChannels: "nao-tenho-certeza",
  soughtSupport: "nao",
  priorRightsKnowledge: "em-parte",
  likedSite: "sim",
  siteRating: 5,
  impactLevel: "moderado",
  privacyConsent: true
};

before(async () => {
  app = createApplication({ databasePath: ":memory:" });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const address = app.server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await app.close();
});

test("health check informa a politica de privacidade", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ok",
    privacy: "anonymous-aggregates-only"
  });
});

test("API aceita requisicoes do aplicativo Android", async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: "https://localhost" }
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://localhost");

  const preflight = await fetch(`${baseUrl}/api/reports`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://localhost",
      "Access-Control-Request-Method": "POST"
    }
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("access-control-allow-methods"), /POST/);
});

test("arquivo local acessa a API somente pelo computador local", async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: "null" }
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "null");
});

test("dashboard comeca sem respostas", async () => {
  const response = await fetch(`${baseUrl}/api/dashboard`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.total, 0);
  assert.equal(body.topViolationType, null);
  assert.equal(body.dailyTrend.length, 14);
});

test("API rejeita campos que possam identificar a pessoa", async () => {
  const response = await fetch(`${baseUrl}/api/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...validReport, email: "pessoa@example.com" })
  });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.match(body.fields.form, /dados pessoais/i);
});

test("API valida opcoes do questionario", async () => {
  const response = await fetch(`${baseUrl}/api/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...validReport, ageRange: "17" })
  });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.ok(body.fields.ageRange);
});

test("registra relato anonimo e atualiza apenas os agregados", async () => {
  const createResponse = await fetch(`${baseUrl}/api/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validReport)
  });
  const created = await createResponse.json();
  assert.equal(createResponse.status, 201);
  assert.match(created.protocol, /^[A-F0-9]{8}$/);

  const dashboardResponse = await fetch(`${baseUrl}/api/dashboard`);
  const dashboard = await dashboardResponse.json();
  assert.equal(dashboard.total, 1);
  assert.equal(dashboard.topViolationType, "cyberbullying");
  assert.deepEqual(dashboard.byAgeRange, [{ label: "18-25", count: 1 }]);
  assert.equal(dashboard.averageSiteRating, 5);
  assert.deepEqual(dashboard.byPriorRightsKnowledge, [{ label: "em-parte", count: 1 }]);
  assert.deepEqual(dashboard.byLikedSite, [{ label: "sim", count: 1 }]);
  assert.equal("reports" in dashboard, false);
});

test("serve a interface e o manifesto da PWA", async () => {
  const pageResponse = await fetch(baseUrl);
  const page = await pageResponse.text();
  assert.equal(pageResponse.status, 200);
  assert.match(page, /Direito em Rede/);
  assert.match(page, /Relato anônimo/);

  const manifestResponse = await fetch(`${baseUrl}/manifest.webmanifest`);
  const manifest = await manifestResponse.json();
  assert.equal(manifestResponse.status, 200);
  assert.equal(manifest.name, "Direito em Rede");
  assert.equal(manifest.display, "standalone");
});
