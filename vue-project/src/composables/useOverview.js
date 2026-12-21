import { ref, computed, onMounted } from "vue";
import { getDemoOverview } from "@/demo/overview.demo";
import { eventsService } from "@/services/events.service";
import { tasksService } from "@/services/tasks.service";
import { guestsService } from "@/services/guests.service";
import { budgetsService } from "@/services/budgets.service";
import { tablesService } from "@/services/tables.service";
import { mediaService } from "@/services/media.service";
import { onboardingStore, setSelectedCategory, setEventStatus, setInvitationName } from "@/store/onboarding.store";
import { EventCategoryEnum } from "@/enums/EventCategory";
import { canOfferPublish } from "@/utils/publishStep";
import i18n from "@/i18n";

export function useOverview() {
  const eventId = computed(() => onboardingStore.eventId);

  // The demo figures are for a screen with no event yet. A real event starts
  // from zero and fills in from the server: a new event once showed the
  // demo's "85%" and "Next milestone is final fitting" as its own.
  const data = eventId.value ? emptyOverview() : getDemoOverview(eventId.value);

  const event = ref(data.event);
  const overview = ref(data.overview);

  async function loadEvent() {
    try {
      const ev = await eventsService.getById(eventId.value);
      event.value.name = ev.name || ev.title || "";
      event.value.status = ev.status || "PLANNING";
      setEventStatus(ev.status || "PLANNING");

      const cat = ev.categoryType || ev.category || "";
      if (cat) {
        const upper = cat.toUpperCase().replace(/\s+/g, "_");
        const match = Object.values(EventCategoryEnum).find(v => v === upper);
        setSelectedCategory(match || cat);
      }

      // Store invitation name for preselection
      const invName = ev.invitation?.invitationName;
      if (invName) setInvitationName(invName);
      event.value.canPublish = canOfferPublish({ status: ev.status, category: cat.toUpperCase(), hasInvitation: !!invName });

      if (ev.date || ev.eventDate) {
        const dateStr = ev.date || ev.eventDate;
        event.value.rawDate = dateStr;
        const d = new Date(dateStr);
        event.value.date = d.toLocaleDateString(i18n.global.locale.value, { year: "numeric", month: "long", day: "numeric" });

        const now = new Date();
        now.setHours(0, 0, 0, 0);
        d.setHours(0, 0, 0, 0);
        event.value.daysLeft = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
      }
    } catch {
      // keep demo data as fallback
    }
  }

  async function loadTasksData() {
    try {
      const [upcoming, completion] = await Promise.all([
        tasksService.getUpcoming(eventId.value),
        tasksService.getCompletionPercent(eventId.value)
      ]);

      if (Array.isArray(upcoming)) {
        overview.value.tasks = upcoming.map((t) => ({
          id: t.id,
          title: t.title,
          note: t.description || "",
          due: formatDue(t.dueDate ?? t.date)
        }));
      }

      // The server calls it `percent`; `completionPercent` is read too in
      // case an older build still sends that name.
      const raw = completion?.percent ?? completion?.completionPercent;
      if (typeof raw === "number" && Number.isFinite(raw)) {
        const percent = Math.round(raw);
        overview.value.progress = percent;
        overview.value.progressMessage = tr("overview.progressMessage", { percent });
      }
    } catch {
      // keep demo data as fallback
    }
  }

  async function loadStatusCounts() {
    try {
      const counts = await guestsService.getStatusCounts(eventId.value);
      const confirmed = counts.confirmed || 0;
      const awaitingReply = counts.awaitingReply || 0;
      const declined = counts.declined || 0;
      const notInvited = counts.notInvited || 0;
      overview.value.rsvp = {
        total: confirmed + awaitingReply + declined + notInvited,
        confirmed,
        awaitingReply,
        declined,
        notInvited
      };
    } catch {
      // keep demo data as fallback
    }
  }

  async function loadGuestCount() {
    try {
      const data = await guestsService.getCount(eventId.value);
      const total = Number(data.total || 0);
      const adults = Number(data.adults || 0);
      const children = Number(data.children || 0);
      overview.value.totalGuests = total;
      overview.value.guestsMeta = [
        { label: tr("overview.adults"), value: adults },
        { label: tr("overview.children"), value: children }
      ];
    } catch {
      // keep demo data as fallback
    }
  }

  async function loadBudgetSummary() {
    try {
      const list = await budgetsService.list(eventId.value);
      const data = Array.isArray(list) ? list[0] : list;
      if (!data) {
        overview.value.budget = { currency: DEFAULT_CURRENCY, total: 0, used: 0, remaining: 0, items: [] };
        return;
      }
      const amount = Number(data.amount || 0);
      const remainAmount = Number(data.remainAmount || 0);
      const used = amount - remainAmount;
      overview.value.budget = {
        currency: data.currency || DEFAULT_CURRENCY,
        total: amount,
        used,
        remaining: remainAmount,
        items: (data.expensesByCategory || []).map((c) => ({
          name: c.category,
          used: Number(c.totalAmount || 0),
          limit: Number(c.totalAmount || 0)
        }))
      };
    } catch {
      // keep demo data as fallback
    }
  }

  async function loadTablesSummary() {
    try {
      const list = await tablesService.getTables(eventId.value);
      const tables = Array.isArray(list) ? list : [];
      overview.value.tablesTotal = tables.length;
      overview.value.tablesAssigned = tables.filter(t => (t.assignedGuests || 0) >= (t.maxGuest || 1)).length;
      overview.value.assignedGuests = tables.reduce((sum, t) => sum + (t.assignedGuests || 0), 0);
      overview.value.totalGuestsForTables = tables.reduce((sum, t) => sum + (t.maxGuest || 0), 0);
      overview.value.tablesRaw = tables;
    } catch {
      // keep demo data as fallback
    }
  }

  async function loadGalleryPreview() {
    try {
      const data = await mediaService.list(eventId.value, { page: 0, size: 6 });
      const list = Array.isArray(data)
        ? data
        : (data?.content && Array.isArray(data.content)) ? data.content : [];
      overview.value.galleryImages = list;
    } catch {
      overview.value.galleryImages = [];
    }
  }

  onMounted(() => {
    // Nothing to ask for until an event is chosen. These calls used to go out
    // with an empty eventId and fail; every loader catches its own error and
    // keeps the demo figures, so seven failed requests looked exactly like a
    // populated dashboard. The backend now refuses an unscoped request
    // outright, which makes firing them both useless and noisy.
    if (!eventId.value) return;

    loadEvent();
    loadTasksData();
    loadStatusCounts();
    loadGuestCount();
    loadBudgetSummary();
    loadTablesSummary();
    loadGalleryPreview();
  });

  return {
    event,
    overview
  };
}

