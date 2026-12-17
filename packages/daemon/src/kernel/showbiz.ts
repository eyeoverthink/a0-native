// ————————————————————————————————————————————————————————————————
// showbiz.ts — showrunner dialogue parsing and discovery classification,
// extracted VERBATIM from fraymus-logic-agent: showrunnerStudio.js (the
// speaker/angle beat parser) and agencyFactoryHub.js (the discovery
// classifier — verbatim pain quotes, category arithmetic — C-level
// business development machinery). the db writes, id generation, and
// timestamps stay exogenous; the parsing and classification are pure.
// ————————————————————————————————————————————————————————————————

const SAMPLE_DIALOGUE_SCRIPT = `VAUGHN: Bruiser, tell me you didn't touch my old 2010 laptop in the attic.
BRUISER: Relax, Vaughn. I optimized your square footage and sold it on Tuesday.
VAUGHN: You sold a laptop with forty Bitcoin on it just to declutter the room?!
BRUISER: A tidy studio reduces cortisol by thirty percent. You are welcome.`;

function parseDialogueScript(scriptText = SAMPLE_DIALOGUE_SCRIPT) {
  const lines = String(scriptText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const beats = [];
  const angles = [
    "wide two-shot establishing the room and both characters",
    "expressive medium close-up on the speaking character",
    "over-the-shoulder reverse angle focused on the replying character",
    "tight comic reaction close-up with lively facial expression",
  ];

  for (const raw of lines) {
    const m = raw.match(/^([A-Za-z0-9 _-]{2,24})\s*:\s*(.+)$/);
    const speaker = (m ? m[1] : "VAUGHN").trim().toUpperCase();
    const line = (m ? m[2] : raw).trim();
    if (!line) continue;
    beats.push({
      index: beats.length + 1,
      speaker,
      line,
      angle: angles[beats.length % angles.length],
    });
    if (beats.length >= 8) break;
  }

  if (beats.length === 0) {
    return parseDialogueScript(SAMPLE_DIALOGUE_SCRIPT);
  }
  return beats;
}

function classifyDiscoveryOpportunity(notes = "") {
  const lower = String(notes || "").toLowerCase();
  const categories = [];
  if (/\b(app|website|portal|dashboard|mobile|saas|product|mvp|build\s+an?\s+app)\b/.test(lower)) {
    categories.push({ code: "A", label: "Application Idea (OwnStack Build)" });
  }
  if (/\b(learn|train|workshop|team|teach|how\s+to|course|student|campus|understand)\b/.test(lower)) {
    categories.push({ code: "B", label: "Learning Agentic Tools (Training)" });
  }
  if (/\b(automate|workflow|agent|leads|crm|invoice|email|support|video|content|marketing|pipeline|business)\b/.test(lower)) {
    categories.push({ code: "C", label: "Custom Agentic Build for Business" });
  }
  if (categories.length === 0) {
    categories.push({ code: "C", label: "Custom Agentic Build for Business" });
  }

  // Extract up to 3 verbatim pain-point sentences directly from client text
  const sentences = String(notes || "")
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);
  const painQuotes = sentences
    .filter((s) => /\b(slow|manual|expensive|stuck|waste|hours|tired|paying|broken|scattered|hard|need|want|problem|pain|losing)\b/i.test(s))
    .slice(0, 3);
  const quotes = painQuotes.length ? painQuotes : sentences.slice(0, 2);

  return {
    categories,
    verbatim_pain_quotes: quotes,
    recommended_next_step: `15-min Sovereign Discovery Consult: walk through ${quotes.length} quoted pain points and demo a $0-cloud FRAYMUS prototype.`,
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function parseDialogue(opts: unknown): unknown {
  const o = opts as any;
  const text = typeof opts === "string" ? opts : (o?.script ?? "");
  return { ok: true, beats: parseDialogueScript(text || undefined) };
}
export function classifyDiscovery(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return classifyDiscoveryOpportunity(String(o.notes ?? ""));
}
