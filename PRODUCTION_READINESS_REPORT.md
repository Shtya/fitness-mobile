# تقرير جاهزية الإنتاج — So7baFit Mobile

**تاريخ التدقيق:** 5 أغسطس 2026  
**المسار:** `E:\.env\Me\So7baFit\mobile`  
**التقنية:** Expo SDK 54 · React Native 0.81 · Expo Router  
**النطاق:** تدقيق كامل قبل النشر على App Store و Google Play

---

# Overall Score

## **72 / 100** (was 42 — after Waves 0–6 code fixes)

Remaining gap is mostly **manual store console work** (screenshots, Data Safety forms, EAS first production build) plus optional Sentry DSN and full OTP reset UI.

---

# Ready for App Store?

## **NO** — code blockers largely fixed; still need store assets, App Privacy form, EAS iOS build, and reviewer testing.

---

# Ready for Google Play?

## **NO** — same: Data Safety form, feature graphic/screenshots, production EAS AAB with new package `com.so7bafit.app`.

---

# Critical Issues

أشياء **يجب** إصلاحها قبل أي محاولة نشر.

### 1. لا توجد سياسة خصوصية ولا شروط استخدام
- **الموقع:** لا يوجد أي رابط في الكود أو `locales` أو الإعدادات
- **السبب:** Apple (5.1.1) و Google Play Data Safety يرفضان التطبيقات التي تجمع بيانات حساب/صحة/رسائل بدون سياسة خصوصية عامة وفي التطبيق
- **الإصلاح:** انشر صفحة Privacy Policy + Terms، أضف الروابط في المتجر وفي شاشة الملف الشخصي وشاشة الدخول

### 2. لا يوجد حذف حساب (Account Deletion)
- **الموقع:** `screens/profile/ProfileScreen.js` — لا يوجد مسار حذف حساب
- **السبب:** Apple تفرض حذف الحساب داخل التطبيق لأي تطبيق يدعم تسجيل الدخول بحساب
- **الإصلاح:** زر «حذف الحساب» يستدعي API حذف + تأكيد + تسجيل خروج وتنظيف محلي؛ وإضافة مسار طلب حذف البيانات (GDPR)

### 3. معرف الحزمة/الباندل placeholder
- **الملفات:** `app.json` (سطر 13، 29) · `android/app/build.gradle` (سطر 90–92)
- **القيمة الحالية:** `com.ahmed083.app`
- **السبب:** يبدو اسم مطور شخصي وليس هوية منتج So7baFit؛ قد يسبب مشاكل ملكية وعلامة تجارية
- **الإصلاح:** غيّر إلى مثلاً `com.so7bafit.app` أو `com.so7bafit.client` قبل أول رفع للمتجر (لا يمكن تغييره بسهولة لاحقًا على Play)

### 4. أوصاف استخدام iOS مفقودة رغم استخدام الكاميرا/الميكروفون/الصور
- **الملف:** `app.json` → `ios.infoPlist` يحتوي فقط `UIBackgroundModes`
- **الاستخدام الفعلي:**
  - كاميرا/معرض: `screens/chat/ChatScreen.js` (~1231–1249)
  - ميكروفون: `ChatScreen.js` (~584)
- **السبب:** رفض Apple فوري بدون `NSCameraUsageDescription` و `NSPhotoLibraryUsageDescription` و `NSMicrophoneUsageDescription`
- **الإصلاح:** أضف النصوص في `app.json` ثم `npx expo prebuild`

### 5. مشروع iOS غير موجود محليًا
- **الموقع:** لا يوجد مجلد `ios/`
- **السبب:** لا يمكن بناء/اختبار إصدار App Store من هذه الشجرة بدون prebuild/EAS
- **الإصلاح:** إعداد EAS iOS credentials + `eas build --platform ios --profile production`

