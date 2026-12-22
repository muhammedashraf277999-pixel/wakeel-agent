// ../mobile/engine/platform.ts
var NetworkError = class extends Error {
};
var ApiError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
  status;
};
var text = (b) => new TextDecoder().decode(b);

// ../mobile/engine/gemini.ts
var ROOT = "https://generativelanguage.googleapis.com";
var isGemini = (url) => url.startsWith(`${ROOT}/`);
var SKIP = "skip_thought_signature_validator";
async function nativeChat(p2, v, messages, tools) {
  const contents = [], names = /* @__PURE__ */ new Map();
  const add = (role, parts2) => {
    const last = contents.at(-1);
    if (last?.role === role) last.parts.push(...parts2);
    else contents.push({ role, parts: parts2 });
  };
  for (const m of messages) {
    if (m.role === "user") add("user", typeof m.content === "string" ? [{ text: m.content }] : (m.content ?? []).map((c) => {
      if (c.type === "text") return { text: c.text };
      const [, mime_type, data] = c.image_url.url.match(/^data:([^;]+);base64,(.*)$/s) ?? [];
      return { inline_data: { mime_type, data } };
    }));
    if (m.role === "assistant") add("model", [...m.content ? [{ text: m.content }] : [], ...(m.tool_calls ?? []).map((c, i) => {
      names.set(c.id, c.function.name);
      const sign = c.extra_content?.google?.thought_signature ?? (i ? void 0 : SKIP);
      let args = {};
      try {
        args = JSON.parse(c.function.arguments || "{}");
      } catch {
      }
      return { functionCall: { name: c.function.name, args }, ...sign ? { thoughtSignature: sign } : {} };
    })]);
    if (m.role === "tool") add("user", [{ functionResponse: { name: names.get(m.tool_call_id) ?? "tool", response: { result: m.content } } }]);
  }
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const r = await p2.fetch(`${ROOT}/v1beta/models/${v.model}:generateContent`, {
    method: "POST",
    timeout: 12e4,
    max: 4e6,
    headers: { "content-type": "application/json", "x-goog-api-key": v.api_key },
    body: JSON.stringify({ contents, ...system ? { system_instruction: { parts: [{ text: system }] } } : {}, ...tools.length ? { tools: [{ functionDeclarations: tools.map((t) => ({ name: t.function.name, description: t.function.description, ...Object.keys(t.function.parameters.properties ?? {}).length ? { parametersJsonSchema: t.function.parameters } : {} })) }] } : {} })
  });
  if (r.status !== 200) {
    const why = text(r.body).slice(0, 4e3), told = explain(v, r.status, why);
    throw Object.assign(new Error(told.message), { retry: r.status >= 500, code: told.code, why, after: r.status === 429 && /per ?day/i.test(why) ? 36e5 : void 0 });
  }
  const b = JSON.parse(text(r.body)), parts = b.candidates?.[0]?.content?.parts ?? [];
  const calls = parts.filter((x) => x.functionCall).map((x) => ({ id: `g${Math.random().toString(36).slice(2, 10)}`, type: "function", function: { name: x.functionCall.name, arguments: JSON.stringify(x.functionCall.args ?? {}) }, ...x.thoughtSignature ? { extra_content: { google: { thought_signature: x.thoughtSignature } } } : {} }));
  const content = parts.filter((x) => x.text && !x.thought).map((x) => x.text).join("") || null;
  if (!content && !calls.length) throw Object.assign(new Error(`${v.name} \u0631\u062C\u0651\u0639 \u0631\u062F\u0627\u064B \u0641\u0627\u0631\u063A\u0627\u064B`), { retry: true });
  return { message: { role: "assistant", content, ...calls.length ? { tool_calls: calls } : {} }, model: `${v.name} \xB7 ${b.modelVersion ?? v.model}`, tokens: Number(b.usageMetadata?.totalTokenCount) || 0 };
}

