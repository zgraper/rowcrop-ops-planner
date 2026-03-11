const SNAPSHOT_KEY = "rowcrop-snapshot";
const QUEUE_KEY = "rowcrop-sync-queue";
const CLIENT_KEY = "rowcrop-client-id";

const state = {
  dashboard: null,
  fields: [],
  seasons: [],
  cropPlans: [],
  plans: [],
  records: [],
  alerts: [],
  users: [],
  currentUser: null,
  syncJobs: [],
  syncQueue: loadStored(QUEUE_KEY, []),
  activeView: "overview"
};

const els = {
  farmName: document.querySelector("#farm-name"),
  seasonLabel: document.querySelector("#season-label"),
  userSelect: document.querySelector("#user-select"),
  connectionPill: document.querySelector("#connection-pill"),
  syncButton: document.querySelector("#sync-button"),
  statsGrid: document.querySelector("#stats-grid"),
  syncSummary: document.querySelector("#sync-summary"),
  overviewWork: document.querySelector("#overview-work"),
  recentHistory: document.querySelector("#recent-history"),
  fieldForm: document.querySelector("#field-form"),
  fieldsGrid: document.querySelector("#fields-grid"),
  planForm: document.querySelector("#plan-form"),
  planField: document.querySelector("#plan-field"),
  planAssignee: document.querySelector("#plan-assignee"),
  taskBoard: document.querySelector("#task-board"),
  alertsList: document.querySelector("#alerts-list"),
  syncJobs: document.querySelector("#sync-jobs"),
  toast: document.querySelector("#toast"),
  tabs: Array.from(document.querySelectorAll(".tab")),
  views: Array.from(document.querySelectorAll(".view"))
};

