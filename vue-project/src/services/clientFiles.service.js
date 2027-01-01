import { api } from "@/services/api";

const pairs = (chosen) => Object.entries(chosen ?? {}).map(([place, value]) => `${place}:${value}`).join(",");

/** A form, not the address, for what is chosen: a long list has a long answer. */
function form(file, lang, columns, decisions, context) {
  const sent = new FormData();
  sent.append("file", file);
  sent.append("lang", lang);
  if (pairs(columns)) sent.append("column", pairs(columns));
  if (pairs(decisions)) sent.append("decision", pairs(decisions));
  if (context) sent.append("context", context);
  return sent;
}

/** The agency's clients in and out as a file (AG-73). The server keeps nothing between the two steps. */
export const clientFilesService = {
  /** What the import would do. Writes nothing. */
  preview: (file, lang, columns) => api.post("/crm/client-files/preview", form(file, lang, columns)),
  /** @param {string} context whose preview it was, as the server named it (AST-01) */
  confirm: (file, lang, columns, decisions, context) => api.post("/crm/client-files/confirm", form(file, lang, columns, decisions, context)),
  /** @param {string[]} ids the clients on the screen */
  export: (ids, notes, lang) => api.post("/crm/client-files/export", { ids, notes, lang }, { responseType: "blob" }),
  template: (lang) => api.get("/crm/client-files/template.xlsx", { params: { lang }, responseType: "blob" }),
};
