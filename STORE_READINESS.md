# جاهزية So7baFit للمتاجر — المرحلة 3

آخر مراجعة: 16 ديسمبر 2026. كل متطلب جنبه لينك لمصدره الرسمي. الحالة: ✅ موجود ومتجرّب · 🛠️ اتعمل في المراجعة دي · 👤 محتاج منك (حسابك) · ⚠️ ملاحظة.

## Google Play

| # | المتطلب | الحالة | التفاصيل | المصدر |
|---|---|---|---|---|
| G1 | التطبيقات الجديدة والتحديثات لازم تستهدف Android 16 (API 36) من 31 أغسطس 2026 | ✅ | React Native 0.81 في Expo SDK 54 بيستهدف API 36 ويبني بـ compileSdk 36 | [Target API level](https://support.google.com/googleplay/android-developer/answer/11926878) |
| G2 | دعم صفحات الذاكرة 16 KB (آخر ميعاد للتحديثات 1 فبراير 2027) | ✅ على الورق | NDK 27 و RN 0.81 بيدعموها. لم يُختبر على جهاز 16 KB | [Page sizes](https://developer.android.com/guide/practices/page-sizes) |
| G3 | حذف الحساب من جوّه التطبيق + لينك ويب | 🛠️ | داخل التطبيق: الملف الشخصي ← الخصوصية والقانون ← حذف حسابي. **كان بيفشل** لأي عميل فتح شات (قيد foreign key على chat_conversations)؛ اتصلح وجرّبته بالـ API (200 والدخول بعدها 401). **صفحة ويب جديدة** `/{ar,en}/delete-account` في الفرونت إند | [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111) |
| G4 | نموذج Data safety | 👤 | ابعت لينك الحذف `https://so7bafit.com/en/delete-account` بعد النشر في خانة Delete account URL، وحدّث الإجابات (البيانات: الاسم، البريد، التليفون، صور، رسائل، بيانات لياقة وتغذية؛ مفيش مشاركة مع طرف تالت؛ مشفّرة أثناء النقل؛ المستخدم يقدر يطلب الحذف) | [User Data](https://support.google.com/googleplay/android-developer/answer/10144311) |
| G5 | Health apps declaration (إجباري لكل التطبيقات) | 👤 | اختار Activity & Fitness و Nutrition & Weight Management | [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291) |
| G6 | تطبيقات الصحة: سياسة خصوصية + توضيح إنها مش جهاز طبي | 🛠️ | سياسة الخصوصية شغالة (`/ar/privacy` و `/en/privacy` بيرجعوا 200). اتضاف سطر «مش نصيحة طبية» تحت نتايج الحاسبة | [Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511) |
| G7 | الصلاحيات الحساسة | ✅ | `USE_EXACT_ALARM` و `SYSTEM_ALERT_WINDOW` والتخزين القديم ممنوعين في app.json؛ اختيار الصور عن طريق expo-image-picker (Photo Picker) من غير READ_MEDIA_* | [Sensitive permissions](https://support.google.com/googleplay/android-developer/answer/16558241) |
| G8 | SCHEDULE_EXACT_ALARM | ⚠️ | مش محتاج إقرار، بس على Android 14+ بيبقى مقفول افتراضيًا؛ التذكيرات لازم تشتغل من غيره (لم يُختبر على release) | [Exact alarms](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms) |

## Apple App Store

| # | المتطلب | الحالة | التفاصيل | المصدر |
|---|---|---|---|---|
| A1 | البناء بـ Xcode 26 و iOS 26 SDK (من 28 أبريل 2026) | ✅ | EAS بيبني Expo SDK 54 بـ Xcode 26. لم يُختبر هنا (ويندوز) | [Upcoming requirements](https://developer.apple.com/news/upcoming-requirements/?id=04282026a) |
| A2 | 5.1.1(v) حذف الحساب من جوّه التطبيق | 🛠️ | نفس G3: كان بيفشل لأي عميل فتح شات، اتصلح | [5.1.1(v)](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/) |
| A3 | Privacy manifest (أسباب الـ APIs المطلوبة) | 🛠️ | اتضاف `ios.privacyManifests` في app.json (UserDefaults CA92.1، FileTimestamp C617.1، SystemBootTime 35F9.1، Tracking=false) | [Expo privacy manifests](https://docs.expo.dev/guides/apple-privacy/) · [Apple](https://developer.apple.com/documentation/bundleresources/privacy-manifest-files) |
| A4 | نصوص طلب الصلاحيات (كاميرا، صور، ميكروفون) | ✅ | موجودة في infoPlist وبتشرح السبب | [Requesting access](https://developer.apple.com/documentation/uikit/requesting-access-to-protected-resources) |
| A5 | 4.8 Sign in with Apple | ✅ مش مطلوب | التطبيق مفيهوش دخول بجوجل أو فيسبوك؛ بريد وكلمة مرور بس | [4.8](https://developer.apple.com/app-store/review/guidelines/#login-services) |
| A6 | 3.1.1 الشراء من جوّه التطبيق | ✅ | التطبيق مش بيبيع اشتراكات ولا فيه زرار دفع؛ «محفظتي» دفتر شخصي متوصل بالسيرفر، من غير دفع ولا تحويل ولا بيع | [3.1.1](https://developer.apple.com/app-store/review/guidelines/#in-app-purchase) |
| A7 | استبيان التصنيف العمري الجديد (ميزات سوشيال، Shared Location) — لكل التطبيقات قبل 12 يناير 2027 | 👤 | الشات بين العميل والمدرب بس، مش سوشيال عام؛ مفيش مشاركة موقع | [Age rating updates](https://developer.apple.com/news/upcoming-requirements/?id=07242025a) |
| A8 | 2.1 حساب تجريبي للمراجِع | 👤 | موجود في `STORE_REVIEW_NOTES.md`؛ اتأكد إن الحساب شغال على السيرفر الحقيقي قبل الإرسال | [2.1](https://developer.apple.com/app-store/review/guidelines/#app-completeness) |
| A9 | App Privacy (nutrition label) | 👤 | نفس بيانات G4 | [App privacy details](https://developer.apple.com/app-store/app-privacy-details/) |

## مطلوب منك
1. **نشر الباك إند** (إصلاح حذف الحساب وإصلاحات الصلاحيات) **قبل** ما تبعت أي نسخة للمراجعة: من غيره المراجِع ممكن يجرّب الحذف بحساب فيه شات ويرفض التطبيق.
2. نشر الفرونت إند علشان `https://so7bafit.com/en/delete-account` يشتغل، وبعدين حطه في Play Console.
3. Data safety و Health apps declaration في Play Console.
4. استبيان التصنيف العمري و App Privacy في App Store Connect.
5. نسخة iOS: `eas build -p ios --profile production` من حسابك (مش ممكن من هنا).
6. **app.json اتغيّر فيه لون خلفية الأيقونة والـ splash** من `#000000` لـ `#2563eb`. التغيير ده مش مني (حصل وأنا شغال، ومش من أي سكريبت). لو مش مقصود رجّعه قبل البناء.
