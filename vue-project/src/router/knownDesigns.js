import { DESIGN_PRESETS } from "@/config/designPresets/index.js";
import { BUILDER_DESIGN_ID } from "@/utils/designSwitch";

/**
 * Whether an invitation address names a design the app can render: one of the
 * presets, or the free-form builder.
 */
export function isKnownDesign(design) {
  if (typeof design !== "string" || design === "") return false;
  return design === BUILDER_DESIGN_ID || Object.hasOwn(DESIGN_PRESETS, design);
}
