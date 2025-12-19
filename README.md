# Salem2 App - Smart Shop Inventory Management

A React Native mobile app for shop owners to manage inventory, scan invoices using AI, and track price changes.

## Tech Stack

- **Framework:** React Native (Expo SDK 52) with `expo-router` (File-based routing)
- **Language:** TypeScript
- **Styling:** NativeWind (TailwindCSS)
- **Backend:** Supabase (PostgreSQL)
- **AI Service:** OpenRouter with Gemini 2.0 Flash for OCR
- **Key Libraries:** `expo-camera`, `expo-image-picker`, `@supabase/supabase-js`, `lucide-react-native`

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables

Create a `.env` file in the root directory with the following variables:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_OPENROUTER_API_KEY=your_openrouter_api_key
```

**Note:** We use OpenRouter to access Gemini 2.0 Flash. Get your API key from [OpenRouter](https://openrouter.ai/).

### 3. Run the App

```bash
npm start
```

**Important:** After running `npm start`, you'll see a QR code and options. Choose one:

- **Scan QR code** - Open in **Expo Go** app on your phone (Recommended - Full features work)
- Press `a` - Run on **Android** emulator/device (Full features work)
- Press `i` - Run on **iOS** simulator/device (Full features work)
- Press `w` - Run in **Web Browser** (Limited - Camera features won't work)

**Note:** 
- Web support may have issues with NativeWind styling. For best experience, use Expo Go on your phone or Android/iOS emulator.
- If you see JSON in your browser at `localhost:8081`, that's the manifest file (normal).

## Project Structure

```
Salem2_app/
├── app/
│   ├── _layout.tsx          # Root layout with expo-router
│   ├── index.tsx            # Dashboard screen
│   ├── scan.tsx             # Camera screen (Phase 4)
│   └── review.tsx           # Review screen (Phase 3)
├── lib/
│   └── supabase.ts          # Supabase client singleton
├── services/
│   └── aiService.ts         # Gemini AI service
├── types/
│   └── index.ts             # TypeScript interfaces
└── global.css               # NativeWind styles
```

## Features Implemented

### Phase 1 & 2: Setup & Dashboard
- ✅ Project setup with Expo, TypeScript, and expo-router
- ✅ NativeWind (TailwindCSS) configuration
- ✅ Supabase client integration
- ✅ OpenRouter AI service (Gemini 2.0 Flash) for invoice OCR
- ✅ Dashboard screen with product listing
- ✅ Price trend indicators (red up arrow for price increase, green down arrow for decrease)
- ✅ Navigation to scan and review screens

### Phase 3: Review Screen
- ✅ Editable item list with name, quantity, and price inputs
- ✅ Carton unpacking feature with Unit/Carton toggle
- ✅ Pack size input for carton items (red highlighted field)
- ✅ Real-time unit cost calculation display
- ✅ Save functionality with Supabase RPC integration
- ✅ Automatic calculation: `final_qty = quantity * pack_size` and `final_price = price / pack_size` for cartons
- ✅ Default margin percentage configuration
- ✅ AI integration to process captured images

### Phase 4: Camera Integration
- ✅ Camera screen with expo-camera
- ✅ Photo capture with base64 encoding
- ✅ Gallery image picker option
- ✅ Camera permission handling
- ✅ Navigation to review screen with image data
- ✅ Front/back camera toggle

## Database

The app uses Supabase with the following existing tables:
- `products` - Product inventory
- `invoices` - Invoice history
- `invoice_items` - Invoice line items
- RPC function `handle_product_upsert` - Handles product updates with price tracking
