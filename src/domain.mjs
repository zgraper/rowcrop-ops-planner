const DAY_MS = 24 * 60 * 60 * 1000;

function iso(value) {
  return new Date(value).toISOString();
}

function plusHours(date, hours) {
  return new Date(new Date(date).getTime() + (hours * 60 * 60 * 1000));
}

function plusDays(date, days) {
  return new Date(new Date(date).getTime() + (days * DAY_MS));
}

function sameOrBefore(left, right) {
  return new Date(left).getTime() <= new Date(right).getTime();
}

export function generateId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createSeedData(now = new Date()) {
  const createdAt = iso(now);
  const tomorrow = plusDays(now, 1);
  const yesterday = plusDays(now, -1);
  const nextWeek = plusDays(now, 7);
  const threeDays = plusDays(now, 3);
  const seasonYear = now.getUTCFullYear();

  return {
    farm: {
      id: "farm-riverbend",
      name: "Riverbend Farms",
      cropYear: seasonYear,
      location: "Central Illinois",
      createdAt
    },
    session: {
      currentUserId: "user-manager"
    },
    users: [
      { id: "user-owner", name: "Megan Cole", role: "owner" },
      { id: "user-manager", name: "Ethan Brooks", role: "manager" },
      { id: "user-worker", name: "Luis Ramirez", role: "worker" }
    ],
    fields: [
      {
        id: "field-north-80",
        name: "North 80",
        acres: 80,
        boundary: [
          [8, 12],
          [88, 8],
          [94, 48],
          [66, 92],
          [12, 86]
        ],
        notes: "Good drainage, watch western edge for compaction.",
        createdAt,
        updatedAt: createdAt
      },
      {
        id: "field-creekside-55",
        name: "Creekside 55",
        acres: 55,
        boundary: [
          [10, 20],
          [82, 10],
          [90, 60],
          [58, 88],
          [14, 78]
        ],
        notes: "Lower ground near creek. Spray timing sensitive after rain.",
        createdAt,
        updatedAt: createdAt
      }
    ],
    seasons: [
      { id: "season-north-80", fieldId: "field-north-80", cropYear: seasonYear, status: "active", createdAt },
      { id: "season-creekside-55", fieldId: "field-creekside-55", cropYear: seasonYear, status: "active", createdAt }
    ],
    cropPlans: [
      {
        id: "cropplan-north-80",
        seasonId: "season-north-80",
        fieldId: "field-north-80",
        cropYear: seasonYear,
        crop: "corn",
        hybridOrVariety: "Pioneer P1197",
        targetHarvestDate: iso(plusDays(now, 28)),
        createdAt,
        updatedAt: createdAt
      },
      {
        id: "cropplan-creekside-55",
        seasonId: "season-creekside-55",
        fieldId: "field-creekside-55",
        cropYear: seasonYear,
        crop: "soybeans",
        hybridOrVariety: "Asgrow AG36XF2",
        targetHarvestDate: iso(plusDays(now, 33)),
        createdAt,
        updatedAt: createdAt
      }
    ],
    operationPlans: [
      {
        id: "plan-fertilizer-north-80",
        seasonId: "season-north-80",
        fieldId: "field-north-80",
        category: "fertilizer",
        title: "Starter fertilizer pass",
        plannedDate: iso(tomorrow),
        assigneeUserId: "user-worker",
        status: "planned",
        notes: "Confirm tender availability before loading.",
        modifiedAt: createdAt
      },
      {
        id: "plan-spray-creekside-55",
        seasonId: "season-creekside-55",
        fieldId: "field-creekside-55",
        category: "spray",
        title: "Post-emerge herbicide",
        plannedDate: iso(tomorrow),
        assigneeUserId: "user-worker",
        status: "planned",
        notes: "Need calm conditions. Rain likely tomorrow afternoon.",
        reiHours: 12,
        modifiedAt: createdAt
      },
      {
        id: "plan-scout-north-80",
        seasonId: "season-north-80",
        fieldId: "field-north-80",
        category: "scouting",
        title: "Stand count and emergence check",
        plannedDate: iso(yesterday),
        assigneeUserId: "user-manager",
        status: "planned",
        notes: "Follow up after recent cold snap.",
        modifiedAt: createdAt
      },
      {
        id: "plan-harvest-creekside-55",
        seasonId: "season-creekside-55",
        fieldId: "field-creekside-55",
        category: "harvest",
        title: "Harvest readiness review",
        plannedDate: iso(nextWeek),
        assigneeUserId: "user-manager",
        status: "planned",
        notes: "Line up grain cart staffing.",
        modifiedAt: createdAt
      }
    ],
    operationRecords: [
      {
        id: "record-planting-north-80",
        planId: null,
        seasonId: "season-north-80",
        fieldId: "field-north-80",
        category: "planting",
        completedAt: iso(yesterday),
        operatorUserId: "user-worker",
        notes: "Completed before noon, good soil fit.",
        inputs: [
          {
            id: "input-seed-1",
            product: "Pioneer P1197 seed",
            rate: 34000,
            unit: "seeds/ac"
          }
        ],
        createdAt,
        modifiedAt: createdAt
      },
      {
        id: "record-spray-creekside-recent",
        planId: null,
        seasonId: "season-creekside-55",
        fieldId: "field-creekside-55",
        category: "spray",
        completedAt: iso(plusHours(now, -2)),
        operatorUserId: "user-worker",
        notes: "Border pass complete near creek bank.",
        inputs: [
          {
            id: "input-chem-1",
            product: "Boundary 6.5 EC",
            rate: 1.5,
            unit: "qt/ac",
            reiHours: 12
          }
        ],
        createdAt,
        modifiedAt: createdAt
      }
    ],
    weatherSnapshots: [
      {
        id: "weather-north-80",
        fieldId: "field-north-80",
        asOf: createdAt,
        summary: {
          condition: "Partly cloudy",
          tempF: 61,
          windMph: 9
        },
        forecast: [
          { time: iso(tomorrow), rainChance: 20, windMph: 8, tempF: 64 },
          { time: iso(threeDays), rainChance: 15, windMph: 6, tempF: 68 }
        ]
      },
      {
        id: "weather-creekside-55",
        fieldId: "field-creekside-55",
        asOf: createdAt,
        summary: {
          condition: "Clouds building",
          tempF: 58,
          windMph: 11
        },
        forecast: [
          { time: iso(tomorrow), rainChance: 70, windMph: 12, tempF: 60 },
          { time: iso(threeDays), rainChance: 35, windMph: 10, tempF: 66 }
        ]
      }
    ],
    alerts: [],
    offlineSyncJobs: []
  };
}

