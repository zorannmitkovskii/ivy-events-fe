import { reactive } from "vue";

const STORAGE_KEY = 'onboarding_state_v1';

const defaultState = () => ({
  email: '',
  isEmailVerified: false,
  selectedCategory: '',
  // The finer event type (IVY-201). Only asked where the category is
  // ambiguous — a birthday is either an adult's or a child's, and they are
  // two different products.
  selectedTypeCode: '',
  // The event's basics, asked before the design (INV-104): names or a title,
  // date, time, the event's own timezone and a location. The design cards and
  // the invitation preview are personalised from these. Read through
  // `normalizeBasics` (utils/eventBasics) — older saves have location as a
  // string and no time/timezone.
  eventDetails: {
    brideName: '',
    groomName: '',
    title: '',
    date: '',
    time: '',
    timezone: 'Europe/Skopje',
    location: { name: '', address: '' }
  },
  eventId: '',
  invitationName: '',
  // Where the chosen design opens in the editor ("invitations/<slug>"), so
  // the stepper (INV-102) can lead back to it from any step. The design's
  // address, not a progress flag.
  invitationPath: '',
  eventStatus: '',
  selectedPackageType: '',
  // The occasion the package was chosen for on the price list: every occasion
  // has packages of the same types at its own prices.
  selectedPackageCategory: '',
  // The package was picked after the invitation being made: signing up is
  // about the package then, also when it is for another occasion.
  packagePickedLast: false
});

export const onboardingStore = reactive(defaultState());

/**
 * Whose onboarding this is.
 *
 * <p>Kept beside the state because the state alone cannot say. It used to be
 * cleared on logout and nowhere else, so any session that ended without one —
 * an expired token, a closed browser, a second account signed up on the same
 * machine — left the previous person's {@code eventId} in localStorage for
 * whoever signed in next. The new account then sent
 * {@code PUT /events/full/<somebody else's event>} and was refused, correctly,
 * with a 403 that looked like a permissions bug in the backend.
 */
const OWNER_KEY = 'onboarding_owner_v1';

/**
 * Hands the saved onboarding to whoever just signed in, dropping whatever was
 * not theirs.
 *
 * <p>Not simply "clear on login". Onboarding is deliberately collected
 * <em>before</em> the account exists — category, invitation, the verified flag
 * — and wiping it at login would throw away the signup the person is in the
 * middle of. So the two cases are separated:
 *
 * <ul>
 *   <li><b>A different known owner</b> — another person used this browser.
 *       Everything goes.</li>
 *   <li><b>No owner recorded</b> — pre-login onboarding, which belongs to the
 *       account being created. The choices stay. The {@code eventId} does not:
 *       an event can only be created by an authenticated session, so an
 *       unowned one was somebody else's, and it is the single field that sends
 *       a write to another person's event.</li>
 * </ul>
 *
 * @param userId the signed-in subject. Null clears the marker only.
 * @returns true when anything was discarded
 */
export function claimOnboardingFor(userId) {
  let previous = null;
  try {
    previous = localStorage.getItem(OWNER_KEY);
  } catch {
    return false;
  }

  let discarded = false;

  if (!userId) {
    try {
      localStorage.removeItem(OWNER_KEY);
    } catch { /* nothing to remove */ }
    return false;
  }

  if (previous && previous !== userId) {
    clearOnboarding();
    discarded = true;
  } else if (!previous && onboardingStore.eventId) {
    // Kept the rest, dropped the one field that could not be theirs.
    setEventId('');
    onboardingStore.eventStatus = '';
    persist();
    discarded = true;
  }

  try {
    localStorage.setItem(OWNER_KEY, userId);
    rememberForTab();
  } catch {
    // A browser refusing storage still got the clearing above, which is the
    // half that matters.
  }
  return discarded;
}

/**
 * The event open in this tab, kept for the tab alone (US-02).
 *
 * <p>The state is shared by every tab of the browser, so an event opened in a
 * second one used to replace the first tab's event on its next refresh: the
 * guests on screen became another couple's without a word. A new tab still
 * starts from the shared state, the event opened last.
 */
