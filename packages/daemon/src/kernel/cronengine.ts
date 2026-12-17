// ————————————————————————————————————————————————————————————————
// cronengine.ts — the zero-dependency 5-field cron algebra, extracted
// VERBATIM from fraymus team/cron.js. lists, ranges, steps, sunday-7
// normalization, the dom/dow or-semantics law (both restricted means
// EITHER day matches — the classic cron subtlety), iana timezone
// matching, human descriptions. pure deterministic time arithmetic —
// the caller supplies the date, never the lattice.
// ————————————————————————————————————————————————————————————————

const RANGES = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
];

function parseCron(expr) {
  const fields = String(expr || "").trim().split(/\s+/);
  if (fields.length !== 5) {
    throw new Error("Cron expression requires 5 fields: minute hour day month weekday");
  }

  const out = [];
  for (let i = 0; i < 5; i++) {
    const f = fields[i];
    const [lo, hi] = RANGES[i];
    const set = new Array(hi + 1).fill(false);

    for (const part of f.split(",")) {
      if (!part) throw new Error(`Invalid cron field "${f}"`);
      let rangePart = part;
      let step = 1;

      if (part.includes("/")) {
        const pieces = part.split("/");
        if (pieces.length !== 2) throw new Error(`Invalid cron field "${f}"`);
        rangePart = pieces[0];
        step = Number(pieces[1]);
        if (!Number.isInteger(step) || step <= 0) throw new Error(`Invalid cron field "${f}"`);
      }

      let start = lo;
      let end = hi;
      if (rangePart === "*") {
        start = lo;
        end = hi;
      } else if (rangePart.includes("-")) {
        const pieces = rangePart.split("-");
        if (pieces.length !== 2) throw new Error(`Invalid cron field "${f}"`);
        start = Number(pieces[0]);
        end = Number(pieces[1]);
        if (!Number.isInteger(start) || !Number.isInteger(end)) throw new Error(`Invalid cron field "${f}"`);
      } else {
        const val = Number(rangePart);
        if (!Number.isInteger(val)) throw new Error(`Invalid cron field "${f}"`);
        start = val;
        end = part.includes("/") ? hi : val;
      }

      if (start < lo || end > hi || start > end) {
        throw new Error(`Cron value out of range in "${f}"`);
      }

      for (let v = start; v <= end; v += step) {
        const idx = i === 4 && v === 7 ? 0 : v;
        set[idx] = true;
      }
    }

    out.push(set);
  }
  return out;
}

function getDatePartsInTimeZone(date, timeZone) {
  if (timeZone) {
    try {
      const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hour12: false,
        year: "numeric",
        month: "numeric",
        day: "numeric",
        weekday: "short",
        hour: "numeric",
        minute: "numeric",
      });
      const parts = formatter.formatToParts(date);
      const map = {};
      for (const p of parts) {
        if (p.type !== "literal") map[p.type] = p.value;
      }
      const wkMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const rawHour = Number(map.hour);
      const hour = rawHour === 24 ? 0 : rawHour;
      const minute = Number(map.minute);
      const day = Number(map.day);
      const month = Number(map.month);
      const weekday = wkMap[map.weekday] ?? date.getDay();

      if (
        Number.isInteger(minute) &&
        Number.isInteger(hour) &&
        Number.isInteger(day) &&
        Number.isInteger(month)
      ) {
        return { minute, hour, day, month, weekday };
      }
    } catch {
      // Fall back to local timezone if identifier is unsupported
    }
  }

  return {
    minute: date.getMinutes(),
    hour: date.getHours(),
    day: date.getDate(),
    month: date.getMonth() + 1,
    weekday: date.getDay(),
  };
}

function matchesCron(expr, date, timeZone) {
  let parsed;
  try {
    parsed = parseCron(expr);
  } catch {
    return false;
  }

  const [min, hour, dom, mon, dow] = parsed;
  const fields = String(expr || "").trim().split(/\s+/);
  const parts = getDatePartsInTimeZone(date, timeZone);

  const dMatch = dom[parts.day] === true;
  const wMatch = dow[parts.weekday] === true;
  const dayOk = fields[2] === "*" || fields[4] === "*" ? dMatch && wMatch : dMatch || wMatch;

  return (
    min[parts.minute] === true &&
    hour[parts.hour] === true &&
    mon[parts.month] === true &&
    dayOk
  );
}

function describeCron(expr) {
  const clean = String(expr || "").trim().replace(/\s+/g, " ");
  if (clean === "* * * * *") return "Every minute";
  const stepMin = clean.match(/^\*\/(\d+) \* \* \* \*$/);
  if (stepMin) return `Every ${stepMin[1]} minutes`;

  const daily = clean.match(/^(\d+) (\d+) \* \* \*$/);
  if (daily) {
    return `Daily at ${String(Number(daily[2])).padStart(2, "0")}:${String(Number(daily[1])).padStart(2, "0")}`;
  }

  const weekdays = clean.match(/^(\d+) (\d+) \* \* 1-5$/);
  if (weekdays) {
    return `Weekdays at ${String(Number(weekdays[2])).padStart(2, "0")}:${String(Number(weekdays[1])).padStart(2, "0")}`;
  }

  const hourly = clean.match(/^0 \*\/(\d+) \* \* \*$/);
  if (hourly) return `Every ${hourly[1]} hours`;

  return `Cron: ${clean}`;
}

// ———————————————————————————— the kernel surface ————————————————————————————
// the scheduler consumes the algebra directly — the kernel operating through
// its own extracted machinery, never a parallel implementation. the machinery
// above is verbatim; these exports only name what already exists
export const kernelMatchesCron: (expr: string, date: Date, timeZone?: string) => boolean = matchesCron as any;
export const kernelParseCron: (expr: string) => unknown = parseCron as any;

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function cronParse(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const expr = String(o?.expr ?? (typeof opts === "string" ? opts : ""));
  try {
    const parsed = parseCron(expr);
    return { ok: true, fields: parsed.map((set: boolean[]) => set.map((v, i) => (v ? i : -1)).filter((i) => i >= 0)) };
  } catch (e) {
    return { ok: false, error: String((e as Error).message) };
  }
}
export function cronMatches(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const date = new Date(String(o?.date ?? "1970-01-01T00:00:00Z"));
  return { ok: true, matches: matchesCron(String(o?.expr ?? ""), date, o?.timezone ? String(o.timezone) : undefined) };
}
export function cronDescribe(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, description: describeCron(String(o?.expr ?? (typeof opts === "string" ? opts : ""))) };
}
