// ————————————————————————————————————————————————————————————————
// orchestratorcore.ts — the team orchestrator's pure cores, extracted
// VERBATIM from fraymus team/orchestrator.js. the interactive-question
// protocol (```question blocks — title plus 2-6 options or the question
// never happened), authorized-url extraction with provenance
// canonicalization, activity verb labeling, the complete team tool
// schema definitions as data-as-truth, and html-to-text condensation.
// the orchestrator class itself — db, sse, llm-bound — correctly
// stays runtime-side.
// ————————————————————————————————————————————————————————————————

// canonicalizeUrlForProvenance is native in reviewengine.ts — same extraction family
function canonicalizeUrlForProvenance(raw) {
  try {
    return new URL(String(raw || "").trim()).toString();
  } catch {
    return String(raw || "").trim();
  }
}

function splitQuestion(rawText) {
  const trimmed = String(rawText || "").trimEnd();
  const marker = "```question";
  const start = trimmed.lastIndexOf(marker);
  if (start === -1) return { text: String(rawText || ""), question: null };

  const afterMarker = trimmed.slice(start + marker.length);
  if (!afterMarker.endsWith("```")) return { text: String(rawText || ""), question: null };

  const jsonBody = afterMarker.slice(0, -3).trim();
  try {
    const parsed = JSON.parse(jsonBody);
    if (typeof parsed?.title !== "string" || !Array.isArray(parsed?.options)) {
      return { text: String(rawText || ""), question: null };
    }
    const options = parsed.options
      .slice(0, 6)
      .map((o) => (typeof o === "string" ? o.trim() : String(o)))
      .filter((o) => o.length > 0);
    if (options.length < 2) return { text: String(rawText || ""), question: null };
    return {
      text: trimmed.slice(0, start).trimEnd(),
      question: { title: parsed.title.trim(), options },
    };
  } catch {
    return { text: String(rawText || ""), question: null };
  }
}

function extractAuthorizedUrls(text = "") {
  const urls = new Set();
  const re = /https?:\/\/[^\s"'<>`]+/gi;
  for (const m of String(text || "").matchAll(re)) {
    const cleaned = m[0].replace(/[.,;:!?)'"\]]+$/g, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        urls.add(canonicalizeUrlForProvenance(parsed.toString()));
      }
    } catch {
      /* ignore invalid url tokens */
    }
  }
  return urls;
}

function toolLabel(name, detail = "") {
  const n = String(name || "").toLowerCase();
  let verb = `Using ${name}`;
  if (n === "fetch_url") verb = "Reading URL";
  else if (n === "batch_fetch_urls") verb = "Batch reading URLs";
  else if (n.includes("read") || n.includes("list")) verb = "Reading";
  else if (n.includes("write") || n.includes("memory")) verb = "Editing";
  else if (n.includes("delete")) verb = "Deleting";
  else if (n.includes("ask_agent")) verb = "Asking teammate";
  else if (n.includes("routine")) verb = "Scheduling";
  else if (n.includes("dispatch")) verb = "Dispatching";
  else if (n.includes("scan")) verb = "Scanning security";
  else if (n.includes("rights")) verb = "Checking rights";
  else if (n === "rea_inspect_artifact") verb = "REA inspecting";
  else if (n === "rea_byte_entropy") verb = "REA entropy";
  else if (n === "rea_analyze_javascript") verb = "REA JS analysis";
  else if (n === "rea_audit_release_exposure") verb = "REA exposure audit";

  const cleanDetail = String(detail || "").replace(/\s+/g, " ").trim().slice(0, 90);
  return cleanDetail ? `${verb}: ${cleanDetail}` : verb;
}

