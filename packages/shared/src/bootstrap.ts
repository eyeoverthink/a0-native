// bootstrap.ts — the ~/.agent bootstrapper: first-run materialization of the
// transparent layer. copies defaults into the operator's home, never overwrites
// existing operator edits (their customizations are sacred), reports exactly
// what it did. plain files in, plain files out — inspect everything.

import { existsSync, mkdirSync, copyFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULTS = join(here, "../../../defaults");

export interface BootReport {
  home: string;
  created: string[];
  preserved: string[];
  directories: string[];
}

export function bootstrap(targetHome?: string): BootReport {
  const home = targetHome || join(homedir(), ".agent");
  const report: BootReport = { home, created: [], preserved: [], directories: [] };

  const ensureDir = (rel: string) => {
    const abs = join(home, rel);
    if (!existsSync(abs)) {
      mkdirSync(abs, { recursive: true });
      report.directories.push(rel);
    }
  };

  // the transparent layer's shape
  for (const dir of ["", "prompts", "profiles", "skills", "plugins", "snapshots", "projects", "memory"]) {
    ensureDir(dir);
  }

  const copyTree = (relDir: string) => {
    const srcDir = join(DEFAULTS, relDir);
    if (!existsSync(srcDir)) return;
    for (const entry of readdirSync(srcDir)) {
      const src = join(srcDir, entry);
      if (!statSync(src).isFile()) continue;
      const dest = join(home, relDir, entry);
      if (existsSync(dest)) {
        report.preserved.push(join(relDir, entry)); // operator edits win — always
      } else {
        copyFileSync(src, dest);
        report.created.push(join(relDir, entry));
      }
    }
  };

  copyTree(""); // config.toml lives at the root
  copyTree("prompts");
  copyTree("profiles");
  copyTree("skills");

  return report;
}

// run directly: node packages/shared/src/bootstrap.ts
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const report = bootstrap();
  console.log(`A0-Native bootstrap: ${report.home}`);
  console.log(`  created:    ${report.created.length ? report.created.join(", ") : "(nothing — already present)"}`);
  console.log(`  preserved:  ${report.preserved.length ? report.preserved.join(", ") : "(none)"}`);
  console.log(`  directories: ${report.directories.length ? report.directories.join(", ") : "(all present)"}`);
}
