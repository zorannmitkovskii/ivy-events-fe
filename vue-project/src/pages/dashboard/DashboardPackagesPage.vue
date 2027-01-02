<script setup>
import PublishProblems from "@/components/payment/PublishProblems.vue";
import { ref, computed, onMounted, watch, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { addOnsService } from "@/services/addOns.service";
import { bringsGallery, offeredAddOns } from "@/utils/addOns";
import { setEventPackages } from "@/store/eventPackages.store";
import { coversPackage, upgradeCredit } from "@/utils/upgradeCredit";
import { needsHigherPackage } from "@/utils/premiumDesign";
import { presetIdOf } from "@/utils/templateCatalog";
import GiftCodeBox from "@/components/gift/GiftCodeBox.vue";
import { giftsService } from "@/services/gifts.service";
import { useGiftOffer } from "@/composables/useGiftOffer";
import { giftDay } from "@/utils/gift";
import InvoiceWaiting from "@/components/dashboard/packages/InvoiceWaiting.vue";
import { useEventInvoice } from "@/composables/useEventInvoice";
import ClientPayLink from "@/components/dashboard/packages/ClientPayLink.vue";
import OrderReview from "@/components/dashboard/packages/OrderReview.vue";
import OrderBuyer from "@/components/dashboard/packages/OrderBuyer.vue";
import AddOnsOffer from "@/components/dashboard/packages/AddOnsOffer.vue";
import { packageService } from "@/services/package.service";
import { cheapestPackage, loadPackages, packagesOf, priceText } from "@/composables/usePackagePrices";
import { categoryLabelKey } from "@/helper/CategoryMapping.helper.js";
import { galleryDates, PARTY_CATEGORIES, savingOf } from "@/utils/packagePrice";
import { chosenPackageCategory, onboardingStore, setChosenPackage } from "@/store/onboarding.store";
import { addedFeatures } from "@/utils/packageFeatures";
import { useAuthUser } from "@/composables/useAuthUser";
import { hasRole, refreshAccessToken } from "@/services/auth.service";
import { cpayService } from "@/services/cpay.service";
import { redirectToCpay } from "@/utils/redirectToCpay";
import { trackCheckout, trackStep } from "@/composables/useSiteAnalytics";
import { getErrorMessage } from "@/services/apiError";
import publicApi from "@/services/backendApi";
import PremiumBadge from "@/components/ui/PremiumBadge.vue";
import PricingFeature from "@/components/cards/PricingFeature.vue";
import PaidActivating from "@/components/payment/PaidActivating.vue";
import PaymentStatusCheck from "@/components/payment/PaymentStatusCheck.vue";
import { paymentCheckOutcome, lastOrderRef, forgetLastOrderRef, LAST_ORDER_REF_KEY } from "@/utils/paymentCheck";
import { eventsService } from "@/services/events.service";
import { forgetSentCart, rememberSentCart, sentCart } from "@/utils/sentCart";
import {
  serverPublishProblems, publishFailureKind,
  serverPrice, retryAfterTime,
} from "@/utils/prePublishCheck";

const { t, locale } = useI18n();
const router = useRouter();
const { user, eventId: authEventId } = useAuthUser();

const packages = ref([]);
const loading = ref(true);
const error = ref(null);

// The event's own category, once it is read; until then the one chosen last.
const eventCategory = ref("");
const eventDesign = ref("");
const eventDate = ref("");
const eventName = ref("");
// A premium design is not published with the basic package.
const designNeedsMore = computed(() => needsHigherPackage(eventDesign.value, addOns.value.packages));
const isGalleryEvent = computed(() => (eventCategory.value || onboardingStore.selectedCategory) === "GALLERY");

// Every event is a package of its own: what this event has decides what is
// offered, not the token's packages, which the user may have for another event.
const eventHas = type => addOns.value.packages.some(held => coversPackage(held, type));
// The invitation packages sold for this event's category. Not every category
// has a Premium one (birthdays have two), so the highest is read, not assumed.
const soldInvitations = ref([]);
const hasTopInvitation = computed(() => eventHas("INV_PREMIUM")
  || (soldInvitations.value.length > 0 && soldInvitations.value.every(pkg => eventHas(pkg.packageType))));

const activeTab = ref("invitation");

const tabList = computed(() => {
  if (isGalleryEvent.value) {
    return [{ key: "gallery", label: t("packages.tabs.gallery") }];
  }
  // Nothing higher to buy - show only the gallery
  if (hasTopInvitation.value) {
    return [{ key: "gallery", label: t("packages.tabs.gallery") }];
  }
  // Otherwise the packages above the event's own, and the gallery
  return [
    { key: "invitation", label: t("packages.tabs.invitation") },
    { key: "gallery", label: t("packages.tabs.gallery") },
  ];
});

// On a wedding's smaller packages the gallery is bought on top, so the packages say where it is.
const galleryFrom = computed(() => (activeTab.value === "invitation" && (eventCategory.value || "WEDDING") === "WEDDING"
  && !addOns.value.hasGallery ? priceText(cheapestPackage("GALLERY"), locale.value) : ""));

const eventId = computed(() => onboardingStore.eventId);

// Every event category has its own packages; the server prices by the event's
// category too, so the event is asked rather than what was last chosen here.
const tabCategory = computed(() => (activeTab.value === "gallery" ? "GALLERY" : eventCategory.value || "WEDDING"));

async function loadEventCategory() {
  const id = eventId.value || authEventId.value;
  let event = null;
  try {
    const res = id ? await eventsService.getById(id) : null;
    event = res?.data || res;
  } catch {
    // The category chosen at the start stands in; a wrong price is refused at checkout.
  }
  eventDate.value = event?.date || "";
  eventName.value = event?.name || "";
  eventDesign.value = presetIdOf(event?.invitation?.invitationName);
  eventCategory.value = event?.categoryType || onboardingStore.selectedCategory || "";
}

const tooLowForDesign = pkg => designNeedsMore.value && pkg.packageType === "INV_BASIC";

const packagesRef = ref(null);
async function showHigherPackages() {
  activeTab.value = "invitation";
  await nextTick();
  packagesRef.value?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

/** The editor, at its list of designs: everything typed stays. */
function chooseOtherDesign() {
  router.push({
    path: `/${locale.value}/invitations/${eventDesign.value}`,
    query: { edit: "true", eventId: eventId.value || authEventId.value, fix: "design" },
  });
}

/* ---- Cart ---- */
// CPay fix 1: an item keeps the package's base price (currentPrice ?? price)
// and its shown price follows the coupon applied now — the server prices the
// payment the same way and refuses (409) an amount it would not charge.
const cart = ref([]);

/* ---- One invitation package and one gallery for an event ---- */
// The highest package brings a gallery, so it is never bought beside another one.
const familyOf = type => (type.startsWith("GALLERY_") ? "gallery" : type.startsWith("INV_") ? "invitation" : type);

/** The items of the cart that `type` takes the place of. */
function replacedBy(type) {
  return cart.value.filter(item => !item.addOn
    && (familyOf(item.packageType) === familyOf(type) || (type === "INV_PREMIUM" && familyOf(item.packageType) === "gallery")));
}

const isNotSold = pkg => addOns.value.notSold.includes(pkg.packageType);
/** A gallery card while the package in the cart already brings one. */
const galleryInPackage = pkg => pkg.packageType.startsWith("GALLERY_")
  && cart.value.some(item => item.packageType === "INV_PREMIUM");

/** The highest package, when it gives everything in the cart for the same money or less. */
const betterOffer = computed(() => {
  const inCart = cartLines.value.filter(item => !item.addOn);
  if (!inCart.some(item => familyOf(item.packageType) === "gallery")) return null;
  const hasInvitation = inCart.some(item => familyOf(item.packageType) === "invitation")
    || addOns.value.packages.some(type => type.startsWith("INV_"));
  const top = soldInvitations.value.find(pkg => pkg.packageType === "INV_PREMIUM");
  if (!hasInvitation || !top || isNotSold(top)) return null;
  const cost = inCart.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const price = getDisplayPrice(top);
  if (price <= cost) return { pkg: top, price, cost, text: price < cost ? "cheaper" : "same" };
  // Dearer, but for a gallery just like its own: then what the difference buys is worth saying.
  const pro = soldInvitations.value.find(pkg => pkg.packageType === "INV_PRO");
  const beside = inCart.some(item => item.packageType === "INV_PRO") || eventHas("INV_PRO");
  const sameGallery = inCart.some(item => item.gallery?.storageBytes >= top.gallery?.storageBytes);
  if (!pro || !beside || !sameGallery) return null;
  const extras = addedFeatures(top, pro, locale.value).filter(text => !/\d\s?GB|ZIP/.test(text));
  return { pkg: top, price, cost, text: "more", extras: extras.slice(0, MOST_EXTRAS) };
});
/** Enough to tell what the difference is for; the comparison has them all. */
const MOST_EXTRAS = 4;

/** Said once, on the package itself: bought new, not as an upgrade or with a coupon. */
const saving = computed(() => (!percentOff.value
  && !addOns.value.packages.some(type => type.startsWith("INV_"))
  ? savingOf(soldInvitations.value, packagesOf("GALLERY")) : 0));
const savingInCart = computed(() => (cart.value.some(item => item.packageType === "INV_PREMIUM") ? saving.value : 0));

/** Until when the gallery in the cart works, said before it is paid for; needs the event's day. */
const cartGallery = computed(() => {
  const gallery = cart.value.find(item => item.gallery)?.gallery;
  const dates = gallery ? galleryDates(gallery, eventDate.value, new Date().toLocaleDateString("sv-SE")) : null;
  const shown = day => day.split("-").reverse().join(".");
  return dates && { ...dates, upload: shown(dates.upload), access: shown(dates.access) };
});

/** Under its own name ("Спомени") the occasion; the wedding packages and the galleries by what they are. */
const cartItemKind = item => (PARTY_CATEGORIES.includes(item.category)
  ? t(categoryLabelKey(item.category))
  : t(`adminRevenue.packages.${item.packageType}`));

/* ---- What was chosen on the price list ---- */
const ownCategory = computed(() => (isGalleryEvent.value ? "GALLERY" : eventCategory.value || "WEDDING"));

/** The package picked before signing up is waiting in the cart; a gallery beside an invitation never comes by itself. */
function putChosenInCart() {
  if (cart.value.length || chosenPackageCategory() !== ownCategory.value) return;
  const chosen = visiblePackages.value.find(pkg => pkg.packageType === onboardingStore.selectedPackageType);
  if (chosen) addToCart(chosen);
}

/** After a payment that did not go through: all that was in the cart, at today's prices. */
let puttingBack = false;
async function putSentBack() {
  const sent = sentCart(eventId.value || authEventId.value);
  if (!sent || cart.value.length) return;
  // Another package picked on the price list since then: that one it is.
  if (chosenPackageCategory() === ownCategory.value
    && !sent.items.some(item => item.packageType === onboardingStore.selectedPackageType)) return forgetSentCart();
  puttingBack = true;
  for (const { id, category, addOn } of sent.items) {
    if (addOn) {
      const service = offered.value.find(each => each.id === id);
      if (service) toggleAddOn(service);
      continue;
    }
    const pkg = await loadPackages(category).then(() => packagesOf(category).find(each => each.id === id), () => null);
    if (pkg && !eventHas(pkg.packageType)) addToCart(pkg, category);
  }
  puttingBack = false;
  if (sent.code && cart.value.length) {
    discountCode.value = sent.code;
    await validateDiscount();
  }
}

/** Picked for another occasion than this event's: it is for a new event, and is said, not dropped. */
const chosenForAnother = computed(() => {
  const category = chosenPackageCategory();
  if (loading.value || !category || category === ownCategory.value || category === "GALLERY") return null;
  const pkg = packagesOf(category).find(each => each.packageType === onboardingStore.selectedPackageType);
  return pkg && { category, pkg };
});

function addToCart(pkg, category = tabCategory.value) {
  if (tooLowForDesign(pkg) || isNotSold(pkg) || galleryInPackage(pkg)) return;
  if (cart.value.some(c => c.id === pkg.id)) return;
  if (!puttingBack) forgetSentCart();
  const replaced = replacedBy(pkg.packageType);
  if (category === ownCategory.value) setChosenPackage(pkg.packageType, category);
  cart.value = cart.value.filter(item => !replaced.includes(item));
  cart.value.push({
    id: pkg.id,
    packageType: pkg.packageType,
    category,
    name: localized(pkg.nameI18n, pkg.name),
    basePrice: pkg.currentPrice ?? pkg.price,
    currency: pkg.currency || "MKD",
    gallery: pkg.gallery || null,
  });
}

// The coupon is for packages; the server prices extra services in full too.
const cartLines = computed(() => {
  const types = cart.value.filter(item => !item.addOn).map(item => item.packageType);
  return cart.value.map(item => ({
    ...item,
    price: item.addOn
      ? item.basePrice
      : priceWithDiscount(item.basePrice - upgradeCredit(addOns.value.upgradeCredits, item.packageType, types)),
  }));
});

/* ---- Extra services ---- */
// Also the packages the event has, and what they take off each higher one (upgradeCredits).
const NO_ADD_ONS = { packages: [], hasGallery: false, onSale: [], owned: [], upgradeCredits: {}, notSold: [], agencyPercent: null };
const addOns = ref(NO_ADD_ONS);

const offered = computed(() => {
  const inCart = cart.value.filter(item => !item.addOn).map(item => item.packageType);
  return offeredAddOns(addOns.value.onSale, [...addOns.value.packages, ...inCart], addOns.value.owned,
    addOns.value.hasGallery || bringsGallery(inCart));
});

function toggleAddOn(addOn) {
  if (isInCart(addOn.id)) return removeFromCart(addOn.id);
  if (!puttingBack) forgetSentCart();
  cart.value.push({
    id: addOn.id,
    addOn: true,
    name: localized(addOn.nameI18n, addOn.nameI18n.mk),
    basePrice: addOn.price,
    currency: addOn.currency,
  });
}

async function fetchAddOns() {
  const id = eventId.value || authEventId.value;
  if (!id) return;
  try {
    const res = await addOnsService.forEvent(id);
    // Another event was chosen meanwhile: its menu must not get this one's packages (ST-03).
    if (id !== (eventId.value || authEventId.value)) return;
    addOns.value = { ...NO_ADD_ONS, ...(res?.data ?? res) };
    // The menu follows a package paid for just now.
    setEventPackages(id, addOns.value.packages, res?.data ?? res);
  } catch {
    // The packages are what this page is for; it stands without the extras.
  }
}

async function refreshAddOnPrices() {
  await fetchAddOns();
  const prices = new Map(addOns.value.onSale.map(addOn => [addOn.id, addOn.price]));
  cart.value = cart.value.map(item => (item.addOn && prices.has(item.id)
    ? { ...item, basePrice: prices.get(item.id) }
    : item));
}

// A service leaves the cart with the package it needed.
watch(offered, (list) => {
  if (cart.value.some(item => item.addOn && !list.some(addOn => addOn.id === item.id))) {
    cart.value = cart.value.filter(item => !item.addOn || list.some(addOn => addOn.id === item.id));
  }
});

function removeFromCart(id) {
  forgetSentCart();
  // Taken out by hand: it does not come back by itself.
  if (cart.value.some(c => c.id === id && c.packageType === onboardingStore.selectedPackageType)) setChosenPackage("", "");
  cart.value = cart.value.filter(c => c.id !== id);
}

function isInCart(id) {
  return cart.value.some(c => c.id === id);
}

const cartTotal = computed(() =>
  cartLines.value.reduce((sum, item) => sum + Number(item.price || 0), 0)
);

const cartCurrency = computed(() =>
  cart.value.length ? cart.value[0].currency : "MKD"
);

/* ---- TD-21: a gift code ---- */
// The server says what the code covers and is asked again when the cart
// changes; the code itself stays in memory only.
const { offer: giftOffer, load: loadGiftOffer } = useGiftOffer();
const gift = ref(null);
const giftCode = ref("");
const giftChecking = ref(false);
const giftError = ref("");
let giftAsked = 0;

function cartRequest() {
  return {
    packageTypes: cart.value.filter(c => !c.addOn).map(c => c.packageType),
    addOnIds: cart.value.filter(c => c.addOn).map(c => c.id),
  };
}

function removeGift() {
  giftAsked += 1;
  gift.value = null;
  giftCode.value = "";
  giftError.value = "";
  giftChecking.value = false;
}

/** The sentence for a refused code, or "" when the refusal is about something else. */
function giftProblem(failure) {
  switch (failure?.errorCode) {
    case "BR_GIFT_CODE_INVALID": return t("gift.redeem.invalid");
    case "BR_GIFT_EXPIRED": return t("gift.redeem.expired", { day: giftDay(failure.validationErrors?.expiredOn) });
    case "BR_GIFT_NOT_NEEDED": return t("gift.redeem.notNeeded");
    case "BR_GIFT_WITH_COUPON": return t("gift.redeem.withCoupon");
    case "CONFLICT_GIFT_USED": return t("gift.redeem.used");
    case "CONFLICT_GIFT_HELD": return t("gift.redeem.held");
    case "RATE_LIMITED": return t("gift.redeem.tooMany");
    default: return "";
  }
}

async function checkGift(code) {
  if (!code) return;
  gift.value = null;
  giftError.value = "";
  const request = cartRequest();
  if (!request.packageTypes.length) {
    giftError.value = t("gift.redeem.choosePackage");
    return;
  }
  if (appliedDiscountCode.value) {
    giftError.value = t("gift.redeem.withCoupon");
    return;
  }
  const asked = ++giftAsked;
  giftChecking.value = true;
  try {
    const answer = await giftsService.check(eventId.value || authEventId.value, { code, ...request });
    if (asked !== giftAsked) return;
    gift.value = answer;
    giftCode.value = code;
  } catch (failure) {
    if (asked !== giftAsked) return;
    giftCode.value = "";
    giftError.value = giftProblem(failure) || getErrorMessage(failure);
  } finally {
    if (asked === giftAsked) giftChecking.value = false;
  }
}

watch(cartLines, () => {
  if (!giftCode.value) return;
  if (cart.value.some(item => !item.addOn)) checkGift(giftCode.value);
  else removeGift();
});

/** Published at once when the gift covers everything; otherwise to the bank for the difference. */
async function redeemGift() {
  const answer = await giftsService.redeem(eventId.value || authEventId.value, {
    code: giftCode.value,
    ...cartRequest(),
    amount: gift.value.due,
    telephone: user.value?.phone || "",
  });
  if (answer.reference) sessionStorage.setItem(LAST_ORDER_REF_KEY, answer.reference);
  if (answer.paid) {
    await router.push({ name: "PaymentResult", params: { lang: locale.value }, query: { ref: answer.reference } });
    return;
  }
  rememberSentCart(eventId.value || authEventId.value, cart.value);
  trackCheckout(answer.reference, gift.value.due, gift.value.currency, cartDetails());
  redirectToCpay(answer.redirect.paymentUrl, answer.redirect.fields);
}

/** What is being bought, in the codes the visit statistics keep. */
function cartDetails() {
  return {
    occasion: eventCategory.value || onboardingStore.selectedCategory || null,
    packageType: cart.value.filter(item => !item.addOn).map(item => item.packageType).sort((a, b) => b.localeCompare(a)).join("+") || null,
  };
}

/** What is bought and for how much is on the screen: the step before paying (WEB-01). */
watch(() => cart.value.length > 0 && cartDetails().packageType, (packageType) => {
  if (packageType) trackStep("summary_opened", cartDetails());
});

/* ---- Checkout ---- */
const checkoutLoading = ref(false);
const checkoutError = ref(null);

/* ---- INV-601: what the server says blocks publishing ---- */
// Paying for the package is what publishes the invitation. The server checks
// the invitation first (names or title by event type, date and time in the
// event's timezone, place, RSVP deadline) and answers with what blocks it;
// each problem leads to its own control in the editor. Advice never blocks.
const publishBlockers = ref([]);
const publishTimezone = ref("");
const publishInvitationUrl = ref("");
const blockersRef = ref(null);

/* ---- INV-603: why the publish did not start ---- */
// 'alreadyPublished' | 'forbidden' | 'failed' | null. Nothing is charged in any
// of them; the cart stays and the invitation draft is never touched here, so
// pressing checkout again is the retry (the server will not publish twice).
const checkoutFailure = ref(null);
const publishNotice = ref("");

async function showPublishBlockers(err, eid) {
  publishBlockers.value = serverPublishProblems(err.validationErrors);
  if (!publishBlockers.value.length) {
    // A reason this client does not know: say it as the server did.
    checkoutError.value = getErrorMessage(err);
    return;
  }
  try {
    const res = eid ? await eventsService.getById(eid) : null;
    const data = res?.data || res || {};
    publishTimezone.value = data.timezone || "";
    publishInvitationUrl.value = data.invitation?.invitationUrl || data.invitationUrl || "";
  } catch {
    // Without the address the problems are still listed, only without links.
    publishInvitationUrl.value = "";
  }
  await nextTick();
  blockersRef.value?.focus?.();
}

const checkoutLabel = computed(() => {
  if (gift.value && Number(gift.value.due) === 0) return t(checkoutLoading.value ? "common.loading" : "gift.redeem.publish");
  if (checkoutLoading.value) return t("cpay.redirecting");
  return gift.value
    ? t("gift.redeem.payDifference", { amount: formatPrice(gift.value.due, gift.value.currency) })
    : t("packages.checkout");
});

/** What is in the cart, as the server is asked for it. */
function orderNow() {
  return {
    amount: cartTotal.value,
    currency: cartCurrency.value,
    description: "Payment",
    // CPay round 2 (4): no userId and no e-mail — the server takes both from
    // the token (there is no separate "invoice e-mail" field to send).
    telephone: user.value?.phone || "",
    eventId: eventId.value || authEventId.value,
    packageTypes: cart.value.filter(c => !c.addOn).map(c => c.packageType),
    addOnIds: cart.value.filter(c => c.addOn).map(c => c.id),
    // CPay fix 1: the server validates the coupon again and prices with it.
    ...(appliedDiscountCode.value ? { discountCode: appliedDiscountCode.value } : {}),
  };
}

/* ---- AG-16: an agency sees who pays, what and how before anything is started ---- */
const reviewing = ref("");
const regularTotal = computed(() => cart.value.reduce((sum, item) => {
  const types = cart.value.filter(one => !one.addOn).map(one => one.packageType);
  return sum + Number(item.basePrice || 0) - (item.addOn ? 0 : upgradeCredit(addOns.value.upgradeCredits, item.packageType, types));
}, 0));

/** @param {"CARD"|"INVOICE"} method */
function startPaying(method) {
  if (!cart.value.length || checkoutLoading.value || giftChecking.value || invoiceBusy.value) return undefined;
  if (!gift.value && (hasRole("AGENCY") || hasRole("AGENCY_MEMBER"))) {
    reviewing.value = method;
    return undefined;
  }
  return method === "CARD" ? checkout() : payByInvoice();
}

function confirmPaying() {
  const method = reviewing.value;
  reviewing.value = "";
  return method === "CARD" ? checkout() : payByInvoice();
}

/* ---- AG-18: an agency may pay by invoice ---- */
const invoice = useEventInvoice(() => String(eventId.value || authEventId.value || ""));
const { offered: invoiceOffered, waiting: invoiceWaiting } = invoice;
const invoiceBusy = ref(false);
const invoiceError = ref("");

async function payByInvoice() {
  if (!cart.value.length || checkoutLoading.value || invoiceBusy.value) return;
  invoiceBusy.value = true;
  invoiceError.value = "";
  checkoutError.value = null;
  checkoutFailure.value = null;
  publishNotice.value = "";
  publishBlockers.value = [];
  try {
    await invoice.start({ ...orderNow(), lang: locale.value });
    cart.value = [];
    await nextTick();
    document.querySelector('[data-testid="invoice-waiting"]')?.scrollIntoView?.({ block: "center" });
  } catch (e) {
    // Sent already, from another tab or by a colleague: show that one.
    if (e?.validationErrors?.invoice) await invoice.load();
    else await explainRefusal(e);
  } finally {
    invoiceBusy.value = false;
  }
}

/* ---- AG-26: or the client pays, by a link ---- */
const payLinkRef = ref(null);
const payLinkOffered = ref(false);

async function sendPayLink() {
  if (!cart.value.length || checkoutLoading.value || invoiceBusy.value) return;
  invoiceBusy.value = true;
  checkoutError.value = null;
  checkoutFailure.value = null;
  publishNotice.value = "";
  publishBlockers.value = [];
  try {
    const { packageTypes, addOnIds } = orderNow();
    await payLinkRef.value.create({ packageTypes, addOnIds });
    cart.value = [];
    await nextTick();
    document.querySelector('[data-testid="client-pay-link"]')?.scrollIntoView?.({ block: "center" });
  } catch (e) {
    await explainRefusal(e);
  } finally {
    invoiceBusy.value = false;
  }
}

async function giveUpInvoice() {
  if (invoiceBusy.value) return;
  invoiceBusy.value = true;
  invoiceError.value = "";
  try {
    await invoice.cancel();
  } catch (e) {
    // Paid or given up meanwhile.
    await invoice.load();
    invoiceError.value = getErrorMessage(e);
  } finally {
    invoiceBusy.value = false;
  }
}

async function checkout() {
  if (!cart.value.length || checkoutLoading.value || giftChecking.value) return;
  checkoutLoading.value = true;
  checkoutError.value = null;
  checkoutFailure.value = null;
  publishNotice.value = "";
  publishBlockers.value = [];

  try {
    if (gift.value) return await redeemGift();
    const payload = orderNow();
    const res = await cpayService.initPayment(payload);
    const data = res?.data ?? res;
    const paymentUrl = data.paymentUrl;
    const fields = data.fields;

    const orderRef = fields?.Details2 || fields?.details2 || "";
    if (orderRef) sessionStorage.setItem(LAST_ORDER_REF_KEY, orderRef);

    rememberSentCart(payload.eventId, cart.value, appliedDiscountCode.value);
    trackCheckout(orderRef, cartTotal.value, cartCurrency.value, cartDetails());
    redirectToCpay(paymentUrl, fields);
  } catch (e) {
    const refusedGift = gift.value ? giftProblem(e) : "";
    if (refusedGift) {
      removeGift();
      checkoutError.value = refusedGift;
      checkoutLoading.value = false;
      return;
    }
    await explainRefusal(e);
    checkoutLoading.value = false;
  }
}

/** Why the server did not start the payment, in words, with what the buyer can do about it. */
async function explainRefusal(e) {
  const kind = publishFailureKind(e);
  if (kind === "notReady") {
    await showPublishBlockers(e, eventId.value || authEventId.value);
  } else if (kind === "alreadyPublished") {
    publishNotice.value = t("editSection.prePublish.alreadyPublished");
  } else if (kind === "forbidden") {
    checkoutError.value = t("editSection.prePublish.forbidden");
  } else if (kind === "priceChanged") {
    const price = serverPrice(e);
    checkoutError.value = price
      ? t("packages.checkoutIssue.priceChanged", { amount: formatPrice(price.amount, price.currency) })
      : getErrorMessage(e);
    await refreshPrices();
  } else if (kind === "paymentInProgress" && e.validationErrors?.paid) {
    // AST-02: the money is in; no time to "try again" is said and no button is left to do it with.
    activating.value = true;
    pendingPaymentRef.value = lastOrderRef() || pendingPaymentRef.value;
    pendingSettled.value = false;
  } else if (kind === "paymentInProgress") {
    const time = retryAfterTime(e, locale.value);
    checkoutError.value = time
      ? t("packages.checkoutIssue.inProgress", { time })
      : t("packages.checkoutIssue.inProgressSoon");
    // The payment in progress is the one this tab started: offer to check it.
    pendingPaymentRef.value = lastOrderRef();
    pendingSettled.value = false;
  } else if (kind === "designNeedsPackage") {
    // The design was changed since this page was opened.
    eventDesign.value = e.validationErrors?.design || eventDesign.value;
    cart.value = cart.value.filter(item => !tooLowForDesign(item));
    checkoutError.value = t("packages.premiumDesign.included");
  } else if (kind === "discountInvalid") {
    clearDiscount();
    checkoutError.value = t("packages.checkoutIssue.discountInvalid");
  } else {
    checkoutError.value = getErrorMessage(e);
  }
  checkoutFailure.value = kind === "notReady" ? null : kind;
}

/* ---- IVA-10.4: "Check my payment" ---- */
// The page knows a waiting payment only by the reference the checkout kept in
// this tab (sessionStorage). When there is one and the server says it is still
// PENDING, the notice with the button is shown.
const pendingPaymentRef = ref("");
/** The check answered paid or failed: the "still waiting" line no longer holds. */
const pendingSettled = ref(false);
/** AST-02: paid, and the server is still switching it on. */
const activating = ref(false);

/** A fresh token (it carries the packages), then what this event has now. */
async function reloadEntitlements() {
  try {
    await refreshAccessToken();
  } catch {
    // The payment is settled either way; the next scheduled refresh brings the claim.
  }
  await Promise.all([fetchPackages(), fetchAddOns()]);
}

async function onPaymentPaid() {
  forgetSentCart();
  activating.value = false;
  pendingSettled.value = true;
  forgetLastOrderRef();
  cart.value = [];
  checkoutError.value = null;
  checkoutFailure.value = null;
  await reloadEntitlements();
}

function onPaymentFailed() {
  // Nothing waits any more: a new payment may start.
  activating.value = false;
  pendingSettled.value = true;
  forgetLastOrderRef();
  checkoutError.value = null;
  checkoutFailure.value = null;
}

/**
 * A payment started on another device (or in a tab since closed) leaves no
 * reference here; the server knows it by the event. A server from before the
 * endpoint (404) and any failure both mean "none known".
 */
async function lookForPaymentFromElsewhere() {
  const id = eventId.value || authEventId.value;
  if (!id) return;
  try {
    const pending = await cpayService.getPendingPayment(id);
    const reference = pending?.reference || "";
    if (/^[A-Za-z0-9_-]{1,64}$/.test(reference) && !pendingPaymentRef.value) {
      pendingPaymentRef.value = reference;
      pendingSettled.value = false;
      activating.value = pending.activating === true;
    }
  } catch {
    // The page stands without the notice.
  }
}

async function lookForPendingPayment() {
  const reference = lastOrderRef();
  if (!reference) return lookForPaymentFromElsewhere();
  try {
    const res = await cpayService.getPaymentStatus(reference);
    const outcome = paymentCheckOutcome(res && typeof res === "object" && "data" in res ? res.data : res);
    activating.value = outcome === "activating";
    if (outcome === "pending" || outcome === "activating") pendingPaymentRef.value = reference;
    else if (outcome === "paid") {
      // Paid while the buyer was away from this page: show what it bought.
      forgetLastOrderRef();
      forgetSentCart();
      await reloadEntitlements();
    } else if (outcome === "failed") forgetLastOrderRef();
  } catch {
    // Unknown reference or no connection: the page stands without the notice.
  }
}

// Discount code state
const discountCode = ref("");
// The code the shown prices use — only one the server said is valid.
const appliedDiscountCode = ref("");
const discountLoading = ref(false);
const discountResult = ref(null);
/** One discount, never both: the coupon's or the agency's (AG-15), whichever is larger. The server does the same. */
const percentOff = computed(() => Math.max(Number(addOns.value.agencyPercent) || 0,
  (discountResult.value?.valid && Number(discountResult.value.discountPercent)) || 0));
const ownPrice = computed(() => percentOff.value > 0 && percentOff.value === Number(addOns.value.agencyPercent));
const discountError = ref(null);

function localized(i18nObj, fallback) {
  if (!i18nObj) return fallback || "";
  return i18nObj[locale.value] || i18nObj.en || fallback || "";
}

function formatPrice(price, currency) {
  if (price == null) return "";
  const num = Number(price);
  const formatted = Number.isInteger(num) ? num.toString() : num.toFixed(2);
  return `${formatted} ${currency || "MKD"}`;
}

function priceWithDiscount(base) {
  if (base == null) return base;
  return percentOff.value ? Math.round(base * (1 - percentOff.value / 100)) : base;
}

function getDisplayPrice(pkg) {
  return priceWithDiscount((pkg.currentPrice ?? pkg.price) - creditOn(pkg));
}

/** What the event already paid, taken off this package; 0 when it is not an upgrade. */
function creditOn(pkg) {
  return upgradeCredit(addOns.value.upgradeCredits, pkg.packageType);
}

async function validateDiscount() {
  if (!discountCode.value.trim()) return;
  discountLoading.value = true;
  discountError.value = null;
  discountResult.value = null;
  appliedDiscountCode.value = "";
  try {
    const code = discountCode.value.trim();
    const res = await publicApi.post("/public/discounts/validate", { code });
    discountResult.value = res.data;
    if (res.data?.valid) appliedDiscountCode.value = code;
    if (!res.data.valid) {
      // The server's reason is in English; the page names it in its own language.
      discountError.value = t("packages.invalidCode");
    }
  } catch (failure) {
    // An invalid code answers normally; this is a refusal or a lost connection.
    discountError.value = getErrorMessage(failure);
  } finally {
    discountLoading.value = false;
  }
}

function clearDiscount() {
  discountCode.value = "";
  appliedDiscountCode.value = "";
  discountResult.value = null;
  discountError.value = null;
}

/**
 * CPay fix 1: after the server said the price changed — reload the packages
 * and take the cart's base prices from them; an item whose package is gone
 * leaves the cart (the server would refuse it).
 */
async function refreshPrices() {
  // The extras and what an upgrade takes off may be what changed.
  await Promise.all([refreshAddOnPrices(), refreshPackagePrices()]);
}

async function refreshPackagePrices() {
  await fetchPackages();
  const categories = [...new Set(cart.value.map(c => c.category).filter(Boolean))];
  const fresh = new Map();
  for (const category of categories) {
    try {
      const res = await packageService.listByCategory(category);
      const list = Array.isArray(res) ? res : (res?.data ?? []);
      for (const pkg of list) fresh.set(pkg.id, pkg);
    } catch {
      // Keep what the cart has; the server still decides the price.
      return;
    }
  }
  cart.value = cart.value
    .filter(item => !item.category || fresh.has(item.id))
    .map(item => {
      const pkg = fresh.get(item.id);
      return pkg
        ? { ...item, basePrice: pkg.currentPrice ?? pkg.price, currency: pkg.currency || "MKD" }
        : item;
    });
}

/** Only the newest answer counts: the other tab's slow one must not take its place. */
let packagesAsked = 0;
async function fetchPackages() {
  const turn = ++packagesAsked;
  loading.value = true;
  error.value = null;
  try {
    const res = await packageService.listByCategory(tabCategory.value);
    if (turn !== packagesAsked) return;
    packages.value = Array.isArray(res) ? res : (res.data ?? []);
    if (activeTab.value === "invitation") soldInvitations.value = packages.value;
  } catch {
    if (turn !== packagesAsked) return;
    error.value = t("packages.loadError");
    packages.value = [];
  } finally {
    if (turn === packagesAsked) loading.value = false;
  }
}

// Without what the event has, and what a higher package of its own includes.
// A second gallery is not offered at all; a package we agree on by hand is shown with the way to ask.
const visiblePackages = computed(() => packages.value.filter(pkg => !eventHas(pkg.packageType)
  && !(pkg.packageType.startsWith("GALLERY_") && isNotSold(pkg))));

watch(activeTab, () => fetchPackages());
watch(hasTopInvitation, (top) => {
  if (top) activeTab.value = "gallery";
});
onMounted(async () => {
  loadGiftOffer();
  const looked = lookForPendingPayment();
  // Both before the list: what the event has decides which packages it is shown.
  await Promise.all([fetchAddOns(), loadEventCategory()]);
  if (!isGalleryEvent.value) loadPackages("GALLERY").catch(() => {});
  if (isGalleryEvent.value) activeTab.value = "gallery";
  else if (hasTopInvitation.value) activeTab.value = "gallery";
  const chosen = chosenPackageCategory();
  if (chosen && chosen !== ownCategory.value) loadPackages(chosen).catch(() => {});
  await fetchPackages();
  // Paid meanwhile, nothing of it may be offered again.
  await looked;
  await putSentBack();
  putChosenInCart();
});
</script>

<template>
  <div class="dash-page">
    <div class="dash-page-header">
      <div class="header-text">
        <div class="page-eyebrow">{{ t("sidebar.packages") }}</div>
        <h1 class="dash-page-title">{{ t("packages.title") }}</h1>
        <p class="dash-page-subtitle">{{ t("packages.subtitle") }}</p>
      </div>
    </div>

    <!-- IVA-10.4: a payment started from this tab that the bank has not confirmed yet -->
    <PaidActivating v-if="activating && !pendingPaymentRef" />
    <div v-if="pendingPaymentRef" class="pending-payment" data-testid="pending-payment">
      <PaidActivating v-if="activating" :reference="pendingPaymentRef" />
      <p v-else-if="!pendingSettled" class="pending-payment__text">{{ t("cpay.check.pendingNotice", { ref: pendingPaymentRef }) }}</p>
      <PaymentStatusCheck :reference="pendingPaymentRef" @paid="onPaymentPaid" @failed="onPaymentFailed" />
    </div>

    <OrderReview
      :open="!!reviewing" :event-id="String(eventId || authEventId || '')" :event-name="eventName" :items="cartLines" :gallery="cartGallery"
      :method="reviewing || 'CARD'" :total="cartTotal" :regular="regularTotal" :currency="cartCurrency" :money="formatPrice"
      @close="reviewing = ''" @confirm="confirmPaying"
    />
    <InvoiceWaiting v-if="invoiceWaiting" :invoice="invoiceWaiting" :busy="invoiceBusy" :error="invoiceError" @cancel="giveUpInvoice" />

    <ClientPayLink ref="payLinkRef" :event-id="String(eventId || authEventId || '')" @offered="payLinkOffered = $event" />

    <div v-if="chosenForAnother" class="better-offer chosen-other" role="status" data-testid="chosen-for-another">
      <p>{{ t("packages.chosen.forAnother", {
        plan: localized(chosenForAnother.pkg.nameI18n, chosenForAnother.pkg.name),
        occasion: t(categoryLabelKey(chosenForAnother.category)),
      }) }}</p>
      <router-link class="premium-design__btn premium-design__btn--main" data-testid="start-chosen" :to="{ name: 'EventCategoryPage', params: { lang: locale } }">{{ t("packages.chosen.newEvent") }}</router-link>
    </div>

    <!-- Cart -->
    <div class="cart-section" :class="{ 'cart-section--empty': !cart.length }">
      <div class="cart-header">
        <svg class="cart-icon" width="20" height="20" viewBox="0 0 24 24" fill="none"
             stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
        </svg>
        <span class="cart-title">{{ t("packages.cart") }}</span>
        <span v-if="cart.length" class="cart-badge">{{ cart.length }}</span>
      </div>

      <div v-if="!cart.length" class="cart-empty">
        {{ t("packages.cartEmpty") }}
      </div>

      <template v-else>
        <div class="cart-items">
          <div v-for="item in cartLines" :key="item.id" class="cart-item">
            <div class="cart-item-info">
              <span class="cart-item-name">{{ item.name }}</span>
              <span class="cart-item-type">{{ item.addOn ? t("packages.addOns.label") : cartItemKind(item) }}</span>
            </div>
            <span class="cart-item-price">{{ formatPrice(item.price, item.currency) }}</span>
            <button class="cart-item-remove" @click="removeFromCart(item.id)" :title="t('packages.removeFromCart')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>

        <p v-if="savingInCart" class="cart-saving" data-testid="cart-saving">
          {{ t("packages.savingInCart", { apart: formatPrice(savingInCart + Number(cartLines.find(item => item.packageType === "INV_PREMIUM").basePrice), cartCurrency), saving: formatPrice(savingInCart, cartCurrency) }) }}
        </p>

        <div v-if="cartGallery" class="cart-gallery" data-testid="cart-gallery">
          <p>{{ t("packages.gallery.dates", { upload: cartGallery.upload, access: cartGallery.access }) }}</p>
          <p v-if="cartGallery.endsEarly" class="cart-gallery__early" role="status">{{ t("packages.gallery.endsEarly") }}</p>
        </div>

        <div v-if="betterOffer" class="better-offer" role="status" data-testid="better-offer">
          <p>{{ t(`packages.better.${betterOffer.text}`, {
            plan: localized(betterOffer.pkg.nameI18n, betterOffer.pkg.name),
            price: formatPrice(betterOffer.price, betterOffer.pkg.currency),
            cost: formatPrice(betterOffer.cost, betterOffer.pkg.currency),
            apart: formatPrice(Math.abs(betterOffer.price - betterOffer.cost), betterOffer.pkg.currency),
          }) }}</p>
          <ul v-if="betterOffer.extras?.length"><li v-for="extra in betterOffer.extras" :key="extra">{{ extra }}</li></ul>
          <button type="button" class="premium-design__btn premium-design__btn--main" data-testid="take-better-offer" @click="addToCart(betterOffer.pkg, eventCategory)">
            {{ t("packages.better.take", { plan: localized(betterOffer.pkg.nameI18n, betterOffer.pkg.name) }) }}
          </button>
        </div>

        <OrderBuyer :event-id="String(eventId || authEventId || '')" />

        <div class="cart-footer">
          <dl v-if="gift" class="cart-gift" data-testid="gift-sum">
            <div><dt>{{ t("gift.redeem.price") }}</dt><dd>{{ formatPrice(gift.price, gift.currency) }}</dd></div>
            <div><dt>{{ t("gift.redeem.covered") }}</dt><dd>−{{ formatPrice(gift.covered, gift.currency) }}</dd></div>
            <div class="cart-gift__due"><dt>{{ t("gift.redeem.due") }}</dt><dd data-testid="gift-due">{{ formatPrice(gift.due, gift.currency) }}</dd></div>
          </dl>
          <div v-else class="cart-total">
            <span>{{ t("packages.cartTotal") }}</span>
            <span class="cart-total-amount">{{ formatPrice(cartTotal, cartCurrency) }}</span>
          </div>
          <p v-if="gift && Number(gift.lost) > 0" class="cart-gift-lost" data-testid="gift-lost">
            {{ t("gift.redeem.lost", { amount: formatPrice(gift.lost, gift.currency) }) }}
          </p>
          <template v-if="!activating">
          <button
            class="cart-checkout-btn"
            :disabled="checkoutLoading || giftChecking"
            @click="startPaying('CARD')"
          >
            <span v-if="checkoutLoading" class="cart-spinner"></span>
            <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/>
              <line x1="1" y1="10" x2="23" y2="10"/>
            </svg>
            {{ checkoutLabel }}
          </button>
          <button
            v-if="invoiceOffered && !invoiceWaiting && !gift"
            type="button"
            class="cart-invoice-btn"
            :disabled="checkoutLoading || giftChecking || invoiceBusy"
            data-testid="pay-by-invoice"
            @click="startPaying('INVOICE')"
          >{{ t("vendorPlan.payBank") }}</button>
          <button
            v-if="payLinkOffered && !invoiceWaiting && !gift"
            type="button"
            class="cart-invoice-btn"
            :disabled="checkoutLoading || invoiceBusy"
            data-testid="client-pays"
            @click="sendPayLink"
          >{{ t("payLink.clientPays") }}</button>
          </template>
          <p v-if="checkoutError" class="cart-error" role="alert">{{ checkoutError }}</p>
          <p v-if="checkoutFailure === 'failed'" class="cart-error-hint" data-testid="checkout-retry-hint">
            {{ t("editSection.prePublish.retryHint") }}
          </p>
          <p v-if="publishNotice" class="publish-notice" role="status" data-testid="publish-already">
            <span aria-hidden="true">✓</span> {{ publishNotice }}
          </p>
          <PublishProblems
            v-if="publishBlockers.length"
            ref="blockersRef"
            :problems="publishBlockers"
            :timezone="publishTimezone"
            :invitation-url="publishInvitationUrl"
            :title="t('editSection.prePublish.serverBlocked', { count: publishBlockers.length })"
            :hint="t('editSection.prePublish.serverHint')"
          />
        </div>
      </template>
    </div>

    <div v-if="designNeedsMore" class="premium-design" role="status" data-testid="design-needs-package">
      <p class="premium-design__text"><PremiumBadge /> {{ t("packages.premiumDesign.included") }}</p>
      <div class="premium-design__actions">
        <button type="button" class="premium-design__btn premium-design__btn--main" data-testid="choose-higher-package" @click="showHigherPackages">
          {{ t("packages.premiumDesign.chooseHigher") }}
        </button>
        <button type="button" class="premium-design__btn" data-testid="choose-other-design" @click="chooseOtherDesign">
          {{ t("packages.premiumDesign.chooseOther") }}
        </button>
      </div>
    </div>

    <!-- Category Tabs -->
    <div class="tab-group">
      <button
        v-for="tab in tabList"
        :key="tab.key"
        class="tab-btn"
        :class="{ active: activeTab === tab.key }"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
      </button>
    </div>

    <p v-if="galleryFrom" class="gallery-extra" data-testid="gallery-extra">
      {{ t("packages.gallery.addToWedding", { price: galleryFrom }) }}
      <button type="button" @click="activeTab = 'gallery'">{{ t("packages.gallery.see") }}</button>
    </p>

    <!-- Loading -->
    <div v-if="loading" class="packages-loading">
      <span class="spinner"></span>
    </div>

    <!-- Error -->
    <div v-else-if="error" class="error-msg" role="alert">{{ error }} <button type="button" class="btn btn-ghost btn-sm" @click="fetchPackages">{{ t("packages.retry") }}</button></div>

    <!-- Empty state -->
    <div v-else-if="!packages.length" class="empty-card">
      <div class="empty-title">{{ t("packages.empty") }}</div>
    </div>

    <template v-else>
      <!-- Discount Code; not together with a gift -->
      <div v-if="!gift" class="discount-section">
        <div class="discount-input-row">
          <input
            v-model="discountCode"
            type="text"
            class="discount-input"
            :placeholder="t('packages.codePh')"
            :disabled="discountLoading"
            @keydown.enter.prevent="validateDiscount"
          />
          <button
            class="discount-btn"
            :disabled="!discountCode.trim() || discountLoading"
            @click="validateDiscount"
          >
            {{ discountLoading ? t('packages.validating') : t('packages.applyCode') }}
          </button>
        </div>
        <div v-if="discountResult?.valid" class="discount-success">
          <span>{{ discountResult.promotionName }} &mdash; -{{ discountResult.discountPercent }}%</span>
          <button class="discount-clear" @click="clearDiscount">&times;</button>
        </div>
        <div v-if="discountError" class="discount-error">{{ discountError }}</div>
      </div>

      <GiftCodeBox
        v-if="giftOffer?.enabled !== false"
        class="gift-code"
        :applied="gift"
        :checking="giftChecking"
        :error="giftError"
        @check="checkGift"
        @remove="removeGift"
      />

      <!-- Package Cards -->
      <p v-if="!visiblePackages.length" class="empty-card" data-testid="nothing-more">
        {{ t(!isGalleryEvent ? "packages.nothingMore" : "packages.empty") }}
        <router-link v-if="!isGalleryEvent" :to="{ name: 'contact', params: { lang: locale } }">{{ t("packages.writeToUs") }}</router-link>
      </p>
      <div ref="packagesRef" class="packages-grid">
        <div
          v-for="pkg in visiblePackages"
          :key="pkg.id"
          class="package-card"
          :class="{
            featured: pkg.packageType === 'INV_PRO' || pkg.packageType === 'GALLERY_PREMIUM',
            'in-cart': isInCart(pkg.id),
          }"
        >
          <span
            v-if="pkg.packageType === 'INV_PRO' || pkg.packageType === 'GALLERY_PREMIUM'"
            class="badge-popular"
          >
            {{ t(PARTY_CATEGORIES.includes(eventCategory) && activeTab === "invitation" ? "packages.recommended" : "packages.popular") }}
          </span>
          <span v-else-if="pkg.packageType === 'INV_PREMIUM' && saving" class="badge-popular" data-testid="card-saving">
            {{ t("packages.save", { price: formatPrice(saving, pkg.currency) }) }}
          </span>

          <h4 class="package-name">{{ localized(pkg.nameI18n, pkg.name) }}</h4>
          <p class="package-desc" v-if="localized(pkg.descriptionI18n, pkg.description)">
            {{ localized(pkg.descriptionI18n, pkg.description) }}
          </p>

          <div class="package-price">
            <template v-if="creditOn(pkg)">
              <span class="price-old">{{ formatPrice(pkg.currentPrice ?? pkg.price, pkg.currency) }}</span>
              <span class="price-amount">{{ formatPrice(getDisplayPrice(pkg), pkg.currency) }}</span>
              <span v-if="percentOff" class="price-badge">-{{ percentOff }}%</span>
            </template>
            <template v-else-if="percentOff">
              <span class="price-old">{{ formatPrice(pkg.currentPrice ?? pkg.price, pkg.currency) }}</span>
              <span class="price-amount">{{ formatPrice(getDisplayPrice(pkg), pkg.currency) }}</span>
              <span class="price-badge">-{{ percentOff }}%</span>
            </template>
            <template v-else-if="pkg.activeDiscount && pkg.discount">
              <span class="price-old">{{ formatPrice(pkg.price, pkg.currency) }}</span>
              <span class="price-amount">{{ formatPrice(pkg.currentPrice, pkg.currency) }}</span>
              <span class="price-badge">-{{ pkg.discount }}%</span>
            </template>
            <span v-else class="price-amount">{{ formatPrice(pkg.currentPrice ?? pkg.price, pkg.currency) }}</span>
          </div>

          <p v-if="ownPrice" class="upgrade-note" data-testid="agency-price">{{ t("agencyPlan.ownPrice") }}</p>
          <p v-if="creditOn(pkg)" class="upgrade-note" data-testid="upgrade-note">
            {{ t("packages.upgradeNote", { paid: formatPrice(creditOn(pkg), pkg.currency) }) }}
          </p>

          <!-- Features -->
          <ul v-if="pkg.features && pkg.features.length" class="card__features">
            <PricingFeature
              v-for="feat in pkg.features"
              :key="feat.id"
              :included="feat.included"
            >
              {{ localized(feat.nameI18n, feat.name) }}
            </PricingFeature>
          </ul>

          <p v-if="tooLowForDesign(pkg)" class="premium-design__in-card" data-testid="package-too-low">
            {{ t("packages.premiumDesign.included") }}
          </p>
          <p v-else-if="isNotSold(pkg)" class="premium-design__in-card" data-testid="package-by-agreement">
            {{ t("packages.byAgreement") }}
            <router-link :to="{ name: 'contact', params: { lang: locale } }">{{ t("packages.writeToUs") }}</router-link>
          </p>
          <p v-else-if="galleryInPackage(pkg)" class="premium-design__in-card" data-testid="gallery-in-package">
            {{ t("packages.galleryInPackage") }}
          </p>
          <button
            v-else
            class="add-cart-btn"
            :class="{ added: isInCart(pkg.id) }"
            @click.stop="isInCart(pkg.id) ? removeFromCart(pkg.id) : addToCart(pkg)"
          >
            <svg v-if="!isInCart(pkg.id)" width="16" height="16" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
            </svg>
            <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            {{ isInCart(pkg.id) ? t("packages.inCart") : t("packages.addToCart") }}
          </button>
        </div>
      </div>
    </template>

    <AddOnsOffer
      :offered="offered"
      :owned="addOns.owned"
      :in-cart="isInCart"
      :coupon="!!appliedDiscountCode"
      :price-of="addOn => formatPrice(addOn.price, addOn.currency)"
      @toggle="toggleAddOn"
    />
  </div>
</template>

<style scoped>
.gallery-extra { margin: 0 0 18px; font-size: 15px; color: var(--dash-charcoal); }
.gallery-extra button { min-height: 44px; padding: 0 4px; border: 0; background: none; font: inherit; font-weight: 600; color: inherit; text-decoration: underline; cursor: pointer; }
.dash-page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

.header-text {
  flex: 1;
  min-width: 0;
}

/* ---- Cart ---- */
.cart-section {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 20px 24px;
  margin-bottom: 24px;
}

.pending-payment {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-start;
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  padding: 16px 24px;
  margin-bottom: 16px;
}
.pending-payment__text { margin: 0; font-size: 14px; overflow-wrap: anywhere; }

.cart-section--empty {
  padding: 16px 24px;
}

.cart-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.cart-icon {
  color: var(--dash-gold);
}

.cart-title {
  font-family: var(--font-display);
  font-size: 17px;
  font-weight: 500;
  color: var(--dash-charcoal);
}

.cart-badge {
  background: var(--dash-gold);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.cart-empty {
  font-size: 13px;
  color: var(--dash-muted);
  padding: 4px 0 0;
}

.cart-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cart-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: var(--dash-cream);
  border-radius: 10px;
  border: 1px solid var(--dash-cream-border);
}

.cart-item-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cart-item-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--dash-charcoal);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cart-item-type {
  font-size: 11px;
  color: var(--dash-muted);
  letter-spacing: 0.02em;
}

