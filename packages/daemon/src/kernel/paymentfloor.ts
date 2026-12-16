// paymentfloor.ts — payments always ask. ported from kwant's payment_floor.rs
// doctrine, decided by Oleks as inviolable law:
//
//   "A tool call that looks like paying always shows an approval card,
//    whatever the bot's approvals say: ask, smart or off. With approvals off,
//    sending, deleting, publishing and signing in run without asking, but
//    payments still ask. The same will hold at every Flight School tier."
//
//   and the honest asymmetry that shapes the detection:
//   "an extra card costs a tap, a missed payment costs money"
//
// the laws:
//   1. THE FLOOR IS UNCONDITIONAL — no tier, no always-this-session, no risk
//      verdict, no task field marks a call as 'not a payment'. the check is
//      a pure function of the tool's name and arguments — nothing the model
//      writes participates
//   2. READS NEVER CARD — checking a balance harms nothing; the read-verbs
//      exemption is exact
//   3. OVER-INCLUSION IS ACCEPTED, UNDER-INCLUSION IS DOCUMENTED — a false
//      positive costs a tap; kwant's known escapes (variable-hidden hosts,
//      SDK-shaped payments, piecewise card entry) are honest limits, listed
//      here because hiding them would be a lie
//   4. THE CARD SAYS WHY — payment_reason names what was seen

// money-only services: any non-read use is payment-shaped by construction.
// kwant's list, extended with the CLI shapes those services ship
const MONEY_APPS = [
  "stripe", "paypal", "square", "wise", "coinbase", "braintree", "adyen", "revolut",
  "mollie", "paddle", "lemonsqueezy", "lemon-squeezy", "razorpay", "gocardless", "klarna",
  "venmo", "cashapp", "cash-app", "chargebee", "recurly", "payoneer", "checkout", "authorize",
  "plaid", "moonpay", "kraken", "binance",
];

// the read verbs: observation of money harms nothing — kwant's exact doctrine
const READ_VERBS = /^(get|list|retrieve|search|read|fetch|show|view|balance|history|credits|status|check|describe|lookup|inspect|preflight)\b/;

// pay-words in tool or command position — the action vocabulary of spending
const PAY_WORDS = /\b(pay|payment|payout|purchase|checkout|check_out|buy|charge|donate|tip|subscribe|subscribe_to|spend|invoice_pay|send_money|transfer_funds|withdraw|withdrawal|remit)\b/i;

// crypto-shaped sends: an amount plus a destination in reach. the shapes that
// move value whether or not anyone says the word 'pay'
const CRYPTO_SEND = /\b(solana|bitcoin-cli|btc|eth|cast)\b.*\b(transfer|send|sendtoaddress|sendrawtransaction)\b/i;
const BASE58_ADDRESS = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/;
const IBAN = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/;

export interface PaymentVerdict {
  payment: boolean;
  reason: string | null;
}

function verdict(reason: string | null): PaymentVerdict {
  return { payment: reason !== null, reason };
}

// the pure function: tool name + arguments in, verdict out. NOTHING else
// participates — not the tier, not the task, not the model's assurances
export function paymentFloor(toolName: string, args: Record<string, any>): PaymentVerdict {
  const name = toolName.toLowerCase();
  // word-boundary honesty: underscores and dots are word characters in regex,
  // so payment never fires inside process_payment. the name is tokenized
  // for matching — the words of a tool name are its segments
  const tokens = name.replace(/[_.\-/]+/g, " ");

  // 1. the tool's own name carries a pay-word — unless it reads
  if (PAY_WORDS.test(tokens) && !READ_VERBS.test(tokens)) {
    // kwant's accepted false positive: git's checkout is not a payment — but
    // the floor cards it anyway, because the asymmetry prices the mistake
    return verdict(`the tool name carries a pay-word ('${toolName}') — payments always ask, whatever the tier says`);
  }

  // 2. money-app tools: everything except exact read verbs. the app's business
  // is moving money; a write there is payment-shaped by construction
  const moneyApp = MONEY_APPS.find((app) => name.includes(app) || name.startsWith(`${app}_`) || name.startsWith(`${app}.`));
  if (moneyApp && !READ_VERBS.test(tokens)) {
    return verdict(`'${toolName}' acts on ${moneyApp} — a money service. non-read uses always ask`);
  }

  // 3. shell commands — the CLI shapes of spending
  if (typeof args.command === "string") {
    const cmd = args.command;

    // money-app CLIs: `stripe charges create`, `paypal payout ...` — any
    // invocation that isn't a documented read
    for (const app of MONEY_APPS) {
      const appPattern = new RegExp(`(^|\\s|\\\\|/)${app}(\\s|$)`, "i");
      if (appPattern.test(cmd)) {
        const afterApp = cmd.slice(cmd.toLowerCase().indexOf(app) + app.length).trim();
        if (READ_VERBS.test(afterApp)) continue; // `stripe balance retrieve` — observation
        return verdict(`the command drives the ${app} CLI — a money service. payments always ask, even here`);
      }
    }

    // crypto-shaped sends: amount plus destination in reach
    if (CRYPTO_SEND.test(cmd) && (BASE58_ADDRESS.test(cmd) || IBAN.test(cmd) || /\b\d+(\.\d+)?\s*(sol|btc|eth|usdc|lamports)?\b/i.test(cmd))) {
      return verdict("the command moves crypto-shaped value — amount and destination in reach");
    }

    // generic pay-word commands: `pay invoice`, `buy now` as shell verbs.
    // conservative: the word must lead a command segment, not appear inside
    // a path or filename — over-inclusion accepted, noise limited
    if (/(?:^|[|&;]\s*)\s*(pay|purchase|buy|donate)\s+/i.test(cmd)) {
      return verdict("the command verbs a payment — payments always ask");
    }
  }

  // 4. argument shapes: an amount plus a destination in reach, whatever the
  // tool is called. money moves are shaped like money moves
  if (args && typeof args === "object") {
    const flat = JSON.stringify(args).slice(0, 4000);
    const hasAmount = /"(amount|value|price|total|sum)"\s*:\s*[\d"]/i.test(flat);
    const hasDestination = IBAN.test(flat) || BASE58_ADDRESS.test(flat) || /"(to|destination|recipient|payee|account|wallet|address)"/i.test(flat);
    const payNamed = PAY_WORDS.test(name) || /\b(send|transfer|withdraw|move|pay)/i.test(name);
    if (hasAmount && hasDestination && payNamed && !READ_VERBS.test(tokens)) {
      return verdict("the call carries an amount and a destination under a money-move name — shaped like a payment because it is one");
    }
  }

  return verdict(null);
}

// kwant's documented honest limits, carried verbatim because hiding them
// would be a lie. detection is best-effort; what IS detected is unconditional
export const PAYMENT_FLOOR_LIMITS = [
  "shell commands that hide the host or method: variables, scripts, SDK-shaped payments in other languages",
  "payment services missing from the money-app list whose names don't say what they do",
  "sends to names or handles rather than addresses, without pay-words in the name",
  "card numbers typed in pieces, one field per group",
  "a card, once approved, is the person's — the floor informs, the person decides",
];
