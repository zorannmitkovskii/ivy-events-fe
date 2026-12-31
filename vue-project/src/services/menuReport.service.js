import { api } from "@/services/api";

const url = (eventId) => `/events/${encodeURIComponent(eventId)}/catering-report`;

/** What the kitchen cooks, by table (AG-101). Without names for who may not see the guests. */
export const menuReportService = {
  get: (eventId) => api.get(url(eventId)).then((response) => response?.data ?? response ?? null),
  /** @param {"pdf"|"xlsx"} format */
  download: (eventId, format) => api.get(`${url(eventId)}.${format}`, { responseType: "blob" }),
};