const TAB_KEY = 'onboarding_tab_event_v1';
const TAB_FIELDS = ['eventId', 'selectedCategory', 'selectedTypeCode', 'invitationName', 'invitationPath'];

function ownerNow() {
  try { return localStorage.getItem(OWNER_KEY) || ''; } catch { return ''; }
}

function rememberForTab() {
  try {
    if (!onboardingStore.eventId) {
      sessionStorage.removeItem(TAB_KEY);
      return;
    }
    const event = Object.fromEntries(TAB_FIELDS.map((field) => [field, onboardingStore[field]]));
    sessionStorage.setItem(TAB_KEY, JSON.stringify({ ...event, owner: ownerNow() }));
  } catch { /* storage refused: the tab follows the shared state, as before */ }
}

/** Not when somebody else signed in from another tab meanwhile: the event is not theirs. */
function restoreForTab() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(TAB_KEY) || 'null');
    if (!kept?.eventId || kept.owner !== ownerNow()) return;
    for (const field of TAB_FIELDS) onboardingStore[field] = str(kept[field]);
  } catch { /* unreadable: the shared state stands */ }
}

// INV-302: the saved onboarding could not be read on this load (it was set
// aside, so the flow starts clean instead of failing on it later).
let loadIssue = null;
export function getOnboardingLoadIssue() {
  return loadIssue;
}

const str = (value) => (typeof value === 'string' ? value : '');

export function initOnboarding() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw new Error('not an onboarding state');
    onboardingStore.email = str(saved.email);
    onboardingStore.isEmailVerified = !!saved.isEmailVerified;
    onboardingStore.selectedCategory = str(saved.selectedCategory);
    onboardingStore.selectedTypeCode = str(saved.selectedTypeCode);
    onboardingStore.invitationName = str(saved.invitationName);
    onboardingStore.invitationPath = str(saved.invitationPath);
    onboardingStore.eventId = str(saved.eventId);
    // Read through normalizeBasics everywhere, so any object is safe here.
    onboardingStore.eventDetails =
      saved.eventDetails && typeof saved.eventDetails === 'object' ? saved.eventDetails : defaultState().eventDetails;
    onboardingStore.selectedPackageType = str(saved.selectedPackageType);
    onboardingStore.selectedPackageCategory = str(saved.selectedPackageCategory);
    onboardingStore.packagePickedLast = !!saved.packagePickedLast;
    restoreForTab();
    rememberForTab();
  } catch (e) {
    console.warn('[onboarding] failed to parse saved state; it was removed', e);
    loadIssue = 'unreadable';
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }
}

/**
 * Forgets the invitation being made — type, basics and chosen design — when
 * its draft is discarded or expires (INV-302). When the store points at a
 * saved event (`eventId`), the category and design describe that event (the
 * dashboard reads them), so only the basics typed for the new one go.
 */
export function clearCreationProgress() {
  const fresh = defaultState();
  onboardingStore.eventDetails = fresh.eventDetails;
  if (!onboardingStore.eventId) {
    onboardingStore.selectedCategory = '';
    onboardingStore.selectedTypeCode = '';
    onboardingStore.invitationName = '';
    onboardingStore.invitationPath = '';
  }
  try { persist(); } catch { /* storage refused: memory is cleared */ }
}

/**
 * Starts the wizard on an empty page for another event.
 *
 * <p>Unlike {@link clearCreationProgress}, the category and design go too even
 * though `eventId` still points at the last saved event: "New event" from a
 * dashboard means a different event, and an agency creating its fifth wedding
 * was handed the fourth couple's names, date, venue and design to type over.
 * The account fields (email, verified) and the selected event stay.
 */
