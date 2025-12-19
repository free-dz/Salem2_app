# إعداد Supabase للتطبيق

## الخطوات المطلوبة:

### 1. تفعيل Anonymous Sign-in في Supabase

1. اذهب إلى Supabase Dashboard
2. اختر مشروعك
3. اذهب إلى **Authentication** > **Providers**
4. ابحث عن **Anonymous** وفعّله (Enable)
5. احفظ التغييرات

### 2. التأكد من RLS Policies

تأكد من أن RLS Policies موجودة في قاعدة البيانات:

```sql
-- يجب أن تكون موجودة في Supabase SQL Editor
create policy "Users can do everything on their own products" 
on public.products for all 
using (auth.uid() = user_id);
```

### 3. ملف .env

تأكد من وجود ملف `.env` في المجلد الرئيسي:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
EXPO_PUBLIC_GEMINI_API_KEY=your-gemini-key
```

### 4. إعادة تشغيل التطبيق

بعد تحديث `.env`:
```bash
npx expo start --clear
```

## ملاحظات مهمة:

- التطبيق يستخدم **Anonymous Authentication** للاختبار
- في الإنتاج، يجب إضافة نظام مصادقة كامل (Email/Password أو OAuth)
- RLS (Row Level Security) يجب أن يكون مفعلاً لحماية البيانات

