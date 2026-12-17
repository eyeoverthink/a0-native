// ————————————————————————————————————————————————————————————————
// showcasecompiler.ts — the public showcase html compiler, extracted
// from fraymus media/apexCockpitEngine.js and restructured per lattice
// doctrine: what the original read from db and filesystem — the owner
// passport, creator context, emissions state, reaction renders, the
// video-exists probe — arrives as INPUTS. what remains is 200+ lines
// of pure template compilation: escape discipline on every interpolation,
// conditional card composition, the featured-video precedence cascade.
// ————————————————————————————————————————————————————————————————

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function compileShowcaseHtml({
  passport,
  creatorCtx = {},
  emissions = null,
  reactions = [],
  reactionVideoExists = () => false,
  origin = "http://127.0.0.1:3002",
} = {}) {
  // doctrine restructure: what the original read from db arrives as inputs

  const imports = creatorCtx.imports || [];
  const latestBench = creatorCtx.benchmarks?.[0] || null;
  const premieres = creatorCtx.premieres || [];
  const latestPrem = premieres[0] || null;
  const latestReaction = reactions.find((r) => r.video_url && reactionVideoExists(r.video_url)) || null;

  const featuredVideoUrl = latestReaction?.video_url || latestBench?.stages?.nle_sizzle?.video_url || imports[0]?.video_url || "";
  const featuredTitle = latestReaction
    ? `${latestReaction.title} (Split-Screen Reaction)`
    : latestBench?.stages?.nle_sizzle
      ? "Eyeoverthink® Real-Footage Multi-Track NLE Sizzle Reel"
      : "Eyeoverthink® Sovereign Local Studio Showcase";

  const merch = latestBench?.stages?.physical_merch || null;
  const retro = latestBench?.stages?.retro_2bit || null;
  const nle = latestBench?.stages?.nle_sizzle || null;
  const viral = latestBench?.stages?.viral_shorts || null;

  const premiereCards = premieres.slice(0, 3).map((p) => `
    <div class="prem-card">
      ${p.top_thumbnail_url ? `<img src="${escHtml(p.top_thumbnail_url)}" alt="${escHtml(p.title)}" class="prem-thumb" />` : ""}
      <div class="prem-body">
        <div class="prem-head">
          <strong>${escHtml(p.title)}</strong>
          <span class="pill pill-green">${escHtml(p.files_verified)}/${escHtml(p.files_total)} SHA-256 ✓</span>
        </div>
        <div class="pill-row">
          ${(p.dub_languages || []).map((l) => `<span class="pill">${escHtml(l.flag || l.code.toUpperCase())} · ${escHtml(l.lufs)} LUFS</span>`).join("")}
          <span class="pill pill-amber">CTR ${escHtml(p.top_predicted_ctr)}%</span>
        </div>
        <div class="prem-actions">
          <a class="btn btn-violet" href="${escHtml(p.premiere_url)}">Enter Multilingual Theater →</a>
          ${p.release_zip_url ? `<a class="btn btn-ghost" href="${escHtml(p.release_zip_url)}" download>Release .zip</a>` : ""}
        </div>
      </div>
    </div>
  `).join("");

  const catalogCards = imports.slice(0, 6).map((item) => `
    <div class="vault-card">
      <img src="${escHtml(item.portrait_url || item.frame_url)}" alt="${escHtml(item.title)}" class="vault-img" />
      <div class="vault-body">
        <div class="vault-title">${escHtml(item.title)}</div>
        <div class="vault-meta">${escHtml(item.category)} · ${escHtml(item.width)}×${escHtml(item.height)} · ${escHtml(item.duration_sec)}s</div>
        ${item.transcript_excerpt ? `<p class="quote"><span>[${escHtml(item.transcript_engine || "STT")}]</span> “${escHtml(item.transcript_excerpt)}”</p>` : ""}
        <div class="vault-links">
          <a href="${escHtml(item.video_url)}" target="_blank" rel="noreferrer">▶ Master MP4</a>
          <a href="${escHtml(item.voice_mp3_url)}" target="_blank" rel="noreferrer">♪ ${escHtml(item.voice_duration_sec)}s Voice</a>
          ${item.vtt_url ? `<a href="${escHtml(item.vtt_url)}" target="_blank" rel="noreferrer">CC .vtt</a>` : ""}
        </div>
      </div>
    </div>
  `).join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escHtml(passport.brand)} · Sovereign AI Creator Showcase & Portfolio</title>
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escHtml(passport.brand)} — Sovereign AI Creator Showcase" />
  <meta property="og:description" content="Locally produced AI cinema, live coding, acoustic vocals, multilingual screening rooms, and physical 3D merch signed by ${escHtml(passport.agency_fx_id)}." />
  ${featuredVideoUrl ? `<meta property="og:video" content="${escHtml(featuredVideoUrl)}" />` : ""}
  <meta name="twitter:card" content="summary_large_image" />
  <style>
    * { box-sizing: border-box; }
    :root { --bg:#070911; --panel:#0d111e; --border:#1f2740; --text:#f3f5fa; --muted:#94a3b8; --emerald:#10b981; --amber:#f59e0b; --violet:#8b5cf6; --cyan:#38bdf8; }
    body { margin:0; font-family:'Inter',system-ui,-apple-system,Segoe UI,sans-serif; background:radial-gradient(120% 80% at 0% 0%,rgba(139,92,246,0.18) 0%,transparent 55%),radial-gradient(90% 70% at 100% 0%,rgba(245,158,11,0.13) 0%,transparent 50%),var(--bg); color:var(--text); min-height:100vh; }
    .wrap { max-width:1260px; margin:0 auto; padding:28px 20px 64px; }
    .hero { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:18px; border-bottom:1px solid var(--border); padding-bottom:22px; margin-bottom:24px; }
    .eyebrow { display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:11px; font-weight:800; letter-spacing:0.12em; text-transform:uppercase; color:#fcd34d; }
    .gt { background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.45); padding:2px 7px; border-radius:6px; font-family:ui-monospace,monospace; font-size:10px; }
    h1 { margin:8px 0 6px; font-size:32px; letter-spacing:-0.025em; line-height:1.12; }
    .sub { color:var(--muted); font-size:14px; max-width:680px; margin:0; line-height:1.55; }
    .pill-row { display:flex; flex-wrap:wrap; gap:7px; margin-top:12px; }
    .pill { display:inline-flex; align-items:center; gap:5px; font-size:11px; font-family:ui-monospace,monospace; padding:4px 10px; border-radius:999px; border:1px solid var(--border); background:#111629; color:#cbd5e1; }
    .pill-green { border-color:rgba(16,185,129,0.45); background:rgba(16,185,129,0.13); color:#6ee7b7; }
    .pill-amber { border-color:rgba(245,158,11,0.45); background:rgba(245,158,11,0.13); color:#fcd34d; }
    .pill-violet { border-color:rgba(139,92,246,0.45); background:rgba(139,92,246,0.16); color:#ddd6fe; }
    .actions { display:flex; flex-wrap:wrap; gap:9px; }
    .btn { display:inline-flex; align-items:center; gap:7px; padding:10px 15px; border-radius:10px; font-size:13px; font-weight:700; text-decoration:none; border:1px solid transparent; transition:transform .12s ease,opacity .12s ease; }
    .btn:hover { opacity:0.93; transform:translateY(-1px); }
    .btn-primary { background:linear-gradient(135deg,#10b981,#059669); color:#022c22; }
    .btn-violet { background:linear-gradient(135deg,#8b5cf6,#6366f1); color:#fff; }
    .btn-ghost { background:#111629; border-color:var(--border); color:var(--text); }
    .grid-top { display:grid; grid-template-columns:minmax(0,1.45fr) minmax(320px,1fr); gap:18px; margin-bottom:22px; }
    @media (max-width:920px) { .grid-top { grid-template-columns:1fr; } }
    .card { background:rgba(13,17,30,0.92); border:1px solid var(--border); border-radius:16px; padding:18px; box-shadow:0 12px 32px rgba(0,0,0,0.34); }
    .card h2 { margin:0 0 12px; font-size:15px; display:flex; align-items:center; justify-content:space-between; gap:8px; }
    video.stage { width:100%; aspect-ratio:16/9; border-radius:12px; background:#02040a; border:1px solid var(--border); display:block; }
    .prem-card { background:#090d1a; border:1px solid rgba(139,92,246,0.35); border-radius:12px; padding:12px; display:flex; flex-direction:column; gap:10px; margin-bottom:10px; }
    .prem-thumb { width:100%; aspect-ratio:16/9; object-fit:cover; border-radius:9px; border:1px solid var(--border); }
    .prem-head { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:13px; }
    .prem-actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:4px; }
    .grid-4 { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:14px; margin-bottom:22px; }
    .prod-card { background:rgba(13,17,30,0.92); border:1px solid var(--border); border-radius:14px; padding:14px; display:flex; flex-direction:column; gap:8px; }
    .prod-card video, .prod-card img { width:100%; height:156px; object-fit:cover; border-radius:9px; background:#000; border:1px solid var(--border); }
    .prod-head { display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:13px; font-weight:700; }
    .prod-links { display:flex; flex-wrap:wrap; gap:10px; font-size:11px; font-family:ui-monospace,monospace; }
    .prod-links a { color:var(--cyan); text-decoration:none; }
    .prod-links a:hover { text-decoration:underline; }
    .grid-3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(310px,1fr)); gap:14px; }
    .vault-card { background:#090d1a; border:1px solid var(--border); border-radius:13px; padding:12px; display:flex; gap:12px; align-items:flex-start; }
    .vault-img { width:104px; height:68px; object-fit:cover; border-radius:8px; border:1px solid var(--border); flex-shrink:0; background:#000; }
    .vault-body { min-width:0; flex:1; }
    .vault-title { font-size:13px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .vault-meta { font-size:11px; font-family:ui-monospace,monospace; color:var(--muted); margin-top:2px; }
    .quote { font-size:11px; color:#cbd5e1; margin:6px 0; line-height:1.4; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
    .quote span { color:#6ee7b7; font-family:ui-monospace,monospace; margin-right:4px; }
    .vault-links { display:flex; flex-wrap:wrap; gap:10px; font-size:11px; font-family:ui-monospace,monospace; margin-top:6px; }
    .vault-links a { color:#a78bfa; text-decoration:none; }
    .vault-links a:hover { text-decoration:underline; }
    footer { margin-top:34px; padding-top:16px; border-top:1px solid var(--border); display:flex; flex-wrap:wrap; justify-content:space-between; gap:10px; font-size:11px; font-family:ui-monospace,monospace; color:var(--muted); }
    footer a { color:var(--cyan); text-decoration:none; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div>
        <div class="eyebrow"><span class="gt">FRAYMUS GT · v8.3</span> SOVEREIGN CREATOR SHOWCASE &amp; PORTFOLIO</div>
        <h1>${escHtml(passport.brand)} — ${escHtml(passport.owner_name)}</h1>
        <p class="sub">100% locally produced AI cinema, live coding, acoustic vocals, multilingual screening rooms, and physical 3D-printable merch — built with zero cloud lock-in and cryptographically signed by <strong>${escHtml(passport.agency_fx_id)}</strong>.</p>
        <div class="pill-row">
          <span class="pill pill-green">✓ ED25519 VERIFIED (${escHtml(passport.agency_fx_id)})</span>
          <span class="pill pill-green">EMISSIONS: ${emissions ? `${emissions.passed_count}/${emissions.total_checks} PASS ✓` : "STREET LEGAL ✓"}</span>
          <span class="pill pill-amber">${escHtml(passport.studio_count)} SOVEREIGN STUDIOS</span>
          <span class="pill pill-violet">${escHtml(passport.handle)} · $0 CLOUD LOCK-IN</span>
        </div>
      </div>
      <div class="actions">
        <a class="btn btn-primary" href="/intake?src=showcase">Book Free 15-Min Consult →</a>
        ${latestPrem ? `<a class="btn btn-violet" href="${escHtml(latestPrem.premiere_url)}">Enter Live Premiere Theater</a>` : ""}
      </div>
    </header>

    <section class="grid-top">
      <div class="card">
        <h2>
          <span>Featured Local Production</span>
          <span class="pill pill-amber">HTTP 206 Streaming</span>
        </h2>
        ${featuredVideoUrl ? `<video class="stage" src="${escHtml(featuredVideoUrl)}" controls playsinline></video>` : `<div style="padding:40px;text-align:center;color:var(--muted);">Render a production in FRAYMUS Studio to feature it here.</div>`}
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;font-size:12px;">
          <strong>${escHtml(featuredTitle)}</strong>
          ${featuredVideoUrl ? `<a href="${escHtml(featuredVideoUrl)}" download style="color:var(--emerald);font-family:ui-monospace,monospace;text-decoration:none;">⬇ Download Master MP4</a>` : ""}
        </div>
      </div>

      <div class="card">
        <h2>
          <span>Live Multilingual Screening Rooms</span>
          <span class="pill pill-green">${premieres.length} Live</span>
        </h2>
        ${premiereCards || `<p style="color:var(--muted);font-size:13px;">Publish a Global Premiere from Creator Vault or Launch Empire to feature it here.</p>`}
      </div>
    </section>

    <section class="grid-4">
      ${nle ? `
        <div class="prod-card">
          <div class="prod-head"><span>Multi-Track NLE Sizzle Reel</span><span class="pill">${escHtml(nle.duration_sec)}s</span></div>
          <video src="${escHtml(nle.video_url)}" controls playsinline preload="metadata"></video>
          <div class="prod-links"><a href="${escHtml(nle.zip_url)}" download>⬇ Master Kit .zip</a></div>
        </div>` : ""}
      ${viral ? `
        <div class="prod-card">
          <div class="prod-head"><span>Viral 9:16 Shorts Drop</span><span class="pill pill-green">Hook ${escHtml(viral.top_hook_score)}/100</span></div>
          <video src="${escHtml(viral.top_clip_url)}" controls playsinline preload="metadata" style="object-fit:contain;"></video>
          <div class="prod-links"><a href="${escHtml(viral.zip_url)}" download>⬇ Viral Pack .zip</a></div>
        </div>` : ""}
      ${merch ? `
        <div class="prod-card">
          <div class="prod-head"><span>Physical Merch &amp; 3D .STL</span><span class="pill pill-amber">${escHtml(merch.stl_kb)} KB STL</span></div>
          <img src="${escHtml(merch.warhol_url)}" alt="Warhol 4-Panel Merch" style="object-fit:contain;" />
          <div class="prod-links">
            <a href="${escHtml(merch.vinyl_svg_url)}" download>Vinyl .svg</a>
            <a href="${escHtml(merch.htv_png_url)}" download>Mirrored HTV</a>
            <a href="${escHtml(merch.stl_url)}" download>3D Relief .stl</a>
            <a href="${escHtml(merch.zip_url)}" download>All .zip</a>
          </div>
        </div>` : ""}
      ${retro ? `
        <div class="prod-card">
          <div class="prod-head"><span>2-Bit Game Boy Edition</span><span class="pill pill-green">4-Shade LCD</span></div>
          <video src="${escHtml(retro.video_url)}" controls playsinline preload="metadata"></video>
          <div class="prod-links">
            <a href="${escHtml(retro.ai_tools_log_url)}" target="_blank" rel="noreferrer">ai_tools_log.txt</a>
            <a href="${escHtml(retro.zip_url)}" download>⬇ Retro Kit .zip</a>
          </div>
        </div>` : ""}
    </section>

    <section class="card">
      <h2>
        <span>Verified ${escHtml(passport.handle)} Creator Vault &amp; Local Whisper Transcripts</span>
        <span class="pill">${imports.length} Ingested Videos</span>
      </h2>
      <div class="grid-3">
        ${catalogCards || `<p style="color:var(--muted);font-size:13px;">Import videos from Creator Vault to display them here.</p>`}
      </div>
    </section>

    <footer>
      <span>${escHtml(passport.brand)} · ${escHtml(passport.owner_name)} · Ed25519 Key: ${escHtml(passport.ed25519_fingerprint)}</span>
      <span><a href="/intake">Book Consult (/intake)</a> · Verified with Ed25519 &amp; SHA-256</span>
    </footer>
  </div>
</body>
</html>`;
}


// ———————————————————————————— the lattice surface ————————————————————————————
export function showcaseHtml(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const html = compileShowcaseHtml({
    passport: o?.passport ?? {},
    creatorCtx: o?.creatorCtx ?? {},
    emissions: o?.emissions ?? null,
    reactions: Array.isArray(o?.reactions) ? o.reactions : [],
    reactionVideoExists: typeof o?.reactionVideoExists === "function" ? o.reactionVideoExists : () => Boolean(o?.videoExists),
    origin: String(o?.origin ?? "http://127.0.0.1:3002"),
  });
  return { ok: true, html };
}
