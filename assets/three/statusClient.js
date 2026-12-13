// Live status for the 3D scene. Flip this to false to gray out every card dryer.
export const DRYER_STATUS_TRUSTED = true;

// Estimate only. The feed has no start time, so the door fill uses minutes left
// over the longest reading seen this cycle, or these typical lengths. Exact fill
// needs a startAt field in the API later.
export const TYPICAL_CYCLE_MINUTES = {
  20: 30,
  30: 35,
  40: 40,
  45: 45,
  60: 45,
  dryer: 40
};

const POLL_MS = 30000;
const TIMEOUT_MS = 8000;
const STALE_MS = 2 * 60 * 1000;

const COLORS = {
  running: 0x2c64b8,
  soon: 0xb47a2e,
  idle: 0x2c8a4e,
  offline: 0xa33b3b,
  unknown: 0x8a9096
};

export function createStatusClient(machines, options) {
  const list = machines || [];
  const byMachine = new Map(list.map((machine) => [machine.id, machine]));
  const onChange = options && options.onChange ? options.onChange : function () {};
  const mode = options && options.mock ? options.mock : "";
  let lastGood = null;
  let failed = false;
  let preview = null;
  let pollTimer = 0;
  let minuteTimer = 0;
  let started = false;
  const cyclePeak = new Map();

  function emit() {
    try {
      onChange(snapshot());
    } catch (err) {
      console.error(err);
    }
  }

  function snapshot() {
    const ageMs = lastGood ? dataAge(lastGood) : null;
    const stale = !lastGood || failed || ageMs > STALE_MS;
    return {
      hasData: !!lastGood,
      stale,
      ageMs,
      updatedAt: lastGood ? lastGood.updatedAt : null
    };
  }

  function typicalMinutes(machine) {
    if (machine.type === "dryer") return TYPICAL_CYCLE_MINUTES.dryer;
    return TYPICAL_CYCLE_MINUTES[machine.sizeLb] || 35;
  }

  function freshRow(machine) {
    if (!lastGood) return null;
    if (dataAge(lastGood) > STALE_MS) return null;
    return lastGood.byId.get(Number(machine.fascardId)) || null;
  }

  function minutesNow(row) {
    if (!row || !lastGood) return null;
    const now = Date.now() - lastGood.clockOffset;
    if (row.state === "running" && row.finishAt) {
      const finish = Date.parse(row.finishAt);
      if (Number.isFinite(finish)) return Math.max(0, Math.ceil((finish - now) / 60000));
    }
    if (row.state === "running" && typeof row.minutesLeft === "number") {
      const elapsed = Math.floor((Date.now() - lastGood.receivedAt) / 60000);
      return Math.max(0, Math.round(row.minutesLeft) - elapsed);
    }
    return null;
  }

  function fillFor(machine, minutes, running) {
    if (!running) {
      cyclePeak.delete(machine.id);
      return 0;
    }
    const seen = cyclePeak.get(machine.id) || 0;
    const peak = Math.max(seen, minutes);
    cyclePeak.set(machine.id, peak);
    const denom = Math.max(peak, typicalMinutes(machine), 1);
    return Math.max(0.08, Math.min(1, minutes / denom));
  }

  function present(machine, row, minutes) {
    if (!machine) {
      return { kind: "unknown", color: COLORS.unknown, label: "Status unavailable", fill: 0, minutes: null };
    }
    if (!machine.hasCard) {
      return { kind: "coin", color: COLORS.unknown, label: "Coin only, status not tracked", fill: 0, minutes: null };
    }
    if (machine.outOfService === true) {
      return { kind: "offline", color: COLORS.offline, label: "Offline", fill: 0, minutes: null };
    }
    if (machine.type === "dryer" && !DRYER_STATUS_TRUSTED) {
      return { kind: "dryer-off", color: COLORS.unknown, label: "Dryer status not available", fill: 0, minutes: null };
    }
    if (!row) {
      return { kind: "unknown", color: COLORS.unknown, label: "Status unavailable", fill: 0, minutes: null };
    }
    if (row.state === "offline") {
      return { kind: "offline", color: COLORS.offline, label: "Offline", fill: 0, minutes: null };
    }
    if (row.state === "running") {
      const left = Math.max(0, minutes || 0);
      const soon = left <= 10;
      return {
        kind: soon ? "soon" : "running",
        color: soon ? COLORS.soon : COLORS.running,
        label: left + " min left",
        fill: fillFor(machine, left, true),
        minutes: left
      };
    }
    if (row.state === "idle") {
      fillFor(machine, 0, false);
      return { kind: "idle", color: COLORS.idle, label: "Not running", fill: 0, minutes: null };
    }
    return { kind: "unknown", color: COLORS.unknown, label: "Status unavailable", fill: 0, minutes: null };
  }

  function getStatus(machineId) {
    const machine = byMachine.get(machineId);
    if (preview && preview.has(machineId)) {
      const spec = preview.get(machineId);
      const row = { state: spec.state, minutesLeft: spec.minutes, finishAt: null };
      const minutes = spec.state === "running" ? Math.max(0, Math.round(spec.minutes || 0)) : null;
      return present(machine, row, minutes);
    }
    const row = machine ? freshRow(machine) : null;
    return present(machine, row, row ? minutesNow(row) : null);
  }

  function accept(body) {
    const byId = new Map();
    const rows = Array.isArray(body.machines) ? body.machines : [];
    rows.forEach((row) => {
      const id = Number(row && row.id);
      if (!Number.isFinite(id)) return;
      byId.set(id, {
        id,
        state: row.state,
        minutesLeft: typeof row.minutesLeft === "number" ? row.minutesLeft : null,
        finishAt: typeof row.finishAt === "string" ? row.finishAt : null
      });
    });
    const server = Date.parse(body.serverTime);
    lastGood = {
      updatedAt: body.updatedAt,
      receivedAt: Date.now(),
      clockOffset: Number.isFinite(server) ? Date.now() - server : 0,
      byId
    };
    preview = null;
  }

  function previewAll(specFor) {
    preview = new Map();
    list.forEach((machine) => {
      preview.set(machine.id, specFor(machine));
    });
    emit();
  }

  async function fetchStatus() {
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), TIMEOUT_MS);
    try {
      const response = await fetch("/api/status", { signal: control.signal, cache: "no-store" });
      const body = await response.json();
      if (!body || body.ok !== true || !Array.isArray(body.machines)) throw new Error("status");
      return body;
    } finally {
      clearTimeout(timer);
    }
  }

  function share(body) {
    if (!body || !options.onPayload) return;
    try {
      options.onPayload(body);
    } catch (err) {
      console.error(err);
    }
  }

  async function poll() {
    let body = null;
    try {
      if (mode === "stale") throw new Error("mock failure");
      body = mode === "live" ? mockPayload(list, 0) : await fetchStatus();
      accept(body);
      failed = false;
    } catch (err) {
      failed = true;
      body = null;
      if (mode === "stale" && !lastGood) {
        body = stalePayload(list);
        accept(body);
      }
    }
    share(body);
    emit();
  }

  function arm() {
    clearInterval(pollTimer);
    clearInterval(minuteTimer);
    if (document.hidden) return;
    pollTimer = setInterval(poll, POLL_MS);
    minuteTimer = setInterval(() => {
      if (!document.hidden) emit();
    }, 60000);
  }

  function onVisible() {
    if (document.hidden) {
      clearInterval(pollTimer);
      clearInterval(minuteTimer);
      pollTimer = 0;
      minuteTimer = 0;
      return;
    }
    poll();
    arm();
  }

  async function start() {
    if (started) return;
    started = true;
    document.addEventListener("visibilitychange", onVisible);
    await poll();
    arm();
  }

  function stop() {
    started = false;
    clearInterval(pollTimer);
    clearInterval(minuteTimer);
    document.removeEventListener("visibilitychange", onVisible);
  }

  return { start, stop, getStatus, previewAll, snapshot };
}

