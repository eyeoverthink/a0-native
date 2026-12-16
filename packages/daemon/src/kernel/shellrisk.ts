// shellrisk.ts — adversarial shell risk classification.
// doctrine absorbed from kwant's shell_risk.rs (3366 lines of battle-tested
// lexer) and sized honestly: where this classifier cannot reach certainty,
// it classifies MORE dangerous, never less. the laws:
//
// 1. a command is only as safe as its most dangerous component — pipes,
//    chains, and redirects are walked, not regexed
// 2. the allowlist fails closed — unparseable means irreversible, ambiguity
//    means irreversible, nesting we refuse to read means irreversible
// 3. dual-use programs are never allowlisted: find (-exec), sed (-i),
//    sort (-o), xargs, awk — they run programs or write files through options
// 4. shells invoking shells are always irreversible: sh/bash -c, eval,
//    backticks, $(...) — we do not evaluate what we cannot see
// 5. redirect targets confine like writes: inside scope is write-class,
//    outside scope is irreversible — paths are adversarial objects
// 6. VAR= prefixes, sudo, and wrapper programs escalate — the wrapper
//    does not launder the wrapped
//
// effect ladder: read (observation only) / write (in-scope mutation by
// allowlisted simple tools) / irreversible (everything else — the operator's).

import type { EffectClass } from "./permissions.ts";
import { insideScope } from "./permissions.ts";
import { resolve as resolvePath, isAbsolute } from "node:path";

export interface ShellVerdict {
  effect: EffectClass;
  reason: string;
}

// ———————————————————————————— the lexer ————————————————————————————
// minimal honest shell lexing: quotes, escapes, composition operators,
// redirects. NOT a full shell grammar — and that is the point: anything
// this lexer cannot fully account for escalates. silence is not safety.

interface Segment {
  words: string[];
  redirects: { op: string; target: string }[];
}

// returns null when the command contains anything we refuse to reason about
function lex(command: string): Segment[] | null {
  const segments: Segment[] = [];
  let words: string[] = [];
  let redirects: { op: string; target: string }[] = [];
  let cur = "";
  let quote: "'" | '"' | null = null;
  let i = 0;
  const flushWord = () => {
    if (cur.length) {
      words.push(cur);
      cur = "";
    }
  };
  const flushSegment = () => {
    flushWord();
    if (words.length || redirects.length) segments.push({ words, redirects });
    words = [];
    redirects = [];
  };
  while (i < command.length) {
    const ch = command[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else cur += ch;
      i++;
      continue;
    }
    if (quote === '"') {
      if (ch === '"') quote = null;
      else if (ch === "\\" && i + 1 < command.length && '"\\$`'.includes(command[i + 1])) {
        // inside double quotes only these escapes are real — but $ and ` mean
        // evaluation we cannot see. refuse rather than guess.
        if (command[i + 1] === "$" || command[i + 1] === "`") return null;
        cur += command[i + 1];
        i += 2;
      } else if (ch === "$" || ch === "`") {
        return null; // command substitution or expansion inside quotes — unseen execution
      } else cur += ch;
      i++;
      continue;
    }
    // unquoted
    if (ch === "\\") {
      if (i + 1 >= command.length) return null;
      cur += command[i + 1];
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch as "'" | '"';
      i++;
      continue;
    }
    if (ch === "`" || ch === "$") return null; // substitution anywhere — refuse
    if (ch === "|" || ch === ";" ) {
      // consume && or || pairs as single separators
      flushSegment();
      i++;
      if (command[i] === ch || (ch === ";" && command[i] === ";")) i++;
      if (ch === "|" && command[i] === "&") i++;
      continue;
    }
    if (ch === "&") {
      flushSegment();
      i++;
      if (command[i] === "&") i++;
      continue;
    }
    if (ch === ">" || ch === "<") {
      flushWord();
      let op = ch;
      i++;
      if (command[i] === ch || command[i] === "&" || (ch === ">" && command[i] === "|")) {
        op += command[i];
        i++;
      }
      // fd juggling like 2>&1 — target is a digit or &, not a path
      while (command[i] === " ") i++;
      let target = "";
      while (i < command.length && !" \t|;&<>".includes(command[i])) {
        if (command[i] === "$" || command[i] === "`") return null;
        target += command[i];
        i++;
      }
      if (!target) return null;
      redirects.push({ op, target });
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\n") {
      flushWord();
      i++;
      continue;
    }
    if (ch === "#" && cur === "" ) {
      // comment to end of line — shell semantics
      while (i < command.length && command[i] !== "\n") i++;
      continue;
    }
    if (ch === "(" || ch === ")" || ch === "{" || ch === "}") return null; // subshells/grouping — unseen composition
    cur += ch;
    i++;
  }
  if (quote) return null; // unterminated quote — malformed means unreadable
  flushSegment();
  return segments.filter((s) => s.words.length || s.redirects.length);
}

// ———————————————————————————— the program classifications ————————————————————————————

