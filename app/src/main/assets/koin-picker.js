/* Keep the form controls as the source of truth and render their pickers in Koin. */
const KoinPicker = (() => {
  const modal = document.getElementById("koinPicker");
  const title = document.getElementById("koinPickerTitle");
  const body = document.getElementById("koinPickerBody");
  const closeButton = document.getElementById("closeKoinPicker");
  const fields = new Map();
  let activeField = null;
  let calendarMonth;

  function button(label, className, action) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.className = className;
    element.onclick = action;
    return element;
  }

  function dateFromValue(value) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(2000, 0, 1);
    date.setFullYear(year, month - 1, day);
    return date;
  }

  function dateValue(date) {
    const pad = (number, width = 2) => String(number).padStart(width, "0");
    return [pad(date.getFullYear(), 4), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
  }

  function fieldLabel(field) {
    return field.getAttribute("aria-label") || field.labels?.[0]?.textContent.trim()
      || NekoI18n.t(field.tagName === "SELECT" ? "category" : "manual_date");
  }

  function sync(field) {
    const view = fields.get(field);
    if (!view) return;
    view.trigger.disabled = field.disabled || field.readOnly;
    if (field.tagName === "SELECT") {
      view.value.textContent = field.selectedOptions[0]?.textContent || "—";
    } else {
      view.value.textContent = field.value
        ? new Intl.DateTimeFormat(NekoI18n.getLocale(), { dateStyle: "medium" }).format(dateFromValue(field.value))
        : "—";
    }
    view.trigger.setAttribute("aria-label", fieldLabel(field) + ", " + view.value.textContent);
  }

  function close() {
    if (!activeField) return false;
    const trigger = fields.get(activeField).trigger;
    activeField = null;
    modal.style.display = "none";
    body.replaceChildren();
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus({ preventScroll: true });
    return true;
  }

  function choose(field, value) {
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    sync(field);
    close();
  }

  function renderOptions(field) {
    const list = document.createElement("div");
    list.className = "movementFilterOptions";
    for (const option of field.options) {
      const selected = option.selected;
      const choice = button("", "koinPickerOption", () => choose(field, option.value));
      choice.disabled = option.disabled;
      choice.classList.toggle("active", selected);
      choice.setAttribute("aria-pressed", String(selected));
      const mark = document.createElement("span");
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = selected ? "✓" : "";
      const label = document.createElement("span");
      label.textContent = option.textContent;
      choice.append(mark, label);
      list.append(choice);
    }
    body.replaceChildren(list);
  }

  function renderCalendar(field, focusDirection) {
    const locale = NekoI18n.getLocale();
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const first = new Date(calendarMonth);
    first.setDate(1);
    const startsOn = (first.getDay() + 6) % 7;
    const day = new Date(first);
    day.setDate(1 - startsOn);
    const heading = document.createElement("div");
    heading.className = "koinCalendarHeading";
    const monthTitle = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(first);
    const label = button(monthTitle, "koinCalendarTitle", () => renderMonthChoices(field, year));
    label.setAttribute("aria-label", NekoI18n.t("select_month") + ", " + monthTitle);
    const previous = monthArrow("‹", "previous_month", -1);
    const next = monthArrow("›", "next_month", 1);
    heading.append(previous, label, next);

    function monthArrow(symbol, key, direction) {
      const arrow = button(symbol, "secondary", () => {
        calendarMonth.setMonth(month + direction);
        renderCalendar(field, direction);
      });
      arrow.setAttribute("aria-label", NekoI18n.t(key));
      arrow.disabled = year === (direction < 0 ? 1 : 9999) && month === (direction < 0 ? 0 : 11);
      return arrow;
    }

    const grid = document.createElement("div");
    grid.className = "koinCalendarGrid";
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
    const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
    for (let index = 0; index < 7; index++) {
      const name = document.createElement("small");
      const weekdayDate = new Date(day);
      weekdayDate.setDate(day.getDate() + index);
      name.textContent = weekday.format(weekdayDate);
      grid.append(name);
    }
    for (let index = 0; index < 42; index++, day.setDate(day.getDate() + 1)) {
      if (day.getMonth() !== month) {
        grid.append(document.createElement("span"));
        continue;
      }
      const value = dateValue(day);
      const choice = button(String(day.getDate()), "koinCalendarDay", () => choose(field, value));
      choice.setAttribute("aria-label", fullDate.format(day));
      choice.setAttribute("aria-pressed", String(field.value === value));
      choice.disabled = Boolean((field.min && value < field.min) || (field.max && value > field.max));
      grid.append(choice);
    }
    body.replaceChildren(heading, grid);
    if (focusDirection) (focusDirection < 0 ? previous : next).focus();
  }

  function renderMonthChoices(field, year, focusDirection) {
    const header = document.createElement("div");
    header.className = "koinCalendarHeading";
    const previous = yearArrow("‹", "previous_year", -1);
    const next = yearArrow("›", "next_year", 1);
    const label = document.createElement("b");
    label.setAttribute("aria-live", "polite");
    label.textContent = year;
    header.append(previous, label, next);

    function yearArrow(symbol, key, direction) {
      const arrow = button(symbol, "secondary", () => renderMonthChoices(field, year + direction, direction));
      arrow.setAttribute("aria-label", NekoI18n.t(key));
      arrow.disabled = year === (direction < 0 ? 1 : 9999);
      return arrow;
    }

    const months = document.createElement("div");
    months.className = "koinCalendarMonths";
    const format = new Intl.DateTimeFormat(NekoI18n.getLocale(), { month: "short" });
    for (let month = 0; month < 12; month++) {
      const date = new Date(calendarMonth);
      date.setFullYear(year, month, 1);
      const choice = button(format.format(date), "koinCalendarDay", () => {
        calendarMonth = date;
        renderCalendar(field);
        body.querySelector(".koinCalendarDay").focus();
      });
      choice.setAttribute("aria-pressed", String(year === calendarMonth.getFullYear() && month === calendarMonth.getMonth()));
      months.append(choice);
    }
    body.replaceChildren(header, months);
    const target = focusDirection < 0 ? previous : focusDirection > 0 ? next : months.querySelector('[aria-pressed="true"]');
    (target && !target.disabled ? target : months.firstElementChild).focus();
  }

  function open(field) {
    if (field.disabled || field.readOnly) return;
    activeField = field;
    title.textContent = fieldLabel(field);
    fields.get(field).trigger.setAttribute("aria-expanded", "true");
    modal.style.display = "flex";
    if (field.tagName === "SELECT") {
      renderOptions(field);
    } else {
      calendarMonth = field.value ? dateFromValue(field.value) : new Date();
      calendarMonth.setDate(1);
      renderCalendar(field);
    }
    (body.querySelector('[aria-pressed="true"]:not(:disabled)') || closeButton).focus();
  }

  function bindAll(root = document) {
    for (const field of root.querySelectorAll('select, input[type="date"]')) {
      if (fields.has(field)) continue;
      const trigger = button("", "koinPickerField", () => open(field));
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.setAttribute("aria-controls", modal.id);
      trigger.setAttribute("aria-expanded", "false");
      const value = document.createElement("span");
      const chevron = document.createElement("span");
      chevron.textContent = "›";
      chevron.setAttribute("aria-hidden", "true");
      trigger.append(value, chevron);
      field.hidden = true;
      field.after(trigger);
      for (const label of field.labels || []) {
        label.addEventListener("click", event => {
          event.preventDefault();
          trigger.click();
        });
      }
      fields.set(field, { trigger, value });
      field.addEventListener("change", () => sync(field));
      sync(field);
    }
    for (const field of fields.keys()) if (!field.isConnected) fields.delete(field);
  }

  closeButton.onclick = close;
  modal.addEventListener("click", event => { if (event.target === modal) close(); });
  modal.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      const focusable = [...modal.querySelectorAll("button:not(:disabled)")];
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  window.addEventListener("neko-language-applied", () => fields.forEach((view, field) => sync(field)));
  bindAll();
  return { bindAll, sync, close };
})();
