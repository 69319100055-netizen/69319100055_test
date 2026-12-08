import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FIELD_LIMITS,
  sanitizeCodeString,
  sanitizeText,
  type MovementType,
  type Product,
  type ProductFormInput,
  type StockMovement,
} from '../types/inventory';

const STORAGE_KEYS = {
  PRODUCTS: 'stockflow_products_v2',
  MOVEMENTS: 'stockflow_movements_v2',
  OPERATOR: 'stockflow_operator_v2',
  STORE_NAME: 'stockflow_store_name_v2',
} as const;

const CHANNEL_NAME = 'stockflow_realtime_sync';

export const DEFAULT_OPERATORS = [
  'ผู้จัดการร้าน',
  'พนักงานกะเช้า',
  'พนักงานกะบ่าย',
  'พนักงานคลังสินค้า',
];

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

const SAMPLE_PRODUCTS: Array<
  Omit<ProductFormInput, 'stock'> & { initialStock: number; note: string }
> = [
  {
    sku: 'BEV-001',
    barcode: '8850123400011',
    name: 'น้ำดื่มบริสุทธิ์ 600 มล. (แพ็ค 12 ขวด)',
    category: 'เครื่องดื่ม',
    unit: 'แพ็ค',
    location: 'โซน A-01',
    supplier: 'บริษัท สยามเบฟเวอเรจ จำกัด',
    costPrice: 42,
    sellingPrice: 59,
    initialStock: 34,
    minStock: 12,
    reorderQty: 30,
    note: 'รับเข้าสต็อกเริ่มต้นคลังหลัก',
  },
  {
    sku: 'BEV-002',
    barcode: '8850123400028',
    name: 'ชาเขียวพร้อมดื่ม รสต้นตำรับ 500 มล.',
    category: 'เครื่องดื่ม',
    unit: 'ขวด',
    location: 'โซน A-02',
    supplier: 'บริษัท สยามเบฟเวอเรจ จำกัด',
    costPrice: 14,
    sellingPrice: 20,
    initialStock: 8,
    minStock: 15,
    reorderQty: 48,
    note: 'สินค้าขายดี ใกล้ถึงจุดสั่งซื้อซ้ำ',
  },
  {
    sku: 'SNK-003',
    barcode: '8850123400035',
    name: 'มันฝรั่งทอดกรอบ รสคลาสสิก 75 กรัม',
    category: 'ขนมและของว่าง',
    unit: 'ซอง',
    location: 'โซน B-04',
    supplier: 'หจก. เอเชียสแน็ค เทรดดิ้ง',
    costPrice: 21,
    sellingPrice: 30,
    initialStock: 42,
    minStock: 15,
    reorderQty: 40,
    note: 'รับเข้าสต็อกเริ่มต้นคลังหลัก',
  },
  {
    sku: 'HHD-004',
    barcode: '8850123400042',
    name: 'น้ำยาล้างจาน สูตรเข้มข้น 500 มล.',
    category: 'ของใช้ในบ้าน',
    unit: 'ถุงเติม',
    location: 'โซน C-01',
    supplier: 'บริษัท คลีนโฮม ซัพพลาย จำกัด',
    costPrice: 28,
    sellingPrice: 39,
    initialStock: 5,
    minStock: 10,
    reorderQty: 24,
    note: 'สินค้าคงเหลือต่ำกว่าเกณฑ์ขั้นต่ำ',
  },
  {
    sku: 'HHD-005',
    barcode: '8850123400059',
    name: 'กระดาษทิชชู่เช็ดหน้า 180 แผ่น (แพ็ค 4)',
    category: 'ของใช้ในบ้าน',
    unit: 'แพ็ค',
    location: 'โซน C-03',
    supplier: 'บริษัท คลีนโฮม ซัพพลาย จำกัด',
    costPrice: 68,
    sellingPrice: 95,
    initialStock: 0,
    minStock: 8,
    reorderQty: 20,
    note: 'สินค้าหมดสต็อก รอสั่งเติม',
  },
  {
    sku: 'GRO-006',
    barcode: '8850123400066',
    name: 'บะหมี่กึ่งสำเร็จรูป รสต้มยำกุ้ง (กล่อง 30 ซอง)',
    category: 'อาหารแห้ง',
    unit: 'กล่อง',
    location: 'โซน D-02',
    supplier: 'บริษัท ไทยฟู้ดส์ ดิสทริบิวชัน จำกัด',
    costPrice: 165,
    sellingPrice: 210,
    initialStock: 19,
    minStock: 8,
    reorderQty: 15,
    note: 'รับเข้าสต็อกเริ่มต้นคลังหลัก',
  },
];

