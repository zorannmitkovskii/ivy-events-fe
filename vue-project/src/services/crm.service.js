import { api } from "@/services/api";

/**
 * The agency side (EPIC-10).
 *
 * <p>No call here takes an organization id. The server reads it from the token,
 * and an endpoint that accepted one would be an endpoint somebody eventually
 * calls with a competitor's.
 */
export const crmService = {
  // ── pipeline (IVY-1001) ────────────────────────────────────────────────

  pipeline() {
    return api.get("/crm/leads");
  },

  /** What to do next, soonest first — the list an agency opens in the morning. */
  open() {
    return api.get("/crm/leads/open");
  },

  createLead(lead) {
    return api.post("/crm/leads", lead);
  },

  updateLead(leadId, lead) {
    return api.put(`/crm/leads/${encodeURIComponent(leadId)}`, lead);
  },

  /** Who can answer for a client; any colleague who works with clients may ask. */
  leadTeam() {
    return api.get("/crm/leads/team");
  },

  moveTo(leadId, stage) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/stage`, { stage });
  },

  /** `into`: `{eventId}` of an event already there, or `{event}` to make. Idempotent on the server: called twice it returns the same event rather
   *  than a second wedding in the agency's count. */
  win(leadId, into = {}) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/win`, into);
  },

  /** Events a won client can be connected to: the caller's own, with no client yet. */
  connectableEvents() {
    return api.get("/crm/leads/connectable-events");
  },

  lose(leadId, reason, note) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/lose`, { reason, note });
  },

  assign(leadId, ownerId) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/owner`, { ownerId });
  },

  /** What was talked about for one request, newest first (AG-69). Writing answers with the whole list. */
  talks(leadId) {
    return api.get(`/crm/leads/${encodeURIComponent(leadId)}/talks`);
  },

  writeTalk(leadId, talk) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/talks`, talk);
  },

  // ── messages from templates (AG-116) ───────────────────────────────────

  messageTemplates() {
    return api.get("/crm/message-templates");
  },

  writeMessageTemplate(kind, lang, text) {
    return api.put(`/crm/message-templates/${kind}/${lang}`, text);
  },

  publishMessageTemplate(kind, lang) {
    return api.post(`/crm/message-templates/${kind}/${lang}/publish`, {});
  },

  dropMessageTemplate(kind, lang) {
    return api.del(`/crm/message-templates/${kind}/${lang}`);
  },

  /** To the caller's own address, with invented data. */
  testMessageTemplate(kind, lang) {
    return api.post(`/crm/message-templates/${kind}/${lang}/test`, {});
  },

  previewMessage(leadId, ask) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/messages/preview`, ask);
  },

  sendMessage(leadId, message) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/messages`, message);
  },

  lossReasons() {
    return api.get("/crm/leads/loss-reasons");
  },

  // ── clients (AG-68) ────────────────────────────────────────────────────

  clients() {
    return api.get("/crm/clients");
  },

  /** The client's people, requests, events, and who else may be the same client. */
  client(clientId) {
    return api.get(`/crm/clients/${encodeURIComponent(clientId)}`);
  },

  createClient(client) {
    return api.post("/crm/clients", client);
  },

  updateClient(clientId, client) {
    return api.put(`/crm/clients/${encodeURIComponent(clientId)}`, client);
  },

  /** Without an id it is a new person. */
  saveContact(clientId, contactId, contact) {
    const all = `/crm/clients/${encodeURIComponent(clientId)}/contacts`;
    return contactId ? api.put(`${all}/${encodeURIComponent(contactId)}`, contact) : api.post(all, contact);
  },

  removeContact(clientId, contactId) {
    return api.del(`/crm/clients/${encodeURIComponent(clientId)}/contacts/${encodeURIComponent(contactId)}`);
  },

  /** Clients with this phone or e-mail; sent in the body, so neither ends up in an address. */
  clientMatches(contact) {
    return api.post("/crm/clients/matches", contact);
  },

  mergeClients(keepId, otherId) {
    return api.post(`/crm/clients/${encodeURIComponent(keepId)}/merge`, { otherId });
  },

  newClientEvent(clientId, event) {
    return api.post(`/crm/clients/${encodeURIComponent(clientId)}/events`, event);
  },

  // ── proposals (IVY-1003) ───────────────────────────────────────────────

  proposalsFor(leadId) {
    return api.get(`/crm/leads/${encodeURIComponent(leadId)}/proposals`);
  },

  /**
   * @param proposal carries agencyFee and plannedBudget as two separate fields.
   *   They are never added: the fee is what the client pays this agency, the
   *   budget is what they will spend with suppliers.
   */
  createProposal(leadId, proposal) {
    return api.post(`/crm/leads/${encodeURIComponent(leadId)}/proposals`, proposal);
  },

  /** A draft is changed as it stands; an offer the client was given gets a draft of its next version. */
  changeProposal(proposalId, proposal) {
    return api.put(`/crm/proposals/${encodeURIComponent(proposalId)}`, proposal);
  },

  sendProposal(proposalId) {
    return api.post(`/crm/proposals/${encodeURIComponent(proposalId)}/send`, {});
  },

  discardProposal(proposalId) {
    return api.del(`/crm/proposals/${encodeURIComponent(proposalId)}`);
  },

  proposalTotals(lines) {
    return api.post("/crm/proposals/totals", lines);
  },

  proposalPdf(proposalId) {
    return api.get(`/crm/proposals/${encodeURIComponent(proposalId)}/pdf`, { responseType: "blob" });
  },

  acceptProposal(proposalId) {
    return api.post(`/crm/proposals/${encodeURIComponent(proposalId)}/accept`, {});
  },

  // ── approvals (IVY-1002) ───────────────────────────────────────────────

  approvals(eventId) {
    return api.get(`/crm/approvals/event/${encodeURIComponent(eventId)}`);
  },

  approvers(eventId) {
    return api.get(`/crm/approvals/event/${encodeURIComponent(eventId)}/approvers`);
  },

  /** What would be sent now. */
  approvalDraft(eventId, kind, itemId) {
    return api.get(`/crm/approvals/event/${encodeURIComponent(eventId)}/draft`, { params: { kind, ...(itemId && { itemId }) } });
  },

  /** What that version said. */
  approvalContent(requestId) {
    return api.get(`/crm/approvals/${encodeURIComponent(requestId)}/content`);
  },

  requestApproval(eventId, request) {
    return api.post(`/crm/approvals/event/${encodeURIComponent(eventId)}`, request);
  },

  decideApproval(requestId, approve, comment) {
    return api.post(`/crm/approvals/${encodeURIComponent(requestId)}/decision`,
      { approve, comment });
  },

  // ── agency settings (IVY-1004, 1005, 1006) ─────────────────────────────

  branding() {
    return api.get("/crm/agency/branding");
  },

  uploadLogo(file) {
    const form = new FormData();
    form.append("file", file);
    return api.post("/crm/agency/branding/logo", form);
  },

  saveBranding(branding) {
    return api.put("/crm/agency/branding", branding);
  },

  plan() {
    return api.get("/crm/agency/plan");
  },

  /** The agency's preferences: timezone, currency, language, notifications. */
  agencySettings() {
    return api.get("/crm/agency/settings");
  },

  /** Owner only; the server refuses a member. */
  saveAgencySettings(settings) {
    return api.put("/crm/agency/settings", settings);
  },

  profitability() {
    return api.get("/crm/agency/profitability");
  },

  leadSources() {
    return api.get("/crm/agency/lead-sources");
  },

  /** Revoked codes included — one that vanished when it stopped working leaves
   *  whoever printed it wondering whether it ever existed. */
  referralCodes() {
    return api.get("/crm/agency/referral-codes");
  },

  createReferralCode(code, rewardNote) {
    return api.post("/crm/agency/referral-codes", { code, rewardNote });
  },

  /**
   * Credits an event to a code.
   *
   * <p>Event-scoped, not organization-scoped: the person entering the code is
   * the couple or their organizer, never the restaurant that earns from it.
   */
  claimReferralCode(eventId, code) {
    return api.post(`/crm/agency/referral-codes/claim/${encodeURIComponent(eventId)}`, { code });
  },

  revokeReferralCode(codeId) {
    return api.del(`/crm/agency/referral-codes/${encodeURIComponent(codeId)}`);
  },
};