function dataAge(good) {
  const updated = Date.parse(good.updatedAt);
  const now = Date.now() - good.clockOffset;
  if (!Number.isFinite(updated)) return Date.now() - good.receivedAt;
  return now - updated;
}

function mockPayload(machines, ageMs) {
  const now = Date.now() - ageMs;
  const rows = [];
  machines.forEach((machine) => {
    if (!machine.hasCard || machine.fascardId == null) return;
    const roll = Number(machine.fascardId) % 7;
    if (roll === 4) return;
    if (roll === 0 || roll === 6) {
      rows.push({
        id: machine.fascardId,
        state: "idle",
        minutesLeft: null,
        finishAt: new Date(now - 5 * 60000).toISOString()
      });
      return;
    }
    if (roll === 3) {
      rows.push({ id: machine.fascardId, state: "offline", minutesLeft: null });
      return;
    }
    const minutes = roll === 2 ? 6 : (roll === 5 ? 16 : 22);
    const row = { id: machine.fascardId, state: "running", minutesLeft: minutes };
    if (roll !== 5) row.finishAt = new Date(now + minutes * 60000).toISOString();
    rows.push(row);
  });
  return {
    ok: true,
    updatedAt: new Date(now).toISOString(),
    serverTime: new Date().toISOString(),
    machines: rows
  };
}

function stalePayload(machines) {
  const body = mockPayload(machines, 3 * 60000);
  body.serverTime = new Date().toISOString();
  return body;
}