function buildInitialData(): { products: Product[]; movements: StockMovement[] } {
  const now = Date.now();
  const products: Product[] = [];
  const movements: StockMovement[] = [];

  SAMPLE_PRODUCTS.forEach((item, idx) => {
    const productId = `p_${idx + 1}_${item.sku.toLowerCase()}`;
    const ts = now - (SAMPLE_PRODUCTS.length - idx) * 120000;
    products.push({
      productId,
      storeId: FIELD_LIMITS.STORE_ID,
      sku: item.sku,
      barcode: item.barcode,
      name: item.name,
      category: item.category,
      unit: item.unit,
      location: item.location,
      supplier: item.supplier,
      costPrice: item.costPrice,
      sellingPrice: item.sellingPrice,
      stock: item.initialStock,
      minStock: item.minStock,
      reorderQty: item.reorderQty,
      updatedByName: 'ผู้จัดการร้าน',
      createdAt: ts,
      updatedAt: ts,
    });

    if (item.initialStock > 0) {
      movements.push({
        movementId: `m_init_${idx + 1}`,
        storeId: FIELD_LIMITS.STORE_ID,
        productId,
        productName: item.name,
        sku: item.sku,
        barcode: item.barcode,
        type: 'IN',
        qtyChange: item.initialStock,
        previousStock: 0,
        newStock: item.initialStock,
        unit: item.unit,
        reason: 'รับเข้าสินค้าตั้งต้น',
        note: item.note,
        performedByName: 'ผู้จัดการร้าน',
        createdAt: ts,
      });
    }
  });

  return { products, movements };
}

