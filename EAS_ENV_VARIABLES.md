# إعداد متغيرات البيئة في EAS Build

## المشكلة

عند إضافة متغيرات البيئة في EAS Dashboard فقط، قد لا تُدمج في bundle التطبيق بشكل صحيح.

## الحل: إضافة المتغيرات في EAS Dashboard

### الخطوات:

1. **اذهب إلى [expo.dev](https://expo.dev)**
2. **اختر مشروعك**
3. **اذهب إلى Settings → Environment Variables**
4. **أضف المتغيرات التالية:**

```
EXPO_PUBLIC_SUPABASE_URL
EXPO_PUBLIC_SUPABASE_ANON_KEY
EXPO_PUBLIC_OPENROUTER_API_KEY
```

### ملاحظات مهمة:

- ✅ **Scope**: اختر `All` أو `Preview` و `Production` حسب الحاجة
- ✅ **Environment**: اختر `All` أو `Development`, `Preview`, `Production`
- ✅ **لا تضع قيماً في `eas.json`** - اتركها فارغة `""` لأن EAS سيأخذ القيم من Dashboard

### بعد إضافة المتغيرات:

1. **أعد بناء APK:**
   ```bash
   eas build --platform android --profile preview
   ```

2. **تحقق من أن المتغيرات موجودة:**
   - في EAS Dashboard → Builds → اختر البناء → Environment Variables
   - يجب أن ترى المتغيرات الثلاثة

## لماذا هذا الحل؟

- EAS Dashboard هو المكان الآمن لتخزين القيم الحساسة
- `eas.json` يحتوي على أسماء المتغيرات فقط (فارغة)
- EAS Build سيأخذ القيم من Dashboard تلقائياً أثناء البناء
- المتغيرات التي تبدأ بـ `EXPO_PUBLIC_` تُدمج في bundle التطبيق

## التحقق من أن المتغيرات تعمل:

بعد بناء وتثبيت APK جديد، افتح التطبيق وتحقق من:
- لا تظهر رسالة "Supabase not configured"
- يمكنك رؤية المنتجات في Dashboard
- يمكنك مسح الفواتير

## استكشاف الأخطاء:

إذا استمرت المشكلة:

1. **تحقق من أن المتغيرات موجودة في EAS Dashboard:**
   - Settings → Environment Variables
   - تأكد من أن Scope و Environment صحيحة

2. **تحقق من أنك بنيت APK جديد بعد إضافة المتغيرات:**
   - APK القديم لا يحتوي على المتغيرات
   - يجب بناء APK جديد

3. **تحقق من القيم:**
   - `EXPO_PUBLIC_SUPABASE_URL` يجب أن يبدأ بـ `https://`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` يجب أن يكون مفتاح صالح
   - `EXPO_PUBLIC_OPENROUTER_API_KEY` يجب أن يكون مفتاح صالح

4. **أعد بناء APK:**
   ```bash
   eas build --platform android --profile preview --clear-cache
   ```

