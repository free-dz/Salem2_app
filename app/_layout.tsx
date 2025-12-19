import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nManager } from 'react-native';
import { useEffect } from 'react';

// Force RTL layout
I18nManager.forceRTL(true);
I18nManager.allowRTL(true);

export default function RootLayout() {
  useEffect(() => {
    // Ensure RTL is enabled
    if (!I18nManager.isRTL) {
      I18nManager.forceRTL(true);
      I18nManager.allowRTL(true);
    }
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: true,
          headerStyle: {
            backgroundColor: '#ffffff',
          },
          headerTintColor: '#111827',
          headerTitleStyle: {
            fontWeight: '700',
            fontSize: 18,
          },
          headerShadowVisible: true,
          contentStyle: {
            backgroundColor: '#f5f7fa',
          },
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: 'المخزون',
            headerShown: false, // Custom header in index.tsx
          }}
        />
        <Stack.Screen
          name="scan"
          options={{
            title: 'مسح الفاتورة',
            headerShown: false, // Custom header in scan.tsx
          }}
        />
        <Stack.Screen
          name="review"
          options={{
            title: 'مراجعة العناصر',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="edit-product"
          options={{
            title: 'تعديل المنتج',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="product-history"
          options={{
            title: 'سجل المشتريات',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="preview"
          options={{
            title: 'معاينة الفاتورة',
            headerShown: false,
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="multi-preview"
          options={{
            title: 'معاينة الفواتير',
            headerShown: false,
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="products"
          options={{
            title: 'المنتجات',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            title: 'الإعدادات',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="invoices"
          options={{
            title: 'الفواتير',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="invoice-details"
          options={{
            title: 'تفاصيل الفاتورة',
            presentation: 'card',
          }}
        />
      </Stack>
    </>
  );
}
