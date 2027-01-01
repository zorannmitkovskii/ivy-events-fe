import { api } from "@/services/api";

/**
 * The vendor studio's own screens (2026 vendor design): the home, the inbox
 * pipeline, the calendar feed, the profile, the microsite settings, the team
 * roles and the insights.
 *
 * <p>Everything here answers for the caller's own vendor, read from the token
 * on the server — there is no vendor id to pass, and so none to get wrong.
 */
export const vendorWorkspaceService = {
  home() {
    return api.get("/vendor-portal/home");
  },

  /** @param filters workflow, source, q — empty values are left out */
  inbox(filters = {}) {
    return api.get("/vendor-portal/inbox", { params: compact(asked(filters)) });
  },

  /** The same inbox a page at a time, newest first (IVA-12.4). */
  inboxPage({ page = 0, size = 50, ...filters } = {}) {
    return api.get("/vendor-portal/inbox/page", { params: compact({ ...asked(filters), page, size }) });
  },

  /** Saved, or answered with whom the contact already belongs to (`known`). */
  enterInquiry(entry) {
    return api.post("/vendor-portal/inbox", entry);
  },

  /** Work agreed outside Ivy (VD-44): `{ booking, known }`; nothing is written while somebody is known. */
  outsideJob(job) {
    return api.post("/vendor-portal/outside-jobs", job);
  },

  outsideCounts(days) {
    return api.get("/vendor-portal/outside-jobs/counts", { params: { days } });
  },

  /** The vendor's own book of clients (VD-34). */
  clients(q = "") {
    return api.get("/vendor-portal/clients", { params: compact({ q }) });
  },

  client(clientId) {
    return api.get(`/vendor-portal/clients/${encodeURIComponent(clientId)}`);
  },

  changeClient(clientId, draft) {
    return api.put(`/vendor-portal/clients/${encodeURIComponent(clientId)}`, draft);
  },

  clientSuggestions(inquiryId) {
    return api.get(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/client`);
  },

  /** @param clientId null makes a card out of the request */
  linkClient(inquiryId, clientId) {
    return api.post(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/client`, { clientId });
  },

  unlinkClient(inquiryId) {
    return api.del(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/client`);
  },

  metrics() {
    return api.get("/vendor-portal/inbox/metrics");
  },

  /** Closing asks for a reason; it stays with the vendor. */
  setWorkflow(inquiryId, status, reason = null, lost = null) {
    return api.put(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/workflow`, { status, reason, lost });
  },

  planInquiry(inquiryId, { on, ownerId }) {
    return api.put(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/follow-up`, { on, ownerId });
  },

  /** Colleagues a request can be given to. */
  people() {
    return api.get("/vendor-portal/inbox/people");
  },

  history(inquiryId) {
    return api.get(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/history`);
  },

  /** A vendor reply in the thread. Multipart, because the thread takes attachments. */
  reply(inquiryId, body, { proposedDate = null, file = null } = {}) {
    const form = new FormData();
    if (body) form.append("body", body);
    if (proposedDate) form.append("proposedDate", proposedDate);
    if (file) form.append("file", file);
    return api.post(`/inquiries/${encodeURIComponent(inquiryId)}/messages`, form);
  },

  /** Another try for a reply whose e-mail did not go. */
  resend(inquiryId, messageId) {
    return api.post(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/messages/${encodeURIComponent(messageId)}/resend`);
  },

  /** Read by the vendor's own people; never part of a reply. */
  saveNote(inquiryId, note) {
    return api.put(`/vendor-portal/inbox/${encodeURIComponent(inquiryId)}/note`, { note });
  },

  async attachment(inquiryId, messageId) {
    const url = `/inquiries/${encodeURIComponent(inquiryId)}/messages/${encodeURIComponent(messageId)}/attachment`;
    return api.get(url, { responseType: "blob" });
  },

  thread(inquiryId) {
    return api.get(`/inquiries/${encodeURIComponent(inquiryId)}/messages`);
  },

  /** @param from, to ISO dates, inclusive */
  calendar(from, to) {
    return api.get("/vendor-portal/calendar", { params: { from, to } });
  },

  reorderMedia(ids) {
    return api.put("/vendor-portal/media/order", { ids });
  },

  /** The words of one item: under it, and for whoever cannot see it. */
  describeMedia(mediaId, { title, alt }) {
    return api.put(`/vendor-portal/media/${encodeURIComponent(mediaId)}`, { title, alt });
  },

  setCover(mediaId) {
    return api.put(`/vendor-portal/media/${encodeURIComponent(mediaId)}/cover`);
  },

  albums() {
    return api.get("/vendor-portal/albums");
  },

  /** Saved whole, as shown: an album left out is gone, its pictures stay. */
  saveAlbums(albums) {
    return api.put("/vendor-portal/albums", { albums });
  },

  profile() {
    return api.get("/vendor-portal/profile");
  },

  saveProfile(payload) {
    return api.put("/vendor-portal/profile", payload);
  },

  microsite() {
    return api.get("/vendor-portal/microsite");
  },

  saveMicrositeSettings(payload) {
    return api.put("/vendor-portal/microsite/settings", payload);
  },

  /** The microsite's own wording, saved whole. */
  saveMicrositeContent(content) {
    return api.put("/vendor-portal/microsite/content", content);
  },

  setTheme(theme) {
    return api.put("/vendor-portal/microsite/theme", { theme });
  },

  publish(live) {
    return api.post("/vendor-portal/microsite/publish", null, { params: { live } });
  },

  micrositeVersions() {
    return api.get("/vendor-portal/microsite/versions");
  },

  /** Into the draft; visitors see it after the next publish. */
  restoreMicrosite(number) {
    return api.post(`/vendor-portal/microsite/versions/${number}/restore`);
  },

  setSlug(slug) {
    return api.put("/vendor-portal/application/slug", { slug });
  },

  team() {
    return api.get("/vendor-portal/users");
  },

  insights(windowDays = 90) {
    return api.get("/vendor-portal/insights", { params: { windowDays } });
  },

  /** Anonymous, from the public microsite. */
  /** PNG or JPG up to 1 MB. */
  setLogo(file) {
    const body = new FormData();
    body.append("file", file);
    return api.put("/vendor-portal/logo", body);
  },

  removeLogo() {
    return api.del("/vendor-portal/logo");
  },

  sendPublicInquiry(slug, payload) {
    return api.post(`/public/vendors/${encodeURIComponent(slug)}/inquiries`, payload);
  },
};

/** The server's data, whichever way the client wrapped it. */
export function unwrap(response) {
  return response?.data?.data ?? response?.data ?? response ?? null;
}

/** "Waiting for a reply" is two stages at once, so it travels as its own question. */
function asked({ workflow, ...rest } = {}) {
  return workflow === "AWAITING" ? { ...rest, awaiting: true } : { ...rest, workflow };
}

function compact(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ""),
  );
}
