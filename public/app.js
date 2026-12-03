const labelMap = {
  privacidade: "Violação de privacidade",
  cyberbullying: "Cyberbullying ou assédio",
  ciberataque: "Ciberataque",
  "discurso-odio": "Discurso de ódio",
  "liberdade-expressao": "Restrição de expressão",
  "exclusao-digital": "Exclusão digital",
  fraude: "Fraude ou golpe",
  desinformacao: "Desinformação",
  outro: "Outra situação",
  "rede-social": "Rede social",
  mensagens: "Mensagens",
  jogos: "Jogos",
  "trabalho-estudo": "Trabalho ou estudo",
  "site-email": "Site ou e-mail",
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
  madrugada: "Madrugada",
  sim: "Sim",
  nao: "Não",
  "nao-tenho-certeza": "Não tenho certeza",
  "em-parte": "Em parte",
  "nao-informado": "Não informado",
  "prefiro-nao-informar": "Prefiro não informar"
};

const isNativeApp = globalThis.Capacitor?.isNativePlatform?.() ?? false;
const isDirectFile = window.location.protocol === "file:";
const isGitHubPages = window.location.hostname === "gabriel-dames-peixoto.github.io";
const API_ORIGIN = "https://direito-em-rede.apex-asura.chatgpt.site";
const PREVIOUS_API_ORIGIN = "https://direito-em-rede.rightcove68.chatgpt.site";
const NATIVE_API_STORAGE_KEY = "direito-em-rede-api-url";
const NATIVE_API_CONFIG_VERSION_KEY = "direito-em-rede-api-config-version";
const NATIVE_API_CONFIG_VERSION = "2";
let apiBaseUrl = isGitHubPages ? API_ORIGIN : "";

if (isNativeApp) {
  if (localStorage.getItem(NATIVE_API_CONFIG_VERSION_KEY) !== NATIVE_API_CONFIG_VERSION) {
    localStorage.setItem(NATIVE_API_STORAGE_KEY, API_ORIGIN);
    localStorage.setItem(NATIVE_API_CONFIG_VERSION_KEY, NATIVE_API_CONFIG_VERSION);
  }
  const savedApiUrl = localStorage.getItem(NATIVE_API_STORAGE_KEY);
  apiBaseUrl = savedApiUrl && savedApiUrl !== PREVIOUS_API_ORIGIN ? savedApiUrl : API_ORIGIN;
  if (savedApiUrl === PREVIOUS_API_ORIGIN) localStorage.setItem(NATIVE_API_STORAGE_KEY, API_ORIGIN);
} else if (isDirectFile) {
  apiBaseUrl = "http://127.0.0.1:3000";
}

function apiUrl(pathname) {
  return `${apiBaseUrl.replace(/\/$/, "")}${pathname}`;
}

const reportForm = document.querySelector("#report-form");
const formSuccess = document.querySelector("#form-success");
const formMessage = document.querySelector("#form-message");
const previousButton = document.querySelector("#previous-step");
const nextButton = document.querySelector("#next-step");
const submitButton = document.querySelector("#submit-report");
const progressFill = document.querySelector("#progress-fill");
const progressSteps = [...document.querySelectorAll("[data-progress-step]")];
const formSteps = [...document.querySelectorAll("[data-step]")];
let currentStep = 1;

function displayLabel(value) {
  return labelMap[value] ?? value.replaceAll("-", " ").replace(/^./, (letter) => letter.toUpperCase());
}

function showStep(stepNumber) {
  currentStep = stepNumber;
  for (const step of formSteps) {
    step.hidden = Number(step.dataset.step) !== currentStep;
  }

  for (const item of progressSteps) {
    const itemStep = Number(item.dataset.progressStep);
    item.classList.toggle("active", itemStep === currentStep);
    item.classList.toggle("complete", itemStep < currentStep);
  }

  progressFill.style.width = `${(currentStep / formSteps.length) * 100}%`;
  previousButton.hidden = currentStep === 1;
  nextButton.hidden = currentStep === formSteps.length;
  submitButton.hidden = currentStep !== formSteps.length;
  formMessage.textContent = "";
}

function validateStep(stepNumber, announce = true) {
  const step = formSteps.find((item) => Number(item.dataset.step) === stepNumber);
  if (!step) return true;

  const missingGroup = [...step.querySelectorAll("[data-required-group]")].find((group) => {
    const name = group.dataset.requiredGroup;
    return !group.querySelector(`input[name="${name}"]:checked`);
  });

  if (missingGroup) {
    if (announce) {
      formMessage.textContent = "Responda todas as perguntas desta etapa para continuar.";
      missingGroup.querySelector("input")?.focus();
    }
    return false;
  }

  const missingMultiChoice = [...step.querySelectorAll("[data-min-one]")].find((group) => {
    const name = group.dataset.minOne;
    return !group.querySelector(`input[name="${name}"]:checked`);
  });

  if (missingMultiChoice) {
    if (announce) {
      formMessage.textContent = "Marque pelo menos uma opção em cada grupo.";
      missingMultiChoice.querySelector("input")?.focus();
    }
    return false;
  }

  const requiredFields = [...step.querySelectorAll("select[required], input[required]")];
  const invalidField = requiredFields.find((field) => !field.checkValidity());
  if (invalidField) {
    if (announce) {
      formMessage.textContent = "Revise o campo indicado para continuar.";
      invalidField.reportValidity();
    }
    return false;
  }

  formMessage.textContent = "";
  return true;
}