// ../mobile/engine/net.ts
var LOOP = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/;
var isLoopback = (u) => LOOP.test(u);
var base = (u) => u.replace(/\/+$/, "");
var wordy = /* @__PURE__ */ new Set();
var nativeOnly = /* @__PURE__ */ new Set();
var inWords = (messages, tools) => messages.map((m, i) => i === 0 && tools.length ? { role: "system", content: `${m.content}

Tools you can use:
${tools.map((t) => `${t.function.name}: ${t.function.description}
  args: ${JSON.stringify(t.function.parameters.properties ?? {})}`).join("\n")}

To use a tool, reply with only {"tool": "name", "args": {...}} and nothing else. You will get its output, then continue. When finished, reply with the final answer as normal text.` } : m.tool_calls?.length ? { role: "assistant", content: m.tool_calls.map((c) => `{"tool": ${JSON.stringify(c.function.name)}, "args": ${c.function.arguments || "{}"}}`).join("\n") } : m.role === "tool" ? { role: "user", content: m.content } : m);
function calledInWords(content, tools) {
  const s = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  if (!s.startsWith("{") || !s.endsWith("}")) return [];
  try {
    const j = JSON.parse(s), name = j.tool ?? j.name, args = j.args ?? j.arguments ?? j.parameters ?? {};
    return tools.some((t) => t.function.name === name) ? [{ id: `w${Math.random().toString(36).slice(2, 11)}`, type: "function", function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) } }] : [];
  } catch {
    return [];
  }
}
var auth = (v) => ({ authorization: `Bearer ${v.api_key}`, ...v.base_url.includes("//api.anthropic.com") ? { "x-api-key": v.api_key, "anthropic-version": "2023-06-01" } : {} });
function forHost(v, messages) {
  const google = isGemini(v.base_url), short = v.base_url.includes("mistral.ai");
  const name = (id = "") => {
    if (!short || /^[a-zA-Z0-9]{9}$/.test(id)) return id;
    let h = 7;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 101559956668415;
    return h.toString(36).padStart(9, "0").slice(-9);
  };
  return messages.map((m) => {
    const x = m;
    if (m.role === "tool") return { role: "tool", tool_call_id: name(m.tool_call_id), content: m.content };
    if (m.role !== "assistant") return { role: m.role, content: m.content };
    const calls = m.tool_calls?.map((c) => ({ id: name(c.id), type: "function", function: { name: c.function.name, arguments: c.function.arguments || "{}" }, ...google && c.extra_content ? { extra_content: c.extra_content } : {} }));
    if (google && calls?.length && !calls.some((c) => c.extra_content)) calls[0].extra_content = { google: { thought_signature: SKIP } };
    return { role: "assistant", content: m.content, ...calls?.length ? { tool_calls: calls } : {}, ...v.base_url.includes("deepseek.com") && x.reasoning_content ? { reasoning_content: x.reasoning_content } : {}, ...v.base_url.includes("openrouter.ai") && x.reasoning_details ? { reasoning_details: x.reasoning_details } : {} };
  });
}
function explain(v, status, raw) {
  let said = raw;
  try {
    const j = [JSON.parse(raw)].flat()[0];
    said = String(j.error?.message ?? j.message ?? j.detail ?? j.error ?? raw);
  } catch {
    said = /<html|<!doctype/i.test(raw) ? "" : raw;
  }
  said = said.replace(/\s+/g, " ").split(v.api_key || "\0").join("\u2022\u2022\u2022").slice(0, 300);
  if (status === 401 || status === 400 && /api key|auth key/i.test(said)) return { code: 401, message: `${v.name}: \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0645\u0631\u0641\u0648\u0636. \u0627\u0646\u0633\u062E\u0647 \u0643\u0627\u0645\u0644 \u0645\u0646 \u0635\u0641\u062D\u0629 \u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D\u060C \u0648\u0644\u0648 \u0642\u062F\u064A\u0645 \u0627\u0639\u0645\u0644 \u0648\u0627\u062D\u062F \u062C\u062F\u064A\u062F. (${said})` };
  if (/data policy|privacy|guardrail/i.test(said)) return { code: status, message: `${v.name}: \u0644\u0627\u0632\u0645 \u062A\u0633\u0645\u062D \u0628\u0627\u0644\u0646\u0645\u0627\u0630\u062C \u0627\u0644\u0645\u062C\u0627\u0646\u064A\u0629 \u0645\u0646 openrouter.ai/settings/privacy \u0648\u0628\u0639\u062F\u0647\u0627 \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A. (${said})` };
  if (/location is not supported|country|region/i.test(said)) return { code: status, message: `${v.name} \u0645\u0634 \u0645\u062A\u0627\u062D \u0645\u0646 \u0628\u0644\u062F\u0643 \u0623\u0648 \u0645\u0646 \u0627\u0644\u0640 VPN \u0627\u0644\u0644\u064A \u0634\u063A\u0627\u0644. (${said})` };
  if (status === 402) return { code: 402, message: `${v.name}: \u0627\u0644\u0646\u0645\u0648\u0630\u062C \u062F\u0647 \u0645\u062D\u062A\u0627\u062C \u0631\u0635\u064A\u062F \u0645\u062F\u0641\u0648\u0639. (${said})` };
  if (status === 429) return { code: 429, message: `${v.name}: \u0627\u0644\u0645\u0641\u062A\u0627\u062D \u0633\u0644\u064A\u0645 \u0628\u0633 \u0627\u0644\u062D\u0635\u0629 \u062E\u0644\u0635\u062A \u062F\u0644\u0648\u0642\u062A\u064A. (${said})` };
  return { code: status, message: `${v.name} \u0631\u062F \u0628\u062E\u0637\u0623 ${status}${said ? `: ${said}` : ""}` };
}
async function once(p2, v, messages, tools) {
  const lane = `${v.base_url}|${v.model}`, plain = wordy.has(lane) && messages.length > 1;
  if (nativeOnly.has(v.api_key)) return nativeChat(p2, v, messages, tools);
  const listed = isGemini(v.base_url) ? tools.map((t) => Object.keys(t.function.parameters.properties ?? {}).length ? t : { type: t.type, function: { name: t.function.name, description: t.function.description } }) : tools;
  const res = await p2.fetch(`${base(v.base_url)}/chat/completions`, {
    method: "POST",
    timeout: 12e4,
    max: 4e6,
    headers: { "content-type": "application/json", ...auth(v) },
    body: JSON.stringify({ model: v.model, messages: forHost(v, plain ? inWords(messages, tools) : messages), ...tools.length && !plain ? { tools: listed, tool_choice: "auto" } : {} })
  }, isLoopback(v.base_url));
  if (res.status !== 200) {
    const why = text(res.body).slice(0, 4e3), told = explain(v, res.status, why);
    if (told.code === 401 && isGemini(v.base_url)) {
      const r = await nativeChat(p2, v, messages, tools).catch(() => null);
      if (r) {
        nativeOnly.add(v.api_key);
        return r;
      }
    }
    if (!plain && tools.length && messages.length > 1 && [400, 404, 422].includes(res.status) && /tool|function/i.test(why)) {
      wordy.add(lane);
      return once(p2, v, messages, tools);
    }
    const after = Number(res.headers["retry-after"]) * 1e3 || void 0;
    throw Object.assign(new Error(told.message), { retry: res.status >= 500, code: told.code, why, after: res.status === 429 && /per[ _-]?day|daily/i.test(why) ? Math.max(after ?? 0, 36e5) : after });
  }
  const b = JSON.parse(text(res.body)), m = b.choices?.[0]?.message;
  if (Array.isArray(m?.content)) m.content = m.content.map((c) => c.type === "text" ? c.text ?? "" : "").join("");
  if (b.error && !m) {
    const told = explain(v, Number(b.error.code) || 502, JSON.stringify(b));
    throw Object.assign(new Error(told.message), { retry: told.code >= 500, code: told.code, why: told.message });
  }
  if (!m || !m.content && !m.tool_calls?.length) throw Object.assign(new Error(`${v.name} \u0631\u062C\u0651\u0639 \u0631\u062F\u0627\u064B \u0641\u0627\u0631\u063A\u0627\u064B`), { retry: true });
  const calls = m.tool_calls?.length ? m.tool_calls : calledInWords(m.content ?? "", tools);
  return { tokens: Number(b.usage?.total_tokens) || 0, message: { ...m, role: "assistant", content: m.tool_calls?.length || !calls.length ? m.content ?? null : null, ...calls.length ? { tool_calls: calls } : {} }, model: `${v.name} \xB7 ${res.headers["x-routed-via"] ?? b.model ?? v.model}` };
}
async function chat(p2, providers, messages, tools, pause = 1500) {
  let last, reached = false;
  for (const v of providers) for (let i = 0; i < 2; i++) {
    try {
      return await once(p2, v, messages, tools);
    } catch (e) {
      if (!(e instanceof NetworkError)) {
        last = e;
        reached = true;
      } else last ??= e;
      if (!(e instanceof NetworkError) && !e.retry) break;
      if (i === 0) await new Promise((r) => setTimeout(r, pause));
    }
  }
  throw reached ? last : new NetworkError("\u0644\u0627 \u064A\u0648\u062C\u062F \u0627\u062A\u0635\u0627\u0644");
}
var chats = (m) => !/embed|whisper|tts|image|imagen|veo|guard|moderation|audio|live|aqa|ocr|transcri|rerank|robotics|computer-use|lyria|banana|decider|toolcall|safety|reward|translate|parakeet|starcoder|gliner|raven-/i.test(m);
async function listModels(p2, url, key, name = "\u0627\u0644\u0645\u0632\u0648\u062F") {
  const router = url.includes("//openrouter.ai"), v = { name, base_url: url, api_key: key };
  let res = await p2.fetch(`${base(url)}/models${router ? "?supported_parameters=tools" : ""}`, { timeout: 4e4, max: 12e6, headers: auth(v) }, isLoopback(url));
  if (res.status >= 400 && isGemini(url)) res = await p2.fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { timeout: 4e4, headers: { "x-goog-api-key": key } });
  if (res.status >= 400) {
    const told = explain(v, res.status, text(res.body));
    throw Object.assign(new ApiError(502, told.message), { code: told.code });
  }
  let r;
  try {
    r = JSON.parse(text(res.body));
  } catch {
    throw Object.assign(new ApiError(502, "\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u062F\u0647 \u0645\u0634 \u0628\u064A\u0631\u062C\u0651\u0639 \u0642\u0627\u0626\u0645\u0629 \u0646\u0645\u0627\u0630\u062C"), { code: 404 });
  }
  const all = (r.data ?? r.models ?? []).filter((m) => !router || Number(m.pricing?.prompt) === 0).map((m) => String(m.id ?? m.name).replace(/^models\//, "")).filter(chats);
  return all.sort((a, b) => Number(b.endsWith(":free")) - Number(a.endsWith(":free"))).slice(0, 200);
}

// platform.ts
import { hashRaw } from "@node-rs/argon2";
import Database from "better-sqlite3-multiple-ciphers";
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { extractText, getDocumentProxy } from "unpdf";
var local = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]]) local.addSubnet(a, n, "ipv4");
var global6 = new BlockList();
var odd6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");
for (const [a, n] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]]) odd6.addSubnet(a, n, "ipv6");
var isPublicIp = (ip) => isIP(ip) === 4 ? !local.check(ip, "ipv4") : isIP(ip) === 6 && global6.check(ip, "ipv6") && !odd6.check(ip, "ipv6");
var refuse = () => new ApiError(400, "\u0639\u0646\u0648\u0627\u0646 \u062F\u0627\u062E\u0644\u064A \u063A\u064A\u0631 \u0645\u0633\u0645\u0648\u062D");
var publicLookup = (host, opts, cb) => dnsLookup(host, { ...opts, all: true }, (err, list) => {
  if (err) return cb(err, "", 0);
  if (!list.length || list.some((a) => !isPublicIp(a.address))) return cb(refuse(), "", 0);
  if (opts.all) return cb(null, list);
  cb(null, list[0].address, list[0].family);
});
function once2(u, r, loop, signal) {
  return new Promise((ok, no) => {
    const fail = (e) => no(e instanceof ApiError ? e : new NetworkError("\u0644\u0627 \u064A\u0648\u062C\u062F \u0627\u062A\u0635\u0627\u0644"));
    const q = (loop ? http : https).request(u, { method: r.method ?? "GET", headers: { "accept-encoding": "identity", ...r.headers, ...r.body !== void 0 ? { "content-length": Buffer.byteLength(r.body) } : {} }, signal, lookup: loop ? void 0 : publicLookup }, (res) => {
      const parts = [];
      let size = 0;
      res.on("data", (d) => {
        size += d.length;
        if (size > (r.max ?? 5e6)) {
          res.destroy();
          no(new ApiError(502, "\u0627\u0644\u0631\u062F \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u0645\u0633\u0645\u0648\u062D"));
        } else parts.push(d);
      });
      res.on("end", () => ok({ status: res.statusCode ?? 0, headers: Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, String(v)])), body: new Uint8Array(Buffer.concat(parts)) }));
      res.on("error", fail);
    });
    q.on("error", fail);
    q.end(r.body);
  });
}
async function guardedFetch(url, r, loopback = false) {
  let u = new URL(url), h = r;
  const signal = AbortSignal.timeout(r.timeout ?? 25e3);
  for (let hop = 0; hop < 6; hop++) {
    const loop = loopback && u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname), host = u.hostname.replace(/^\[|\]$/g, "");
    if (u.username || u.password || !loop && (u.protocol !== "https:" || isIP(host) && !isPublicIp(host))) throw refuse();
    const res = await once2(u, h, loop, signal), next = res.headers.location;
    if (![301, 302, 303, 307, 308].includes(res.status) || !next || (r.method ?? "GET") !== "GET") return res;
    const to = new URL(next, u);
    if (to.protocol === "http:" && !loop) to.protocol = "https:";
    if (to.origin !== u.origin) h = { ...r, headers: r.headers?.["user-agent"] ? { "user-agent": r.headers["user-agent"] } : {} };
    u = to;
  }
  throw new ApiError(502, "\u062A\u062D\u0648\u064A\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629");
}

