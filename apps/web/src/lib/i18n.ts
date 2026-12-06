export type Lang = "en" | "si" | "ta";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "si", label: "සිංහල" },
  { code: "ta", label: "தமிழ்" },
];

type Dict = Record<string, string>;
const en: Dict = {
  tagline: "Your Entire Executive Life. One Intelligent Platform.",
  "nav.dashboard": "Dashboard", "nav.assistant": "AI Assistant", "nav.secretary": "Secretary", "nav.wealth": "Wealth",
  "nav.markets": "Markets", "nav.fixed-deposits": "Fixed Deposits", "nav.unit-trusts": "Unit Trusts", "nav.tax": "Tax & Compliance",
  "nav.business": "Businesses", "nav.acquisition": "Acquisitions", "nav.intelligence": "Global Intelligence",
  "nav.properties": "Property & Assets", "nav.documents": "Document Vault", "nav.admin": "Administration", "nav.settings": "Settings",
  search: "Search…", signOut: "Sign out", welcome: "Welcome", notifications: "Notifications", add: "Add", save: "Save",
  cancel: "Cancel", delete: "Delete", edit: "Edit", loading: "Loading…", noData: "Nothing here yet",
};
const si: Dict = {
  tagline: "ඔබේ සම්පූර්ණ විධායක ජීවිතය. එක බුද්ධිමත් වේදිකාවක්.",
  "nav.dashboard": "උපකරණ පුවරුව", "nav.assistant": "AI සහායක", "nav.secretary": "ලේකම් සේවා", "nav.wealth": "ධනය",
  "nav.markets": "වෙළඳපොළ", "nav.fixed-deposits": "ස්ථාවර තැන්පතු", "nav.unit-trusts": "ඒකක භාර", "nav.tax": "බදු සහ අනුකූලතාව",
  "nav.business": "ව්‍යාපාර", "nav.acquisition": "අත්පත් කර ගැනීම්", "nav.intelligence": "ගෝලීය තොරතුරු",
  "nav.properties": "දේපළ සහ වත්කම්", "nav.documents": "ලේඛන සුරක්ෂිතාගාරය", "nav.admin": "පරිපාලනය", "nav.settings": "සැකසුම්",
  search: "සොයන්න…", signOut: "පිටවන්න", welcome: "ආයුබෝවන්", notifications: "දැනුම්දීම්", add: "එක් කරන්න", save: "සුරකින්න",
  cancel: "අවලංගු කරන්න", delete: "මකන්න", edit: "සංස්කරණය", loading: "පූරණය වෙමින්…", noData: "තවම කිසිවක් නැත",
};
const ta: Dict = {
  tagline: "உங்கள் முழு நிர்வாக வாழ்க்கை. ஒரே அறிவார்ந்த தளம்.",
  "nav.dashboard": "டாஷ்போர்டு", "nav.assistant": "AI உதவியாளர்", "nav.secretary": "செயலாளர்", "nav.wealth": "செல்வம்",
  "nav.markets": "சந்தைகள்", "nav.fixed-deposits": "நிலையான வைப்புகள்", "nav.unit-trusts": "யூனிட் டிரஸ்ட்", "nav.tax": "வரி & இணக்கம்",
  "nav.business": "வணிகங்கள்", "nav.acquisition": "கையகப்படுத்தல்", "nav.intelligence": "உலகளாவிய தகவல்",
  "nav.properties": "சொத்துகள்", "nav.documents": "ஆவணப் பெட்டகம்", "nav.admin": "நிர்வாகம்", "nav.settings": "அமைப்புகள்",
  search: "தேடு…", signOut: "வெளியேறு", welcome: "வணக்கம்", notifications: "அறிவிப்புகள்", add: "சேர்", save: "சேமி",
  cancel: "ரத்து", delete: "நீக்கு", edit: "திருத்து", loading: "ஏற்றுகிறது…", noData: "இன்னும் எதுவும் இல்லை",
};
const dicts: Record<Lang, Dict> = { en, si, ta };

export function translate(lang: Lang, key: string): string {
  return dicts[lang]?.[key] ?? en[key] ?? key;
}