function loadStored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function saveStored(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getClientId() {
  let clientId = localStorage.getItem(CLIENT_KEY);
  if (!clientId) {
    clientId = `device-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_KEY, clientId);
  }
  return clientId;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(value, withTime = true) {
  if (!value) {
    return "Not scheduled";
  }
  const options = withTime
    ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric" };
  return new Date(value).toLocaleString([], options);
}

function formatLocalInput(value) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  const adjusted = new Date(date.getTime() - offset * 60 * 1000);
  return adjusted.toISOString().slice(0, 16);
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2600);
}

async function api(path, options = {}) {
  const init = { ...options, headers: { ...(options.headers || {}) } };
  if (options.body && typeof options.body !== "string") {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }

  const response = await fetch(path, init);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: "Request failed." }));
    throw new Error(payload.error || "Request failed.");
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function generateBoundary(index) {
  const offset = (index % 6) * 3;
  return [
    [12 + offset, 16],
    [86 - offset, 11 + offset],
    [92, 56],
    [64, 90 - offset],
    [14, 82]
  ];
}

function getSeasonForField(fieldId) {
  return state.seasons.find((season) => season.fieldId === fieldId) || null;
}

function getField(fieldId) {
  return state.fields.find((field) => field.id === fieldId) || null;
}

function getAssignee(userId) {
  return state.users.find((user) => user.id === userId) || null;
}

function isPlanQueued(planId) {
  return state.syncQueue.some((item) => item.kind === "complete-operation" && item.planId === planId);
}

function isAlertQueued(alertId) {
  return state.syncQueue.some((item) => item.kind === "ack-alert" && item.alertId === alertId);
}

function cacheSnapshot() {
  saveStored(SNAPSHOT_KEY, {
    dashboard: state.dashboard,
    fields: state.fields,
    seasons: state.seasons,
    cropPlans: state.cropPlans,
    plans: state.plans,
    records: state.records,
    alerts: state.alerts,
    users: state.users,
    currentUser: state.currentUser,
    syncJobs: state.syncJobs
  });
}

function restoreCachedSnapshot() {
  const snapshot = loadStored(SNAPSHOT_KEY, null);
  if (!snapshot) {
    return false;
  }

  Object.assign(state, snapshot);
  renderApp();
  return true;
}

function setQueue(queue) {
  state.syncQueue = queue;
  saveStored(QUEUE_KEY, queue);
  renderSyncSummary();
  renderTaskBoard();
  renderAlerts();
}

function queueAction(action) {
  setQueue([...state.syncQueue, action]);
}

async function flushQueue(showFeedback = false) {
  if (!state.syncQueue.length) {
    if (showFeedback) {
      showToast("No offline updates are waiting to sync.");
    }
    return;
  }

  if (!navigator.onLine) {
    if (showFeedback) {
      showToast("You are offline. Queued updates will sync once service returns.");
    }
    return;
  }

  const currentQueue = [...state.syncQueue];
  try {
    const { job } = await api("/api/offline-sync/push", {
      method: "POST",
      body: {
        clientId: getClientId(),
        actions: currentQueue
      }
    });

    const remaining = currentQueue.filter((_, index) => job.results[index]?.status !== "applied");
    setQueue(remaining);
    await loadApp();

    if (showFeedback) {
      const conflicts = job.results.filter((result) => result.status === "conflict").length;
      const applied = job.results.filter((result) => result.status === "applied").length;
      showToast(
        conflicts
          ? `${applied} update(s) synced, ${conflicts} need review.`
          : `Synced ${applied} queued update(s).`
      );
    }
  } catch (error) {
    if (showFeedback) {
      showToast(error.message);
    }
  }
}

function renderStats() {
  if (!state.dashboard) {
    els.statsGrid.innerHTML = "";
    return;
  }

  const stats = [
    ["Fields", state.dashboard.stats.fields],
    ["Active plans", state.dashboard.stats.activePlans],
    ["Completed records", state.dashboard.stats.completedRecords],
    ["Open alerts", state.dashboard.stats.openAlerts]
  ];

  els.statsGrid.innerHTML = stats
    .map(
      ([label, value]) => `
        <article class="stat-card">
          <span class="eyebrow">${escapeHtml(label)}</span>
          <strong>${escapeHtml(value)}</strong>
        </article>
      `
    )
    .join("");
}

function fieldSvg(boundary) {
  const points = (boundary || []).map(([x, y]) => `${x},${y}`).join(" ");
  return `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="field-gradient" x1="0%" x2="100%" y1="0%" y2="100%">
          <stop offset="0%" stop-color="#dce8bc"></stop>
          <stop offset="100%" stop-color="#8eaa63"></stop>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="100" height="100" rx="18" fill="rgba(255,255,255,0.12)"></rect>
      <polygon points="${points}" fill="url(#field-gradient)" stroke="#355b2a" stroke-width="2"></polygon>
      <path d="M10 72 C28 64, 50 64, 90 74" fill="none" stroke="rgba(44,77,110,0.45)" stroke-width="3"></path>
    </svg>
  `;
}

function renderTopbar() {
  els.farmName.textContent = state.dashboard?.farm?.name || "RowCrop Ops Planner";
  const cropYear = state.dashboard?.farm?.cropYear || new Date().getFullYear();
  els.seasonLabel.textContent = `${cropYear} crop year • ${state.dashboard?.farm?.location || "Farm operations workspace"}`;

  els.userSelect.innerHTML = state.users
    .map(
      (user) => `
        <option value="${escapeHtml(user.id)}" ${state.currentUser?.id === user.id ? "selected" : ""}>
          ${escapeHtml(user.name)} (${escapeHtml(user.role)})
        </option>
      `
    )
    .join("");

  els.planAssignee.innerHTML = els.userSelect.innerHTML;
  els.planField.innerHTML = state.fields
    .map(
      (field) => `
        <option value="${escapeHtml(field.id)}">${escapeHtml(field.name)}</option>
      `
    )
    .join("");
}

function renderSyncSummary() {
  const queueCount = state.syncQueue.length;
  const lastJob = state.syncJobs[0];
  els.connectionPill.textContent = navigator.onLine ? "Service online" : "Offline mode";
  els.syncSummary.innerHTML = `
    <p><strong>${queueCount}</strong> queued offline update(s)</p>
    <p class="muted">${
      lastJob
        ? `Last sync ${formatDate(lastJob.processedAt)} • ${escapeHtml(lastJob.status)}`
        : "No sync jobs processed yet."
    }</p>
  `;
}

function renderOverview() {
  const upcoming = state.dashboard?.todayTasks || [];
  els.overviewWork.innerHTML = upcoming.length
    ? upcoming
        .map(
          (task) => `
            <article class="task-card">
              <header>
                <div>
                  <p class="eyebrow">${escapeHtml(task.category)}</p>
                  <h3>${escapeHtml(task.title)}</h3>
                  <p class="muted">${escapeHtml(task.field?.name || "Unknown field")} • ${formatDate(task.plannedDate)}</p>
                </div>
                <span class="status-pill ${escapeHtml(task.status === "overdue" ? "medium" : "low")}">${escapeHtml(task.status)}</span>
              </header>
              <p>${escapeHtml(task.notes || "No notes added.")}</p>
            </article>
          `
        )
        .join("")
    : `<div>No upcoming work has been scheduled yet.</div>`;

  const history = [...state.records].sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)).slice(0, 5);
  els.recentHistory.innerHTML = history.length
    ? history
        .map((record) => {
          const field = getField(record.fieldId);
          const user = getAssignee(record.operatorUserId);
          return `
            <div>
              <strong>${escapeHtml(record.category)}</strong> on ${escapeHtml(field?.name || "Unknown field")}
              <div class="muted">${formatDate(record.completedAt)} • ${escapeHtml(user?.name || "Unknown operator")}</div>
              <div>${escapeHtml(record.notes || "No notes recorded.")}</div>
            </div>
          `;
        })
        .join("")
    : `<div>No operation history has been recorded yet.</div>`;
}

function renderFields() {
  els.fieldsGrid.innerHTML = state.fields
    .map((field) => {
      const cropPlan = field.cropPlan || {};
      const weather = field.weather?.summary || {};
      const recentPlan = [...(field.plans || [])].sort((a, b) => new Date(a.plannedDate) - new Date(b.plannedDate))[0];
      const lastRecord = [...(field.records || [])].sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))[0];

      return `
        <article class="field-card">
          <header>
            <div>
              <p class="eyebrow">Field</p>
              <h3>${escapeHtml(field.name)}</h3>
              <p class="muted">${escapeHtml(field.acres)} acres • ${escapeHtml(cropPlan.crop || "Crop not assigned")}</p>
            </div>
            <span class="status-pill low">${escapeHtml(weather.condition || "Weather pending")}</span>
          </header>
          <div class="field-map">${fieldSvg(field.boundary)}</div>
          <div class="chip-row">
            <span class="chip">Variety: ${escapeHtml(cropPlan.hybridOrVariety || "Not set")}</span>
            <span class="chip">Target harvest: ${escapeHtml(formatDate(cropPlan.targetHarvestDate, false))}</span>
            <span class="chip">Wind ${escapeHtml(weather.windMph ?? "--")} mph</span>
          </div>
          <p>${escapeHtml(field.notes || "No field notes yet.")}</p>
          <div class="stack-list">
            <div>
              <strong>Next planned operation</strong>
              <div class="muted">${
                recentPlan
                  ? `${escapeHtml(recentPlan.title)} • ${formatDate(recentPlan.plannedDate)}`
                  : "No work planned"
              }</div>
            </div>
            <div>
              <strong>Latest field activity</strong>
              <div class="muted">${
                lastRecord
                  ? `${escapeHtml(lastRecord.category)} • ${formatDate(lastRecord.completedAt)}`
                  : "No records yet"
              }</div>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function taskCard(plan) {
  const field = getField(plan.fieldId);
  const assignee = getAssignee(plan.assigneeUserId);
  const queued = isPlanQueued(plan.id);
  return `
    <article class="task-card">
      <header>
        <div>
          <p class="eyebrow">${escapeHtml(plan.category)}</p>
          <h3>${escapeHtml(plan.title)}</h3>
          <p class="muted">${escapeHtml(field?.name || "Unknown field")} • ${formatDate(plan.plannedDate)}</p>
        </div>
        <span class="status-pill ${
          queued ? "queue" : plan.status === "completed" ? "complete" : plan.status === "overdue" ? "medium" : "low"
        }">${escapeHtml(queued ? "queued offline" : plan.status)}</span>
      </header>
      <div class="meta-row">
        <span class="chip">Assigned to ${escapeHtml(assignee?.name || "Unassigned")}</span>
        <span class="chip">${escapeHtml(plan.notes || "No instructions")}</span>
      </div>
      <form class="task-form" data-plan-id="${escapeHtml(plan.id)}">
        <textarea name="notes" rows="2" placeholder="Completion note"></textarea>
        <div class="task-form-grid">
          <input name="product" placeholder="Input product" />
          <input name="rate" placeholder="Rate" />
          <input name="unit" placeholder="Unit" />
          <input name="reiHours" type="number" min="0" placeholder="REI hrs" />
        </div>
        <button class="primary-button" type="submit">Mark complete</button>
      </form>
    </article>
  `;
}

function renderTaskBoard() {
  const sorted = [...state.plans].sort((a, b) => new Date(a.plannedDate) - new Date(b.plannedDate));
  els.taskBoard.innerHTML = sorted.length ? sorted.map(taskCard).join("") : `<div class="panel">No operation plans yet.</div>`;

  for (const form of document.querySelectorAll(".task-form")) {
    form.addEventListener("submit", handleCompleteTask);
  }
}

function renderAlerts() {
  els.alertsList.innerHTML = state.alerts.length
    ? state.alerts
        .map((alert) => {
          const field = getField(alert.fieldId);
          const queued = isAlertQueued(alert.id);
          return `
            <article class="alert-card">
              <header>
                <div>
                  <p class="eyebrow">${escapeHtml(alert.type.replaceAll("_", " "))}</p>
                  <h3>${escapeHtml(field?.name || "Field alert")}</h3>
                </div>
                <span class="status-pill ${escapeHtml(alert.severity)}">${escapeHtml(queued ? "queued" : alert.status)}</span>
              </header>
              <p>${escapeHtml(alert.message)}</p>
              <div class="muted">${formatDate(alert.createdAt)}</div>
              <div class="alert-actions">
                <button class="primary-button" type="button" data-alert-id="${escapeHtml(alert.id)}">
                  ${queued || alert.status === "acknowledged" ? "Acknowledged" : "Acknowledge"}
                </button>
              </div>
            </article>
          `;
        })
        .join("")
    : `<div>No active alerts right now.</div>`;

  for (const button of els.alertsList.querySelectorAll("button[data-alert-id]")) {
    button.addEventListener("click", handleAcknowledgeAlert);
  }

  const queuedItems = state.syncQueue.map((item) => ({
    label: item.kind,
    detail: item.kind === "complete-operation" ? item.planId : item.alertId
  }));
  const recentJobs = [...state.syncJobs].slice(0, 6).map((job) => ({
    label: `Server sync • ${job.status}`,
    detail: `${job.results?.length || 0} action(s) • ${formatDate(job.processedAt)}`
  }));
  const rows = [...queuedItems, ...recentJobs];

  els.syncJobs.innerHTML = rows.length
    ? rows
        .map(
          (row) => `
            <div>
              <strong>${escapeHtml(row.label)}</strong>
              <div class="muted">${escapeHtml(row.detail)}</div>
            </div>
          `
        )
        .join("")
    : `<div>No sync activity yet.</div>`;
}

function renderApp() {
  renderTopbar();
  renderStats();
  renderSyncSummary();
  renderOverview();
  renderFields();
  renderTaskBoard();
  renderAlerts();
}

async function loadApp() {
  try {
    const [dashboard, fields, seasons, operations, alerts, session, syncPull] = await Promise.all([
      api("/api/dashboard"),
      api("/api/fields"),
      api("/api/seasons"),
      api("/api/operations"),
      api("/api/alerts"),
      api("/api/session"),
      api("/api/offline-sync/pull")
    ]);

    state.dashboard = dashboard;
    state.fields = fields.fields;
    state.seasons = seasons.seasons;
    state.cropPlans = seasons.cropPlans;
    state.plans = operations.plans;
    state.records = operations.records;
    state.alerts = alerts.alerts;
    state.users = session.users;
    state.currentUser = session.currentUser;
    state.syncJobs = syncPull.jobs.slice().reverse();

    cacheSnapshot();
    renderApp();
  } catch (error) {
    const restored = restoreCachedSnapshot();
    if (restored) {
      showToast("Loaded the latest cached farm snapshot.");
      return;
    }
    showToast(error.message);
  }
}

function setActiveView(viewName) {
  state.activeView = viewName;
  els.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.view === viewName));
  els.views.forEach((view) => view.classList.toggle("active", view.id === `view-${viewName}`));
}

async function handleUserChange(event) {
  await api("/api/session/select", {
    method: "POST",
    body: { userId: event.target.value }
  });
  await loadApp();
  showToast("Active user changed.");
}

async function handleFieldSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const targetHarvestDate = formData.get("targetHarvestDate");
  await api("/api/fields", {
    method: "POST",
    body: {
      name: formData.get("name"),
      acres: Number(formData.get("acres")),
      crop: formData.get("crop"),
      hybridOrVariety: formData.get("hybridOrVariety"),
      targetHarvestDate: targetHarvestDate ? new Date(`${targetHarvestDate}T12:00:00`).toISOString() : undefined,
      notes: formData.get("notes"),
      boundary: generateBoundary(state.fields.length)
    }
  });
  event.currentTarget.reset();
  await loadApp();
  showToast("Field workspace created.");
}

