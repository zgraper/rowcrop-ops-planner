import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DataStore } from "./data-store.mjs";
import {
  applyOfflineActions,
  buildDashboard,
  createOperationRecord,
  createSeedData,
  generateId,
  getCurrentUser,
  refreshDerivedData,
  requireRole
} from "./domain.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, "..");
const defaultDataFile = path.join(workspaceRoot, "data", "db.json");
const publicDir = path.join(workspaceRoot, "public");

function json(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }

  if (!chunks.length) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function parseId(pathname, prefix) {
  if (!pathname.startsWith(prefix)) {
    return null;
  }
  return pathname.slice(prefix.length).split("/")[0] || null;
}

function sendError(res, error) {
  const statusCode = error.statusCode ?? 500;
  json(res, statusCode, {
    error: error.message ?? "Unexpected server error."
  });
}

async function serveStatic(req, res) {
  const requestedPath = req.url === "/" ? "/index.html" : req.url;
  const safePath = requestedPath.split("?")[0];
  const filePath = path.join(publicDir, safePath);

  try {
    const contents = await readFile(filePath);
    const extension = path.extname(filePath);
    const typeMap = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".webmanifest": "application/manifest+json; charset=utf-8"
    };

    res.writeHead(200, {
      "Content-Type": typeMap[extension] ?? "application/octet-stream"
    });
    res.end(contents);
  } catch {
    const fallback = await readFile(path.join(publicDir, "index.html"));
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8"
    });
    res.end(fallback);
  }
}

