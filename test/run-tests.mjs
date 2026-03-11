import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";

import { createSeedData } from "../src/domain.mjs";
import { createApp } from "../src/server.mjs";

async function startTestServer() {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "rowcrop-ops-"));
  const dataFile = path.join(tempDir, "db.json");
  const server = createApp({
    dataFile,
    initialData: createSeedData(new Date("2026-03-11T12:00:00.000Z"))
  });

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(url, options) {
    const response = await fetch(`${baseUrl}${url}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {})
      }
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : null
    };
  }

  return {
    request,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

const tests = [
  {
    name: "manager can create a field and add a season operation plan",
    async run() {
      const app = await startTestServer();
      try {
        const createField = await app.request("/api/fields", {
          method: "POST",
          body: JSON.stringify({
            name: "South Pivot 40",
            acres: 40,
            crop: "corn",
            hybridOrVariety: "Dekalb DKC65-95",
            targetHarvestDate: "2026-10-01T12:00:00.000Z",
            notes: "New lease ground.",
            boundary: [
              [10, 18],
              [84, 14],
              [90, 66],
              [24, 88]
            ]
          })
        });

        assert.equal(createField.status, 201);
        assert.equal(createField.body.field.name, "South Pivot 40");

        const fields = await app.request("/api/fields");
        const createdField = fields.body.fields.find((field) => field.name === "South Pivot 40");
        assert.ok(createdField);
        assert.equal(createdField.cropPlan.crop, "corn");

        const seasons = await app.request("/api/seasons");
        const season = seasons.body.seasons.find((item) => item.fieldId === createdField.id);
        assert.ok(season);

        const createPlan = await app.request("/api/operations/plans", {
          method: "POST",
          body: JSON.stringify({
            seasonId: season.id,
            fieldId: createdField.id,
            category: "fertilizer",
            title: "Starter program",
            plannedDate: "2026-03-12T15:00:00.000Z",
            assigneeUserId: "user-worker",
            notes: "Blend with zinc."
          })
        });

        assert.equal(createPlan.status, 201);

        const operations = await app.request("/api/operations");
        assert.ok(operations.body.plans.some((plan) => plan.title === "Starter program"));
      } finally {
        await app.close();
      }
    }
  },
  {
    name: "worker can complete assigned work but cannot create fields",
    async run() {
      const app = await startTestServer();
      try {
        const switchUser = await app.request("/api/session/select", {
          method: "POST",
          body: JSON.stringify({ userId: "user-worker" })
        });
        assert.equal(switchUser.status, 200);

        const createField = await app.request("/api/fields", {
          method: "POST",
          body: JSON.stringify({
            name: "Blocked Field",
            acres: 12,
            boundary: [[10, 10], [20, 10], [20, 20]]
          })
        });
        assert.equal(createField.status, 403);

        const operations = await app.request("/api/operations");
        const assignedPlan = operations.body.plans.find((plan) => plan.assigneeUserId === "user-worker");
        assert.ok(assignedPlan);

        const completePlan = await app.request("/api/operations/records", {
          method: "POST",
          body: JSON.stringify({
            planId: assignedPlan.id,
            notes: "Completed from the field edge.",
            inputs: [
              {
                product: "Dry blend",
                rate: 110,
                unit: "lb/ac"
              }
            ]
          })
        });

        assert.equal(completePlan.status, 201);

        const refreshed = await app.request("/api/operations");
        const updatedPlan = refreshed.body.plans.find((plan) => plan.id === assignedPlan.id);
        assert.equal(updatedPlan.status, "completed");
        assert.ok(refreshed.body.records.some((record) => record.planId === assignedPlan.id));
      } finally {
        await app.close();
      }
    }
  },
  {
    name: "alerts include rain risk, overdue work, and re-entry interval warnings",
    async run() {
      const app = await startTestServer();
      try {
        const alerts = await app.request("/api/alerts");
        assert.equal(alerts.status, 200);
        assert.ok(alerts.body.alerts.some((alert) => alert.type === "spray_rain_risk"));
        assert.ok(alerts.body.alerts.some((alert) => alert.type === "missed_operation"));
        assert.ok(alerts.body.alerts.some((alert) => alert.type === "rei_active"));
      } finally {
        await app.close();
      }
    }
  },
  {
    name: "offline sync reports conflicts when a plan changed before queued completion syncs",
    async run() {
      const app = await startTestServer();
      try {
        const operations = await app.request("/api/operations");
        const targetPlan = operations.body.plans.find((plan) => plan.id === "plan-fertilizer-north-80");
        assert.ok(targetPlan);

        const completeOnline = await app.request("/api/operations/records", {
          method: "POST",
          body: JSON.stringify({
            planId: targetPlan.id,
            notes: "Manager closed this online first."
          })
        });
        assert.equal(completeOnline.status, 201);

        const pushSync = await app.request("/api/offline-sync/push", {
          method: "POST",
          body: JSON.stringify({
            clientId: "device-test",
            actions: [
              {
                kind: "complete-operation",
                planId: targetPlan.id,
                baseUpdatedAt: targetPlan.modifiedAt,
                completedAt: "2026-03-11T16:15:00.000Z",
                notes: "Offline duplicate completion."
              }
            ]
          })
        });

        assert.equal(pushSync.status, 200);
        assert.equal(pushSync.body.job.status, "conflict");
        assert.equal(pushSync.body.job.results[0].status, "conflict");
      } finally {
        await app.close();
      }
    }
  }
];

let failures = 0;

for (const [index, testCase] of tests.entries()) {
  try {
    await testCase.run();
    console.log(`ok ${index + 1} - ${testCase.name}`);
  } catch (error) {
    failures += 1;
    console.error(`not ok ${index + 1} - ${testCase.name}`);
    console.error(error);
  }
}

if (failures) {
  process.exitCode = 1;
} else {
  console.log(`1..${tests.length}`);
}