function readStorage<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorage<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export function useInventoryStore() {
  const [rawProducts, setRawProducts] = useState<Product[]>(() => {
    if (typeof window === 'undefined') return [];
    const existing = readStorage<Product[]>(STORAGE_KEYS.PRODUCTS);
    if (existing) return existing;
    const seeded = buildInitialData();
    writeStorage(STORAGE_KEYS.PRODUCTS, seeded.products);
    writeStorage(STORAGE_KEYS.MOVEMENTS, seeded.movements);
    return seeded.products;
  });

  const [rawMovements, setRawMovements] = useState<StockMovement[]>(() => {
    if (typeof window === 'undefined') return [];
    const existing = readStorage<StockMovement[]>(STORAGE_KEYS.MOVEMENTS);
    if (existing) return existing;
    const seeded = buildInitialData();
    writeStorage(STORAGE_KEYS.PRODUCTS, seeded.products);
    writeStorage(STORAGE_KEYS.MOVEMENTS, seeded.movements);
    return seeded.movements;
  });

  const [operatorName, setOperatorNameState] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_OPERATORS[0];
    return window.localStorage.getItem(STORAGE_KEYS.OPERATOR) || DEFAULT_OPERATORS[0];
  });

  const [storeName, setStoreNameState] = useState<string>(() => {
    if (typeof window === 'undefined') return 'คลังสินค้าหลักหน้าร้าน';
    return window.localStorage.getItem(STORAGE_KEYS.STORE_NAME) || 'คลังสินค้าหลักหน้าร้าน';
  });

  // Real-time multi-tab synchronization via BroadcastChannel & storage events
  const broadcastSync = useCallback(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        ch.postMessage({ type: 'SYNC', at: Date.now() });
        ch.close();
      } catch {
        // Ignore
      }
    }
  }, []);

  useEffect(() => {
    const reloadFromStorage = () => {
      const latestProducts = readStorage<Product[]>(STORAGE_KEYS.PRODUCTS);
      const latestMovements = readStorage<StockMovement[]>(STORAGE_KEYS.MOVEMENTS);
      if (latestProducts) setRawProducts(latestProducts);
      if (latestMovements) setRawMovements(latestMovements);
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.PRODUCTS || e.key === STORAGE_KEYS.MOVEMENTS) {
        reloadFromStorage();
      }
    };

    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = () => reloadFromStorage();
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
    };
  }, []);

  const commitState = useCallback(
    (nextProducts: Product[], nextMovements: StockMovement[]) => {
      setRawProducts(nextProducts);
      setRawMovements(nextMovements);
      writeStorage(STORAGE_KEYS.PRODUCTS, nextProducts);
      writeStorage(STORAGE_KEYS.MOVEMENTS, nextMovements);
      broadcastSync();
    },
    [broadcastSync]
  );

  const setOperatorName = useCallback((name: string) => {
    const cleaned = sanitizeText(name, FIELD_LIMITS.DISPLAY_NAME_MAX) || DEFAULT_OPERATORS[0];
    setOperatorNameState(cleaned);
    try {
      window.localStorage.setItem(STORAGE_KEYS.OPERATOR, cleaned);
    } catch {
      // Ignore
    }
  }, []);

  const setStoreName = useCallback((name: string) => {
    const cleaned = sanitizeText(name, 120) || 'คลังสินค้าหลักหน้าร้าน';
    setStoreNameState(cleaned);
    try {
      window.localStorage.setItem(STORAGE_KEYS.STORE_NAME, cleaned);
    } catch {
      // Ignore
    }
  }, []);

  const products = useMemo(() => {
    return [...rawProducts].sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }, [rawProducts]);

  const movements = useMemo(() => {
    return [...rawMovements].sort((a, b) => b.createdAt - a.createdAt);
  }, [rawMovements]);

  const createProduct = useCallback(
    async (input: ProductFormInput) => {
      const sku = sanitizeCodeString(input.sku, FIELD_LIMITS.SKU_MAX);
      const barcode = sanitizeCodeString(input.barcode, FIELD_LIMITS.BARCODE_MAX);
      const name = sanitizeText(input.name, FIELD_LIMITS.PRODUCT_NAME_MAX);
      const category = sanitizeText(input.category, FIELD_LIMITS.CATEGORY_MAX);
      const unit = sanitizeText(input.unit, FIELD_LIMITS.UNIT_MAX);
      const location = sanitizeText(input.location, FIELD_LIMITS.LOCATION_MAX);
      const supplier = sanitizeText(input.supplier, FIELD_LIMITS.SUPPLIER_MAX);

      if (!sku || !barcode || !name || !category || !unit) {
        throw new Error('กรุณากรอกข้อมูลสินค้าที่จำเป็นให้ครบถ้วน (รหัส SKU, บาร์โค้ด, ชื่อ, หมวดหมู่, หน่วย)');
      }

      const duplicateBarcode = rawProducts.find(
        (p) => p.barcode.toLowerCase() === barcode.toLowerCase()
      );
      if (duplicateBarcode) {
        throw new Error(`รหัส Barcode/QR "${barcode}" ถูกใช้งานแล้วกับสินค้า "${duplicateBarcode.name}"`);
      }

      const duplicateSku = rawProducts.find((p) => p.sku.toLowerCase() === sku.toLowerCase());
      if (duplicateSku) {
        throw new Error(`รหัส SKU "${sku}" ถูกใช้งานแล้วกับสินค้า "${duplicateSku.name}"`);
      }

      const stock = Math.max(0, Math.floor(Number(input.stock) || 0));
      const minStock = Math.max(0, Math.floor(Number(input.minStock) || 0));
      const reorderQty = Math.max(0, Math.floor(Number(input.reorderQty) || 0));
      const costPrice = Math.max(0, Number(input.costPrice) || 0);
      const sellingPrice = Math.max(0, Number(input.sellingPrice) || 0);

      const now = Date.now();
      const productId = generateDocId('prod');
      const newProduct: Product = {
        productId,
        storeId: FIELD_LIMITS.STORE_ID,
        sku,
        barcode,
        name,
        category,
        unit,
        location,
        supplier,
        costPrice,
        sellingPrice,
        stock,
        minStock,
        reorderQty,
        updatedByName: operatorName,
        createdAt: now,
        updatedAt: now,
      };

      const nextProducts = [...rawProducts, newProduct];
      const nextMovements = [...rawMovements];

      if (stock > 0) {
        nextMovements.unshift({
          movementId: generateDocId('mov'),
          storeId: FIELD_LIMITS.STORE_ID,
          productId,
          productName: name,
          sku,
          barcode,
          type: 'IN',
          qtyChange: stock,
          previousStock: 0,
          newStock: stock,
          unit,
          reason: 'รับเข้าสินค้าเริ่มต้น',
          note: 'สร้างรายการสินค้าใหม่พร้อมยอดตั้งต้น',
          performedByName: operatorName,
          createdAt: now,
        });
      }

      commitState(nextProducts, nextMovements);
    },
    [commitState, operatorName, rawMovements, rawProducts]
  );

  const updateProductDetails = useCallback(
    async (productId: string, input: Omit<ProductFormInput, 'stock'>) => {
      const sku = sanitizeCodeString(input.sku, FIELD_LIMITS.SKU_MAX);
      const barcode = sanitizeCodeString(input.barcode, FIELD_LIMITS.BARCODE_MAX);
      const name = sanitizeText(input.name, FIELD_LIMITS.PRODUCT_NAME_MAX);
      const category = sanitizeText(input.category, FIELD_LIMITS.CATEGORY_MAX);
      const unit = sanitizeText(input.unit, FIELD_LIMITS.UNIT_MAX);
      const location = sanitizeText(input.location, FIELD_LIMITS.LOCATION_MAX);
      const supplier = sanitizeText(input.supplier, FIELD_LIMITS.SUPPLIER_MAX);

      if (!sku || !barcode || !name || !category || !unit) {
        throw new Error('กรุณากรอกข้อมูลสินค้าที่จำเป็นให้ครบถ้วน');
      }

      const duplicateBarcode = rawProducts.find(
        (p) => p.productId !== productId && p.barcode.toLowerCase() === barcode.toLowerCase()
      );
      if (duplicateBarcode) {
        throw new Error(`รหัส Barcode/QR "${barcode}" ซ้ำกับสินค้า "${duplicateBarcode.name}"`);
      }

      const now = Date.now();
      const nextProducts = rawProducts.map((p) =>
        p.productId === productId
          ? {
              ...p,
              sku,
              barcode,
              name,
              category,
              unit,
              location,
              supplier,
              costPrice: Math.max(0, Number(input.costPrice) || 0),
              sellingPrice: Math.max(0, Number(input.sellingPrice) || 0),
              minStock: Math.max(0, Math.floor(Number(input.minStock) || 0)),
              reorderQty: Math.max(0, Math.floor(Number(input.reorderQty) || 0)),
              updatedByName: operatorName,
              updatedAt: now,
            }
          : p
      );

      commitState(nextProducts, rawMovements);
    },
    [commitState, operatorName, rawMovements, rawProducts]
  );

  const recordStockMovement = useCallback(
    async (params: {
      productId: string;
      type: MovementType;
      quantity: number;
      reason: string;
      note: string;
    }) => {
      const target = rawProducts.find((p) => p.productId === params.productId);
      if (!target) throw new Error('ไม่พบข้อมูลสินค้าในระบบ');

      const reason = sanitizeText(params.reason, FIELD_LIMITS.REASON_MAX) || 'ปรับปรุงสต็อก';
      const note = sanitizeText(params.note, FIELD_LIMITS.NOTE_MAX);
      const qtyInput = Math.floor(Number(params.quantity));

      if (Number.isNaN(qtyInput) || qtyInput < 0) {
        throw new Error('จำนวนสินค้าต้องเป็นเลขจำนวนเต็มตั้งแต่ 0 ขึ้นไป');
      }
      if (params.type !== 'ADJUST' && qtyInput <= 0) {
        throw new Error('จำนวนรับเข้า/เบิกจ่ายต้องมากกว่า 0');
      }

      const previousStock = target.stock;
      let newStock = previousStock;
      let qtyChange = 0;

      if (params.type === 'IN') {
        qtyChange = qtyInput;
        newStock = previousStock + qtyInput;
      } else if (params.type === 'OUT') {
        if (qtyInput > previousStock) {
          throw new Error(
            `ไม่สามารถเบิกจ่าย ${qtyInput} ${target.unit} ได้ เนื่องจากคงเหลือเพียง ${previousStock} ${target.unit}`
          );
        }
        qtyChange = -qtyInput;
        newStock = previousStock - qtyInput;
      } else {
        newStock = qtyInput;
        qtyChange = newStock - previousStock;
        if (qtyChange === 0) {
          throw new Error('ยอดตรวจนับจริงตรงกับยอดในระบบอยู่แล้ว ไม่จำเป็นต้องปรับยอด');
        }
      }

      const now = Date.now();
      const nextProducts = rawProducts.map((p) =>
        p.productId === params.productId
          ? {
              ...p,
              stock: newStock,
              updatedByName: operatorName,
              updatedAt: now,
            }
          : p
      );

      const newMovement: StockMovement = {
        movementId: generateDocId('mov'),
        storeId: FIELD_LIMITS.STORE_ID,
        productId: target.productId,
        productName: target.name,
        sku: target.sku,
        barcode: target.barcode,
        type: params.type,
        qtyChange,
        previousStock,
        newStock,
        unit: target.unit,
        reason,
        note,
        performedByName: operatorName,
        createdAt: now,
      };

      commitState(nextProducts, [newMovement, ...rawMovements]);
    },
    [commitState, operatorName, rawMovements, rawProducts]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      commitState(
        rawProducts.filter((p) => p.productId !== productId),
        rawMovements
      );
    },
    [commitState, rawMovements, rawProducts]
  );

  const seedSampleRetailData = useCallback(async () => {
    const seeded = buildInitialData();
    commitState(seeded.products, seeded.movements);
  }, [commitState]);

  const clearAllData = useCallback(() => {
    commitState([], []);
  }, [commitState]);

  return {
    products,
    movements,
    operatorName,
    storeName,
    setOperatorName,
    setStoreName,
    createProduct,
    updateProductDetails,
    recordStockMovement,
    deleteProduct,
    seedSampleRetailData,
    clearAllData,
  };
}
