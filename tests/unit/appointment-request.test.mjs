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

// appointment.php требует код из СМС, как только заполнены все поля слота.
test("request without SMS carries no slot fields", () => {
  const request = requestWithoutSms(booking, "среда, 9 декабря в 10:00");
  assert.deepEqual(Object.keys(request).sort(), [
    "comment", "dob", "lastName", "name", "patronymic", "phone", "salon", "service",
  ]);
  assert.equal(request.phone, booking.phone);
  assert.equal(request.salon, booking.salon);
});

test("operator sees the unconfirmed number, wished time and the customer's comment", () => {
  assert.equal(
    requestWithoutSms(booking, "среда, 9 декабря в 10:00").comment,
    "Заявка без СМС, номер не подтверждён. Желаемое время: среда, 9 декабря в 10:00. Удобнее после 18:00",
  );
});

test("customer waits 30 seconds for the code, however long the server keeps it", () => {
  assert.deepEqual(smsCountdown({ sentAt: 1000, expiresAt: 1300, now: 1000 }), { wait: 30, resend: 300 });
  assert.deepEqual(smsCountdown({ sentAt: 1000, expiresAt: 1300, now: 1030 }), { wait: 0, resend: 270 });
});

test("without a server countdown resend is open as soon as the wait ends", () => {
  assert.deepEqual(smsCountdown({ sentAt: 1000, expiresAt: 0, now: 1045 }), { wait: 0, resend: 0 });
});
