/** What a guest may say about their food, as the server stores it. */
const KEYS = {
  NO_RESTRICTIONS: "none", VEGETARIAN: "vegetarian", VEGAN: "vegan", GLUTEN_FREE: "glutenFree",
  FISH: "fish", CHICKEN: "chicken", OTHER: "other",
};

export const DIETARY_CODES = Object.keys(KEYS);

/** In the page's language; a code this list does not know (an older reply, a dish) shows as it was stored. */
export function dietaryLabel(t, code) {
  const key = KEYS[String(code || "").toUpperCase()];
  return key ? t(`guests.dietaryOptions.${key}`) : code || "";
}
