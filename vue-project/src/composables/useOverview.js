import { ref, computed, onMounted } from "vue";
import { eventsService } from "@/services/events.service";
import { tasksService } from "@/services/tasks.service";
import { guestsService } from "@/services/guests.service";
import { budgetsService } from "@/services/budgets.service";
import { tablesService } from "@/services/tables.service";
import { mediaService } from "@/services/media.service";
import { onboardingStore, setSelectedCategory, setEventStatus, setInvitationName } from "@/store/onboarding.store";
import { EventCategoryEnum } from "@/enums/EventCategory";
import { canOfferPublish } from "@/utils/publishStep";
import { plannedWithoutInvitation } from "@/utils/withoutInvitation";
import { clientLine } from "@/utils/agencyFormat";
import { galleryPage } from "@/utils/galleryItems";
import i18n from "@/i18n";
import { eventDay } from "@/utils/localeDate";

export function useOverview() {
  const eventId = computed(() => onboardingStore.eventId);

  // From zero, filled in from the server; never invented figures.
  const data = emptyOverview();

  const event = ref(data.event);
  const overview = ref(data.overview);
  const may = ref({ guests: true, addGuests: true, seating: true, budget: true, editInvitation: true });

  async function loadEvent() {
    const id = eventId.value;
    try {
      const ev = await eventsService.getById(id);
      // Another event was chosen meanwhile: this one's category and status are not its (ST-02).
      if (id !== eventId.value) return;
      event.value.name = ev.name || ev.title || "";
      event.value.status = ev.status || "PLANNING";
      event.value.loaded = true;
      event.value.hasDesign = !!ev.invitation?.invitationName;
      event.value.withoutInvitation = plannedWithoutInvitation(ev);
      const info = ev.eventInfo || {};
      event.value.client = clientLine({ name: ev.name, client: [info.brideName?.name, info.groomName].filter(Boolean).join(" & ") });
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
      event.value.category = cat.toUpperCase();
      event.value.canPublish = canOfferPublish({ status: ev.status, category: cat.toUpperCase(), hasInvitation: !!invName });

      if (ev.date || ev.eventDate) {
        const dateStr = ev.date || ev.eventDate;
        event.value.rawDate = dateStr;
        const d = eventDay(dateStr);
        event.value.date = d.toLocaleDateString(i18n.global.locale.value, { year: "numeric", month: "long", day: "numeric" });

        const now = new Date();
        now.setHours(0, 0, 0, 0);
        d.setHours(0, 0, 0, 0);
        event.value.daysLeft = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
      }
    } catch {
      // The card stays at zero.
    }
  }

  /** What the viewer may see here. Not known, every card stays: the server decides either way. */
  async function loadAccess() {
    try {
      const response = await eventsService.myAccess(eventId.value);
      const access = response?.data ?? response;
      if (!Array.isArray(access?.scopes)) return;
      const has = (scope) => access.scopes.includes(scope);
      may.value = {
        guests: has("guests:read"),
        addGuests: has("guests:write"),
        seating: has("seating:read"),
        budget: has("budget:read"),
        editInvitation: !!access.canEditInvitation
      };
    } catch {
      // The cards stay.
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
          done: t.status === "DONE",
          due: t.status === "DONE" ? tr("tables.tasks.completed") : formatDue(t.dueDate ?? t.date)
        }));
      }

      // The server calls it `percent`; `completionPercent` is read too in
      // case an older build still sends that name.
      const raw = completion?.percent ?? completion?.completionPercent;
      if (typeof raw === "number" && Number.isFinite(raw)) {
        const percent = Math.round(raw);
        overview.value.progress = percent;
        // The task list and the calendar show parts of these; the words say which (US-05).
        overview.value.catchUpTasks = completion.catchUp || 0;
        overview.value.progressMessage = [
          completion.total ? tr("overview.progressCounts", { percent, done: completion.done, total: completion.total }) : tr("overview.progressMessage", { percent }),
          completion.catchUp ? tr("overview.progressCatchUp", { count: completion.catchUp }) : ""
        ].filter(Boolean).join(" ");
      }
    } catch {
      // The card stays at zero.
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
      // The card stays at zero.
    }
  }

  async function loadGuestCount() {
    try {
      const data = await guestsService.getCount(eventId.value);
      const total = Number(data.total || 0);
      const adults = Number(data.adults || 0);
      const children = Number(data.children || 0);
      overview.value.totalGuests = total;
      overview.value.guestsCounted = true;
      overview.value.guestsMeta = [
        { label: tr("overview.adults"), value: adults },
        { label: tr("overview.children"), value: children }
      ];
    } catch {
      // The card stays at zero.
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
      // The card stays at zero.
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
      // The card stays at zero.
    }
  }

  async function loadGalleryPreview() {
    overview.value.galleryState = "loading";
    try {
      const data = await mediaService.list(eventId.value, { page: 0, size: 6 });
      const { items, total } = galleryPage(data);
      Object.assign(overview.value, { galleryImages: items, galleryTotal: total, galleryState: "ready" });
    } catch {
      // Not read is not empty.
      overview.value.galleryState = "failed";
    }
  }

  onMounted(() => {
    // Nothing to ask for until an event is chosen.
    if (!eventId.value) return;

    loadEvent();
    loadAccess();
    loadTasksData();
    loadStatusCounts();
    loadGuestCount();
    loadBudgetSummary();
    loadTablesSummary();
    loadGalleryPreview();
  });

  return {
    event,
    overview,
    may,
    loadGalleryPreview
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
      catchUpTasks: 0,
      galleryImages: [],
      galleryTotal: 0,
      galleryState: "loading",
      progress: 0,
      progressMessage: tr("overview.progressMessage", { percent: 0 }),
    },
  };
}

export function formatDue(raw) {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  // Days on the calendar, not hours from now: at ten in the morning, noon is still today.
  const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.round((midnight(d) - midnight(new Date())) / (1000 * 60 * 60 * 24));
  if (diff === 0) return tr("overview.dueToday");
  if (diff === 1) return tr("overview.dueTomorrow");
  if (diff < 0) return tr("overview.dueOverdue");
  return tr("overview.dueInDays", { n: diff });
}
