import type { AppointmentData } from "@/lib/api/bitrix";

/**
 * Заявка для оператора, когда код из СМС не пришёл. Врач, услуга и конец приёма намеренно
 * не передаются: без них appointment.php не требует подтверждения и не занимает время у врача.
 * Он отправляет письмо и передаёт заявку в 1С по филиалу и желаемому времени.
 */
export function requestWithoutSms(booking: AppointmentData, wishedTime: string): AppointmentData {
  const { name, lastName, patronymic, phone, dob, salon, service } = booking;
  const { clinicUid, specialty, orderDate, timeBegin } = booking;
  const comment = [
    "Заявка без СМС, номер не подтверждён.",
    `Желаемое время: ${wishedTime}.`,
    booking.comment,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    name,
    lastName,
    patronymic,
    phone,
    dob,
    salon,
    service,
    comment,
    clinicUid,
    specialty,
    orderDate,
    timeBegin,
  };
}

// СМС с кодом идёт у оператора до полутора минут (замер 24.12.2026), и раньше
// предлагать заявку без СМС нельзя: время у врача по ней не занимается.
export const SMS_WAIT_SECONDS = 120;

/**
 * wait: сколько посетитель ждёт код, прежде чем увидит «Не пришло СМС?».
 * resend: сколько сервер ещё не даст отправить новый код.
 */
export function smsCountdown({
  sentAt,
  expiresAt,
  now,
}: {
  sentAt: number;
  expiresAt: number;
  now: number;
}) {
  return {
    wait: Math.max(0, sentAt + SMS_WAIT_SECONDS - now),
    resend: expiresAt > 0 ? Math.max(0, expiresAt - now) : 0,
  };
}
