import { useI18n } from "vue-i18n";
import { dateLocaleOf } from "@/utils/date";

/** "2027-06-22", with or without an hour, read as the day it says and never moved by the browser's zone. */
export function useChangeDates() {
  const { locale } = useI18n();
  const write = (date, options) => date.toLocaleString(dateLocaleOf(locale.value), options);
  return {
    day: (value) => {
      if (!value) return "—";
      const [year, month, date] = String(value).slice(0, 10).split("-").map(Number);
      return write(new Date(year, month - 1, date), { day: "numeric", month: "long", year: "numeric" });
    },
    moment: (value) => (value ? write(new Date(value), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "—"),
  };
}
