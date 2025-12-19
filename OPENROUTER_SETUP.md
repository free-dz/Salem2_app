# إعداد OpenRouter للتطبيق

## الخطوات المطلوبة:

### 1. إنشاء حساب على OpenRouter

1. اذهب إلى [OpenRouter.ai](https://openrouter.ai/)
2. سجّل حساب جديد (يمكنك استخدام Google/GitHub)
3. أنشئ API Key من Dashboard

### 2. شراء أرصدة (Credits)

- بعد تسجيل الدخول، قم بشراء أرصدة لاستخدامها مع النماذج
- يمكنك البدء بمبلغ صغير للاختبار

### 3. إضافة API Key في ملف .env

أضف المفتاح في ملف `.env`:

```env
EXPO_PUBLIC_OPENROUTER_API_KEY=sk-or-v1-your-api-key-here
```

### 4. الموديل المستخدم

التطبيق يستخدم: `google/gemini-2.0-flash-001`

هذا الموديل متاح على OpenRouter ويوفر:
- معالجة صور ممتازة
- سرعة عالية
- تكلفة منخفضة ($0.10/M input tokens)

### 5. إعادة تشغيل التطبيق

بعد إضافة API Key:
```bash
npx expo start --clear
```

## ملاحظات:

- OpenRouter يوفر واجهة موحدة للوصول إلى نماذج AI متعددة
- يمكنك تغيير الموديل في `services/aiService.ts` إذا أردت
- تحقق من رصيدك في [OpenRouter Dashboard](https://openrouter.ai/keys)