.cart-item-price {
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 500;
  color: var(--dash-charcoal);
  white-space: nowrap;
}

.cart-item-remove {
  background: none;
  border: none;
  color: var(--dash-muted);
  cursor: pointer;
  padding: 4px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
}

.cart-item-remove:hover {
  background: #fef2f2;
  color: #dc2626;
}

.cart-footer {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--dash-cream-border);
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.cart-gift {
  flex: 1 1 260px;
  display: grid;
  gap: 6px;
  max-width: 360px;
  margin: 0;
  font-size: 15px;
  color: var(--dash-ink);
}

.cart-gift div {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}

.cart-gift dd {
  margin: 0;
  font-weight: 600;
  white-space: nowrap;
}

.cart-gift__due {
  padding-top: 8px;
  border-top: 1px solid var(--dash-cream-border);
  font-size: 18px;
}

.cart-gift-lost {
  order: 1;
  flex-basis: 100%;
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--dash-ink);
}

.gift-code {
  margin-bottom: 24px;
}

.cart-total {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: var(--dash-muted);
  font-weight: 500;
}

.cart-total-amount {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 500;
  color: var(--dash-charcoal);
}

.cart-checkout-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 11px 28px;
  border: none;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--dash-gold), #9a7a3e);
  color: #fff;
  font-family: var(--font-ui);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 2px 12px rgba(184, 149, 78, 0.3);
}

