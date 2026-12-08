import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ClipboardCheck,
  ScanBarcode,
  Search,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  formatThaiDateTime,
  getStockStatus,
  type MovementType,
  type Product,
  type StockMovement,
} from '../types/inventory';

interface QuickStockViewProps {
  products: Product[];
  movements: StockMovement[];
  onSubmitMovement: (params: {
    productId: string;
    type: MovementType;
    quantity: number;
    reason: string;
    note: string;
  }) => Promise<void>;
  onOpenCameraScanner: () => void;
}

const REASON_OPTIONS: Record<MovementType, string[]> = {
  IN: ['รับสินค้าเข้าจากผู้จัดจำหน่าย', 'รับคืนสินค้าจากลูกค้า', 'เติมสต็อกจากคลังสำรอง'],
  OUT: ['ขายสินค้าหน้าร้าน', 'เบิกสินค้าไปจัดเรียง/ใช้งาน', 'สินค้าชำรุด / หมดอายุ'],
  ADJUST: ['ตรวจนับสต็อกจริงประจำวัน', 'ปรับยอดคลาดเคลื่อนจากการตรวจนับ'],
};

export const QuickStockView: React.FC<QuickStockViewProps> = ({
  products,
  movements,
  onSubmitMovement,
  onOpenCameraScanner,
}) => {
  const [searchCode, setSearchCode] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [opType, setOpType] = useState<MovementType>('OUT');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState(REASON_OPTIONS.OUT[0]);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const matchingProducts = useMemo(() => {
    const q = searchCode.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products
      .filter(
        (p) =>
          p.barcode.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, searchCode]);

  const activeProduct = useMemo(() => {
    return (
      products.find((p) => p.productId === selectedId) ||
      (searchCode.trim()
        ? products.find(
            (p) =>
              p.barcode.toLowerCase() === searchCode.trim().toLowerCase() ||
              p.sku.toLowerCase() === searchCode.trim().toLowerCase()
          )
        : undefined) ||
      products[0] ||
      null
    );
  }, [products, searchCode, selectedId]);

  const handleTypeChange = (nextType: MovementType) => {
    setOpType(nextType);
    setReason(REASON_OPTIONS[nextType][0]);
    setFeedback(null);
    if (nextType === 'ADJUST' && activeProduct) {
      setQuantity(String(activeProduct.stock));
    } else if (nextType === 'IN' && activeProduct) {
      setQuantity(String(Math.max(1, activeProduct.reorderQty || 10)));
    } else {
      setQuantity('1');
    }
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedId(product.productId);
    setFeedback(null);
    if (opType === 'ADJUST') {
      setQuantity(String(product.stock));
    } else if (opType === 'IN') {
      setQuantity(String(Math.max(1, product.reorderQty || 10)));
    } else {
      setQuantity('1');
    }
  };

  const parsedQty = Math.max(0, Math.floor(Number(quantity) || 0));
  const projectedStock = activeProduct
    ? opType === 'IN'
      ? activeProduct.stock + parsedQty
      : opType === 'OUT'
        ? activeProduct.stock - parsedQty
        : parsedQty
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    setFeedback(null);
    try {
      await onSubmitMovement({
        productId: activeProduct.productId,
        type: opType,
        quantity: parsedQty,
        reason,
        note,
      });
      setFeedback({
        type: 'ok',
        text: `บันทึก "${activeProduct.name}" เรียบร้อยแล้ว (คงเหลือใหม่ ${projectedStock} ${activeProduct.unit})`,
      });
      setNote('');
      if (opType === 'OUT') {
        setQuantity('1');
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกรายการได้',
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Fast Scanner & Stock Transaction Form */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              จุดรับเข้า-เบิกจ่าย และตรวจนับสต็อกด่วน
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ยิงบาร์โค้ด ค้นหาชื่อสินค้า หรือเลือกจากรายการด้านล่างเพื่อปรับยอดทันที
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCameraScanner}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-ui whitespace-nowrap shrink-0"
          >
            <ScanBarcode className="w-4 h-4" />
            <span>เปิดกล้องสแกน</span>
          </button>
        </div>

        {/* Search / Barcode Input */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="พิมพ์ชื่อสินค้า, SKU หรือยิงบาร์โค้ด..."
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 transition-ui"
            />
          </div>

          {matchingProducts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
              {matchingProducts.map((item) => {
                const isSelected = activeProduct?.productId === item.productId;
                const status = getStockStatus(item);
                return (
                  <button
                    key={item.productId}
                    type="button"
                    onClick={() => handleSelectProduct(item)}
                    className={`text-left px-3 py-2.5 rounded-lg border transition-ui ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-medium text-slate-900 truncate">{item.name}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate">{item.sku}</span>
                      <span
                        className={`font-semibold tabular-nums shrink-0 ${
                          status === 'OUT'
                            ? 'text-red-700'
                            : status === 'LOW'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {item.stock} {item.unit}
                      </span>
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {activeProduct ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 pt-3 border-t border-slate-200">
            {/* Operation Type Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => handleTypeChange('IN')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-ui whitespace-nowrap ${
                  opType === 'IN'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>รับเข้าสต็อก</span>
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('OUT')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-ui whitespace-nowrap ${
                  opType === 'OUT'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowUpFromLine className="w-3.5 h-3.5" />
                <span>เบิกจ่าย / ขาย</span>
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('ADJUST')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-ui whitespace-nowrap ${
                  opType === 'ADJUST'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>ตรวจนับจริง</span>
              </button>
            </div>

            {feedback && (
              <div
                className={`text-xs rounded-lg px-3.5 py-2.5 border flex items-center gap-2 ${
                  feedback.type === 'ok'
                    ? 'text-emerald-900 bg-emerald-50 border-emerald-200'
                    : 'text-red-800 bg-red-50 border-red-200'
                }`}
              >
                {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-mono text-slate-500">
                  {activeProduct.sku} · {activeProduct.barcode}
                </p>
                <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                  {activeProduct.name}
                </p>
              </div>
              <div className="flex items-center gap-5 shrink-0">
                <div>
                  <p className="text-[11px] text-slate-500">เดิม</p>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900">
                    {activeProduct.stock} {activeProduct.unit}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">หลังทำรายการ</p>
                  <p
                    className={`text-base font-semibold font-mono tabular-nums ${
                      projectedStock < 0
                        ? 'text-red-700'
                        : projectedStock <= activeProduct.minStock
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {projectedStock} {activeProduct.unit}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {opType === 'ADJUST'
                    ? `ยอดนับจริง (${activeProduct.unit})`
                    : `จำนวน (${activeProduct.unit})`}
                </label>
                <input
                  type="number"
                  min={opType === 'ADJUST' ? 0 : 1}
                  step="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-base font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  เหตุผล / ประเภทรายการ
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                >
                  {REASON_OPTIONS[opType].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                หมายเหตุ / เลขที่อ้างอิง (ถ้ามี)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น เลขที่ใบรับของ, ชื่อลูกค้า หรือหมายเหตุตรวจนับ"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={projectedStock < 0}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-ui"
            >
              ยืนยันบันทึกและอัปเดตสต็อกทันที
            </button>
          </form>
        ) : (
          <div className="py-8 text-center text-sm text-slate-500">
            ยังไม่มีรายการสินค้าในคลัง กรุณาเพิ่มสินค้าใหม่ก่อนทำรายการ
          </div>
        )}
      </div>

      {/* Right 5 Cols: Live Recent Transactions */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">รายการที่บันทึกล่าสุด</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            ตรวจสอบยอดก่อน-หลังและผู้บันทึกทันทีหลังทำรายการ
          </p>
        </div>
        {movements.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">ยังไม่มีรายการบันทึก</div>
        ) : (
          <div className="divide-y divide-slate-200">
            {movements.slice(0, 8).map((m) => (
              <div key={m.movementId} className="px-5 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">{m.productName}</p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {m.reason} · {m.performedByName} · {formatThaiDateTime(m.createdAt)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-xs font-semibold font-mono tabular-nums ${
                      m.qtyChange > 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange} {m.unit}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500">
                    {m.previousStock} → {m.newStock}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