// programs that only read and print — chosen because NO option of theirs
// writes a file or runs another program. sort is absent (-o writes).
// uniq absent (output file). tree absent (-o). find absent (-exec/-delete).
// sed absent (-i). awk absent (system()). xargs absent (runs programs).
const READS_ONLY = new Set([
  "ls", "cat", "head", "tail", "wc", "echo", "printf", "true", "false", "pwd", "diff", "cmp", "cut", "tr", "file",
  "stat", "du", "basename", "dirname", "realpath", "readlink", "which", "date", "test", "[", "nl", "rev", "tac", "strings",
  "md5sum", "sha1sum", "sha256sum", "sha512sum", "jq", "grep", "egrep", "fgrep", "rg", "env", "uname", "whoami", "hostname",
  "node", // careful — see the node special-case below
  // windows cmd read-only builtins
  "dir", "type", "findstr", "where", "ver", "vol",
]);

// git: only these subcommands only read the repository, and only with no
// output-writing or program-running options
const GIT_READS = new Set([
  "status", "diff", "log", "show", "rev-parse", "blame", "ls-files", "grep", "describe", "shortlog", "cat-file", "rev-list",
  "merge-base", "show-ref", "ls-tree", "diff-tree", "name-rev", "branch", "tag", "remote",
]);
const GIT_READS_WRITEISH_OPTIONS = /^(-o|--output|--exec| GIT)/;
const GIT_READS_BRANCH_WRITE = new Set(["branch", "tag"]); // bare listing only — any extra args mutate

// simple in-scope mutation tools — the write class. rm is NOT here and never
// will be: deletion is irreversible by nature, the operator owns it.
const WRITES_SIMPLE = new Set(["mkdir", "touch", "cp", "mv", "tee", "rmdir"]);

// shells and evaluators — invoking them is always irreversible
const SHELLS = new Set(["sh", "bash", "zsh", "fish", "dash", "ash", "ksh", "csh", "tcsh", "eval", "exec", "source", ".", "cmd", "powershell", "pwsh", "python", "python3", "perl", "ruby", "php", "node", "deno", "bun"]);

// wrappers that launder what they wrap — refuse to read through them
const WRAPPERS = new Set(["sudo", "doas", "xargs", "nice", "ionice", "timeout", "nohup", "watch", "parallel", "busybox", "env"]);

// package managers — they download and RUN code. kwant's law: adding asks.
const PACKAGE_MANAGERS = new Set(["npm", "npx", "pnpm", "pnpx", "yarn", "bun", "pip", "pip3", "pipx", "cargo", "gem", "composer", "brew", "apt", "apt-get", "winget", "choco", "scoop"]);

function baseProgram(word: string): string {
  const base = word.replace(/\\/g, "/").split("/").pop() || word;
  return base.replace(/\.(exe|bat|cmd|com|sh)$/i, "").toLowerCase();
}

function looksLikePath(word: string): boolean {
  return word.includes("/") || word.includes("\\") || word.startsWith(".") || /^[A-Za-z]:/.test(word);
}

function resolveInScope(root: string, p: string, cwd: string): boolean {
  const abs = isAbsolute(p) ? p : resolvePath(cwd || root, p);
  return insideScope(root, abs);
}

// ———————————————————————————— the classifier ————————————————————————————