.cart-invoice-btn {
  min-height: 48px;
  padding: 0 20px;
  border: 1px solid var(--ivy);
  border-radius: 10px;
  background: transparent;
  color: var(--ivy);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.cart-invoice-btn:disabled { opacity: .6; cursor: default; }

.cart-checkout-btn:hover:not(:disabled) {
  box-shadow: 0 4px 20px rgba(184, 149, 78, 0.45);
  transform: translateY(-1px);
}

.cart-checkout-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.cart-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

.cart-error {
  width: 100%;
  margin: 8px 0 0;
  font-size: 13px;
  color: #9a5e56;
  font-weight: 500;
}

/* INV-603: a failed start is safe to retry; an already published event is not an error */
.cart-error-hint {
  width: 100%;
  margin: 4px 0 0;
  font-size: 13px;
  color: #475467;
}

.publish-notice {
  width: 100%;
  margin: 10px 0 0;
  padding: 10px 12px;
  border: 1px solid #abefc6;
  border-left: 4px solid #067647;
  border-radius: 8px;
  background: #ecfdf3;
  color: #101828;
  font-size: 13px;
  overflow-wrap: anywhere;
}

/* ---- A premium design ---- */
.premium-design {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  margin-bottom: 24px;
  padding: 16px 20px;
  border: 1px solid #c9a65b;
  border-radius: var(--dash-radius);
  background: #fffaf0;
}
.premium-design__text {
  margin: 0;
  font-size: 15px;
  line-height: 1.5;
}
.premium-design__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.premium-design__btn {
  min-height: 44px;
  padding: 8px 18px;
  border: 1px solid var(--dash-charcoal);
  border-radius: 999px;
  background: #fff;
  color: var(--dash-charcoal);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.premium-design__btn--main {
  background: var(--dash-charcoal);
  color: #fff;
}
.premium-design__btn:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}
.premium-design__in-card {
  margin: auto 0 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.45;
}

/* ---- Tabs ---- */
.tab-group {
  display: flex;
  gap: 8px;
  margin-bottom: 24px;
}

.tab-btn {
  padding: 10px 22px;
  border: 1.5px solid var(--dash-cream-border);
  border-radius: 10px;
  background: var(--dash-cream-card);
  color: var(--dash-muted);
  font-family: var(--font-ui);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.tab-btn:hover {
  border-color: var(--dash-gold-light);
  color: var(--dash-charcoal);
}

.tab-btn.active {
  background: linear-gradient(135deg, var(--dash-gold), #9a7a3e);
  color: #fff;
  border-color: transparent;
  box-shadow: 0 2px 10px rgba(184, 149, 78, 0.25);
}

.packages-loading {
  padding: 60px 0;
  text-align: center;
}

.spinner {
  display: inline-block;
  width: 32px;
  height: 32px;
  border: 3px solid var(--dash-cream-border);
  border-top-color: var(--dash-gold);
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.error-msg {
  padding: 18px 0;
  color: #9a5e56;
}

.empty-card {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 40px 24px;
  text-align: center;
}

.empty-title {
  font-family: var(--font-display);
  font-weight: 400;
  font-size: 18px;
  color: var(--dash-charcoal);
}

/* ---- Grid ---- */
.packages-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  text-align: center;
}

/* ---- Card ---- */
.package-card {
  position: relative;
  background: var(--dash-cream-card);
  border: 1px solid var(--dash-cream-border);
  border-radius: var(--dash-radius);
  padding: 36px 28px 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  transition: all 0.22s;
}

.package-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--dash-shadow-md);
}

.package-card.featured {
  border-color: var(--dash-gold);
  box-shadow: 0 4px 20px rgba(184, 149, 78, 0.15);
}

.package-card.in-cart {
  border-color: var(--dash-gold);
  border-width: 2px;
  box-shadow: 0 4px 20px rgba(184, 149, 78, 0.25);
  background: var(--dash-cream);
}

.badge-popular {
  position: absolute;
  top: -12px;
  background: linear-gradient(135deg, var(--dash-gold), #9a7a3e);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 4px 14px;
  border-radius: 20px;
}

.package-name {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 400;
  color: var(--dash-charcoal);
  margin: 0;
}

.upgrade-note {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.45;
}

.package-desc {
  font-size: 12.5px;
  color: var(--dash-muted);
  margin: 0;
  line-height: 1.4;
}

.package-price {
  margin: 8px 0 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}

.price-amount {
  font-family: var(--font-display);
  font-size: 2rem;
  font-weight: 400;
  color: var(--dash-charcoal);
}

.price-old {
  font-size: 1.1rem;
  font-weight: 500;
  color: var(--dash-light);
  text-decoration: line-through;
}

.price-badge {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #fff;
  background: var(--dash-sage);
  padding: 2px 8px;
  border-radius: 12px;
}

/* ---- Features ---- */
.card__features {
  list-style: none;
  padding: 0;
  margin: 8px 0 12px;
  width: 100%;
  text-align: left;
}

/* ---- Add to Cart Button ---- */
.add-cart-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 22px;
  border: 1.5px solid var(--dash-cream-border);
  border-radius: 10px;
  background: #fff;
  color: var(--dash-charcoal);
  font-family: var(--font-ui);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  margin-top: auto;
}

.add-cart-btn:hover {
  border-color: var(--dash-gold);
  background: rgba(184, 149, 78, 0.06);
}

.add-cart-btn.added {
  background: linear-gradient(135deg, var(--dash-gold), #9a7a3e);
  color: #fff;
  border-color: transparent;
  box-shadow: 0 2px 8px rgba(184, 149, 78, 0.25);
}

.add-cart-btn.added:hover {
  opacity: 0.85;
}

/* ---- Discount Code ---- */
.discount-section {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 18px 24px;
}

.discount-input-row {
  display: flex;
  gap: 10px;
  align-items: center;
}

.discount-input {
  flex: 1;
  padding: 9px 14px;
  border: 1.5px solid var(--dash-cream-border);
  border-radius: 9px;
  font-size: 13px;
  font-family: var(--font-ui);
  background: var(--dash-cream);
  color: var(--dash-ink);
  max-width: 320px;
}

.discount-input:focus {
  outline: none;
  border-color: var(--dash-gold-light);
  box-shadow: 0 0 0 2px rgba(184, 149, 78, 0.12);
  background: var(--dash-cream-card);
}

.discount-btn {
  padding: 9px 18px;
  border: none;
  border-radius: 9px;
  background: linear-gradient(135deg, var(--dash-gold), #9a7a3e);
  color: #fff;
  font-family: var(--font-ui);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;
  box-shadow: 0 2px 10px rgba(184, 149, 78, 0.25);
}

.discount-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.discount-btn:hover:not(:disabled) {
  box-shadow: 0 4px 16px rgba(184, 149, 78, 0.4);
  transform: translateY(-1px);
}

.discount-success {
  margin-top: 10px;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  background: var(--dash-sage-ghost);
  color: var(--dash-sage);
  border-radius: 9px;
  font-size: 13px;
  font-weight: 600;
}

.discount-clear {
  background: none;
  border: none;
  font-size: 18px;
  cursor: pointer;
  color: var(--dash-sage);
  padding: 0 4px;
  line-height: 1;
}

.discount-error {
  margin-top: 8px;
  font-size: 12px;
  color: #9a5e56;
}

/* ---- Responsive ---- */
@media (max-width: 900px) {
  .packages-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 600px) {
  .packages-grid {
    grid-template-columns: 1fr;
  }

  .package-card {
    padding: 28px 20px 24px;
  }

  .price-amount {
    font-size: 1.75rem;
  }

  .cart-footer {
    flex-direction: column;
    align-items: stretch;
  }

  .cart-gift,
  .cart-gift-lost {
    flex: none;
    max-width: none;
  }

  .cart-gift-lost {
    order: 0;
  }

  .cart-checkout-btn {
    justify-content: center;
  }
}
.cart-gallery {padding:10px 0;font-size:16px}
.cart-gallery p {margin:0}
.cart-gallery__early {margin-top:6px !important;font-weight:600}
.cart-saving {margin:0;padding:10px 0;font-size:16px;font-weight:600;color:var(--ivy)}
.better-offer {display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 20px;margin:12px 0;padding:14px 16px;border:1px solid var(--ivy);border-radius:12px;background:var(--mist)}
.better-offer ul {flex:1 1 100%;order:1;margin:0;padding-left:20px;font-size:15px}
.better-offer p {flex:1 1 260px;margin:0;font-size:16px}
</style>