nextButton?.addEventListener("click", () => {
  if (validateStep(currentStep)) {
    showStep(Math.min(currentStep + 1, formSteps.length));
    formSteps[currentStep - 1]?.querySelector("legend")?.scrollIntoView({ block: "nearest" });
  }
});

previousButton?.addEventListener("click", () => {
  showStep(Math.max(currentStep - 1, 1));
});

function createPayload(form) {
  const formData = new FormData(form);
  return {
    violationType: formData.get("violationType"),
    platformCategory: formData.get("platformCategory"),
    ageRange: formData.get("ageRange"),
    internetPeriod: formData.get("internetPeriod"),
    usageReasons: formData.getAll("usageReasons"),
    mostUsedApps: formData.getAll("mostUsedApps"),
    knowsReportingChannels: formData.get("knowsReportingChannels"),
    soughtSupport: formData.get("soughtSupport"),
    priorRightsKnowledge: formData.get("priorRightsKnowledge"),
    likedSite: formData.get("likedSite"),
    siteRating: Number(formData.get("siteRating")),
    impactLevel: formData.get("impactLevel"),
    privacyConsent: formData.has("privacyConsent")
  };
}

reportForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (reportForm.elements.namedItem("website")?.value) {
    formMessage.textContent = "Não foi possível validar o envio. Reabra o formulário e tente novamente.";
    return;
  }

  for (let step = 1; step <= formSteps.length; step += 1) {
    if (!validateStep(step, false)) {
      showStep(step);
      validateStep(step, true);
      return;
    }
  }

  submitButton.disabled = true;
  submitButton.textContent = "Enviando...";
  formMessage.textContent = "";

  try {
    const response = await fetch(apiUrl("/api/reports"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createPayload(reportForm))
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(body?.error ?? "Não foi possível registrar a resposta. Tente novamente em instantes.");
    }
    if (!body?.protocol) throw new Error("O servidor não confirmou o registro da resposta.");

    document.querySelector("#success-protocol").textContent = body.protocol;
    reportForm.hidden = true;
    document.querySelector(".form-progress").hidden = true;
    formSuccess.hidden = false;
    formSuccess.focus();
    await loadDashboard();
  } catch (error) {
    formMessage.textContent = error.message || "Não foi possível enviar. Tente novamente em instantes.";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Enviar relato anônimo";
  }
});

document.querySelector("#new-report")?.addEventListener("click", () => {
  reportForm.reset();
  reportForm.hidden = false;
  document.querySelector(".form-progress").hidden = false;
  formSuccess.hidden = true;
  showStep(1);
  reportForm.querySelector("legend")?.focus?.();
});

function renderEmptyChart(container, message = "Os indicadores aparecerão após a primeira resposta.") {
  container.replaceChildren();
  const empty = document.createElement("div");
  empty.className = "empty-chart";
  empty.textContent = message;
  container.append(empty);
}

function renderBarChart(container, items, limit = 6) {
  container.replaceChildren();
  if (!items?.length) {
    renderEmptyChart(container);
    return;
  }

  const visibleItems = items.slice(0, limit);
  const maximum = Math.max(...visibleItems.map((item) => item.count), 1);
  for (const item of visibleItems) {
    const row = document.createElement("div");
    row.className = "bar-row";

    const label = document.createElement("label");
    const progressId = `${container.id}-${item.label}`;
    label.htmlFor = progressId;
    label.textContent = displayLabel(item.label);
    label.title = displayLabel(item.label);

    const progress = document.createElement("progress");
    progress.id = progressId;
    progress.max = maximum;
    progress.value = item.count;
    progress.setAttribute("aria-label", `${displayLabel(item.label)}: ${item.count}`);

    const count = document.createElement("strong");
    count.textContent = item.count;
    row.append(label, progress, count);
    container.append(row);
  }
}