const tr = (key, params) => i18n.global.t(key, params);

/** Budgets are kept in denars unless the event says otherwise. */
const DEFAULT_CURRENCY = "MKD";

/** A real event before the server has answered: nothing done, nothing spent. */
function emptyOverview() {
  return {
    event: { name: "", date: "", rawDate: "", daysLeft: 0, status: "" },
    overview: {
      totalGuests: 0,
      guestsMeta: [
        { label: tr("overview.adults"), value: 0 },
        { label: tr("overview.children"), value: 0 },
      ],
      tablesAssigned: 0,
      tablesTotal: 0,
      assignedGuests: 0,
      totalGuestsForTables: 0,
      budget: { currency: DEFAULT_CURRENCY, total: 0, used: 0, remaining: 0, items: [] },
      rsvp: { total: 0, confirmed: 0, awaitingReply: 0, declined: 0, notInvited: 0 },
      tasks: [],
      galleryImages: [],
      progress: 0,
      progressMessage: tr("overview.progressMessage", { percent: 0 }),
    },
  };
}

export function formatDue(raw) {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  const diff = Math.ceil((d - new Date()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return tr("overview.dueToday");
  if (diff === 1) return tr("overview.dueTomorrow");
  if (diff < 0) return tr("overview.dueOverdue");
  return tr("overview.dueInDays", { n: diff });
}