### 6. توقيع Release المحلي يستخدم debug keystore
- **الملف:** `android/app/build.gradle` (سطر 100–115)
- **الكود:** `release { signingConfig signingConfigs.debug }`
- **السبب:** Google Play يرفض APK/AAB موقّعًا بمفتاح debug؛ خطر أمني
- **الإصلاح:** الاعتماد على EAS credentials للإنتاج، وعدم استخدام التوقيع المحلي للرفع

### 7. صلاحية `USE_EXACT_ALARM` عالية المخاطر على Play
- **الملف:** `app.json` سطر 35–36
- **الاستخدام:** جدولة DATE في `helpers/NotificationService.js` (تذكيرات/تقويم/راحة)
- **السبب:** `USE_EXACT_ALARM` مخصصة لتطبيقات المنبّه/الساعة؛ تطبيقات اللياقة عادة تُرفض إذا أعلنتها بدون فئة Alarm
- **الإصلاح:** احذف `USE_EXACT_ALARM`؛ استخدم `SCHEDULE_EXACT_ALARM` فقط عند الضرورة مع تبرير في Play Console، أو جدولة غير دقيقة

### 8. محتوى مستخدم (UGC) بدون إبلاغ/حظر/إشراف
- **الموقع:** `screens/chat/ChatScreen.js` (نص، صور، فيديو، ملفات، صوت)
- **السبب:** Apple 1.2 و سياسات Google UGC تتطلب آليات إبلاغ وحظر ومحتوى غير مقبول
- **الإصلاح:** أضف Report / Block + سياسة محتوى + إشراف من الخادم

---

# High Priority Issues

### 9. تسجيل الخروج لا يُلغي الجلسة على السيرفر
- **الملفات:** `helpers/sessionTeardown.js` · `screens/AppNavigator.js` (~1167)
- **الملاحظة:** `/auth/logout` مذكور في `apiClient.js` ضمن SKIP لكن لا يُستدعى أبدًا
- **الإصلاح:** `POST /auth/logout` قبل مسح التوكنات

### 10. Force logout عند 401 لا يلغي تسجيل جهاز الدفع
- **الملف:** `helpers/apiClient.js` سطر 53: `sessionTeardown({ unregisterPush: false })`
- **السبب:** الجهاز قد يستمر في استقبال إشعارات بعد انتهاء الجلسة
- **الإصلاح:** `unregisterPush: true` مع معالجة فشل الشبكة

### 11. لا يوجد Crash Reporting فعّال
- **الملف:** `helpers/env.js` → `SENTRY_DSN: ''`
- **لا يوجد:** ErrorBoundary / Sentry / Crashlytics
- **الإصلاح:** ربط Sentry أو Firebase Crashlytics قبل الإطلاق

### 12. Logger يطبع في الإنتاج وقد يسرّب بيانات حساسة
- **الملف:** `helpers/logger.js` — `warn`/`error` دائمًا عبر `console`
- **الملف:** `helpers/apiClient.js` يسجّل `error.response.data`
- **إضافة:** عشرات `console.log/error` في `NotificationService.js`, `ChatScreen.js`, `NotificationContext.js`, `AudioHubSheet.js`
- **الإصلاح:** قيّد كل اللوجات بـ `__DEV__`؛ أرسل الأخطاء إلى Sentry بدون أجسام استجابة كاملة

### 13. بيانات صحية ومالية تُجمع بدون إفصاح داخل التطبيق
- **الصحة:** وزن، مقاسات، دهون، سعرات (`ProfileScreen`, `CalorieCalculatorScreen`)
- **المالية:** دخل/مصروف/زكاة (`MoneyScreen`)
- **الرسائل والوسائط:** دردشة
- **المعرفات:** Expo Push Token
- **الإصلاح:** إفصاح الخصوصية + تعبئة App Privacy (Apple) و Data Safety (Google) بدقة

### 14. WebView مفتوح المصدر مع JS
- **الملف:** `screens/workouts/RestTimerCard.jsx` — `originWhitelist={['*']}` + تحميل صوت Google remote
- **الإصلاح:** قيّد الـ whitelist، عطّل JS إن أمكن، أو استخدم `expo-av` بدل WebView

