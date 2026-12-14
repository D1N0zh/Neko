(function(root) {
  "use strict";

  function summarize(movements, entriesFor, cutoff) {
    const categories = new Map();
    const expenses = [];
    let total = 0;
    let recorded = 0;

    for (const movement of movements) {
      const date = KoinAnalysisExport.dateKey(movement.date);
      if (!date || (cutoff && Number(date.slice(-2)) > cutoff)) continue;
      recorded++;
      for (const entry of entriesFor(movement)) {
        const cents = Math.round(-entry.amount * 100);
        if (!Number.isSafeInteger(cents) || cents <= 0) continue;
        categories.set(entry.category, (categories.get(entry.category) || 0) + cents);
        expenses.push({ movement, date, category: entry.category, cents, split: Boolean(entry._splitPart) });
        total += cents;
      }
    }

    return { categories, expenses, total, recorded };
  }

  function compare(currentMoves, previousMoves, earlierMoves, entriesFor, cutoff = null) {
    const current = summarize(currentMoves, entriesFor, cutoff);
    const previous = summarize(previousMoves, entriesFor, cutoff);
    const earlier = summarize(earlierMoves, entriesFor, cutoff);
    const comparable = current.recorded > 0 && previous.recorded > 0;
    const delta = comparable ? current.total - previous.total : null;
    const categories = new Set([...current.categories.keys(), ...previous.categories.keys()]);
    const changes = [...categories].map(category => {
      const now = current.categories.get(category) || 0;
      const before = previous.categories.get(category) || 0;
      return { category, now, before, change: now - before };
    });
    const increases = changes.filter(item => item.change > 0).sort((a, b) => b.change - a.change);
    const decreases = changes.filter(item => item.change < 0).sort((a, b) => a.change - b.change);
    const largestCategory = changes.filter(item => item.now > 0).sort((a, b) => b.now - a.now)[0];

    // A movement above its category's entire prior spend is a concrete review candidate.
    // Use its category share for split movements, so the what-if cannot remove unrelated spend.
    let impact;
    if (delta > 0) {
      const growing = new Set(increases.map(item => item.category));
      const candidates = current.expenses.filter(item =>
        growing.has(item.category) && item.cents > (previous.categories.get(item.category) || 0)
        && item.cents >= delta / 4
      );
      candidates.sort((a, b) => b.cents - a.cents);
      const candidate = candidates[0];
      if (candidate) impact = {
        ...candidate,
        share: candidate.cents / current.total,
        remainingDelta: delta - candidate.cents
      };
    }

    // A sustained increase is more useful to review first than a single large movement.
    const trend = comparable && earlier.recorded > 0
      ? increases.find(item => {
        const first = earlier.categories.get(item.category);
        const exceptionalSpend = impact?.category === item.category ? impact.cents : 0;
        return first > 0 && first < item.before && item.now - exceptionalSpend > item.before;
      })
      : undefined;
    const priority = current.total > 0
      ? (comparable && (trend || increases[0])) || largestCategory
      : undefined;
    return {
      currentTotal: current.total,
      previousTotal: previous.total,
      currentRecorded: current.recorded,
      previousRecorded: previous.recorded,
      delta,
      drivers: comparable ? (delta < 0 ? decreases : increases).slice(0, 3) : [],
      counterweight: comparable && delta > 0 ? decreases[0] : undefined,
      trend: trend && { ...trend, first: earlier.categories.get(trend.category) },
      impact,
      priority
    };
  }

  root.KoinSpendingAnalysis = { compare };
})(globalThis);
