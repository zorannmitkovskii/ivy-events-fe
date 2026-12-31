import { api } from "@/services/api";
import { unwrap } from "@/services/agencyRegistry.service";

const at = (id) => `/agency/vendors/${encodeURIComponent(id)}`;

const quotesOf = (eventId) => `/events/${encodeURIComponent(eventId)}/agency-quotes`;

/** The agency's own vendors, private to it. The public directory is `vendorDirectory.service` (AG-83). */
export const agencyVendorsService = {
  /** Archived ones included, marked `archived`. */
  async list() {
    return unwrap(await api.get("/agency/vendors")) || [];
  },
  async save(id, details) {
    return unwrap(id ? await api.put(at(id), details) : await api.post("/agency/vendors", details));
  },
  async favourite(id, on) {
    return unwrap(await api.put(`${at(id)}/favourite`, { on }));
  },
  /** What the vendors charge this agency; `price` is null for somebody who may not see amounts (AG-84). */
  async prices() {
    return unwrap(await api.get("/agency/vendors/prices")) || [];
  },
  async savePrice(vendorId, id, terms) {
    return unwrap(id ? await api.put(`/agency/vendors/prices/${encodeURIComponent(id)}`, terms) : await api.post(`${at(vendorId)}/prices`, terms));
  },
  removePrice(id) {
    return api.del(`/agency/vendors/prices/${encodeURIComponent(id)}`);
  },
  /** Taken for one event, on the terms of the day it was agreed. */
  async taken(eventId) {
    return unwrap(await api.get(`/events/${encodeURIComponent(eventId)}/agency-services`)) || [];
  },
  /** @param source `{ priceId, quantity }`, or `{ quoteId }`; every change answers with the whole list */
  async take(eventId, source) {
    return unwrap(await api.post(`/events/${encodeURIComponent(eventId)}/agency-services`, source));
  },
  /** The vendor's later version instead of the one agreed; an item of the budget follows it (VD-49). */
  async takeNewer(eventId, id, version) {
    return unwrap(await api.post(`/events/${encodeURIComponent(eventId)}/agency-services/${encodeURIComponent(id)}/newer`, { version }));
  },
  /** Where the vendor stands with the term (AG-86). */
  async book(eventId, id, booking) {
    return unwrap(await api.put(`/events/${encodeURIComponent(eventId)}/agency-services/${encodeURIComponent(id)}/booking`, booking));
  },
  /** Into the event's budget; asked for again, it is still one item (AG-87). */
  async toBudget(eventId, id, money) {
    return unwrap(await api.put(`/events/${encodeURIComponent(eventId)}/agency-services/${encodeURIComponent(id)}/budget`, money));
  },
  /** @param outcome REFUND or COST: what became of the money given for a cancelled service */
  async decideAdvance(eventId, id, outcome) {
    return unwrap(await api.put(`/events/${encodeURIComponent(eventId)}/agency-services/${encodeURIComponent(id)}/advance`, { outcome }));
  },
  async giveUp(eventId, id) {
    return unwrap(await api.del(`/events/${encodeURIComponent(eventId)}/agency-services/${encodeURIComponent(id)}`));
  },
  /** Quotes asked of the agency's own vendors for one event (AG-85). Every change answers with the whole list. */
  async quotes(eventId) {
    return unwrap(await api.get(quotesOf(eventId))) || [];
  },
  /** What each vendor would read; sends nothing. */
  async previewQuotes(eventId, ask) {
    return unwrap(await api.post(`${quotesOf(eventId)}/preview`, ask));
  },
  async askQuotes(eventId, ask) {
    return unwrap(await api.post(quotesOf(eventId), ask));
  },
  async answerQuote(eventId, requestId, quoteId, answer) {
    return unwrap(await api.put(`${quotesOf(eventId)}/${requestId}/quotes/${quoteId}`, answer));
  },
  /** The agency's no; the vendor hears of it when they answer on Ivy (VD-48). */
  async refuseQuote(eventId, requestId, quoteId) {
    return unwrap(await api.post(`${quotesOf(eventId)}/${requestId}/quotes/${quoteId}/refuse`));
  },
  async favouriteQuote(eventId, requestId, quoteId, on) {
    return unwrap(await api.put(`${quotesOf(eventId)}/${requestId}/quotes/${quoteId}/favourite`, { on }));
  },
  async removeQuotes(eventId, requestId) {
    return unwrap(await api.del(`${quotesOf(eventId)}/${requestId}`));
  },
  /** Working together on Ivy, by card (VD-46): `{ agencyVendorId, status, since }`, the latest of each. */
  async partnerships() {
    return unwrap(await api.get("/agency/vendors/partnerships")) || [];
  },
  /** What the vendors who work with this agency charge it on Ivy (VD-47); read only. */
  async partnerPrices() {
    return unwrap(await api.get("/agency/vendors/partner-prices")) || [];
  },
  async invite(id) {
    return unwrap(await api.post(`${at(id)}/partnership`)) || [];
  },
  async endPartnership(id) {
    return unwrap(await api.del(`${at(id)}/partnership`)) || [];
  },
  async archive(id, on) {
    return unwrap(await api.put(`${at(id)}/archived`, { on }));
  },
};
