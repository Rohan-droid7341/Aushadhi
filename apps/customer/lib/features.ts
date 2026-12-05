// Owner: Rohan (P2 / optional feature switches and i18n)
export const features = {
  sharing: process.env.NEXT_PUBLIC_ENABLE_SHARING === "true",
  offline: process.env.NEXT_PUBLIC_ENABLE_OFFLINE === "true",
  tracker: process.env.NEXT_PUBLIC_ENABLE_TRACKER === "true",
  accessibility: process.env.NEXT_PUBLIC_ENABLE_ACCESSIBILITY !== "false",
  strip: process.env.NEXT_PUBLIC_ENABLE_STRIP_SCAN === "true",
  reservations: process.env.NEXT_PUBLIC_ENABLE_RESERVATIONS === "true",
};
export const copy = {
  en: {
    tagline: "Same medicine. Lower price. Near you.",
    search: "Search medicines",
    basket: "Your basket",
    scan: "Scan prescription",
    add: "Add to basket",
  },
  hi: {
    tagline: "वही दवा। कम दाम। आपके पास।",
    search: "दवा खोजें",
    basket: "आपकी सूची",
    scan: "पर्चा स्कैन करें",
    add: "सूची में जोड़ें",
  },
};
