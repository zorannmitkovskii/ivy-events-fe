/** One line per item, with the sums on top; the sums are the ones on the page. */
export function budgetCsv({ currency, budget, t }) {
  const word = (key) => t(`budget.${key}`);
  const lines = [
    [word("plan"), budget.plan, currency],
    [word("agreed"), budget.agreed, currency],
    [word("paid"), budget.paid, currency],
    [word("debt"), budget.debt, currency],
    budget.overBy > 0 ? [word("overPlan"), budget.overBy, currency] : [word("unallocated"), budget.unallocated, currency],
    [],
    ["item", "category", "vendor", "responsible", "plan", "agreed", "paid", "debt", "due", "note"].map(word),
    ...budget.items.map((item) => [
      item.name, word(`categoryNames.${item.category}`), item.vendorName, item.responsible,
      item.planned, item.agreed, item.paid, item.debt, item.dueDate, item.note,
    ]),
  ];
  return lines.map((line) => line.map(cell).join(",")).join("\n");
}

export function exportBudgetToCsv(details) {
  // With the mark Excel needs to read Cyrillic.
  const url = URL.createObjectURL(new Blob(["\ufeff", budgetCsv(details)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `budget-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** A name that starts like a formula stays a name when the file is opened. */
function cell(value) {
  let text = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
