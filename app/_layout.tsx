import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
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
            title: 'Inventory',
            headerShown: false, // Custom header in index.tsx
          }}
        />
        <Stack.Screen
          name="scan"
          options={{
            title: 'Scan Invoice',
            headerShown: false, // Custom header in scan.tsx
          }}
        />
        <Stack.Screen
          name="review"
          options={{
            title: 'Review Items',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="edit-product"
          options={{
            title: 'Edit Product',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="product-history"
          options={{
            title: 'Purchase History',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="preview"
          options={{
            title: 'Preview Invoice',
            headerShown: false,
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="multi-preview"
          options={{
            title: 'Preview Invoices',
            headerShown: false,
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="products"
          options={{
            title: 'Products',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            title: 'Settings',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="invoices"
          options={{
            title: 'Invoices',
            presentation: 'card',
          }}
        />
        <Stack.Screen
          name="invoice-details"
          options={{
            title: 'Invoice Details',
            presentation: 'card',
          }}
        />
      </Stack>
    </>
  );
}