### 15. بدء التشغيل يثق بالتوكن المحلي فقط
- **الملف:** `app/index.jsx` سطر 32–34
- **السبب:** أي زوج توكن مخزّن يفتح التطبيق دون التحقق من `/auth/me`
- **الإصلاح:** تحقق خفيف من الجلسة عند الإقلاع أو بعد أول شبكة

### 16. أزرار «إنشاء حساب» و«نسيت كلمة المرور» وهمية
- **الملف:** `app/AuthScreen.jsx` (~916–920، 1044، 1076)
- **السلوك:** `Alert` للتواصل مع المدرب فقط
- **السبب:** UX مضلّل؛ المراجع قد يعتبر التدفق غير مكتمل
- **الإصلاح:** غيّر النص إلى «تواصل مع مدربك» أو نفّذ التدفقات فعليًا

### 17. بطاقة رفع صورة الملف الشخصي غير فعّالة
- **الملف:** `screens/profile/ProfileScreen.js` (~2107–2138)
- **السبب:** UI بدون `onPress` / ImagePicker
- **الإصلاح:** اربط الرفع أو احذف البطاقة

### 18. لا يوجد `google-services.json` في المشروع
- **الملاحظة:** Push عبر Expo يحتاج إعداد FCM في EAS
- **الإصلاح:** تأكد من credentials FCM في Expo/EAS قبل إطلاق الإشعارات الإنتاجية

---

# Medium Priority Issues

| # | المشكلة | الموقع | الإصلاح المقترح |
|---|---------|--------|------------------|
| 19 | `allowBackup="true"` | `AndroidManifest.xml` سطر 16 | راجع قواعد النسخ الاحتياطي؛ قيّد AsyncStorage الحساس |
| 20 | `SYSTEM_ALERT_WINDOW` | Manifest سطر 6 | احذفها إن لم تُستخدم في الإنتاج |
| 21 | `READ/WRITE_EXTERNAL_STORAGE` | Manifest | راجع لـ API 33+؛ فضّل scoped storage |
| 22 | `usesCleartextTraffic: true` في `app.json` | سطر 19 | اعتمد على `app.config.js` فقط؛ ثبّت false افتراضيًا |
| 23 | كود WhatsApp ميت | `screens/whatsapp/*`, `helpers/whatsapp*` | احذف أو اعزله خارج الحزمة |
| 24 | بقايا قالب Expo | `assets/images/react-logo*` | احذفها |
| 25 | شعار 2.2MB عند الإقلاع | `assets/logo.png` عبر `brandAssets.js` | اضغط إلى WebP/PNG أصغر (<200KB) |
| 26 | إمكانية وصول ضعيفة | معظم الشاشات بدون `accessibilityLabel` | أضف تسميات للأزرار الأساسية |
| 27 | أهداف لمس صغيرة (~34–42px) | `AppNavigator.js` | ارفع إلى ≥44pt |
| 28 | `JSON.parse` بدون try في Profile | `ProfileScreen.js` ~1713 | لف بـ try/catch |
| 29 | قنوات إشعارات MAX/HIGH | `NotificationService.js` | خفّف الأهمية الافتراضية للتذكيرات غير العاجلة |
| 30 | لا Universal Links / Associated Domains | `app.json` | فقط scheme `so7bafit` — أضف إن احتجت روابط ويب |
| 31 | `ios.buildNumber` غير مضبوط | configs | EAS autoIncrement يساعد؛ وثّق العملية |
| 32 | Minify/R8 معطّل افتراضيًا | `build.gradle` | فعّل minify للإصدارات الإنتاجية عبر EAS properties |
| 33 | TodoTab / BoardTab غير موصولين | `screens/workspace/` | نظّف الكود الميت |
| 34 | لا اختبارات آلية | المشروع | أضف smoke tests حرجة للدخول/الشبكة |

---

# Low Priority Issues

