"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// connectors/hook.ts
var hook_exports = {};
__export(hook_exports, {
  record: () => record
});
module.exports = __toCommonJS(hook_exports);
var import_node_fs = require("node:fs");
var import_node_os = require("node:os");
var import_node_crypto = require("node:crypto");
var import_node_path = require("node:path");

// engine.ts
var states = [
  "IDLE",
  "SUBMITTED",
  "QUEUED",
  "THINKING",
  "GENERATING",
  "RESEARCHING",
  "TOOL_RUNNING",
  "AGENT_WORKING",
  "WAITING_FOR_APPROVAL",
  "WAITING_FOR_USER",
  "PAUSED",
  "COMPLETED",
  "CANCELLED",
  "FAILED",
  "DISCONNECTED",
  "UNKNOWN"
];
var hex = (x) => typeof x === "string" && /^[a-f0-9]{16,64}$/.test(x);
var fields = "v id connector session task at state confidence model project parent seq tool".split(
  " "
);
function validate(value) {
  const e = value;
  if (!e || typeof e !== "object" || Object.getPrototypeOf(e) !== Object.prototype || Object.keys(e).some((k) => !fields.includes(k)) || e.v !== 1 || ![e.id, e.session, e.task].every(hex) || [e.project, e.parent, e.tool].some((x) => x !== void 0 && !hex(x)) || ![
    "claude-code",
    "gemini-cli",
    "codex",
    "grok-build",
    "opencode",
    "cursor",
    "copilot",
    "windsurf",
    "manual"
  ].includes(e.connector) || !states.includes(e.state) || !["confirmed", "estimated", "unknown"].includes(e.confidence) || e.connector === "manual" && e.confidence === "confirmed" || !Number.isSafeInteger(e.at) || e.at < 0 || e.at > 864e13 || e.seq !== void 0 && (!Number.isSafeInteger(e.seq) || e.seq < 0) || e.model !== void 0 && (typeof e.model !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:+/-]{0,95}$/.test(e.model)))
    throw Error("Invalid activity metadata");
  return e;
}
function format(ms) {
  let seconds = Math.floor(Math.max(0, ms) / 1e3);
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60
  ].slice(seconds >= 3600 ? 0 : 1).map((n) => String(n).padStart(2, "0")).join(":");
}
var terminal = /* @__PURE__ */ new Set(["COMPLETED", "FAILED", "CANCELLED"]);
var OPEN_GAP = 30 * 6e4;
var CLOSED_GAP = 6 * 36e5;
var gapLimit = (state, closed2) => closed2 || state === "TOOL_RUNNING" ? CLOSED_GAP : OPEN_GAP;
function summarize(events, now = Date.now(), from = 0, include = () => true) {
  const total = {
    active: 0,
    unique: 0,
    waiting: 0,
    estimated: 0,
    confirmed: 0,
    unknown: 0,
    queue: 0,
    elapsed: 0,
    tool: 0
  };
  const groups = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Set();
  for (const e of events.map(validate).sort(
    (a, b) => a.at - b.at || (a.seq ?? 0) - (b.seq ?? 0) || Number(terminal.has(a.state)) - Number(terminal.has(b.state)) || a.id.localeCompare(b.id)
  )) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const key = e.connector + e.session + ":" + e.task;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const ranges = [];
  for (const rows of groups.values()) {
    let seq = -1;
    for (const [i, e] of rows.entries()) {
      if (e.at > now || terminal.has(e.state)) break;
      if (e.state === "DISCONNECTED" && !rows[i + 1]) break;
      const next = rows[i + 1], end = Math.min(now, next?.at ?? now), start = Math.max(from, e.at), dt = end - start;
      const skew = e.seq !== void 0 && e.seq < seq;
      seq = Math.max(seq, e.seq ?? -1);
      if (!include(e) || dt <= 0 || e.state === "IDLE") continue;
      total.elapsed += dt;
      if (skew || next?.seq !== void 0 && next.seq < seq || (next?.at ?? end) - e.at > gapLimit(e.state, !!next) || ["UNKNOWN", "DISCONNECTED", "SUBMITTED"].includes(e.state) || next?.state === "DISCONNECTED")
        total.unknown += dt;
      else if (e.state === "QUEUED") total.queue += dt;
      else if (e.state === "PAUSED" || e.state.startsWith("WAITING"))
        total.waiting += dt;
      else if (e.confidence === "unknown") total.unknown += dt;
      else {
        total.active += dt;
        total[!next || e.connector === "manual" ? "estimated" : e.confidence] += dt;
        if (e.state === "TOOL_RUNNING") total.tool += dt;
        ranges.push([start, end]);
      }
    }
  }
  let last = 0;
  for (const [a, b] of ranges.sort((a2, b2) => a2[0] - b2[0])) {
    total.unique += Math.max(0, b - Math.max(a, last));
    last = Math.max(last, b);
  }
  return total;
}