function renderKnowledge(items, total) {
  const donut = document.querySelector("#knowledge-donut");
  const value = document.querySelector("#knowledge-value");
  const legend = document.querySelector("#knowledge-legend");
  const counts = Object.fromEntries((items ?? []).map((item) => [item.label, item.count]));
  const yes = counts.sim ?? 0;
  const uncertain = counts["nao-tenho-certeza"] ?? 0;
  const no = counts.nao ?? 0;
  const yesPercent = total ? Math.round((yes / total) * 100) : 0;
  const uncertainPercent = total ? Math.round((uncertain / total) * 100) : 0;

  value.textContent = `${yesPercent}%`;
  donut.classList.toggle("is-empty", total === 0);
  donut.style.setProperty("--yes", `${yesPercent}%`);
  donut.style.setProperty("--uncertain", `${Math.min(yesPercent + uncertainPercent, 100)}%`);
  legend.replaceChildren();

  for (const item of [
    { label: "Sim", count: yes },
    { label: "Não tenho certeza", count: uncertain },
    { label: "Não", count: no }
  ]) {
    const row = document.createElement("div");
    row.className = "legend-item";
    const swatch = document.createElement("i");
    const text = document.createElement("span");
    text.textContent = `${item.label} · ${item.count}`;
    row.append(swatch, text);
    legend.append(row);
  }
}

function renderTrend(items) {
  const container = document.querySelector("#trend-chart");
  container.replaceChildren();
  const maximum = Math.max(...items.map((item) => item.count), 1);

  items.forEach((item) => {
    const column = document.createElement("div");
    column.className = "trend-column";
    const bar = document.createElement("div");
    bar.className = "trend-bar";
    const height = item.count === 0 ? 4 : Math.max(16, Math.round((item.count / maximum) * 210));
    bar.style.setProperty("--bar-height", `${height}px`);
    bar.title = `${item.count} relato(s) em ${item.date}`;
    bar.setAttribute("aria-label", bar.title);
    const date = document.createElement("span");
    date.textContent = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" })
      .format(new Date(`${item.date}T12:00:00Z`));
    column.append(bar, date);
    container.append(column);
  });
}

async function loadDashboard() {
  const status = document.querySelector("#dashboard-status");
  const refreshButton = document.querySelector("#refresh-dashboard");
  refreshButton.disabled = true;
  status.textContent = "Atualizando indicadores...";

  try {
    const response = await fetch(apiUrl("/api/dashboard"), {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("Painel indisponível");
    const data = await response.json();

    document.querySelector("#metric-total").textContent = data.total.toLocaleString("pt-BR");
    document.querySelector("#metric-recent").textContent = data.last30Days.toLocaleString("pt-BR");
    document.querySelector("#metric-top-type").textContent = data.topViolationType
      ? displayLabel(data.topViolationType)
      : "Sem dados";
    document.querySelector("#metric-support").textContent = `${data.supportRate}%`;

    renderBarChart(document.querySelector("#violations-chart"), data.byViolationType);
    renderBarChart(document.querySelector("#period-chart"), data.byInternetPeriod, 4);
    renderKnowledge(data.byReportingKnowledge, data.total);
    renderTrend(data.dailyTrend);

    const updatedAt = new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date());
    status.textContent = `Última atualização: ${updatedAt} · Dados agregados e anônimos`;
  } catch {
    status.textContent = isNativeApp
      ? "Servidor indisponível. Verifique a conexão do aplicativo."
      : "Não foi possível atualizar o painel agora.";
  } finally {
    refreshButton.disabled = false;
  }
}

document.querySelector("#refresh-dashboard")?.addEventListener("click", loadDashboard);

function initializeRevealAnimations() {
  const elements = document.querySelectorAll(".reveal");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    elements.forEach((element) => element.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12 }
  );
  elements.forEach((element) => observer.observe(element));
}

let deferredInstallPrompt;
const installButton = document.querySelector("#install-button");
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installButton.hidden = false;
});

installButton?.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  await deferredInstallPrompt.prompt();
  deferredInstallPrompt = undefined;
  installButton.hidden = true;
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = undefined;
  installButton.hidden = true;
});

const connectionButton = document.querySelector("#connection-button");
const connectionDialog = document.querySelector("#connection-dialog");
const connectionForm = document.querySelector("#connection-form");
const connectionInput = document.querySelector("#api-url");
const connectionMessage = document.querySelector("#connection-message");

if (isNativeApp) {
  connectionButton.hidden = false;
  connectionInput.value = apiBaseUrl;
}

connectionButton?.addEventListener("click", () => {
  connectionInput.value = apiBaseUrl;
  connectionMessage.textContent = "";
  connectionDialog.showModal();
});

document.querySelector("#close-connection")?.addEventListener("click", () => {
  connectionDialog.close();
});

connectionForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const parsedUrl = new URL(connectionInput.value.trim());
    if (!["http:", "https:"].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
      throw new Error("Endereço inválido");
    }
    apiBaseUrl = parsedUrl.href.replace(/\/$/, "");
    localStorage.setItem(NATIVE_API_STORAGE_KEY, apiBaseUrl);
    connectionDialog.close();
    loadDashboard();
  } catch {
    connectionMessage.textContent = "Informe um endereço completo, como http://192.168.0.10:3000.";
    connectionInput.focus();
  }
});

if (!isNativeApp && !isDirectFile && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}

showStep(1);
initializeRevealAnimations();
loadDashboard();
window.setInterval(loadDashboard, 30_000);