- README لا يزال قالب Expo الافتراضي
- `slug: "app"` عام (مقبول مع EAS projectId الحالي)
- `supportsTablet: true` بدون تحقق من تخطيطات iPad
- لا App Preview Videos (اختياري)
- Space Grotesk في dependencies قد يكون غير مستخدم بالكامل
- لا اكتشاف Root/Jailbreak (اختياري لتطبيق لياقة)

---

# Missing Assets

| الأصل | الحالة |
|--------|--------|
| App Icon | ⚠ موجود (`assets/images/icon.png` ~300KB) — راجع المقاسات النهائية 1024×1024 |
| Android Adaptive Icon | ✅ foreground/background/monochrome موجودة |
| iOS Icon Set | ❌ يُولَّد عبر prebuild — مجلد ios غير موجود |
| Splash Screen | ⚠ موجود (`splash-icon.png`) — خلفية سوداء |
| Feature Graphic (Play 1024×500) | ❌ غير موجود في المشروع |
| Screenshots هاتف | ❌ غير موجودة |
| Screenshots تابلت | ❌ غير موجودة |
| Promotional Images | ❌ |
| App Preview Videos | ❌ (اختياري) |
| Dark mode assets | ⚠ splash dark مضبوط؛ أيقونات إضافية غير مراجعة |
| بقايا react-logo | ❌ يجب حذفها |
| logo.png | ⚠ كبير جدًا (2.2MB) |

---

# Missing Configurations

| العنصر | الحالة |
|--------|--------|
| Bundle ID إنتاجي صحيح | ❌ `com.ahmed083.app` |
| Package Name إنتاجي | ❌ نفس المشكلة |
| Version / Build | ⚠ `1.0.0` / versionCode `1` — EAS `autoIncrement` للإنتاج |
| URL Scheme | ✅ `so7bafit` |
| Universal Links | ❌ |
| iOS usage descriptions | ❌ |
| iOS project | ❌ |
| Release signing (محلي) | ❌ debug keystore |
| EAS production profile | ⚠ موجود (AAB) — submit فارغ |
| Production API | ✅ `https://api.so7bafit.com` عند `!__DEV__` |
| Sentry DSN | ❌ فارغ |
| google-services.json | ❌ غير موجود في الشجرة |
| Privacy Manifest (iOS) | ❌ غير مُعد |
| `ITSAppUsesNonExemptEncryption` | ❌ غير مُصرَّح (عادة NO للتطبيقات بدون تشفير خاص) |

---

# Missing Legal Requirements

| المتطلب | الحالة |
|---------|--------|
| Privacy Policy (رابط عام + داخل التطبيق) | ❌ |
| Terms & Conditions | ❌ |
| Account Deletion | ❌ |
| Data Deletion Request | ❌ |
| GDPR (حق الحذف/التصدير للمستخدمين الأوروبيين) | ❌ |
| CCPA (إن وُجد مستخدمون في كاليفورنيا) | ❌ / ⚠ يحتاج تقييم |
| Cookie consent | ⚠ غير مطلوب أصلًا في native؛ WebView إن وُجد يحتاج مراجعة |
| Google Play Data Safety form | ❌ يجب تعبئته يدويًا في Console |
| Apple App Privacy details | ❌ يجب تعبئته في App Store Connect |
| UGC moderation / reporting | ❌ |
| إفصاح بيانات صحية | ❌ |

---

# Missing Store Information

يجب تجهيزها خارج الكود في App Store Connect / Play Console:

- ❌ وصف قصير وطويل (عربي/إنجليزي)
- ❌ الكلمات المفتاحية (Apple)
- ❌ فئة التطبيق (Health & Fitness / Lifestyle)
- ❌ تصنيف عمري / Content rating questionnaire
- ❌ معلومات الاتصال بالدعم والبريد
- ❌ رابط الخصوصية
- ❌ لقطات الشاشة لكل حجم جهاز مطلوب
- ❌ Feature graphic (Play)
- ❌ إقرار التصدير / التشفير (Apple)
- ❌ Data safety / App Privacy nutrition labels
- ❌ إعلان الأذونات الحساسة (Exact alarm, notifications)
- ⚠ توضيح أن الحساب يُنشأ عبر المدرب (إن بقي بدون signup)

