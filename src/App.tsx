import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlaskConical,
  ShoppingCart,
  ClipboardList,
  UserCheck,
  Shield,
  Smartphone,
} from 'lucide-react';
import rawCatalog from './data/catalog.json';
import { MOCK_CLINICS } from './data/mockClinics';
import { initLiffSession } from './lib/liffAdapter';
import { fetchOrders } from './lib/api';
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

  return (
    <div className="page-canvas">
      <div className="demo-switcher-bar">
        <div className="demo-brand-pill">
          <span className="dot-live" />
          ต้นแบบในเครื่อง · ข้อมูลสมมติ
        </div>
        <div className="mode-toggle" role="tablist" aria-label="สลับมุมมองสาธิต">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'clinic'}
            className={mode === 'clinic' ? 'active' : ''}
            onClick={() => switchMode('clinic')}
          >
            <Smartphone size={14} />
            ฝั่งคลินิก (MINI App)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'admin'}
            className={mode === 'admin' ? 'active' : ''}
            onClick={() => switchMode('admin')}
          >
            <Shield size={14} />
            หลังบ้าน ATGG
          </button>
        </div>
      </div>

      <div className={`app-shell ${mode === 'admin' ? 'shell-admin' : 'shell-mobile'}`}>
        <header className="app-header">
          <div className="header-top">
            <div className="brand-block">
              <div className="brand-logo">AT</div>
              <div>
                <h1>ATGG Lab Order</h1>
                <p>ผู้ขาย: ATGG · ห้องปฏิบัติการ: ATGenes</p>
              </div>
            </div>
            <span className="liff-chip">
              {liffSession.mode === 'liff' ? 'LINE LIFF' : 'LIFF Mock'}
            </span>
          </div>

          {mode === 'clinic' && (
            <button
              type="button"
              className="clinic-strip"
              onClick={() => setTab('profile')}
              title="แตะเพื่อสลับคลินิกสมมติ"
            >
              <span className="clinic-strip-name">{activeClinic.clinicName}</span>
              <span className="clinic-strip-change">เปลี่ยนคลินิก</span>
            </button>
          )}
        </header>

        <main className="app-main">
          {mode === 'admin' ? (
            <AdminView
              orders={orders}
              loading={ordersLoading}
              onRefresh={loadOrders}
              onOrdersChanged={setOrders}
            />
          ) : (
            <>
              {tab === 'catalog' && (
                <CatalogView
                  dataset={catalogDataset}
                  cartQuantities={cartQuantities}
                  onAddToCart={handleUpdateCart}
                  onSelectItem={setSelectedItem}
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

        {mode === 'clinic' && (
          <nav className="bottom-nav" aria-label="เมนูหลัก">
            <button
              type="button"
              className={`nav-item ${tab === 'catalog' ? 'active' : ''}`}
              onClick={() => setTab('catalog')}
            >
              <FlaskConical size={20} />
              <span>รายการตรวจ</span>
            </button>

            <button
              type="button"
              className={`nav-item ${tab === 'cart' ? 'active' : ''}`}
              onClick={() => setTab('cart')}
            >
              <div className="nav-icon-wrap">
                <ShoppingCart size={20} />
                {totalCartKits > 0 && <span className="nav-badge">{totalCartKits}</span>}
              </div>
              <span>ตะกร้า</span>
            </button>

            <button
              type="button"
              className={`nav-item ${tab === 'orders' ? 'active' : ''}`}
              onClick={() => {
                loadOrders();
                setTab('orders');
              }}
            >
              <div className="nav-icon-wrap">
                <ClipboardList size={20} />
                {activeClinicOrdersCount > 0 && (
                  <span className="nav-badge nav-badge-subtle">{activeClinicOrdersCount}</span>
                )}
              </div>
              <span>คำสั่งซื้อ</span>
            </button>

            <button
              type="button"
              className={`nav-item ${tab === 'profile' ? 'active' : ''}`}
              onClick={() => setTab('profile')}
            >
              <UserCheck size={20} />
              <span>คลินิก</span>
            </button>
          </nav>
        )}
      </div>

      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          currentCartQty={cartQuantities[selectedItem.code] || 0}
          onClose={() => setSelectedItem(null)}
          onAdd={handleUpdateCart}
        />
      )}
    </div>
  );
}
export default App;
