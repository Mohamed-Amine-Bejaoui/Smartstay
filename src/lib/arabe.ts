/** Places typed in Arabic -> the name used by the app. Spelling variants are handled by `cle`. */
const LIEUX: Record<string, string> = {
  "تونس": "Tunis", "تونس العاصمة": "Tunis", "أريانة": "Ariana", "بن عروس": "Ben Arous", "منوبة": "La Manouba", "نابل": "Nabeul",
  "سوسة": "Sousse", "المنستير": "Monastir", "المهدية": "Mahdia", "صفاقس": "Sfax", "بنزرت": "Bizerte", "قابس": "Gabes", "مدنين": "Medenine",
  "باجة": "Beja", "الكاف": "Le Kef", "سيدي بوزيد": "Sidi Bouzid", "القيروان": "Kairouan", "قفصة": "Gafsa", "جندوبة": "Jendouba",
  "القصرين": "Kasserine", "سليانة": "Siliana", "زغوان": "Zaghouan", "توزر": "Tozeur", "قبلي": "Kebili", "تطاوين": "Tataouine",
  "المرسى": "La Marsa", "قمرت": "Gammarth", "قرطاج": "Carthage", "حدائق قرطاج": "Jardins de Carthage", "سيدي بوسعيد": "Sidi Bou Said",
  "سيدي داود": "Sidi Daoud", "الكرم": "Le Kram", "حلق الوادي": "La Goulette", "صلامبو": "Salambo", "العوينة": "El Aouina", "عين زغوان": "Ain Zaghouan",
  "البحيرة": "Lac", "ضفاف البحيرة": "Lac", "باردو": "Le Bardo", "المنزه": "El Menzah", "المنار": "El Manar", "العمران": "El Omrane",
  "العمران الأعلى": "El Omrane Superieur", "ميتوال فيل": "Mutuelle Ville", "التضامن": "Ettadhamen", "الزهور": "Ezzouhour",
  "النصر": "Ennasr", "حي النصر": "Ennasr", "سكرة": "La Soukra", "رواد": "Raoued", "برج الوزير": "Borj Louzir", "الغزالة": "Ghazela",
  "رياض الأندلس": "Riadh El Andalous", "شطرانة": "Chotrana", "الشرقية": "Charguia",
  "المروج": "El Mourouj", "رادس": "Rades", "الزهراء": "Ezzahra", "حمام الأنف": "Hammam Lif", "حمام الشط": "Hammam Chott", "بومهل": "Bou Mhel",
  "مقرين": "Megrine", "فوشانة": "Fouchana", "المحمدية": "Mohamedia", "مرناق": "Mornag", "المدينة الجديدة": "Medina Jedida", "الدندان": "Denden",
  "وادي الليل": "Oued Ellil", "الحمامات": "Hammamet", "ياسمين الحمامات": "Yasmine Hammamet", "قليبية": "Kelibia", "قربة": "Korba", "مرازقة": "Mrezga",
  "حمام سوسة": "Hammam Sousse", "سهلول": "Sahloul", "خزامة": "Khezama", "القنطاوي": "El Kantaoui", "شط مريم": "Chott Meriem", "أكودة": "Akouda",
  "القلعة الكبرى": "Kalaa Kebira", "مساكن": "Msaken", "المكنين": "Moknine", "ساقية الزيت": "Sakiet Ezzit", "ساقية الداير": "Sakiet Eddaier",
  "جربة": "Djerba", "جرجيس": "Zarzis",
};

/** Alef, ya and ta marbuta are typed in several ways, and the article is optional. */
const cle = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .trim().split(/\s+/).map((m) => m.replace(/^ال(?=.{2})/, "")).join(" ");
const INDEX = new Map(Object.entries(LIEUX).map(([ar, fr]) => [cle(ar), fr]));

/** "المرسى" -> "La Marsa", "حي النصر 2" -> "Ennasr 2"; anything else is returned unchanged. */
export function lieuDepuisArabe(saisie: string): string {
  if (!/[\u0600-\u06FF]/.test(saisie)) return saisie;
  const s = saisie.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660));
  const m = s.match(/^(\D*?)\s*(\d+)?\s*$/);
  const nom = m && INDEX.get(cle(m[1]!));
  return nom ? [nom, m[2]].filter(Boolean).join(" ") : saisie;
}