function buildTeamToolDefinitions({ enablePeerDelegation = true } = {}) {
  const tools = [
    {
      name: "update_memory",
      description: 'Update either persistent agent MEMORY.md ("agent") or shared USER.md ("user"). Never store secrets.',
      inputSchema: {
        type: "object",
        properties: {
          target: { type: "string", description: '"agent" or "user"' },
          content: { type: "string", description: "Complete updated Markdown contents." },
        },
        required: ["target", "content"],
      },
    },
    {
      name: "workspace_list",
      description: "List all files stored in shared /workspace.",
      inputSchema: { type: "object", properties: { reason: { type: "string" } } },
    },
    {
      name: "workspace_read",
      description: "Read a text/code/JSON/Markdown file inside /workspace.",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string" } },
        required: ["path"],
      },
    },
    {
      name: "workspace_write",
      description: "Create or update a file inside /workspace.",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string" }, content: { type: "string" } },
        required: ["path", "content"],
      },
    },
    {
      name: "workspace_delete",
      description: "Permanently delete a file inside /workspace. Subject to Auto-Review approval.",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string" } },
        required: ["path"],
      },
    },
    {
      name: "manage_routine",
      description: "List, add, pause, resume, or delete scheduled 5-field cron routines.",
      inputSchema: {
        type: "object",
        properties: {
          action: { type: "string", description: "list | add | pause | resume | delete" },
          id: { type: "string" },
          name: { type: "string" },
          cron: { type: "string" },
          instruction: { type: "string" },
        },
        required: ["action"],
      },
    },
    {
      name: "fetch_url",
      description: "Safely fetch a public HTTP/HTTPS URL through pinned-IP SSRF validation.",
      inputSchema: {
        type: "object",
        properties: { url: { type: "string" } },
        required: ["url"],
      },
    },
    {
      name: "batch_fetch_urls",
      description:
        "Fetch 1 to 5 public HTTP/HTTPS URLs in parallel via pinned-IP SSRF validation with partial-failure resilience and grounded 【index†source】 citations.",
      inputSchema: {
        type: "object",
        properties: {
          urls: {
            type: "array",
            items: { type: "string" },
            description: "1 to 5 public http(s) URLs to fetch in parallel.",
          },
        },
        required: ["urls"],
      },
    },
    {
      name: "external_dispatch",
      description: "Send an audited webhook payload using an encrypted Vault key name without exposing raw credentials.",
      inputSchema: {
        type: "object",
        properties: {
          destination: { type: "string" },
          payload_summary: { type: "string" },
          secret_key_name: { type: "string" },
        },
        required: ["destination", "payload_summary"],
      },
    },
    {
      name: "scan_security",
      description: "Run SVA v2.1 Privacy Membrane & exploit scan on text.",
      inputSchema: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
      },
    },
    {
      name: "check_rights_clearance",
      description: "Evaluate commercial rights, TTS licensing, and consent clearance.",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          commercial_use: { type: "boolean" },
        },
      },
    },
    {
      name: "rea_inspect_artifact",
      description: "REA (Reverse Engineer Anything): statically inspect a binary, archive, ASAR, SQLite, or JS file inside /workspace with SHA-256 & Evidence ID provenance.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", description: "Relative file path inside /workspace." },
        },
        required: ["path"],
      },
    },
    {
      name: "rea_byte_entropy",
      description: "REA: compute windowed Shannon byte entropy and high/low entropy ranges for a file inside /workspace.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", description: "Relative file path inside /workspace." },
          block_size: { type: "number", description: "Window size in bytes (default 4096)." },
        },
        required: ["path"],
      },
    },
    {
      name: "rea_analyze_javascript",
      description: "REA: analyze a JavaScript/Electron file, ASAR, or directory inside /workspace for imports, IPC channels, API origins, and source maps.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", description: "Relative file or directory path inside /workspace." },
        },
        required: ["path"],
      },
    },
    {
      name: "rea_audit_release_exposure",
      description: "REA: audit shipped files inside /workspace for redacted credential markers, Electron webPreferences flags, and source-map exposure.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", description: "Relative file or directory path inside /workspace." },
        },
        required: ["path"],
      },
    },
  ];

  if (enablePeerDelegation) {
    tools.push({
      name: "ask_agent",
      description: "Delegate a focused sub-task to another FRAYMUS teammate by slot name, slot_code, or ID.",
      inputSchema: {
        type: "object",
        properties: {
          target_agent: { type: "string" },
          message: { type: "string" },
        },
        required: ["target_agent", "message"],
      },
    });
  }

  return tools;
}

function htmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 12_000);
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function orchSplitQuestion(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return splitQuestion(String(o?.text ?? (typeof opts === "string" ? opts : "")));
}
export function orchExtractAuthorizedUrls(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, urls: [...extractAuthorizedUrls(String(o?.text ?? ""))] };
}
export function orchToolLabel(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, label: toolLabel(String(o?.name ?? ""), String(o?.detail ?? "")) };
}
export function orchToolDefinitions(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, tools: buildTeamToolDefinitions({ enablePeerDelegation: o?.enablePeerDelegation !== false }) };
}
export function orchHtmlToText(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, text: htmlToText(String(o?.html ?? (typeof opts === "string" ? opts : ""))) };
}
