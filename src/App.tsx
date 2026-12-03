import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ClipboardList,
  FlaskConical,
  ShoppingCart,
} from 'lucide-react';
import rawCatalog from './data/catalog.json';
import { MOCK_CLINICS } from './data/mockClinics';
import { initLiffSession } from './lib/liffAdapter';
import { fetchOrders } from './lib/api';
import { formatBaht } from './lib/format';
import { isPriceHeld } from './lib/priceHold';
import type {
  CartEntry,
  CatalogDataset,
  CatalogItem,
  LabOrder,
  LiffSession,
  MockClinicProfile,
} from './types';
import { CatalogView } from './components/CatalogView';
import { ItemDetailModal } from './components/ItemDetailModal';
import { CartView } from './components/CartView';
import { OrdersView } from './components/OrdersView';
import { ClinicProfileView } from './components/ClinicProfileView';
import { AdminView } from './components/AdminView';

type Mode = 'clinic' | 'admin';
type ClinicTab = 'catalog' | 'cart' | 'orders' | 'profile';

const catalogDataset = rawCatalog as CatalogDataset;

export function App() {
  const [mode, setMode] = useState<Mode>(() =>
    window.location.hash === '#admin' ? 'admin' : 'clinic'
  );
  const [tab, setTab] = useState<ClinicTab>('catalog');
  const [activeClinic, setActiveClinic] = useState<MockClinicProfile>(MOCK_CLINICS[0]);
  const [liffSession, setLiffSession] = useState<LiffSession>({
    mode: 'mock',
    isInClient: false,
    isLoggedIn: true,
    os: 'web',
    liffId: null,
    userId: MOCK_CLINICS[0].lineUserId,
    displayName: MOCK_CLINICS[0].staffName,
  });

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const list = await fetchOrders();
      setOrders(list);
    } catch {
      // keep existing state if server temporarily unreachable
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    let active = true;
    initLiffSession(activeClinic).then((session) => {
      if (active) setLiffSession(session);
    });
    return () => {
      active = false;
    };
  }, [activeClinic]);

  const cartQuantities = useMemo(() => {
    const map: Record<string, number> = {};
    for (const entry of cart) map[entry.item.code] = entry.quantity;
    return map;
  }, [cart]);

  const totalCartKits = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const totalCartPrice = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [cart]
  );

  const activeClinicOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.clinicId === activeClinic.clinicId &&
          o.status !== 'result_sent_to_doctor' &&
          o.status !== 'cancelled'
      ).length,
    [orders, activeClinic.clinicId]
  );

  function handleUpdateCart(item: CatalogItem, delta: number) {
    if (delta > 0 && isPriceHeld(item.code)) {
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((e) => e.item.code === item.code);
      if (idx === -1) {
        if (delta <= 0) return prev;
        return [...prev, { item, quantity: delta }];
      }
      const nextQty = prev[idx].quantity + delta;
      if (nextQty <= 0) return prev.filter((e) => e.item.code !== item.code);
      return prev.map((e, i) => (i === idx ? { ...e, quantity: nextQty } : e));
    });
  }

  function handleUpdateCartByCode(code: string, delta: number) {
    const found = cart.find((e) => e.item.code === code);
    if (found) handleUpdateCart(found.item, delta);
  }

  function handleRemoveFromCart(code: string) {
    setCart((prev) => prev.filter((e) => e.item.code !== code));
  }

  function handleOrderCreated(newOrder: LabOrder) {
    setOrders((prev) => [newOrder, ...prev]);
    setCart([]);
  }

  function switchMode(next: Mode) {
    setMode(next);
    window.location.hash = next === 'admin' ? 'admin' : '';
    loadOrders();
  }

  const showFloatingCart = mode === 'clinic' && tab === 'catalog' && totalCartKits > 0;

  return (
    <div className="outer-page">
      <div className="prototype-bar">
        <div
          className={`prototype-bar-inner ${mode === 'admin' ? 'inner-admin' : 'inner-clinic'}`}
        >
          <span className="prototype-bar-label">ต้นแบบในเครื่อง · ข้อมูลสมมติ</span>
          <div className="prototype-bar-switch" role="tablist" aria-label="สลับมุมมองสาธิต">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'clinic'}
              className={mode === 'clinic' ? 'active' : ''}
              onClick={() => switchMode('clinic')}
            >
              ฝั่งคลินิก
            </button>
            <span className="prototype-bar-sep">|</span>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'admin'}
              className={mode === 'admin' ? 'active' : ''}
              onClick={() => switchMode('admin')}
            >
              หลังบ้าน ATGG
            </button>
          </div>
        </div>
      </div>

      <div className={`app-container ${mode === 'admin' ? 'container-admin' : 'container-clinic'}`}>
        <main className={`app-content ${showFloatingCart ? 'has-floating-cart' : ''}`}>
          {mode === 'admin' ? (
            <div className="admin-wrapper">
              <AdminView
                orders={orders}
                loading={ordersLoading}
                onRefresh={loadOrders}
                onOrdersChanged={setOrders}
              />
            </div>
          ) : (
            <>
              {tab === 'catalog' && (
                <CatalogView
                  dataset={catalogDataset}
                  activeClinic={activeClinic}
                  cartQuantities={cartQuantities}
                  onAddToCart={handleUpdateCart}
                  onSelectItem={setSelectedItem}
                  onOpenClinicProfile={() => setTab('profile')}
                />
              )}

              {tab === 'cart' && (
                <CartView
                  cart={cart}
                  clinic={activeClinic}
                  liffSession={liffSession}
                  onUpdateQty={handleUpdateCartByCode}
                  onRemove={handleRemoveFromCart}
                  onOrderCreated={handleOrderCreated}
                  onGoToCatalog={() => setTab('catalog')}
                  onGoToOrders={() => {
                    loadOrders();
                    setTab('orders');
                  }}
                />
              )}

              {tab === 'orders' && (
                <OrdersView
                  orders={orders}
                  currentClinicId={activeClinic.clinicId}
                  loading={ordersLoading}
                  onRefresh={loadOrders}
                />
              )}

              {tab === 'profile' && (
                <ClinicProfileView
                  activeClinic={activeClinic}
                  liffSession={liffSession}
                  onSelectClinic={setActiveClinic}
                />
              )}
            </>
          )}
        </main>

        {showFloatingCart && (
          <div className="floating-cart-bar-wrap">
            <button
              type="button"
              className="floating-cart-bar"
              onClick={() => setTab('cart')}
            >
              <div className="floating-cart-left tnum">
                <span className="floating-cart-count">{totalCartKits} ชุด</span>
                <span className="floating-cart-sep">·</span>
                <span className="floating-cart-total">{formatBaht(totalCartPrice)}</span>
              </div>
              <span className="floating-cart-cta">ดูตะกร้า</span>
            </button>
          </div>
        )}

        {mode === 'clinic' && (
          <nav className="bottom-tabbar" aria-label="เมนูหลัก">
            <button
              type="button"
              className={`tabbar-btn ${tab === 'catalog' ? 'active' : ''}`}
              onClick={() => setTab('catalog')}
            >
              <FlaskConical size={20} strokeWidth={1.75} />
              <span>รายการตรวจ</span>
            </button>

            <button
              type="button"
              className={`tabbar-btn ${tab === 'cart' ? 'active' : ''}`}
              onClick={() => setTab('cart')}
            >
              <div className="tabbar-icon-box">
                <ShoppingCart size={20} strokeWidth={1.75} />
                {totalCartKits > 0 && <span className="tabbar-badge tnum">{totalCartKits}</span>}
              </div>
              <span>ตะกร้า</span>
            </button>

            <button
              type="button"
              className={`tabbar-btn ${tab === 'orders' ? 'active' : ''}`}
              onClick={() => {
                loadOrders();
                setTab('orders');
              }}
            >
              <div className="tabbar-icon-box">
                <ClipboardList size={20} strokeWidth={1.75} />
                {activeClinicOrdersCount > 0 && (
                  <span className="tabbar-dot" aria-label={`${activeClinicOrdersCount} รายการกำลังดำเนินการ`} />
                )}
              </div>
              <span>คำสั่งซื้อ</span>
            </button>

            <button
              type="button"
              className={`tabbar-btn ${tab === 'profile' ? 'active' : ''}`}
              onClick={() => setTab('profile')}
            >
              <Building2 size={20} strokeWidth={1.75} />
              <span>คลินิก</span>
            </button>
          </nav>
        )}
      </div>

      <ItemDetailModal
        item={selectedItem}
        currentCartQty={selectedItem ? cartQuantities[selectedItem.code] || 0 : 0}
        onClose={() => setSelectedItem(null)}
        onAdd={handleUpdateCart}
      />
    </div>
  );
}

export default App;
