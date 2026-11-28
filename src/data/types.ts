export type Category =
  | "opravy"
  | "solntsezashchitnye"
  | "kontaktnye-linzy"
  | "linzy-dlya-ochkov"
  | "aksessuary";

export type Badge = "Новинка" | "Хит" | "Скидка";

export interface ProductColor {
  name: string;
  hex: string;
  image?: string;
  offerId?: number;
  offerName?: string;
  price?: number;
  oldPrice?: number | null;
  discountPercent?: number | null;
  inStock?: boolean;
  /** Фактический остаток предложения. inStock в ответе предложений — разрешение продажи. */
  stock?: boolean | null;
}

export interface LensOptionChoice {
  id: string;
  label: string;
  image?: string;
}

export interface LensOptionField {
  code: string;
  label: string;
  options: LensOptionChoice[];
}

export interface LensOptions {
  eyeModes?: LensOptionChoice[];
  sphere?: LensOptionField;
  cylinder?: LensOptionField;
  axis?: LensOptionField;
  addition?: LensOptionField;
  curvatureRadius?: LensOptionField;
  diameter?: LensOptionField;
  colors?: LensOptionField;
}

export interface Product {
  id?: number;
  slug: string;
  name: string;
  brand: string;
  category: Category;
  price: number;
  canonicalPath?: string;
  oldPrice?: number;
  images: string[];
  colors?: ProductColor[];
  shape?: string;
  material?: string;
  gender?: "Мужские" | "Женские" | "Унисекс" | "Детские" | "Мальчики" | "Девочки";
  /** Frame construction (Ободок / Полуободок/Леска / Втулки/винты). */
  construction?: string;
  size?: "Узкие" | "Средние" | "Широкие";
  badges?: Badge[];
  description: string;
  specs: { label: string; value: string }[];
  descriptionHtml?: string;
  characteristics?: { label: string; value: string }[];
  includesCaseCloth?: boolean;
  inStock?: boolean;
  /** Битрикс подтвердил доступность покупки самого товара без торгового предложения. */
  simplePurchase?: boolean;
  requiresOffer?: boolean;
  hasTryOn?: boolean;
  /** Jeeliz GlassesDB SKU for virtual try-on. When set, the PDP renders a working VTO button. */
  vtoSku?: string;
  // contact lens specific
  wearMode?: string;
  wearingMode?: string;
  lensType?: string;
  design?: string;
  technology?: string[];
  sphere?: string[];
  cylinder?: string[];
  axis?: string[];
  addition?: string[];
  bc?: string[];
  diameter?: string[];
  lensOptions?: LensOptions;
  // ophthalmic lens
  refractionIndex?: string;
  coatings?: string[];
  purpose?: string | string[];
  discountPercent?: number;
  templeLength?: number;
  bridgeWidth?: number;
  rimWidth?: number;
}

export interface Service {
  slug: string;
  title: string;
  short: string;
  description: string;
  price?: string;
  duration: string;
  image: string;
  includes: string[];
  steps: { title: string; text: string }[];
}

export interface Salon {
  id: string;
  name: string;
  address: string;
  metro: string;
  phone: string;
  hours: string;
  image: string;
}

export interface Article {
  slug: string;
  title: string;
  excerpt: string;
  cover: string;
  date?: string;
  author?: string;
  /** Display label for the category chip. */
  category: string;
  /** Live URL segment: /blog/{categorySlug}/{slug}/ */
  categorySlug: string;
  content: string[];
  contentHtml?: string;
  productionUrl: string;
  isMigrated: boolean;
}

export interface FaqItem {
  q: string;
  a: string;
}
