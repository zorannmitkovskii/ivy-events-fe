<template>
  <div class="impact">
    <section v-if="impact.bookings.length" data-testid="impact-bookings">
      <h4>{{ t("eventChange.bookings") }}</h4>
      <p class="impact__hint">{{ t("eventChange.bookingsHint") }}</p>
      <ul>
        <li v-for="booking in impact.bookings" :key="booking.id">
          {{ booking.vendor }} · {{ day(booking.startsAt) }} · {{ t(`eventChange.booking.${booking.status}`) }}
        </li>
      </ul>
    </section>
    <section v-if="impact.payments.length" data-testid="impact-payments">
      <h4>{{ t("eventChange.payments") }}</h4>
      <ul>
        <li v-for="(payment, i) in impact.payments" :key="i">
          {{ payment.vendor }} · {{ payment.label }} · {{ day(payment.dueDate) }}
        </li>
      </ul>
    </section>
    <section v-if="impact.messages.length" data-testid="impact-messages">
      <h4>{{ t(cancelling ? "eventChange.messagesStop" : "eventChange.messages") }}</h4>
      <ul>
        <li v-for="message in impact.messages" :key="message.id">{{ message.title }} · {{ moment(message.sendAt) }}</li>
      </ul>
    </section>
    <p v-if="impact.remindersWaiting" data-testid="impact-reminders">
      {{ t(cancelling ? "eventChange.remindersStop" : "eventChange.reminders", { count: impact.remindersWaiting }) }}
    </p>
    <p v-if="impact.invitationPublic" data-testid="impact-public">
      {{ t(cancelling ? "eventChange.publicCancel" : "eventChange.publicPostpone") }}
    </p>
  </div>
</template>

<script setup>
/** What a new date does not move and a cancellation does not undo: to be looked at one by one (AG-48). */
import { useI18n } from "vue-i18n";
import { useChangeDates } from "./useChangeDates";

defineProps({
  impact: { type: Object, required: true },
  cancelling: { type: Boolean, default: false },
});
const { t } = useI18n();
const { day, moment } = useChangeDates();
</script>

<style scoped>
.impact { display: grid; gap: 14px; }
.impact h4 { margin: 0 0 4px; font-size: 15px; }
.impact p { margin: 0; }
.impact__hint { opacity: 0.8; }
.impact ul { margin: 4px 0 0; padding-left: 20px; overflow-wrap: anywhere; }
</style>
