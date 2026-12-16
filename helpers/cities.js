/** Cities to choose from for prayer times: [English, Arabic]. The server is sent the English names. */
const LIST = {
  Egypt: ['مصر', [['Cairo', 'القاهرة'], ['Alexandria', 'الإسكندرية'], ['Giza', 'الجيزة'], ['Mansoura', 'المنصورة'], ['Tanta', 'طنطا'], ['Zagazig', 'الزقازيق'], ['Port Said', 'بورسعيد'], ['Suez', 'السويس'], ['Ismailia', 'الإسماعيلية'], ['Damietta', 'دمياط'], ['Fayoum', 'الفيوم'], ['Minya', 'المنيا'], ['Asyut', 'أسيوط'], ['Sohag', 'سوهاج'], ['Qena', 'قنا'], ['Luxor', 'الأقصر'], ['Aswan', 'أسوان'], ['Hurghada', 'الغردقة']]],
  'Saudi Arabia': ['السعودية', [['Riyadh', 'الرياض'], ['Jeddah', 'جدة'], ['Makkah', 'مكة المكرمة'], ['Medina', 'المدينة المنورة'], ['Dammam', 'الدمام'], ['Abha', 'أبها'], ['Tabuk', 'تبوك']]],
  'United Arab Emirates': ['الإمارات', [['Dubai', 'دبي'], ['Abu Dhabi', 'أبوظبي'], ['Sharjah', 'الشارقة']]],
  Kuwait: ['الكويت', [['Kuwait City', 'مدينة الكويت']]],
  Qatar: ['قطر', [['Doha', 'الدوحة']]],
  Bahrain: ['البحرين', [['Manama', 'المنامة']]],
  Oman: ['عُمان', [['Muscat', 'مسقط']]],
  Jordan: ['الأردن', [['Amman', 'عمّان'], ['Irbid', 'إربد']]],
  Palestine: ['فلسطين', [['Jerusalem', 'القدس'], ['Gaza', 'غزة'], ['Ramallah', 'رام الله']]],
  Lebanon: ['لبنان', [['Beirut', 'بيروت']]],
  Syria: ['سوريا', [['Damascus', 'دمشق'], ['Aleppo', 'حلب']]],
  Iraq: ['العراق', [['Baghdad', 'بغداد'], ['Basra', 'البصرة'], ['Erbil', 'أربيل']]],
  Yemen: ['اليمن', [['Sanaa', 'صنعاء'], ['Aden', 'عدن']]],
  Libya: ['ليبيا', [['Tripoli', 'طرابلس'], ['Benghazi', 'بنغازي']]],
  Sudan: ['السودان', [['Khartoum', 'الخرطوم']]],
  Tunisia: ['تونس', [['Tunis', 'تونس']]],
  Algeria: ['الجزائر', [['Algiers', 'الجزائر'], ['Oran', 'وهران']]],
  Morocco: ['المغرب', [['Casablanca', 'الدار البيضاء'], ['Rabat', 'الرباط'], ['Marrakesh', 'مراكش']]],
  Turkey: ['تركيا', [['Istanbul', 'إسطنبول'], ['Ankara', 'أنقرة']]],
  'United Kingdom': ['بريطانيا', [['London', 'لندن'], ['Manchester', 'مانشستر']]],
  Germany: ['ألمانيا', [['Berlin', 'برلين'], ['Frankfurt', 'فرانكفورت']]],
  France: ['فرنسا', [['Paris', 'باريس']]],
  'United States': ['الولايات المتحدة', [['New York', 'نيويورك'], ['Chicago', 'شيكاغو'], ['Houston', 'هيوستن'], ['Los Angeles', 'لوس أنجلوس']]],
  Canada: ['كندا', [['Toronto', 'تورونتو'], ['Montreal', 'مونتريال']]],
};

export const CITIES = Object.entries(LIST).flatMap(([country, [countryAr, cities]]) => cities.map(([city, cityAr]) => ({ city, country, cityAr, countryAr })));

const plain = text =>
  String(text || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ً-ْ]/g, '')
    .trim();

export function searchCities(query) {
  const q = plain(query);
  return q ? CITIES.filter(x => [x.city, x.cityAr, x.country, x.countryAr].some(name => plain(name).includes(q))) : CITIES;
}

/** "القاهرة، مصر"; a place that is not in the list is shown as it was typed. */
export function placeName({ city, country }, isRTL) {
  const known = CITIES.find(x => plain(x.city) === plain(city) && plain(x.country) === plain(country));
  if (!known) return [city, country].filter(Boolean).join(isRTL ? '، ' : ', ');
  return isRTL ? `${known.cityAr}، ${known.countryAr}` : `${known.city}, ${known.country}`;
}