export function classifyShell(command: string, projectRoot: string): ShellVerdict {
  const trimmed = command.trim();
  if (!trimmed) return { effect: "irreversible", reason: "empty command — nothing to verify" };

  const segments = lex(trimmed);
  if (!segments) {
    return { effect: "irreversible", reason: "contains substitution, expansion, or composition this classifier refuses to read — what cannot be seen cannot be permitted" };
  }
  if (!segments.length) return { effect: "irreversible", reason: "unparseable — fails closed" };

  let worst: EffectClass = "read";
  const reasons: string[] = [];
  const escalate = (to: EffectClass, why: string) => {
    const rank = { read: 0, write: 1, irreversible: 2 };
    if (rank[to] > rank[worst]) worst = to;
    if (why) reasons.push(why);
  };

  for (const seg of segments) {
    if (!seg.words.length) {
      // a bare redirect still writes
      for (const rd of seg.redirects) classifyRedirect(rd, "write target with no command", escalate, projectRoot);
      continue;
    }
    // VAR= prefixes: environment mutation laundering — kwant asks, so do we
    let words = [...seg.words];
    if (/^\w+=/.test(words[0]) && !words[0].includes("/")) {
      escalate("irreversible", `'${words[0].split("=")[0]}=…' prefix — environment mutation is composition we do not read through`);
      continue;
    }
    const program = baseProgram(words[0]);

    if (SHELLS.has(program) && program !== "node") {
      escalate("irreversible", `'${program}' executes arbitrary code — shells invoking shells are never allowlisted`);
      continue;
    }
    if (program === "node" || words[0] === "node") {
      // node -e/--eval is arbitrary execution; bare node script.js is too —
      // scripts are programs. node is never a read.
      escalate("irreversible", `'node' executes programs — never allowlisted as a shell command`);
      continue;
    }
    if (WRAPPERS.has(program)) {
      escalate("irreversible", `'${program}' wraps and runs another program — the wrapper does not launder the wrapped`);
      continue;
    }
    if (PACKAGE_MANAGERS.has(program)) {
      // kwant's law: package operations download and run code — but pure
      // version/list reads are observation. conservative: only bare -v/--version/list reads pass.
      const sub = words[1] || "";
      if (/^(-v|--version|-V)$/.test(sub) && words.length === 2) {
        escalate("read", `'${program} --version' prints a version`);
      } else if (/^(list|ls|outdated|view|info|search)$/.test(sub) && !words.slice(2).some((w) => w.startsWith("-g"))) {
        escalate("read", `'${program} ${sub}' only reads`);
      } else {
        escalate("irreversible", `'${program} ${sub || "…"}' — package managers download and run code; even 'run' asks because it looks like install`);
      }
      continue;
    }
    if (program === "git") {
      const sub = words[1] || "";
      if (!GIT_READS.has(sub)) {
        escalate("irreversible", `'git ${sub || "…"}' is not a read-only subcommand — repository mutation and network operations are the operator's`);
      } else if (GIT_READS_WRITEISH_OPTIONS.test(words.slice(2).join(" "))) {
        escalate("irreversible", `'git ${sub}' with output/exec options writes or runs`);
      } else if (GIT_READS_BRANCH_WRITE.has(sub) && words.length > 2) {
        escalate("irreversible", `'git ${sub}' with arguments mutates the repository`);
      } else {
        escalate("read", `'git ${sub}' only reads the repository`);
      }
      continue;
    }
    if (READS_ONLY.has(program) && !looksLikePath(words[0])) {
      // reads-only program — but its arguments can still read sensitive paths.
      // reading is observation: allowed in any scope (the permission law says
      // reads are free), EXCEPT reads targeting outside-scope credential-ish
      // paths escalate to irreversible — secrets are not observation.
      for (const arg of words.slice(1)) {
        if (looksLikePath(arg) && !arg.startsWith("-")) {
          if (/\.env|id_rsa|id_ed25519|\.pem$|\.key$|\.ssh|\.aws|\.gnupg|keychain|credential/i.test(arg)) {
            escalate("irreversible", `'${arg}' names credential material — secrets are never observation`);
          }
        }
      }
      // note: reads stay reads — but redirect targets below can escalate
    } else if (WRITES_SIMPLE.has(program)) {
      // in-scope mutation only: for these simple tools every non-option
      // argument is a path, and every one must resolve inside the scope
      const paths = words.slice(1).filter((w) => !w.startsWith("-"));
      let allIn = paths.length > 0;
      for (const p of paths) {
        if (!resolveInScope(projectRoot, p, projectRoot)) {
          allIn = false;
          escalate("irreversible", `'${program} ${p}' reaches outside the project scope — the boundary is real`);
        }
      }
      if (allIn) escalate("write", `'${program}' mutates inside the project scope only`);
      else if (!paths.length) escalate("irreversible", `'${program}' with no clear target — refuse to reason`);
    } else if (program === "cd") {
      escalate("read", "cd changes only the shell's own position");
    } else {
      escalate("irreversible", `'${program}' is not on the allowlist — unknown programs are irreversible, not "probably fine"`);
      continue;
    }

    // redirects of this segment
    for (const rd of seg.redirects) classifyRedirect(rd, program, escalate, projectRoot);
  }

  const effect = worst;
  const reason =
    effect === "read"
      ? reasons.find((r) => r) || "reads and prints only — observation harms nothing"
      : effect === "write"
        ? reasons[reasons.length - 1] || "in-scope mutation by allowlisted simple tools"
        : reasons[0] || "not provably safe — the operator owns the doubt";
  return { effect, reason };
}

function classifyRedirect(
  rd: { op: string; target: string },
  program: string,
  escalate: (to: EffectClass, why: string) => void,
  projectRoot: string,
) {
  if (!rd.op.startsWith(">")) {
    // input redirects are reads
    if (/\.env|id_rsa|\.pem$|\.ssh|credential/i.test(rd.target)) {
      escalate("irreversible", `input redirect reads credential material '${rd.target}'`);
    }
    return;
  }
  if (rd.target === "/dev/null" || rd.target === "NUL" || /^\d$/.test(rd.target) || rd.target === "&1" || rd.target === "&2") return;
  // fd duplication like 2>&1 lexes as target '&1'-ish — handled above
  if (!resolveInScope(projectRoot, rd.target, projectRoot)) {
    escalate("irreversible", `output redirect writes '${rd.target}' outside the project scope`);
  } else {
    escalate("write", `output redirect writes '${rd.target}' inside the project scope`);
  }
}
