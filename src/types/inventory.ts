export const FIELD_LIMITS = {
  STORE_ID: 'main-store',
  ID_MAX: 128,
  SKU_MAX: 40,
  BARCODE_MAX: 64,
  PRODUCT_NAME_MAX: 160,
  CATEGORY_MAX: 60,
  UNIT_MAX: 30,
  LOCATION_MAX: 60,
  SUPPLIER_MAX: 100,
  DISPLAY_NAME_MAX: 100,
  REASON_MAX: 80,
  NOTE_MAX: 240,
} as const;

export type MovementType = 'IN' | 'OUT' | 'ADJUST';
export type StockStatus = 'NORMAL' | 'LOW' | 'OUT';

export function formatThaiDateTime(ms?: number | null, full = false): string {
  if (!ms) return full ? 'เมื่อสักครู่' : 'เมื่อสักครู่';
  return new Date(ms).toLocaleString('th-TH', {
    ...(full ? { year: 'numeric' } : {}),
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...(full ? { second: '2-digit' } : {}),
  });
}

export interface Product {
  productId: string;
  storeId: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  location: string;
  supplier: string;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  minStock: number;
  reorderQty: number;
  updatedByName: string;
  createdAt: number;
  updatedAt: number;
}

export interface StockMovement {
  movementId: string;
  storeId: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  type: MovementType;
  qtyChange: number;
  previousStock: number;
  newStock: number;
  unit: string;
  reason: string;
  note: string;
  performedByName: string;
  createdAt: number;
}

export interface ProductFormInput {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  location: string;
  supplier: string;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  minStock: number;
  reorderQty: number;
}

export function getStockStatus(product: Pick<Product, 'stock' | 'minStock'>): StockStatus {
  if (product.stock <= 0) return 'OUT';
  if (product.stock <= product.minStock) return 'LOW';
  return 'NORMAL';
}

export function sanitizeCodeString(raw: string, maxLen: number): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9\-_]/g, '')
    .slice(0, maxLen);
}

export function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}