export function getCurrentUser(db) {
  return db.users.find((user) => user.id === db.session.currentUserId) ?? db.users[0];
}

export function requireRole(db, allowedRoles) {
  const user = getCurrentUser(db);
  if (!allowedRoles.includes(user.role)) {
    const error = new Error("You do not have permission to perform this action.");
    error.statusCode = 403;
    throw error;
  }
  return user;
}

export function refreshDerivedData(db, now = new Date()) {
  const recordByPlanId = new Map(
    db.operationRecords.filter((record) => record.planId).map((record) => [record.planId, record])
  );

  db.operationPlans = db.operationPlans.map((plan) => {
    let status = plan.status;
    if (recordByPlanId.has(plan.id)) {
      status = "completed";
    } else if (sameOrBefore(plan.plannedDate, now)) {
      status = "overdue";
    } else {
      status = "planned";
    }

    return {
      ...plan,
      status
    };
  });

  const previousStatuses = new Map(db.alerts.map((alert) => [alert.id, alert.status]));
  const alerts = [];

  for (const plan of db.operationPlans) {
    if (plan.status === "overdue") {
      alerts.push({
        id: `alert-overdue-${plan.id}`,
        type: "missed_operation",
        severity: "medium",
        fieldId: plan.fieldId,
        sourceId: plan.id,
        message: `${plan.title} is overdue.`,
        status: previousStatuses.get(`alert-overdue-${plan.id}`) ?? "open",
        createdAt: plan.plannedDate
      });
    }

    if (plan.category === "spray" && plan.status === "planned") {
      const weather = db.weatherSnapshots.find((snapshot) => snapshot.fieldId === plan.fieldId);
      const hasRainRisk = weather?.forecast?.some((entry) => {
        const hoursFromPlan =
          Math.abs(new Date(entry.time).getTime() - new Date(plan.plannedDate).getTime()) / (60 * 60 * 1000);
        return hoursFromPlan <= 24 && entry.rainChance >= 50;
      });

      if (hasRainRisk) {
        alerts.push({
          id: `alert-spray-rain-${plan.id}`,
          type: "spray_rain_risk",
          severity: "high",
          fieldId: plan.fieldId,
          sourceId: plan.id,
          message: `${plan.title} has a forecasted rain risk in the next 24 hours.`,
          status: previousStatuses.get(`alert-spray-rain-${plan.id}`) ?? "open",
          createdAt: plan.plannedDate
        });
      }
    }
  }

  for (const record of db.operationRecords) {
    if (record.category !== "spray") {
      continue;
    }

    const reiHours = record.inputs.reduce((max, input) => Math.max(max, input.reiHours ?? 0), 0);
    if (!reiHours) {
      continue;
    }

    const expiresAt = plusHours(record.completedAt, reiHours);
    if (new Date(expiresAt).getTime() > now.getTime()) {
      alerts.push({
        id: `alert-rei-${record.id}`,
        type: "rei_active",
        severity: "medium",
        fieldId: record.fieldId,
        sourceId: record.id,
        message: `Re-entry interval is active on this field until ${iso(expiresAt)}.`,
        status: previousStatuses.get(`alert-rei-${record.id}`) ?? "open",
        createdAt: record.completedAt
      });
    }
  }

  for (const cropPlan of db.cropPlans) {
    const hasHarvestRecord = db.operationRecords.some(
      (record) => record.seasonId === cropPlan.seasonId && record.category === "harvest"
    );
    const daysToHarvest = (new Date(cropPlan.targetHarvestDate).getTime() - now.getTime()) / DAY_MS;
    if (!hasHarvestRecord && daysToHarvest >= 0 && daysToHarvest <= 7) {
      alerts.push({
        id: `alert-harvest-${cropPlan.id}`,
        type: "harvest_window",
        severity: "low",
        fieldId: cropPlan.fieldId,
        sourceId: cropPlan.id,
        message: `Harvest window is approaching for ${cropPlan.crop} in the next week.`,
        status: previousStatuses.get(`alert-harvest-${cropPlan.id}`) ?? "open",
        createdAt: cropPlan.targetHarvestDate
      });
    }
  }

  db.alerts = alerts.sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  return db;
}

