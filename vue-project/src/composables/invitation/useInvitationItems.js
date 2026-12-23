import { ref } from 'vue';
import { AgendaType } from '@/enums/AgendaType';
import { EventDetailType } from '@/enums/EventDetailType';
import { StoryType } from '@/enums/StoryType';

/** A new entry's fields are saved this long after the last change (as autosave). */
export const ITEM_AUTOSAVE_MS = 1500;

/** The first type no entry of the list has yet (else the first one). */
function firstFreeType(types, items) {
  const used = new Set((items || []).map((i) => i.type || i.agendaType));
  const all = Object.values(types);
  return all.find((t) => !used.has(t)) || all[0];
}

/**
 * Adding an entry to the programme, the event details or the story (TD-06 §4):
 * the entry is created when "Add" is pressed (its fields empty), opened one
 * level deeper, and its fields save by themselves 1.5 s after a change — no
 * "Save" or "Create" button. Going back without changing anything deletes the
 * empty entry again. A draft without an event keeps its entries on this
 * device, as before (useInvitationEditMode).
 *
 * @param ctx the invitation's shared context (useWeddingInvitation)
 */
export function createInvitationItems(ctx) {
  const {
    agenda, eventDetails, ourStory, openModal, closeModal, markDirty, toast,
    handleItemCreate, dropExamplesOf,
    handleAgendaUpdate, handleEventDetailUpdate, handleOurStoryUpdate,
    handleAgendaDelete, handleEventDetailDelete, handleOurStoryDelete,
  } = ctx;

  const SECTIONS = {
    agenda: {
      modal: 'agendaItem',
      list: agenda,
      defaults: (items) => ({ type: firstFreeType(AgendaType, items), time: '00:00' }),
      update: (payload) => handleAgendaUpdate(payload),
      remove: (id) => handleAgendaDelete(id),
    },
    eventDetails: {
      modal: 'eventDetail',
      list: eventDetails,
      defaults: (items) => ({ type: firstFreeType(EventDetailType, items), eventDate: null, time: '00:00', location: null, visibility: 'PUBLIC' }),
      update: (payload) => handleEventDetailUpdate(payload),
      remove: (id) => handleEventDetailDelete(id),
    },
    ourStory: {
      modal: 'ourStoryItem',
      list: ourStory,
      defaults: (items) => ({ type: firstFreeType(StoryType, items), description: '', storyDate: null, showTitle: true }),
      update: (payload, file) => handleOurStoryUpdate(payload, file),
      remove: (id) => handleOurStoryDelete(id),
    },
  };

  // The entry made by "Add" while it is open: { section, id, touched }.
  const newItem = ref(null);
  // The latest change of the open entry, not saved yet: { section, payload, file }.
  let pending = null;
  let timer = null;

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  /** Writes the open entry's waiting change now (before leaving, "Done", another entry). */
  async function flushItemEdits() {
    clearTimer();
    const p = pending;
    pending = null;
    if (!p) return;
    try {
      await SECTIONS[p.section].update(p.payload, p.file);
    } catch (e) {
      console.error('[invitation] saving an entry failed', e);
      ctx.noteEditRefused?.(e);
      toast?.apiError?.(e);
    }
  }

  /** "Add": the entry exists at once and opens; null when it could not be created. */
  async function addListItem(section) {
    const def = SECTIONS[section];
    if (!def) return null;
    await flushItemEdits();
    let row = null;
    try {
      row = await handleItemCreate(section, def.defaults(def.list.items.value));
    } catch (e) {
      console.error('[invitation] creating an entry failed', e);
      ctx.noteEditRefused?.(e);
      toast?.apiError?.(e);
      return null;
    }
    if (!row) return null;
    newItem.value = { section, id: row.id, touched: false };
    openModal(def.modal, row);
    return row;
  }

  /** A field of an open entry changed: saved 1.5 s after the last change. */
  function changeListItem(section, payload, file = null) {
    if (!SECTIONS[section] || !payload) return;
    // A form that does not show the type (a story in some designs) keeps the entry's.
    if (payload.type === undefined && payload.id) {
      const item = SECTIONS[section].list.items.value.find((x) => x.id === payload.id);
      const type = item?.type ?? item?.agendaType;
      if (type) payload = { ...payload, type };
    }
    const open = newItem.value;
    if (open && open.id === payload.id && !open.touched) {
      open.touched = true;
      // Now the person's own entry: the design's examples make room for it.
      dropExamplesOf(section);
    }
    if (pending && pending.payload?.id !== payload.id) flushItemEdits();
    const keepFile = pending && pending.payload?.id === payload.id ? pending.file : null;
    pending = { section, payload, file: file || keepFile };
    clearTimer();
    timer = setTimeout(flushItemEdits, ITEM_AUTOSAVE_MS);
    // Unsaved until the entry is written (the leave guard and "Done" wait for it).
    markDirty();
  }

  /** "Back" from an entry: an untouched new entry goes again; else its change is saved. */
  async function closeListItem() {
    const open = newItem.value;
    newItem.value = null;
    if (open && !open.touched) {
      clearTimer();
      pending = null;
      await SECTIONS[open.section].remove(open.id);
      return;
    }
    await flushItemEdits();
    closeModal();
  }

  /** The entry's own "Delete". */
  async function deleteListItem(section, id) {
    if (newItem.value?.id === id) newItem.value = null;
    if (pending?.payload?.id === id) {
      clearTimer();
      pending = null;
    }
    await SECTIONS[section]?.remove(id);
  }

  function hasPendingItemEdit() {
    return !!pending;
  }

  return {
    newItem, addListItem, changeListItem, closeListItem, deleteListItem,
    flushItemEdits, hasPendingItemEdit,
  };
}
