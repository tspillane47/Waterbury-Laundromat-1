var TOKEN_URL = "https://m.fascard.com/api/AuthToken";
var MACHINE_URL = "https://m.fascard.com/api/Machine";
var CACHE_MS = 30000;
var THREE_HOURS = 3 * 60 * 60 * 1000;

var token = "";
var cached = null;
var inflight = null;

function readEnv() {
  var user = process.env.FASCARD_USER;
  var pass = process.env.FASCARD_PASS;
  var location = process.env.FASCARD_LOCATION;
  if (!user || !pass || !location) return null;
  return { user: user, pass: pass, location: location };
}

function cleanMachine(row, now) {
  var status;
  var state;
  var id;
  var finish;
  var future;
  var soon;
  var minutesLeft;
  if (!row) return null;
  status = row.Status;
  state = "unknown";
  if (status === 3) state = "running";
  else if (status === 2) state = "idle";
  else if (status === 0 || status === 1) state = "offline";
  id = Number(row.MachNo);
  if (!Number.isFinite(id)) return null;
  minutesLeft = null;
  finish = Date.parse(row.FinishTime);
  future = Number.isFinite(finish) && finish > now;
  soon = future && (finish - now) < THREE_HOURS;
  if (soon && (status === 3 || status === 2)) {
    state = "running";
    minutesLeft = Math.ceil((finish - now) / 60000);
  }
  if (!future) minutesLeft = null;
  var cleaned = { id: id, state: state, minutesLeft: minutesLeft };
  if (future) cleaned.finishAt = new Date(finish).toISOString();
  return cleaned;
}

function rowsFrom(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.Machines)) return data.Machines;
  return null;
}

async function login(env) {
  var response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ UserName: env.user, Password: env.pass }),
    signal: AbortSignal.timeout(8000)
  });
  var data;
  if (!response.ok) throw new Error("auth");
  data = await response.json();
  if (!data || typeof data.Token !== "string" || !data.Token) throw new Error("auth");
  token = data.Token;
}

async function loadMachines(env, allowRetry) {
  var response;
  var data;
  var rows;
  var now;
  var machines;
  var i;
  var cleaned;
  if (!token) await login(env);
  response = await fetch(MACHINE_URL + "?LocationID=" + encodeURIComponent(env.location), {
    method: "GET",
    headers: { Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(8000)
  });
  if (response.status === 401 && allowRetry) {
    token = "";
    await login(env);
    return loadMachines(env, false);
  }
  if (!response.ok) throw new Error("machines");
  data = await response.json();
  rows = rowsFrom(data);
  if (!rows) throw new Error("machines");
  now = Date.now();
  machines = [];
  for (i = 0; i < rows.length; i++) {
    cleaned = cleanMachine(rows[i], now);
    if (cleaned) machines.push(cleaned);
  }
  return {
    ok: true,
    updatedAt: new Date(now).toISOString(),
    serverTime: new Date(now).toISOString(),
    machines: machines
  };
}

function send(res, body) {
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
  res.status(200).json(body);
}

module.exports = async function (req, res) {
  var env = readEnv();
  var body;
  if (!env) return send(res, { ok: false });
  try {
    if (cached && Date.now() - cached.at < CACHE_MS) return send(res, cached.body);
    if (!inflight) {
      inflight = loadMachines(env, true).then(function (next) {
        cached = { at: Date.now(), body: next };
        return next;
      }).finally(function () {
        inflight = null;
      });
    }
    body = await inflight;
    return send(res, body);
  } catch (err) {
    return send(res, { ok: false });
  }
};