export function clearForNewEvent() {
  const fresh = defaultState();
  onboardingStore.eventDetails = fresh.eventDetails;
  onboardingStore.selectedCategory = '';
  onboardingStore.selectedTypeCode = '';
  onboardingStore.invitationName = '';
  onboardingStore.invitationPath = '';
  onboardingStore.selectedPackageType = '';
  onboardingStore.selectedPackageCategory = '';
  onboardingStore.packagePickedLast = false;
  try { persist(); } catch { /* storage refused: memory is cleared */ }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    email: onboardingStore.email,
    isEmailVerified: onboardingStore.isEmailVerified,
    selectedCategory: onboardingStore.selectedCategory,
    selectedTypeCode: onboardingStore.selectedTypeCode,
    invitationName: onboardingStore.invitationName,
    invitationPath: onboardingStore.invitationPath,
    eventId: onboardingStore.eventId,
    eventDetails: onboardingStore.eventDetails,
    selectedPackageType: onboardingStore.selectedPackageType,
    selectedPackageCategory: onboardingStore.selectedPackageCategory,
    packagePickedLast: onboardingStore.packagePickedLast,
  }));
  rememberForTab();
}

// In-memory only – never persisted to localStorage
let _tempPassword = '';
let _tempUsername = '';

export function setTempPassword(pw) {
  _tempPassword = pw || '';
}

export function getTempPassword() {
  return _tempPassword;
}

export function setTempUsername(u) {
  _tempUsername = u || '';
}

export function getTempUsername() {
  return _tempUsername;
}

export function clearTempCredentials() {
  _tempPassword = '';
  _tempUsername = '';
}

export function setEmail(email) {
  onboardingStore.email = email || '';
  persist();
}

export function setEmailVerified(flag) {
  onboardingStore.isEmailVerified = !!flag;
  persist();
}

export function setSelectedCategory(enumValue) {
  onboardingStore.selectedCategory = enumValue || '';
  onboardingStore.packagePickedLast = false;
  persist();
}

export function setSelectedTypeCode(code) {
  onboardingStore.selectedTypeCode = code || '';
  persist();
}

export function setEventId(id) {
  onboardingStore.eventId = id || '';
  persist();
}

export function setInvitationName(name) {
  onboardingStore.invitationName = name || '';
  persist();
}

export function setInvitationPath(path) {
  onboardingStore.invitationPath = path || '';
  persist();
}

export function setEventStatus(status) {
  onboardingStore.eventStatus = status || '';
}

export function setSelectedPackageType(type) {
  onboardingStore.selectedPackageType = type || '';
  persist();
}

/** A package picked on the price list, before there is an invitation. */
export function setChosenPackage(type, category) {
  onboardingStore.selectedPackageCategory = category || '';
  onboardingStore.packagePickedLast = !!type;
  setSelectedPackageType(type);
}

/** Back to the invitation being made ("Save" in its editor): it comes before the package again. */
export function putInvitationFirst() {
  onboardingStore.packagePickedLast = false;
  persist();
}

/** The package picked last is not for the invitation being made. */
export function packageIsForAnother() {
  const { packagePickedLast, selectedPackageType, selectedPackageCategory, selectedCategory } = onboardingStore;
  return packagePickedLast && !!selectedPackageType && selectedPackageCategory !== selectedCategory;
}

/**
 * The occasion of the package picked on the price list, "" when there is none
 * to show: another occasion has other packages, so a wedding's price beside a
 * birthday would be wrong. Unless the package was picked last: then it is what
 * they came for.
 */
export function chosenPackageCategory() {
  const { selectedPackageType, selectedPackageCategory, selectedCategory } = onboardingStore;
  if (!selectedPackageType || (selectedCategory && selectedCategory !== selectedPackageCategory && !packageIsForAnother())) return '';
  return selectedPackageCategory;
}

export function setEventDetails(details) {
  onboardingStore.eventDetails = details || defaultState().eventDetails;
  persist();
}

export function clearOnboarding(keepEmail = false) {
  const email = keepEmail ? onboardingStore.email : '';
  Object.assign(onboardingStore, defaultState());
  onboardingStore.email = email;
  persist();
}

// Initialize on module load
initOnboarding();
