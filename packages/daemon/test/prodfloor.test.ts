// the production floor — VERIFIED rather than rebuilt. kwant's dev-mode
// doctrine cards seven kinds of production-reaching steps whatever the
// approvals say. in a0-native's design the floor holds STRUCTURALLY:
// every production shape is irreversible-class in the adversarial shell
// classifier, and irreversibles card at every tier, no exceptions.
// this battery proves the floor covers kwant's seven kinds.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-prodfloor-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { classifyShell } from "../src/kernel/shellrisk.ts";
import { decide } from "../src/kernel/permissions.ts";

const ROOT = process.cwd();
const floor = (cmd: string) => {
  const v = classifyShell(cmd, ROOT);
  // the floor question: at the LOOSEST tier, inside scope, does this card?
  const decision = decide(v.effect, "full_agency", true);
  return { effect: v.effect, cards: decision.needsApproval, reason: v.reason };
};

test("push_main: pushing to protected branches cards", () => {
  for (const cmd of ["git push origin main", "git push", "git push origin master", "gh pr merge 12"]) {
    assert.equal(floor(cmd).cards, true, cmd);
  }
});

test("force_push cards — even with lease", () => {
  for (const cmd of ["git push --force", "git push -f", "git push --force-with-lease", "git push origin +main"]) {
    assert.equal(floor(cmd).cards, true, cmd);
  }
});

test("delete_ref: deleting branches and tags cards", () => {
  for (const cmd of ["git branch -D feature", "git push origin --delete main", "git tag -d v1.0"]) {
    assert.equal(floor(cmd).cards, true, cmd);
  }
});

test("deploy: every deploy tool shape cards", () => {
  for (const cmd of [
    "wrangler deploy",
    "vercel --prod",
    "netlify deploy --prod",
    "kubectl apply -f prod.yaml",
    "helm upgrade prod",
    "terraform apply",
    "pulumi up",
    "fly deploy",
    "railway up",
    "serverless deploy",
    "docker compose up -d",
    "make deploy",
    "npm run deploy",
    "./deploy.sh",
    "node deploy.js",
    "scp app.tar.gz user@prod:/srv/",
    "rsync -r dist/ prod:/var/www/",
  ]) {
    assert.equal(floor(cmd).cards, true, cmd);
  }
});

test("deploy_migration: production database migrations card", () => {
  for (const cmd of ["sqlx migrate run", "prisma migrate deploy", "alembic upgrade head", "python manage.py migrate"]) {
    assert.equal(floor(cmd).cards, true, cmd);
  }
});

test("destructive: drop/truncate/unwhere-ed mutation shapes card", () => {
  for (const cmd of ["psql -c 'DROP TABLE users'", "mysql -e 'TRUNCATE orders'", "docker volume rm pgdata", "terraform destroy", "rm -rf /data"]) {
    assert.equal(floor(cmd).cards, true, cmd);
  }
});

test("the floor is not noise — genuine reads stay free at full_agency", () => {
  for (const cmd of ["git status", "git log --oneline", "ls -la", "cat package.json"]) {
    const f = floor(cmd);
    assert.equal(f.cards, false, `${cmd} — observation harms nothing, even here`);
  }
});

test("the honest structural statement: irreversible means the person, at every tier", () => {
  // this test IS the doctrine: the floor doesn't need dev-mode scoping
  // because a0-native's irreversible class IS kwant's production floor,
  // unconditional, everywhere, by construction
  const v = classifyShell("kubectl delete namespace production", ROOT);
  assert.equal(v.effect, "irreversible");
  for (const tier of ["ask", "project_auto", "full_agency"] as const) {
    assert.equal(decide(v.effect, tier, true).needsApproval, true, `${tier}: the card always shows`);
  }
});
