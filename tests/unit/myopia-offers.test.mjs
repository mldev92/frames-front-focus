import test from "node:test";
import assert from "node:assert/strict";
import {
  contactModelProducts,
  groupMyopiaOffers,
  lowestPrice,
  offerOption,
  pickOffer,
} from "../../src/lib/myopia-offers.ts";
import { contactMyopiaModels, getSpectacleMyopiaModel } from "../../src/lib/myopia-lenses.ts";

let id = 0;
const offer = (line, index, coating, priceRub, treatment = "Прозрачные", availability = "order") => ({
  id: String((id += 1)), line, index, coating, treatment, availability, priceRub,
});

const myocare = ["ZEISS MyoCare S", "ZEISS MyoCare"].flatMap((name) => [
  offer(`${name} 1.6`, 1.6, "DV Kids UV", 17850),
  offer(`${name} 1.59`, 1.59, "DV Kids UV", 13350),
  offer(`${name} 1.59`, 1.59, "DV Kids UV", name.endsWith("S") ? 8450 : 8400, "Прозрачные", "warehouse"),
  offer(`${name} 1.59`, 1.59, "DV Platinum UV", 15050),
]);

test("MyoCare: карточка на модель и покрытие, индекс и изготовление — выбор внутри", () => {
  const groups = groupMyopiaOffers(getSpectacleMyopiaModel("myocare"), myocare);
  assert.deepEqual(groups.map((group) => group.title), [
    "ZEISS MyoCare DV Kids UV",
    "ZEISS MyoCare DV Platinum UV",
    "ZEISS MyoCare S DV Kids UV",
    "ZEISS MyoCare S DV Platinum UV",
  ]);
  assert.equal(groups[0].offers[0].priceRub, 8400);
  assert.deepEqual(groups[0].options, [
    { key: "index", values: ["1.59", "1.6"] },
    { key: "supply", values: ["Складская", "Рецептурная"] },
  ]);
  assert.deepEqual(groups[1].options, []);
});

test("Ни один вариант базы не теряется и чужие линзы не попадают", () => {
  const foreign = offer("AS Stellest Airwear", 1.59, "Crizal Rock", 8760);
  const groups = groupMyopiaOffers(getSpectacleMyopiaModel("myocare"), [...myocare, foreign]);
  assert.deepEqual(
    groups.flatMap((group) => group.offers.map((item) => item.id)).sort(),
    myocare.map((item) => item.id).sort(),
  );
});

test("Myopilux Plus: карточка на материал, покрытие и исполнение внутри", () => {
  const groups = groupMyopiaOffers(getSpectacleMyopiaModel("myopilux-plus"), [
    offer("Myopilux Plus Orma", 1.5, "Crizal Easy Pro", 9350),
    offer("Myopilux Plus Orma", 1.5, "Crizal Prevencia", 11650, "BCT"),
    offer("Myopilux Plus Ormix", 1.6, "Crizal Easy Pro", 14550),
  ]);
  assert.deepEqual(groups.map((group) => group.title), [
    "Essilor Myopilux Plus Orma",
    "Essilor Myopilux Plus Ormix",
  ]);
  assert.deepEqual(groups[0].options.map(({ key }) => key), ["coating", "treatment"]);
});

test("MiYOSMART: длинные названия поставщика сводятся к модели и покрытию", () => {
  const chameleon = "Рецептурные линзы MiYOSMART: фотохромные Chameleon и поляризационные Sunbird";
  const groups = groupMyopiaOffers(getSpectacleMyopiaModel("miyosmart"), [
    offer("MiYOSMART склад бесцветные", 1.59, "MiYOSMART", 9950),
    offer("Рецептурные линзы MiYOSMART: бесцветные", 1.59, "Full Control", 11100),
    offer(chameleon, 1.59, "Full Control (недоступно для поляризационных линз Sunbird)", 11100, "Chameleon"),
    offer("Рецептурные линзы MiYOSMART iQ: бесцветные и фотохромные Chameleon", 1.59, "S.P.A.R.K.", 15400, "Chameleon"),
    offer("Рецептурные линзы MiYOSMART iQTF: бесцветные и фотохромные Chameleon", 1.59, "S.P.A.R.K.", 15400, "Chameleon"),
  ]);
  assert.deepEqual(groups.map((group) => group.title), [
    "Hoya MiYOSMART",
    "Hoya MiYOSMART Full Control",
    "Hoya MiYOSMART iQ S.P.A.R.K.",
    "Hoya MiYOSMART iQTF S.P.A.R.K.",
  ]);
  assert.deepEqual(groups[1].options, [{ key: "treatment", values: ["Прозрачные", "Chameleon"] }]);
  assert.equal(offerOption(groups[0].offers[0], "supply"), "Складская");
});

test("Выбор параметра всегда даёт существующий вариант, ближайший к текущему", () => {
  const [kids] = groupMyopiaOffers(getSpectacleMyopiaModel("myocare"), myocare);
  const stock = kids.offers[0];
  const thin = pickOffer(kids.offers, stock, "index", "1.6");
  assert.equal(thin.priceRub, 17850);
  assert.equal(offerOption(thin, "supply"), "Рецептурная");
  assert.equal(pickOffer(kids.offers, thin, "supply", "Складская"), stock);
  assert.equal(pickOffer(kids.offers, thin, "index", "1.59").priceRub, 13350);
});

test("Контактные линзы: все упаковки модели в обоих городах, без соседних моделей", () => {
  const products = [
    { slug: "misight_1_day_90sht_8359", price: 10500 },
    { slug: "1_day_acuvue_abiliti_30sht_", price: 4170 },
    { slug: "seed_1_day_pure_edof_32sht_", price: 2600 },
    { slug: "misight_1_day_30sht_670", price: 4040 },
    { slug: "prima_bio_bi_focal_6sht_", price: 5070 },
  ];
  const slugs = contactMyopiaModels.map((model) => contactModelProducts(model, products).map(({ slug }) => slug));
  assert.deepEqual(slugs, [
    ["misight_1_day_30sht_670", "misight_1_day_90sht_8359"],
    ["seed_1_day_pure_edof_32sht_"],
    ["prima_bio_bi_focal_6sht_"],
  ]);
});

test("Нижняя цена не берёт пустые и нулевые значения", () => {
  assert.equal(lowestPrice([null, 0, 9950, 8400]), 8400);
  assert.equal(lowestPrice([null, 0]), undefined);
});
