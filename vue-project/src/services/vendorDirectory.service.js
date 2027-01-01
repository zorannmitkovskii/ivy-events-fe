import { api } from "@/services/api";

/**
 * The public vendor marketplace (IVY-703, IVY-704, IVY-705).
 *
 * <p>All open. A couple comparing photographers has no account yet, and making
 * them create one to look is how a marketplace stays empty.
 */
export const vendorDirectoryService = {
  search({ type, city, q, tag, budget, unit, currency, date, page = 0, size = 24 } = {}) {
    const params = { page, size };
    if (type) params.type = type;
    if (city) params.city = city;
    if (q) params.q = q;
    if (tag) params.tag = tag;
    if (budget) Object.assign(params, { budget, unit, currency });
    if (date) params.date = date;
    return api.get("/public/vendors", { params });
  },

  /** TD-13: up to three featured vendors; none before a trade or a city is chosen. */
  featured({ type, city, q, tag } = {}) {
    const params = {};
    if (type) params.type = type;
    if (city) params.city = city;
    if (q) params.q = q;
    if (tag) params.tag = tag;
    return api.get("/public/vendors/featured", { params });
  },

  cities() {
    return api.get("/public/vendors/cities");
  },

  /** 301 for an address a vendor used to live at; 404 for suspended. `locale`
   *  names the vendor's tags and picks the articles filed under them. */
  bySlug(slug, locale) {
    const params = locale ? { locale } : {};
    return api.get(`/public/vendors/${encodeURIComponent(slug)}`, { params });
  },

  /** Title, description, canonical and JSON-LD — the same thing the build-time
   *  prerender reads, so a title tag and an og:title cannot disagree. */
  seo(slug, lang) {
    const params = lang ? { lang } : {};
    return api.get(`/public/vendors/${encodeURIComponent(slug)}/seo`, { params });
  },

  reviews(vendorId) {
    return api.get(`/public/vendors/${encodeURIComponent(vendorId)}/reviews`);
  },

  rating(vendorId) {
    return api.get(`/public/vendors/${encodeURIComponent(vendorId)}/rating`);
  },
};

/** A vendor's own application and profile. */
export const vendorApplicationService = {
  schemaFor(type) {
    return api.get("/vendor-portal/application/schema", { params: { type } });
  },

  mine() {
    return api.get("/vendor-portal/application");
  },

  /** Opens a draft for the signed-in account and makes it the owner. */
  start({ name, type, city, phone, lang }) {
    return api.post("/vendor-portal/application/start", { name, type, city, phone, lang });
  },

  /** @param version the one the form was filled from; an older one is refused (VST-01) */
  updateFields(fields, version) {
    return api.put("/vendor-portal/application/fields", fields, { params: version ? { version } : {} });
  },

  submit() {
    return api.post("/vendor-portal/application/submit");
  },

  /** A rejected application becomes a draft again, with its data kept. */
  restart() {
    return api.post("/vendor-portal/application/restart");
  },

  changeSlug(slug) {
    return api.put("/vendor-portal/application/slug", { slug });
  },

  // ── changes to a public profile (VD-10) ────────────────────────────

  submitDraft() {
    return api.post("/vendor-portal/application/draft/submit");
  },

  takeBackDraft() {
    return api.post("/vendor-portal/application/draft/take-back");
  },

  discardDraft() {
    return api.del("/vendor-portal/application/draft");
  },

  /** Off the directory, or back on it. */
  setVisible(visible) {
    return api.put("/vendor-portal/application/visibility", { visible });
  },

  /** For an administrator: changes that wait, with what was public before. */
  drafts() {
    return api.get("/vendor-portal/application/drafts");
  },

  decideDraft(vendorId, { version, approve, note }) {
    return api.post(`/vendor-portal/application/${encodeURIComponent(vendorId)}/draft/decision`, { version, approve, note });
  },

  // ── moderation (admin) ──────────────────────────────────────────────

  queue(status) {
    return api.get("/vendor-portal/application/queue", { params: status ? { status } : {} });
  },

  /** What was decided so far, latest first (VD-05). */
  decisions(vendorId) {
    return api.get(`/vendor-portal/application/${encodeURIComponent(vendorId)}/decisions`);
  },

  /** @param toFix the parts the owner should put right */
  decide(vendorId, decision, note, toFix) {
    return api.post(`/vendor-portal/application/${encodeURIComponent(vendorId)}/decision`,
      { decision, note, toFix });
  },

  /** A draft and its owner's account together, for a vendor Ivy brings in. */
  open({ name, type, city, email, firstName, lastName }) {
    return api.post("/admin/vendors/applications", { name, type, city, email, firstName, lastName });
  },

  /** Every vendor, for choosing which one gets an owner. ADMIN reads them all. */
  allVendors() {
    return api.get("/vendors");
  },

  /**
   * Creates the account that runs one vendor (role VENDOR on it). The server
   * emails its owner how to set a password, and refuses with 409 when the vendor
   * already has an account — after that, its owner adds the staff.
   */
  createOwner(vendorId, { email, firstName, lastName }) {
    return api.post(`/admin/vendors/${encodeURIComponent(vendorId)}/owner`, { email, firstName, lastName });
  },
};

/** Reviews from the vendor's, a reader's and the administrator's side; the client's are with the booking. */
export const vendorReviewService = {
  mine() {
    return api.get("/vendor-portal/reviews");
  },

  /** Empty words take the answer back. */
  respond(reviewId, response) {
    return api.put(`/vendor-portal/reviews/${encodeURIComponent(reviewId)}/response`, { response });
  },

  report(reviewId, reason) {
    return api.post(`/reviews/${encodeURIComponent(reviewId)}/report`, { reason });
  },

  reported() {
    return api.get("/reviews/queue");
  },

  moderate(reviewId, decision, note) {
    return api.post(`/reviews/${encodeURIComponent(reviewId)}/moderate`, { decision, note });
  },
};
