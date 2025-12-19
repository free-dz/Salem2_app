export interface Product {
  id: string;
  name: string;
  quantity: number;
  cost_price: number;
  previous_cost_price: number | null;
  selling_price: number;
  margin_percent: number;
  updated_at: string;
  created_at: string;
}

export interface InvoiceItem {
  name: string;
  quantity: string;
  unit_price: string;
}

export interface AIExtractedData {
  vendor?: string;
  invoice_date?: string;
  items: InvoiceItem[];
}

export interface PurchaseHistory {
  id: string;
  invoice_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  invoice_date: string;
  created_at: string;
}

export interface ReviewItem {
  name: string;
  quantity: string;
  unit_price: string;
  is_carton: boolean;
  pack_size: string;
}