// test/keys.ts
var p = { fetch: guardedFetch };
for (const [name, base_url, api_key, model] of [["Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "AIzaSyBADBADBADBADBADBADBADBADBADBADBAD", "gemini-flash-latest"], ["Gemini AQ", "https://generativelanguage.googleapis.com/v1beta/openai", "AQ.Ab8RN6badbadbadbadbadbad", "gemini-flash-latest"], ["Groq", "https://api.groq.com/openai/v1", "gsk_bad", "openai/gpt-oss-120b"], ["OpenRouter", "https://openrouter.ai/api/v1", "sk-or-v1-bad", "openrouter/free"], ["Cerebras", "https://api.cerebras.ai/v1", "csk-bad", "gpt-oss-120b"], ["Mistral", "https://api.mistral.ai/v1", "bad", "mistral-small-latest"], ["NVIDIA", "https://integrate.api.nvidia.com/v1", "nvapi-bad", "openai/gpt-oss-120b"], ["OpenAI", "https://api.openai.com/v1", "sk-proj-bad", "gpt-5-mini"], ["Claude", "https://api.anthropic.com/v1", "sk-ant-bad", "claude-haiku-5-5"], ["DeepSeek", "https://api.deepseek.com/v1", "bad", "deepseek-chat"]]) {
  const v = { name, base_url, api_key, model }, one = (x) => x.then((r) => Array.isArray(r) ? `${r.length} models: ${r.slice(0, 6).join(", ")}` : JSON.stringify(r), (e) => `${e.code} ${e.message}`);
  console.log(`## ${name}
  list: ${await one(listModels(p, base_url, api_key, name))}
  chat: ${await one(chat(p, [v], [{ role: "user", content: "hi" }], [], 1))}`);
}
