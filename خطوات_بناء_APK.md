# خطوات بناء ملف APK للتطبيق

## 📋 المتطلبات

1. حساب Expo (مجاني) - سجل في [expo.dev](https://expo.dev)
2. Node.js مثبت (موجود بالفعل)
3. اتصال بالإنترنت

---

## 🚀 الخطوات السريعة

### 1️⃣ تثبيت EAS CLI

افتح Terminal في مجلد المشروع واكتب:

```bash
npm install -g eas-cli
```

### 2️⃣ تسجيل الدخول

```bash
eas login
```

أدخل بريدك الإلكتروني وكلمة المرور (أو استخدم GitHub/Google)

### 3️⃣ إعداد المشروع

```bash
eas build:configure
```

### 4️⃣ بناء APK

```bash
eas build --platform android --profile preview
```

### 5️⃣ انتظار البناء

- سيستغرق 10-20 دقيقة
- يمكنك إغلاق Terminal - البناء سيستمر في السحابة
- ستحصل على رابط لتتبع التقدم

### 6️⃣ تحميل APK

- افتح الرابط الذي ظهر في Terminal
- أو افتح [expo.dev](https://expo.dev) → مشروعك → Builds
- اضغط "Download" لتحميل APK

---

## 📱 تثبيت APK على Android

1. انقل ملف APK إلى جهاز Android
2. افتح إعدادات Android → الأمان
3. فعّل "تثبيت من مصادر غير معروفة"
4. افتح ملف APK واضغط "تثبيت"

---

## ⚠️ ملاحظات مهمة

- **أول بناء:** قد يستغرق 15-20 دقيقة
- **البناءات اللاحقة:** أسرع (5-10 دقائق)
- **حجم APK:** عادة 30-50 MB
- **البناء الأول مجاني!**

---

## 🔧 حل المشاكل

### "EAS CLI not found"
```bash
npm install -g eas-cli
```

### "Not logged in"
```bash
eas login
```

### "No project ID"
```bash
eas build:configure
```

---

## 📚 للمزيد من التفاصيل

راجع ملف `BUILD_APK_GUIDE.md` للدليل الكامل بالعربية والإنجليزية.