async function handlePlanSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const season = getSeasonForField(formData.get("fieldId"));
  if (!season) {
    showToast("Select a field with an active season.");
    return;
  }

  await api("/api/operations/plans", {
    method: "POST",
    body: {
      seasonId: season.id,
      fieldId: formData.get("fieldId"),
      category: formData.get("category"),
      title: formData.get("title"),
      plannedDate: new Date(formData.get("plannedDate")).toISOString(),
      assigneeUserId: formData.get("assigneeUserId"),
      notes: formData.get("notes"),
      reiHours: formData.get("reiHours") ? Number(formData.get("reiHours")) : undefined
    }
  });
  event.currentTarget.reset();
  await loadApp();
  showToast("Operation added to the season plan.");
}

async function handleCompleteTask(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const planId = form.dataset.planId;
  const plan = state.plans.find((item) => item.id === planId);
  if (!plan) {
    return;
  }

  const formData = new FormData(form);
  const product = formData.get("product");
  const inputs = product
    ? [
        {
          product,
          rate: formData.get("rate"),
          unit: formData.get("unit"),
          reiHours: formData.get("reiHours") ? Number(formData.get("reiHours")) : undefined
        }
      ]
    : [];

  const action = {
    kind: "complete-operation",
    planId,
    baseUpdatedAt: plan.modifiedAt,
    completedAt: new Date().toISOString(),
    notes: formData.get("notes"),
    inputs
  };

  try {
    if (!navigator.onLine) {
      throw new Error("offline");
    }

    await api("/api/operations/records", {
      method: "POST",
      body: {
        planId,
        notes: formData.get("notes"),
        inputs
      }
    });
    await loadApp();
    showToast("Operation recorded.");
  } catch (error) {
    queueAction(action);
    showToast("Completion saved for offline sync.");
  }
}