---

# Suggested Improvements

1. ضغط `assets/logo.png` وتأخير تحميل الوسائط الثقيلة
2. تفعيل Sentry + ErrorBoundary على الجذر (`app/_layout.jsx`)
3. استدعاء `/auth/me` عند الإقلاع مع شاشة تحميل قصيرة
4. إزالة كود WhatsApp وTodo/Board غير المستخدم لتقليل الحجم والتعقيد
5. توحيد معالجة الأخطاء: toast + retry بدل `console` فقط
6. مراجعة RTL على المكوّنات الأصلية (DateTimePicker)
7. سياسة احتفاظ بالبيانات وإشعار المستخدم عند جمع القياسات الجسمية
8. تقليل أهمية قنوات الإشعارات الافتراضية
9. تفعيل R8/Proguard في إنتاج Android عبر EAS
10. استبدال WebView في Rest Timer بـ `expo-av`

---

# تحليل الصلاحيات (Permissions)

| الصلاحية | لماذا موجودة؟ | أين تُستخدم؟ | ضرورية؟ | وصف iOS مطلوب؟ | خطر رفض؟ |
|----------|----------------|---------------|---------|-----------------|-----------|
| الإشعارات `POST_NOTIFICATIONS` | دردشة/تذكيرات/راحة | `NotificationService.js` | نعم | نعم (purpose string عبر النظام) | منخفض إذا مبرَّر |
| `VIBRATE` / `WAKE_LOCK` / `RECEIVE_BOOT_COMPLETED` | إشعارات مجدولة | Expo Notifications | نعم للإشعارات | — | منخفض |
| `SCHEDULE_EXACT_ALARM` | تذكيرات دقيقة | DATE triggers في NotificationService | ⚠ راجع | — | متوسط — يحتاج تبرير Play |
| `USE_EXACT_ALARM` | معلنة في app.json | غير مبررة كتطبيق منبّه | **لا** | — | **مرتفع — احذفها** |
| `RECORD_AUDIO` | رسائل صوتية | `ChatScreen.js` | نعم | `NSMicrophoneUsageDescription` | مرتفع بدون الوصف على iOS |
| الكاميرا | مرفقات دردشة | `ChatScreen.js` | نعم | `NSCameraUsageDescription` | مرتفع بدون الوصف |
| مكتبة الصور | مرفقات دردشة | `ChatScreen.js` | نعم | `NSPhotoLibraryUsageDescription` | مرتفع بدون الوصف |
| `READ/WRITE_EXTERNAL_STORAGE` | مكتبات وسائط قديمة | Manifest | ⚠ غالبًا زائدة على API حديث | — | متوسط |
| `SYSTEM_ALERT_WINDOW` | غالبًا من قالب/Expo | Manifest فقط | **لا للإنتاج** | — | متوسط |
| `INTERNET` | API/Sockets | أساسي | نعم | — | لا |
| `MODIFY_AUDIO_SETTINGS` | تشغيل صوت | expo-av | ⚠ | — | منخفض |
| الموقع / بلوتوث / جهات اتصال / تقويم النظام / Tracking (ATT) | — | غير مستخدمة في JS | لا | — | لا تُعلن إن لم تُستخدم |
| Background Tasks عامة | فقط `remote-notification` | app.json | مناسب للإشعارات | — | منخفض |

---

# تدقيق المصادقة (ملخص)

| القدرة | الحالة |
|--------|--------|
| Login | ✅ |
| Signup | ❌ واجهة مضللة فقط |
| Password Reset | ❌ واجهة مضللة فقط |
| Email Verification | ❌ لا UI |
| Logout | ⚠ محلي فقط بدون `/auth/logout` |
| Session expiration / refresh | ✅ refresh queue في `apiClient.js` |
| Token storage | ✅ `expo-secure-store` |
| Refresh token | ✅ |
| OAuth / Social login | ❌ غير موجود (أيقونة Apple في UI للعرض فقط؟ راجع AuthScreen) |
| Account deletion | ❌ |

