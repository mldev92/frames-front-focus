import assert from "node:assert/strict";
import test from "node:test";
import { requestWithoutSms, smsCountdown } from "../../src/lib/appointment-request.ts";

const booking = {
  name: "Иван",
  lastName: "Иванов",
  patronymic: undefined,
  phone: "+79161234567",
  salon: "Новокузнецк, пр-кт. Шахтеров, 12",
  service: "Подбор очков",
  comment: "Удобнее после 18:00",
  clinicUid: "clinic",
  specialty: "specialty",
  specialtyUid: "specialty-uid",
  serviceUid: "service",
  serviceDuration: 1800,
  doctorName: "Врач",
  refUid: "doctor",
  orderDate: "2026-12-09T00:00:00",
  timeBegin: "2026-12-09T10:00:00",
  timeEnd: "2026-12-09T10:30:00",
};

// appointment.php требует код из СМС, как только заполнены все поля слота (врач, услуга, конец приёма).
// Филиал и время уходят, чтобы сервер передал заявку в 1С без брони у врача.
test("request without SMS carries the branch and wished time, but not the doctor slot", () => {
  const request = requestWithoutSms(booking, "среда, 9 декабря в 10:00");
  assert.deepEqual(Object.keys(request).sort(), [
    "clinicUid", "comment", "dob", "lastName", "name", "orderDate", "patronymic", "phone", "salon",
    "service", "specialty", "timeBegin",
  ]);
  assert.equal(request.phone, booking.phone);
  assert.equal(request.clinicUid, booking.clinicUid);
  assert.equal(request.timeBegin, booking.timeBegin);
});

test("operator sees the unconfirmed number, wished time and the customer's comment", () => {
  assert.equal(
    requestWithoutSms(booking, "среда, 9 декабря в 10:00").comment,
    "Заявка без СМС, номер не подтверждён. Желаемое время: среда, 9 декабря в 10:00. Удобнее после 18:00",
  );
});

test("a code that arrives in a minute and a half comes before the no-SMS offer", () => {
  assert.deepEqual(smsCountdown({ sentAt: 1000, expiresAt: 1300, now: 1000 }), { wait: 120, resend: 300 });
  assert.deepEqual(smsCountdown({ sentAt: 1000, expiresAt: 1300, now: 1093 }), { wait: 27, resend: 207 });
  assert.deepEqual(smsCountdown({ sentAt: 1000, expiresAt: 1300, now: 1120 }), { wait: 0, resend: 180 });
});

test("without a server countdown resend is open as soon as the wait ends", () => {
  assert.deepEqual(smsCountdown({ sentAt: 1000, expiresAt: 0, now: 1135 }), { wait: 0, resend: 0 });
});
