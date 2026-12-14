(function() {
  "use strict";
  const panel = document.getElementById("spendingAnalysisPanel");
  const toggle = document.getElementById("openSpendingAnalysis");
  const money = cents => euro(cents / 100);
  const signed = cents => (cents < 0 ? "−" : cents > 0 ? "+" : "") + money(Math.abs(cents));
  const percent = ratio => new Intl.NumberFormat(nekoLocale(), {
    style: "percent", maximumFractionDigits: 1
  }).format(ratio);

  function add(parent, tag, content, className) {
    const element = document.createElement(tag);
    element.textContent = content;
    if (className) element.className = className;
    parent.append(element);
    return element;
  }

  function render() {
    panel.replaceChildren();
    const t = NekoI18n.t;
    const currentMonth = nowMonthKey();
    if (selectedMonth > currentMonth) {
      add(panel, "p", t("spend_future"));
      return;
    }

    const previousMonth = shiftMonth(selectedMonth, -1);
    const earlierMonth = shiftMonth(selectedMonth, -2);
    const daysInMonth = month => {
      const [year, value] = month.split("-").map(Number);
      return new Date(year, value, 0).getDate();
    };
    const cutoff = selectedMonth === currentMonth
      ? Math.min(new Date().getDate(), daysInMonth(previousMonth), daysInMonth(earlierMonth))
      : null;
    // Use the same split logic as Statistics. Exclude transfers from the spending analysis.
    const eligible = month => monthMoves(month).filter(movement =>
      !movement.excludeStats && !/^(?:Trasferimenti|Girocont[oi])$/iu.test(canonicalCat(movement.category).trim())
    );
    const report = KoinSpendingAnalysis.compare(
      eligible(selectedMonth), eligible(previousMonth), eligible(earlierMonth),
      splitEntries, cutoff
    );
    const month = monthLabelText(selectedMonth);
    const previous = monthLabelText(previousMonth);
    const overview = add(panel, "div", "", "spendGroup");
    add(overview, "p", cutoff ? t("spend_through_day", { day: cutoff }) : t("spend_recorded_only"), "kicker");

    let summary;
    if (!report.currentRecorded) summary = t("spend_empty", { month });
    else if (!report.previousRecorded) {
      summary = t("spend_no_previous", { month, previous, total: money(report.currentTotal) });
    } else {
      const key = report.delta > 0 ? "spend_up" : report.delta < 0 ? "spend_down" : "spend_flat";
      summary = t(key, {
        month, previous, total: money(report.currentTotal), amount: money(Math.abs(report.delta))
      });
    }
    add(overview, "p", summary, "spendSummary");

    if (report.drivers.length) {
      const drivers = add(panel, "div", "", "spendGroup");
      add(drivers, "h4", t(report.delta < 0 ? "spend_drivers_down" : "spend_drivers_up"));
      const list = add(drivers, "ul", "", "spendDrivers");
      for (const item of report.drivers) {
        const row = add(list, "li", "");
        add(row, "span", categoryLabel(item.category));
        add(row, "strong", signed(item.change), item.change > 0 ? "out" : "in");
      }
      if (report.counterweight) add(drivers, "p", t("spend_offset", {
        category: categoryLabel(report.counterweight.category), amount: money(-report.counterweight.change)
      }), "kicker");
    }

    if (report.impact) {
      const item = report.impact;
      const title = shortDesc(item.movement) || categoryLabel(item.category);
      const impact = add(panel, "div", "", "spendGroup");
      add(impact, "h4", t("spend_impact_title"));
      add(impact, "p", t(item.split ? "spend_split_impact" : "spend_impact", {
        title, category: categoryLabel(item.category),
        date: displayDate(item.movement.date), amount: money(item.cents), share: percent(item.share)
      }));
      const key = item.remainingDelta > 0 ? "spend_without_up"
        : item.remainingDelta < 0 ? "spend_without_down" : "spend_without_flat";
      add(impact, "p", t(key, { previous, amount: money(Math.abs(item.remainingDelta)) }));
      const detail = add(impact, "button", t("spend_view_movement"), "secondary");
      detail.type = "button";
      detail.onclick = () => edit(item.movement.id);
    }

    if (report.priority) {
      const category = categoryLabel(report.priority.category);
      const review = add(panel, "div", "", "spendPriority");
      add(review, "h4", t("spend_priority_title"));
      let reason;
      if (report.trend) {
        const { first, before, now } = report.trend;
        reason = t(cutoff ? "spend_priority_trend_partial" : "spend_priority_trend", {
          category, first: money(first), before: money(before), now: money(now)
        });
      } else if (report.delta !== null && report.priority.change > 0) {
        reason = t("spend_priority_rise", { category, amount: money(report.priority.change) });
      } else {
        reason = t("spend_priority_share", {
          category, amount: money(report.priority.now), share: percent(report.priority.now / report.currentTotal)
        });
      }
      add(review, "p", reason);
      const detail = add(review, "button", t("spend_view_category"), "secondary");
      detail.type = "button";
      detail.onclick = () => openCategory(report.priority.category);
    }
    add(panel, "p", t("spend_scope"), "kicker");
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.dataset.i18n = open ? "spend_close" : "spend_open";
    toggle.textContent = NekoI18n.t(toggle.dataset.i18n);
    if (open) render();
  }

  toggle.onclick = () => setOpen(panel.hidden);
  window.addEventListener("neko-language-applied", () => {
    if (!panel.hidden && document.getElementById("stats").classList.contains("active")) render();
  });
  window.KoinSpendingPanel = {
    close() {
      if (panel.hidden || !document.getElementById("stats").classList.contains("active")) return false;
      setOpen(false);
      return true;
    }
  };
})();
