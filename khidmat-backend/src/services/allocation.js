// Smart fund allocation (proposal 2.1: "distributes donations based on
// predefined rules such as priority and zakat constraints").
//
// Pure function: no database access, so it is easy to test and explain.
//
// 1. Donor picked a cause -> 100% goes to that cause. A zakat donation is
//    rejected if the cause is not zakat-eligible.
// 2. Donor picked "where most needed" (causeId null):
//    a. Candidates = active causes that still need money
//       (zakat: causes that take zakat; general/sadaqah: causes that take them).
//    b. Each candidate's priority = highest matching active rule (by cause
//       or by category; zakat_only rules count only for zakat), default 1.
//    c. Score = priority x amount still needed. Each cause gets a share of
//       the donation proportional to its score.
//    d. No cause gets more than it still needs. Anything above that is
//       re-shared among the other causes. If every cause has reached its
//       goal, the rest is shared by priority alone (the NGO database needs
//       every donation to belong to a cause, so there is no "general fund").
//    e. No eligible cause at all -> error: the donor must pick a cause.
// Amounts are handled as integers (whole rupees, or paisa for amounts with
// paisa) so the parts always add up exactly.

class AllocationError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'AllocationError';
    this.status = status;
  }
}

const toPaisa = (rupees) => Math.round(Number(rupees) * 100);
const toRupees = (paisa) => paisa / 100;

function priorityFor(cause, rules, isZakat) {
  let priority = 1;
  for (const rule of rules) {
    if (!rule.active) continue;
    if (rule.zakat_only && !isZakat) continue;
    const matches =
      (rule.cause_id && rule.cause_id === cause.id) ||
      (!rule.cause_id &&
        rule.category &&
        String(rule.category).trim().toLowerCase() === String(cause.category || '').trim().toLowerCase());
    if (matches) priority = Math.max(priority, Number(rule.priority) || 1);
  }
  return priority;
}

/**
 * @param {object}   p
 * @param {number}   p.amount    donation amount in rupees (> 0)
 * @param {boolean}  p.isZakat
 * @param {string?}  p.causeId   chosen cause, or null for "where most needed"
 * @param {object[]} p.causes    causes from causes.repository (all or active)
 * @param {object[]} p.rules     rows from app_allocation_rules
 * @returns {{ allocations: {cause_id: number|string, amount: number, priority?: number, needed?: number}[] }}
 */
function allocate({ amount, isZakat = false, causeId = null, causes = [], rules = [] }) {
  const total = toPaisa(amount);
  if (!Number.isFinite(total) || total <= 0) {
    throw new AllocationError('amount must be a positive number', 400);
  }

  // ---- 1. Donor chose a specific cause ----
  if (causeId) {
    const cause = causes.find((c) => c.id === causeId);
    if (!cause) throw new AllocationError('Cause not found', 404);
    if (isZakat && !cause.zakat_eligible) {
      throw new AllocationError('This cause is not eligible for zakat', 400);
    }
    if (!isZakat && cause.accepts_general === false) {
      throw new AllocationError('This cause only accepts zakat', 400);
    }
    return { allocations: [{ cause_id: cause.id, amount: toRupees(total) }] };
  }

  // ---- 2. "Where most needed" ----
  // Whole-rupee donations are split into whole rupees (no "Rs 419.84");
  // otherwise into paisa. `unit` = paisa per unit we hand out.
  const unit = total % 100 === 0 ? 100 : 1;
  const eligible = causes
    .filter((c) => c.status === 'active')
    .filter((c) => (isZakat ? c.zakat_eligible : c.accepts_general !== false))
    .map((c) => {
      const need = Math.ceil(Math.max(toPaisa(c.target_amount) - toPaisa(c.raised_amount), 0) / unit);
      const priority = priorityFor(c, rules, isZakat);
      return { id: c.id, need, priority, score: priority * need, given: 0 };
    });
  if (eligible.length === 0) {
    throw new AllocationError(
      isZakat ? 'No active zakat-eligible causes right now; please choose a cause' : 'No active causes right now; please choose a cause',
      400
    );
  }
  const candidates = eligible.filter((c) => c.need > 0);

  let left = total / unit;
  let open = [...candidates];

  while (left > 0 && open.length > 0) {
    const sumScore = open.reduce((s, c) => s + c.score, 0);

    // Causes whose fair share would be more than they still need: fill them
    // up, take them out, and re-share what's left among the others.
    const full = open.filter((c) => (left * c.score) / sumScore >= c.need - c.given);
    if (full.length > 0) {
      for (const c of full) {
        left -= c.need - c.given;
        c.given = c.need;
      }
      open = open.filter((c) => !full.includes(c));
      continue;
    }

    // Nobody hits their cap: split proportionally, rounding down...
    let handedOut = 0;
    for (const c of open) {
      const share = Math.floor((left * c.score) / sumScore);
      c.given += share;
      handedOut += share;
    }
    // ...then give the few leftover paisa to the highest-scoring causes.
    let remainder = left - handedOut;
    const byScore = [...open].sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id)));
    for (let i = 0; remainder > 0; i = (i + 1) % byScore.length) {
      byScore[i].given += 1;
      remainder -= 1;
    }
    left = 0;
  }

  // Every cause reached its goal: share what's left by priority alone.
  if (left > 0) {
    const sumPriority = eligible.reduce((s, c) => s + c.priority, 0);
    let handedOut = 0;
    for (const c of eligible) {
      const share = Math.floor((left * c.priority) / sumPriority);
      c.given += share;
      handedOut += share;
    }
    const byPriority = [...eligible].sort((a, b) => b.priority - a.priority || String(a.id).localeCompare(String(b.id)));
    for (let r = left - handedOut, i = 0; r > 0; r--, i = (i + 1) % byPriority.length) byPriority[i].given += 1;
    left = 0;
  }

  const allocations = eligible
    .filter((c) => c.given > 0)
    .map((c) => ({
      cause_id: c.id,
      amount: toRupees(c.given * unit),
      priority: c.priority,
      needed: toRupees(c.need * unit),
    }));

  return { allocations };
}

module.exports = { allocate, AllocationError, priorityFor };