---

# تدقيق الأمان (ملخص)

| الفحص | النتيجة |
|-------|---------|
| مفاتيح API سرية hardcoded | ✅ لم يُعثر على أسرار حقيقية |
| Firebase keys في الريبو | ❌/⚠ لا ملفات google-services |
| Production URL | ✅ HTTPS |
| HTTP في التطوير فقط | ✅ عبر `__DEV__` + cleartext غير إنتاج في `app.config.js` |
| تخزين التوكن | ✅ SecureStore |
| لوجات حساسة | ❌ موجودة في الإنتاج |
| Certificate pinning | ❌ غير مطبّق (مقبول عادة) |
| Root/Jailbreak detection | ❌ غير موجود |

---

# الأداء (ملخص)

| المشكلة | الدليل |
|---------|--------|
| شعار إقلاع ضخم | `logo.png` ≈ 2.2MB |
| كود ميت | whatsapp / TodoTab / BoardTab / react-logo |
| لا minify افتراضي | `enableMinifyInReleaseBuilds` false |
| كاش الشبكة | ✅ إيجابي — يقلل الطلبات |
| Timeout | ✅ 15s في apiClient |

---

# Offline Handling

| العنصر | الحالة |
|--------|--------|
| NetInfo | ✅ مستخدم في عدة شاشات + apiClient |
| Offline cache fallback | ✅ في `apiClient.request` |
| حالات Offline في UI | ⚠ جيدة في Auth/Workouts/Nutrition/Money… |
| Retry صريح موحّد | ⚠ موجود جزئيًا حسب الشاشة |

---

# Apple Review Checklist (أبرز أسباب الرفض المحتملة)

1. ❌ لا Privacy Policy (5.1.1)
2. ❌ لا Account Deletion (5.1.1(v))
3. ❌ لا Usage Descriptions للكاميرا/الميك/الصور
4. ❌ UGC بدون إبلاغ (1.2)
5. ⚠ Incomplete features: signup/forgot password وهمية (2.1)
6. ⚠ بيانات صحية بدون إفصاح واضح
7. ⚠ Tablet screens / إعدادات المتجر ناقصة
8. ⚠ Encryption export compliance غير مُعد

---

# Google Play Checklist (أبرز أسباب الرفض المحتملة)

1. ❌ Data Safety form غير جاهز + لا رابط خصوصية
2. ❌ `USE_EXACT_ALARM` بدون أهلية
3. ⚠ Exact alarms تحتاج إقرار
4. ❌ UGC بدون أدوات إبلاغ
5. ❌ توقيع debug إن رُفع بناء محلي
6. ❌ Feature graphic + screenshots ناقصة
7. ⚠ أذونات تخزين/SYSTEM_ALERT_WINDOW زائدة
8. ⚠ إشعارات عالية الأهمية بشكل افتراضي

---

# Release Checklist

| البند | الحالة |
|-------|--------|
| Production API (`https://api.so7bafit.com`) | ✅ Done |
| فصل Dev/Prod عبر `__DEV__` | ✅ Done |
| EAS production → AAB | ⚠ Needs Review |
| لا cleartext في إنتاج EAS | ⚠ Needs Review (يعتمد على `EAS_BUILD_PROFILE`) |
| لا Debug code / console في الإنتاج | ❌ Missing |
| لا Test buttons | ✅ Done (لم يُعثر على أزرار اختبار واضحة) |
| لا Mock/Fake APIs في المسار الرئيسي | ✅ Done |
| لا Development URLs في release JS | ✅ Done (`__DEV__` gate) |
| App Icons صحيحة | ⚠ Needs Review |
| Splash Screen | ⚠ Needs Review |
| Release Signing (EAS) | ⚠ Needs Review — المحلي ❌ |
| Analytics | ❌ Missing |
| Crash Reporting | ❌ Missing |
| Privacy Policy in-app | ❌ Missing |
| Account deletion | ❌ Missing |
| iOS usage strings | ❌ Missing |
| UGC reporting | ❌ Missing |
| Store screenshots / feature graphic | ❌ Missing |
| Package/Bundle ID نهائي | ❌ Missing |
| حذف USE_EXACT_ALARM | ❌ Missing |