export function createApp(options = {}) {
  const store = new DataStore(options.dataFile ?? defaultDataFile, options.initialData ?? createSeedData());

  const server = createHttpServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const pathname = url.pathname;

      if (!pathname.startsWith("/api/")) {
        await serveStatic(req, res);
        return;
      }

      let db = await store.read();
      refreshDerivedData(db);

      if (req.method === "GET" && pathname === "/api/health") {
        json(res, 200, { ok: true });
        return;
      }

      if (req.method === "GET" && pathname === "/api/session") {
        json(res, 200, {
          currentUser: getCurrentUser(db),
          users: db.users
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/session/select") {
        const body = await readRequestBody(req);
        await store.update((draft) => {
          const user = draft.users.find((item) => item.id === body.userId);
          if (!user) {
            const error = new Error("User not found.");
            error.statusCode = 404;
            throw error;
          }
          draft.session.currentUserId = user.id;
          refreshDerivedData(draft);
        });

        db = await store.read();
        refreshDerivedData(db);
        json(res, 200, {
          currentUser: getCurrentUser(db)
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/farm") {
        json(res, 200, {
          farm: db.farm,
          members: db.users,
          currentUser: getCurrentUser(db)
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/dashboard") {
        json(res, 200, buildDashboard(db));
        return;
      }

      if (req.method === "GET" && pathname === "/api/fields") {
        json(res, 200, {
          fields: db.fields.map((field) => ({
            ...field,
            cropPlan: db.cropPlans.find((cropPlan) => cropPlan.fieldId === field.id) ?? null,
            weather: db.weatherSnapshots.find((snapshot) => snapshot.fieldId === field.id) ?? null,
            plans: db.operationPlans.filter((plan) => plan.fieldId === field.id),
            records: db.operationRecords.filter((record) => record.fieldId === field.id)
          }))
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/fields") {
        const body = await readRequestBody(req);
        const result = await store.update((draft) => {
          requireRole(draft, ["owner", "manager"]);
          const timestamp = new Date().toISOString();
          const field = {
            id: generateId("field"),
            name: body.name,
            acres: Number(body.acres),
            boundary: Array.isArray(body.boundary) ? body.boundary : [],
            notes: body.notes ?? "",
            createdAt: timestamp,
            updatedAt: timestamp
          };
          draft.fields.push(field);

          if (body.crop) {
            const season = {
              id: generateId("season"),
              fieldId: field.id,
              cropYear: draft.farm.cropYear,
              status: "active",
              createdAt: timestamp
            };
            draft.seasons.push(season);
            draft.cropPlans.push({
              id: generateId("cropplan"),
              seasonId: season.id,
              fieldId: field.id,
              cropYear: draft.farm.cropYear,
              crop: body.crop,
              hybridOrVariety: body.hybridOrVariety ?? "",
              targetHarvestDate: body.targetHarvestDate ?? timestamp,
              createdAt: timestamp,
              updatedAt: timestamp
            });
          }

          refreshDerivedData(draft);
          return field;
        });

        json(res, 201, { field: result });
        return;
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/fields/")) {
        const fieldId = parseId(pathname, "/api/fields/");
        const body = await readRequestBody(req);
        const field = await store.update((draft) => {
          requireRole(draft, ["owner", "manager"]);
          const target = draft.fields.find((item) => item.id === fieldId);
          if (!target) {
            const error = new Error("Field not found.");
            error.statusCode = 404;
            throw error;
          }

          Object.assign(target, {
            name: body.name ?? target.name,
            acres: body.acres ?? target.acres,
            boundary: Array.isArray(body.boundary) ? body.boundary : target.boundary,
            notes: body.notes ?? target.notes,
            updatedAt: new Date().toISOString()
          });

          refreshDerivedData(draft);
          return target;
        });

        json(res, 200, { field });
        return;
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/fields/")) {
        const fieldId = parseId(pathname, "/api/fields/");
        await store.update((draft) => {
          requireRole(draft, ["owner", "manager"]);
          draft.fields = draft.fields.filter((field) => field.id !== fieldId);
          draft.seasons = draft.seasons.filter((season) => season.fieldId !== fieldId);
          draft.cropPlans = draft.cropPlans.filter((cropPlan) => cropPlan.fieldId !== fieldId);
          draft.operationPlans = draft.operationPlans.filter((plan) => plan.fieldId !== fieldId);
          draft.operationRecords = draft.operationRecords.filter((record) => record.fieldId !== fieldId);
          draft.weatherSnapshots = draft.weatherSnapshots.filter((weather) => weather.fieldId !== fieldId);
          refreshDerivedData(draft);
        });

        json(res, 204, {});
        return;
      }

      if (req.method === "GET" && pathname === "/api/seasons") {
        json(res, 200, {
          seasons: db.seasons,
          cropPlans: db.cropPlans
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/seasons") {
        const body = await readRequestBody(req);
        const created = await store.update((draft) => {
          requireRole(draft, ["owner", "manager"]);
          const timestamp = new Date().toISOString();
          const season = {
            id: generateId("season"),
            fieldId: body.fieldId,
            cropYear: Number(body.cropYear ?? draft.farm.cropYear),
            status: body.status ?? "active",
            createdAt: timestamp
          };
          draft.seasons.push(season);

          if (body.crop) {
            draft.cropPlans.push({
              id: generateId("cropplan"),
              seasonId: season.id,
              fieldId: body.fieldId,
              cropYear: season.cropYear,
              crop: body.crop,
              hybridOrVariety: body.hybridOrVariety ?? "",
              targetHarvestDate: body.targetHarvestDate ?? timestamp,
              createdAt: timestamp,
              updatedAt: timestamp
            });
          }

          refreshDerivedData(draft);
          return season;
        });

        json(res, 201, { season: created });
        return;
      }

      if (req.method === "GET" && pathname === "/api/operations") {
        json(res, 200, {
          plans: db.operationPlans,
          records: db.operationRecords
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/operations/plans") {
        const body = await readRequestBody(req);
        const created = await store.update((draft) => {
          requireRole(draft, ["owner", "manager"]);
          const timestamp = new Date().toISOString();
          const plan = {
            id: generateId("plan"),
            seasonId: body.seasonId,
            fieldId: body.fieldId,
            category: body.category,
            title: body.title,
            plannedDate: body.plannedDate,
            assigneeUserId: body.assigneeUserId,
            status: "planned",
            notes: body.notes ?? "",
            reiHours: body.reiHours ?? null,
            modifiedAt: timestamp
          };
          draft.operationPlans.push(plan);
          refreshDerivedData(draft);
          return plan;
        });

        json(res, 201, { plan: created });
        return;
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/operations/plans/")) {
        const planId = parseId(pathname, "/api/operations/plans/");
        const body = await readRequestBody(req);
        const plan = await store.update((draft) => {
          requireRole(draft, ["owner", "manager", "worker"]);
          const target = draft.operationPlans.find((item) => item.id === planId);
          if (!target) {
            const error = new Error("Operation plan not found.");
            error.statusCode = 404;
            throw error;
          }

          const currentUser = getCurrentUser(draft);
          if (currentUser.role === "worker" && target.assigneeUserId !== currentUser.id) {
            const error = new Error("Workers can only update their own assignments.");
            error.statusCode = 403;
            throw error;
          }

          Object.assign(target, {
            plannedDate: body.plannedDate ?? target.plannedDate,
            assigneeUserId: body.assigneeUserId ?? target.assigneeUserId,
            notes: body.notes ?? target.notes,
            title: body.title ?? target.title,
            modifiedAt: new Date().toISOString()
          });

          refreshDerivedData(draft);
          return target;
        });

        json(res, 200, { plan });
        return;
      }

      if (req.method === "POST" && pathname === "/api/operations/records") {
        const body = await readRequestBody(req);
        const record = await store.update((draft) => {
          requireRole(draft, ["owner", "manager", "worker"]);
          const currentUser = getCurrentUser(draft);
          if (currentUser.role === "worker" && body.operatorUserId && body.operatorUserId !== currentUser.id) {
            const error = new Error("Workers can only submit records for themselves.");
            error.statusCode = 403;
            throw error;
          }

          const created = createOperationRecord(draft, body);
          refreshDerivedData(draft);
          return created;
        });

        json(res, 201, { record });
        return;
      }

      if (req.method === "GET" && pathname === "/api/weather") {
        const fieldId = url.searchParams.get("fieldId");
        json(res, 200, {
          weather: fieldId
            ? db.weatherSnapshots.filter((snapshot) => snapshot.fieldId === fieldId)
            : db.weatherSnapshots
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/alerts") {
        json(res, 200, { alerts: db.alerts });
        return;
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/alerts/")) {
        const alertId = parseId(pathname, "/api/alerts/");
        const alert = await store.update((draft) => {
          requireRole(draft, ["owner", "manager", "worker"]);
          refreshDerivedData(draft);
          const target = draft.alerts.find((item) => item.id === alertId);
          if (!target) {
            const error = new Error("Alert not found.");
            error.statusCode = 404;
            throw error;
          }
          target.status = "acknowledged";
          return target;
        });

        json(res, 200, { alert });
        return;
      }

      if (req.method === "GET" && pathname === "/api/offline-sync/pull") {
        const since = url.searchParams.get("since");
        const sinceTime = since ? new Date(since).getTime() : 0;
        json(res, 200, {
          snapshotAt: new Date().toISOString(),
          jobs: db.offlineSyncJobs.filter((job) => new Date(job.createdAt).getTime() >= sinceTime),
          plans: db.operationPlans,
          alerts: db.alerts
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/offline-sync/push") {
        const body = await readRequestBody(req);
        const job = await store.update((draft) => {
          requireRole(draft, ["owner", "manager", "worker"]);
          refreshDerivedData(draft);
          const created = applyOfflineActions(draft, body);
          refreshDerivedData(draft);
          return created;
        });

        json(res, 200, { job });
        return;
      }

      json(res, 404, { error: "Route not found." });
    } catch (error) {
      sendError(res, error);
    }
  });

  return server;
}

export async function startServer(options = {}) {
  const port = options.port ?? Number(process.env.PORT ?? 3000);
  const server = createApp(options);
  await new Promise((resolve) => server.listen(port, resolve));
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  const server = await startServer({ port });
  console.log(`RowCrop Ops Planner running on http://localhost:${port}`);

  process.on("SIGINT", () => {
    server.close(() => process.exit(0));
  });
}