async function handleAcknowledgeAlert(event) {
  const alertId = event.currentTarget.dataset.alertId;
  if (!alertId) {
    return;
  }

  try {
    if (!navigator.onLine) {
      throw new Error("offline");
    }

    await api(`/api/alerts/${alertId}`, { method: "PATCH" });
    await loadApp();
    showToast("Alert acknowledged.");
  } catch {
    queueAction({ kind: "ack-alert", alertId });
    showToast("Alert acknowledgement queued for sync.");
  }
}

function bindEvents() {
  els.tabs.forEach((tab) => {
    tab.addEventListener("click", () => setActiveView(tab.dataset.view));
  });
  els.userSelect.addEventListener("change", handleUserChange);
  els.fieldForm.addEventListener("submit", handleFieldSubmit);
  els.planForm.addEventListener("submit", handlePlanSubmit);
  els.syncButton.addEventListener("click", () => flushQueue(true));
  window.addEventListener("online", () => {
    renderSyncSummary();
    flushQueue(false);
    loadApp();
  });
  window.addEventListener("offline", renderSyncSummary);
}

async function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("/service-worker.js");
    } catch {
      // Swallow registration errors in environments that block service workers.
    }
  }
}

async function init() {
  bindEvents();
  renderSyncSummary();
  await registerServiceWorker();
  await loadApp();

  if (state.fields[0]) {
    const season = getSeasonForField(state.fields[0].id);
    if (season) {
      els.planField.value = state.fields[0].id;
    }
  }

  if (state.currentUser) {
    els.userSelect.value = state.currentUser.id;
  }

  if (state.syncQueue.length && navigator.onLine) {
    await flushQueue(false);
  }
}

init();
