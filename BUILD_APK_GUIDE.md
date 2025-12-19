# دليل بناء ملف APK للتطبيق

## المتطلبات الأساسية

1. **حساب Expo** (مجاني)
   - سجل في [expo.dev](https://expo.dev)
   - أو استخدم حساب GitHub/Google

2. **Node.js** (مثبت بالفعل)
   - تأكد من تثبيت Node.js 18 أو أحدث

3. **EAS CLI** (Expo Application Services)
   - أداة لبناء التطبيقات في السحابة

---

## الخطوات التفصيلية

### الخطوة 1: تثبيت EAS CLI

افتح Terminal/Command Prompt في مجلد المشروع وقم بتشغيل:

```bash
npm install -g eas-cli
```

أو إذا كنت تستخدم `npx`:

```bash
npx eas-cli@latest
```

### الخطوة 2: تسجيل الدخول إلى Expo

```bash
eas login
```

ستحتاج إلى:
- إدخال بريدك الإلكتروني
- إدخال كلمة المرور
- أو استخدام GitHub/Google للدخول

### الخطوة 3: ربط المشروع بـ EAS

```bash
eas build:configure
```

سيقوم هذا الأمر بـ:
- إنشاء ملف `eas.json` (إذا لم يكن موجوداً)
- ربط المشروع بحساب Expo الخاص بك

### الخطوة 4: تحديث app.json (اختياري)

تأكد من أن ملف `app.json` يحتوي على:
- `package`: اسم الحزمة (مثل: `com.salem2.app`)
- `version`: رقم الإصدار (مثل: `1.0.0`)
- `android.versionCode`: رقم إصدار Android (ابدأ بـ 1)

### الخطوة 5: بناء APK

#### خيار 1: بناء APK للاختبار (Preview Build)

```bash
eas build --platform android --profile preview
```

هذا الخيار:
- ✅ يبني APK قابل للتثبيت مباشرة
- ✅ أسرع من Production build
- ✅ مناسب للاختبار والتوزيع الداخلي

#### خيار 2: بناء APK للإنتاج (Production Build)

```bash
eas build --platform android --profile production
```

هذا الخيار:
- ✅ يبني APK محسّن للإنتاج
- ✅ مناسب للنشر النهائي
- ⚠️ قد يستغرق وقتاً أطول

### الخطوة 6: انتظار اكتمال البناء

بعد تشغيل الأمر:
1. سيتم رفع الكود إلى Expo servers
2. سيبدأ البناء في السحابة
3. ستحصل على رابط لتتبع التقدم
4. سيستغرق البناء حوالي 10-20 دقيقة

**ملاحظة:** يمكنك إغلاق Terminal - البناء سيستمر في السحابة!

### الخطوة 7: تحميل APK

بعد اكتمال البناء:
1. افتح الرابط الذي ظهر في Terminal
2. أو افتح [expo.dev](https://expo.dev) → Projects → مشروعك → Builds
3. اضغط على "Download" لتحميل ملف APK

---

## الأوامر السريعة

```bash
# تثبيت EAS CLI
npm install -g eas-cli

# تسجيل الدخول
eas login

# إعداد المشروع
eas build:configure

# بناء APK (Preview)
eas build --platform android --profile preview

# بناء APK (Production)
eas build --platform android --profile production

# عرض حالة البناءات
eas build:list
```

---

## حل المشاكل الشائعة

### مشكلة: "EAS CLI not found"
**الحل:** تأكد من تثبيت EAS CLI:
```bash
npm install -g eas-cli
```

### مشكلة: "Not logged in"
**الحل:** سجل الدخول:
```bash
eas login
```

### مشكلة: "No project ID"
**الحل:** قم بإعداد المشروع:
```bash
eas build:configure
```

### مشكلة: "Build failed"
**الحل:** 
- تحقق من ملف `app.json` - تأكد من صحة الإعدادات
- تحقق من ملف `.env` - تأكد من وجود المتغيرات المطلوبة
- راجع سجلات البناء في [expo.dev](https://expo.dev)

---

## نصائح مهمة

1. **أول بناء:** قد يستغرق 15-20 دقيقة (تحميل التبعيات)
2. **البناءات اللاحقة:** أسرع (5-10 دقائق) لأن التبعيات محفوظة
3. **حجم APK:** عادة ما يكون بين 30-50 MB
4. **الاختبار:** اختبر APK على جهاز Android قبل التوزيع
5. **التحديثات:** عند تحديث التطبيق، زد `versionCode` في `app.json`

---

## تثبيت APK على Android

1. نقل ملف APK إلى جهاز Android
2. تفعيل "تثبيت من مصادر غير معروفة" في إعدادات Android
3. فتح ملف APK وتثبيته

---

## التوزيع

### التوزيع الداخلي (Internal Distribution)
- شارك رابط التحميل مع فريقك
- أو استخدم Google Drive / Dropbox

### التوزيع العام (Google Play Store)
- ستحتاج إلى حساب مطور Google Play ($25 لمرة واحدة)
- استخدم `eas submit` لرفع APK إلى Play Store

---

## الملفات المهمة

- `app.json` - إعدادات التطبيق
- `eas.json` - إعدادات البناء
- `.env` - المتغيرات البيئية (لا يتم رفعها تلقائياً)

---

## الدعم

- [Expo Documentation](https://docs.expo.dev)
- [EAS Build Documentation](https://docs.expo.dev/build/introduction/)
- [Expo Discord](https://chat.expo.dev)

---

**ملاحظة:** البناء الأول مجاني! بعد ذلك، قد تحتاج إلى خطة مدفوعة حسب الاستخدام.