---

# Code Quality (ملاحظات)

**إيجابي:** فصل `helpers/` و`screens/` و`context/` واضح؛ `apiClient` مع refresh queue وكاش؛ i18n عربي/إنجليزي؛ SecureStore للتوكنات.

**سلبي:** ملفات ضخمة (`ChatScreen.js`, `ProfileScreen.js`, `AppNavigator.js`, `remindersScreen.jsx`)؛ كود ميت (WhatsApp/Todo/Board)؛ خلط أنماط `.js`/`.jsx`؛ README قالب؛ لا طبقة tests.

---

# Overall Score (تفصيل تقريبي)

| المحور | درجة /10 |
|--------|----------|
| الإعداد والهوية | 3 |
| أصول المتجر | 2 |
| الصلاحيات | 4 |
| الخصوصية والقانون | 1 |
| المصادقة | 5 |
| الأمان | 5 |
| الأداء | 6 |
| UI/UX | 6 |
| الاستقرار | 5 |
| Offline | 7 |
| جاهزية Apple | 2 |
| جاهزية Google | 3 |
| الإطلاق | 3 |
| جودة الكود | 6 |
| **المتوسط ≈** | **42/100** |

---

# TODO مرتّب حسب الأولوية

1. **[حرج]** نشر Privacy Policy + Terms وربطهما داخل التطبيق والمتجرين  
2. **[حرج]** تنفيذ حذف الحساب + طلب حذف البيانات (API + UI في Profile)  
3. **[حرج]** إضافة `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription` / `NSMicrophoneUsageDescription` في `app.json`  
4. **[حرج]** تغيير Bundle/Package من `com.ahmed083.app` إلى معرف إنتاجي نهائي  
5. **[حرج]** حذف `USE_EXACT_ALARM` ومراجعة سياسة Exact Alarms  
6. **[حرج]** إضافة إبلاغ/حظر في الدردشة + سياسة UGC  
7. **[حرج]** إعداد بناء iOS عبر EAS (credentials + prebuild)  
8. **[حرج]** التأكد من توقيع إنتاج Android عبر EAS (لا debug keystore)  
9. **[عالي]** استدعاء `/auth/logout` عند الخروج؛ `unregisterPush: true` عند 401  
10. **[عالي]** تفعيل Sentry/Crashlytics + ErrorBoundary  
11. **[عالي]** إسكات/تقييد console وLogger في الإنتاج  
12. **[عالي]** تعبئة App Privacy (Apple) و Data Safety (Google)  
13. **[عالي]** إصلاح أو إزالة CTA رفع صورة الملف الشخصي وأزرار signup/forgot المضللة  
14. **[عالي]** تجهيز Screenshots + Feature Graphic + نصوص المتجر  
15. **[متوسط]** ضغط `logo.png` وحذف `react-logo*` وكود WhatsApp الميت  
16. **[متوسط]** إزالة `SYSTEM_ALERT_WINDOW` وصلاحيات التخزين الزائدة إن أمكن  
17. **[متوسط]** تأمين RestTimer WebView أو استبداله  
18. **[متوسط]** التحقق من الجلسة عند الإقلاع عبر `/auth/me`  
19. **[متوسط]** تحسين Accessibility وأحجام أهداف اللمس  
20. **[منخفض]** تنظيف TodoTab/BoardTab وREADME وتفعيل minify في الإنتاج  

---

*هذا التقرير مبني على فحص فعلي لملفات المشروع في `E:\.env\Me\So7baFit\mobile` بتاريخ التدقيق أعلاه. لم يُفترض وجود أصول أو إعدادات خارج المستودع (مثل حسابات المتجر أو أسرار EAS) ما لم تظهر في الشجرة.*
