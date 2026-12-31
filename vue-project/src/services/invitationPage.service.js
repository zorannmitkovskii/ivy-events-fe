import publicApi from "@/services/backendApi";
import { api } from "@/services/api";
import { crmService } from "@/services/crm.service";

export const invitationPageService = {
  async getByEventId(eventId) {
    const response = await publicApi.get(
      `/public/invitation-page/${encodeURIComponent(eventId)}`
    );
    return response.data;
  },

  /**
   * One version somebody was asked to approve, as it was sent (AG-27): from
   * their own space, or for the agency and the couple. 'draft' is the event now.
   */
  async getVersion(eventId, approval, space) {
    const response = space
      ? await api.get(`/client-spaces/${encodeURIComponent(space)}/approvals/${encodeURIComponent(approval)}`)
      : approval === "draft"
        ? await crmService.approvalDraft(eventId, "INVITATION")
        : await crmService.approvalContent(approval);
    return response.data;
  },
};
