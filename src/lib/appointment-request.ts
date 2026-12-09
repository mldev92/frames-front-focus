import type { AppointmentData } from "@/lib/api/bitrix";

/**
 * Заявка для оператора, когда код из СМС не пришёл. Поля слота намеренно не передаются:
 * без них appointment.php не требует подтверждения и отправляет письмо вместо записи в расписание.
 */
export function requestWithoutSms(booking: AppointmentData, wishedTime: string): AppointmentData {
  const { name, lastName, patronymic, phone, dob, salon, service } = booking;
  const comment = [
    "Заявка без СМС, номер не подтверждён.",
    `Желаемое время: ${wishedTime}.`,
    booking.comment,
  ]
    .filter(Boolean)
    .join(" ");

  return { name, lastName, patronymic, phone, dob, salon, service, comment };
}

export const SMS_WAIT_SECONDS = 30;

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
