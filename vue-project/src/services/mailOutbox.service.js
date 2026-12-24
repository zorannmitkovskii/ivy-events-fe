import { api } from "@/services/api";

/**
 * The mail queue, for the platform's administrators (IVA-1.5): how much
 * waits, how much failed and why, and "send again" for one failed mail.
 */
export const mailOutboxService = {
  overview() {
    return api.get("/admin/mail-outbox");
  },

  retry(id) {
    return api.post(`/admin/mail-outbox/${encodeURIComponent(id)}/retry`);
  },
};