// connectors/hook.ts
var dir = (0, import_node_path.join)((0, import_node_os.homedir)(), ".ai-timetrack");
var status = process.argv[2] === "status";
var random = () => (0, import_node_crypto.randomBytes)(16).toString("hex");
var sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
var closed = /* @__PURE__ */ new Set(["COMPLETED", "CANCELLED", "FAILED", "DISCONNECTED"]);
function record(input) {
  const sid = input.session_id ?? input.sessionId ?? input.thread_id ?? input.conversation_id;
  if (!sid || typeof sid !== "string") return;
  (0, import_node_fs.mkdirSync)(dir, { recursive: true, mode: 448 });
  const salt = (0, import_node_path.join)(dir, "salt");
  try {
    (0, import_node_fs.writeFileSync)(salt, random(), { flag: "wx", mode: 384 });
  } catch {
  }
  const key = (0, import_node_fs.readFileSync)(salt);
  if (key.length !== 32) return;
  const hash = (id) => (0, import_node_crypto.createHmac)("sha256", key).update(id).digest("hex").slice(0, 32);
  const session = hash("cursor:" + sid);
  const path = (0, import_node_path.join)(dir, session + ".json");
  const lock = path + ".lock";
  if (!status) {
    for (let n = 0; ; n++) {
      try {
        (0, import_node_fs.mkdirSync)(lock);
        break;
      } catch {
        if (n >= 12) return;
        if (Date.now() - (0, import_node_fs.statSync)(lock).mtimeMs > 5e3) (0, import_node_fs.rmdirSync)(lock);
        sleep(5);
      }
    }
  }
  try {
    let emit2 = function(state) {
      const row = validate({
        v: 1,
        id: random(),
        connector: "cursor",
        task,
        session,
        at,
        state,
        seq: data.rows.length,
        confidence: state === "DISCONNECTED" ? "unknown" : "estimated",
        ...data.model ? { model: data.model } : {},
        ...process.env.AIT_PROJECT === "1" && typeof input.cwd === "string" ? { project: hash(input.cwd) } : {}
      });
      (0, import_node_fs.appendFileSync)((0, import_node_path.join)(dir, "events.jsonl"), JSON.stringify(row) + "\n", {
        mode: 384
      });
      data.rows.push(row);
    };
    var emit = emit2;
    let data = { rows: [], past: 0, depth: 0 };
    try {
      data = JSON.parse((0, import_node_fs.readFileSync)(path, "utf8"));
    } catch {
    }
    const at = Date.now();
    const last = data.rows.at(-1);
    const live = last && !closed.has(last.state);
    if (status) {
      if (!last) return "AI idle";
      const stale = live && (at - last.at > gapLimit(last.state, false) || at < last.at);
      const ms = summarize(data.rows, at).active;
      const label = stale ? "unknown" : last.state === "WAITING_FOR_APPROVAL" ? "paused" : live ? "active" : last.state.toLowerCase();
      return "AI " + label + " ~" + format(ms) + " \xB7 session ~" + format(data.past + ms);
    }
    let name = input.hook_event_name ?? input.hookEventName;
    if (true)
      name = {
        beforeSubmitPrompt: "UserPromptSubmit",
        sessionEnd: "SessionEnd",
        stop: input.status === "aborted" ? "Interrupt" : input.status === "error" ? "StopFailure" : "Stop"
      }[name] ?? name;
    const model = input.model?.id ?? input.model;
    if (typeof model === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(model))
      data.model = model;
    let task = last?.task ?? random();
    if (name === "Busy") {
      if (!live) {
        if (last) data.past += summarize(data.rows, at).active;
        data.rows = [];
        task = random();
      }
      emit2("AGENT_WORKING");
    } else if (name === "BeforeAgent" || name === "UserPromptSubmit") {
      if (live) emit2("DISCONNECTED");
      if (last) data.past += summarize(data.rows, at).active;
      data.rows = [];
      data.depth = 0;
      task = random();
      emit2("SUBMITTED");
      emit2("AGENT_WORKING");
    } else if (live) {
      switch (name) {
        case "Retry":
          emit2("QUEUED");
          break;
        case "Stop":
        case "AfterAgent":
          emit2("COMPLETED");
          break;
        case "StopFailure":
          emit2("FAILED");
          break;
        case "Interrupt":
          emit2("CANCELLED");
          break;
        case "SessionStart":
          if (input.source === "compact") break;
        case "SessionEnd":
          emit2("DISCONNECTED");
          break;
        case "PermissionRequest":
          emit2("WAITING_FOR_APPROVAL");
          break;
        case "PreToolUse":
        case "BeforeTool":
          data.depth++;
          emit2("TOOL_RUNNING");
          break;
        case "AfterTool":
        case "PostToolUse":
        case "PostToolUseFailure":
          data.depth = Math.max(0, data.depth - 1);
          emit2(data.depth ? "TOOL_RUNNING" : "AGENT_WORKING");
          break;
        case "SubagentStart":
        case "SubagentStop":
        case "PreModelRequest":
        case "PostModelRequest":
        case "PostModelSwitch":
          if (last.state !== "WAITING_FOR_APPROVAL")
            emit2(data.depth ? "TOOL_RUNNING" : "AGENT_WORKING");
      }
    }
    (0, import_node_fs.writeFileSync)(path + ".tmp", JSON.stringify(data), { mode: 384 });
    (0, import_node_fs.renameSync)(path + ".tmp", path);
    if (["codex", "claude-code", "copilot"].includes("cursor") && ["Stop", "Interrupt", "StopFailure"].includes(name) && data.rows.at(-1)?.at === at) {
      const task2 = summarize(data.rows, at).active;
      const message = `AI working time ${name === "Stop" ? "\u2713" : name === "Interrupt" ? "\u25A0" : "\u26A0"} this task ${format(task2)} \xB7 thread ${format(data.past + task2)}`;
      return false ? JSON.stringify({ type: "progress", message }) + "\n{}" : JSON.stringify({ systemMessage: message });
    }
  } finally {
    if (!status) (0, import_node_fs.rmdirSync)(lock);
  }
}
if (true) {
  let input, out;
  try {
    input = JSON.parse((0, import_node_fs.readFileSync)(0, "utf8"));
    out = record(input);
  } catch {
  }
  if (input?.hook_event_name === "beforeSubmitPrompt")
    out = '{"continue":true}';
  console.log(out ?? (status ? "AI unavailable" : "{}"));
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  record
});