export function buildDashboard(db, now = new Date()) {
  const upcomingWindowEnd = now.getTime() + DAY_MS * 3;
  const openAlerts = db.alerts.filter((alert) => alert.status === "open").length;
  const todayTasks = db.operationPlans.filter((plan) => {
    const planned = new Date(plan.plannedDate).getTime();
    return plan.status !== "completed" && planned <= upcomingWindowEnd;
  });

  return {
    farm: db.farm,
    currentUser: getCurrentUser(db),
    stats: {
      fields: db.fields.length,
      activePlans: db.operationPlans.filter((plan) => plan.status !== "completed").length,
      completedRecords: db.operationRecords.length,
      openAlerts
    },
    todayTasks: todayTasks.map((plan) => ({
      ...plan,
      field: db.fields.find((field) => field.id === plan.fieldId),
      assignee: db.users.find((user) => user.id === plan.assigneeUserId)
    })),
    fields: db.fields.map((field) => ({
      ...field,
      cropPlan: db.cropPlans.find((cropPlan) => cropPlan.fieldId === field.id),
      latestWeather: db.weatherSnapshots.find((snapshot) => snapshot.fieldId === field.id),
      lastActivity: db.operationRecords
        .filter((record) => record.fieldId === field.id)
        .sort((left, right) => new Date(right.completedAt) - new Date(left.completedAt))[0] ?? null
    }))
  };
}

export function createOperationRecord(db, payload) {
  const timestamp = iso(new Date());
  const plan = payload.planId ? db.operationPlans.find((item) => item.id === payload.planId) : null;
  const record = {
    id: generateId("record"),
    planId: payload.planId ?? null,
    seasonId: payload.seasonId ?? plan?.seasonId ?? null,
    fieldId: payload.fieldId ?? plan?.fieldId ?? null,
    category: payload.category ?? plan?.category ?? "scouting",
    completedAt: payload.completedAt ?? timestamp,
    operatorUserId: payload.operatorUserId ?? db.session.currentUserId,
    notes: payload.notes ?? "",
    inputs: Array.isArray(payload.inputs) ? payload.inputs : [],
    createdAt: timestamp,
    modifiedAt: timestamp
  };

  if (!record.fieldId || !record.seasonId) {
    const error = new Error("Operation records require a field and season.");
    error.statusCode = 400;
    throw error;
  }

  db.operationRecords.push(record);

  if (plan) {
    plan.status = "completed";
    plan.modifiedAt = timestamp;
  }

  return record;
}

export function applyOfflineActions(db, payload) {
  const timestamp = iso(new Date());
  const actions = Array.isArray(payload.actions) ? payload.actions : [];
  const job = {
    id: generateId("sync"),
    clientId: payload.clientId ?? "unknown-device",
    status: "processed",
    createdAt: timestamp,
    processedAt: timestamp,
    results: []
  };

  for (const action of actions) {
    if (action.kind === "complete-operation") {
      const plan = db.operationPlans.find((item) => item.id === action.planId);
      if (!plan) {
        job.status = "partial";
        job.results.push({
          kind: action.kind,
          planId: action.planId,
          status: "error",
          message: "Plan not found."
        });
        continue;
      }

      if (action.baseUpdatedAt && plan.modifiedAt && action.baseUpdatedAt !== plan.modifiedAt && plan.status === "completed") {
        job.status = "conflict";
        job.results.push({
          kind: action.kind,
          planId: action.planId,
          status: "conflict",
          message: "Plan changed before offline sync completed."
        });
        continue;
      }

      const record = createOperationRecord(db, {
        planId: action.planId,
        completedAt: action.completedAt,
        notes: action.notes,
        inputs: action.inputs
      });

      job.results.push({
        kind: action.kind,
        planId: action.planId,
        status: "applied",
        recordId: record.id
      });
      continue;
    }

    if (action.kind === "ack-alert") {
      const alert = db.alerts.find((item) => item.id === action.alertId);
      if (!alert) {
        job.status = "partial";
        job.results.push({
          kind: action.kind,
          alertId: action.alertId,
          status: "error",
          message: "Alert not found."
        });
        continue;
      }

      alert.status = "acknowledged";
      job.results.push({
        kind: action.kind,
        alertId: action.alertId,
        status: "applied"
      });
      continue;
    }

    job.status = "partial";
    job.results.push({
      kind: action.kind ?? "unknown",
      status: "error",
      message: "Unsupported offline action."
    });
  }

  db.offlineSyncJobs.push(job);
  return job;
}
