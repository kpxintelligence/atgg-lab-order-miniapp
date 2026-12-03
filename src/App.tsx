import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ClipboardList,
  FlaskConical,
  ShoppingCart,
  Stethoscope,
} from 'lucide-react';
import rawCatalog from './data/catalog.json';
import { FALLBACK_CLINIC_STOREFRONTS } from './data/mockClinics';
import { initLiffSession } from './lib/liffAdapter';
import { fetchClinics, fetchOrders } from './lib/api';
import { formatBaht } from './lib/format';
import { isPriceHeld } from './lib/priceHold';
import {
  getClinicSellingPrice,
  isItemEnabledForClinic,
  toMockClinicProfile,
} from './lib/pricing';
import type {
  CartEntry,
  CatalogDataset,
  CatalogItem,
  ClinicStorefront,
  LabOrder,
  LiffSession,
} from './types';
import { AdvisorView } from './components/AdvisorView';
import { CatalogView } from './components/CatalogView';
import { ItemDetailModal } from './components/ItemDetailModal';
import { CartView } from './components/CartView';
import { OrdersView } from './components/OrdersView';
import { ClinicProfileView } from './components/ClinicProfileView';
import { ClinicAdminView, type ClinicAdminTab } from './components/ClinicAdminView';
import { AdminView, type AdminSubTab } from './components/AdminView';

type Mode = 'clinic' | 'clinic-admin' | 'dashboard' | 'admin';
type ClinicTab = 'catalog' | 'advisor' | 'cart' | 'orders' | 'profile';

const catalogDataset = rawCatalog as CatalogDataset;

function readInitialMode(): Mode {
  const hash = window.location.hash;
  if (hash === '#dashboard') return 'dashboard';
  if (hash === '#admin') return 'admin';
  if (hash === '#clinic-admin') return 'clinic-admin';
  return 'clinic';
}

function readClinicSlugFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('clinic');
  } catch {
    return null;
  }
}

function syncClinicSlugInUrl(slug: string) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('clinic', slug);
    window.history.replaceState(null, '', url.toString());
  } catch {
    // ignore in restricted environments
  }
}

export function App() {
  const [mode, setMode] = useState<Mode>(readInitialMode);
  const [tab, setTab] = useState<ClinicTab>('catalog');
  const [clinicAdminTab, setClinicAdminTab] = useState<ClinicAdminTab>('brand');
  const [clinics, setClinics] = useState<ClinicStorefront[]>(FALLBACK_CLINIC_STOREFRONTS);
  const [activeClinicSlug, setActiveClinicSlug] = useState<string>(() => {
    const fromUrl = readClinicSlugFromUrl();
    if (fromUrl && FALLBACK_CLINIC_STOREFRONTS.some((c) => c.slug === fromUrl)) {
      return fromUrl;
    }
    return FALLBACK_CLINIC_STOREFRONTS[0].slug;
  });

  const activeClinic = useMemo(
    () =>
      clinics.find((c) => c.slug === activeClinicSlug) ||
      clinics[0] ||
      FALLBACK_CLINIC_STOREFRONTS[0],
    [clinics, activeClinicSlug]
  );

  const [liffSession, setLiffSession] = useState<LiffSession>({
    mode: 'mock',
    isInClient: false,
    isLoggedIn: true,
    os: 'web',
    liffId: null,
    userId: FALLBACK_CLINIC_STOREFRONTS[0].lineUserId,
    displayName: FALLBACK_CLINIC_STOREFRONTS[0].staffName,
  });

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);
  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const loadClinics = useCallback(async () => {
    try {
      const list = await fetchClinics();
      if (list.length > 0) {
        setClinics(list);
        const fromUrl = readClinicSlugFromUrl();
        if (fromUrl && list.some((c) => c.slug === fromUrl)) {
          setActiveClinicSlug(fromUrl);
        }
      }
    } catch {
      // fallback seed already active
    }
  }, []);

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
    loadClinics();
    loadOrders();
  }, [loadClinics, loadOrders]);

  useEffect(() => {
    const onHashChange = () => {
      setMode(readInitialMode());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    syncClinicSlugInUrl(activeClinic.slug);
  }, [activeClinic.slug]);

  useEffect(() => {
    let active = true;
    initLiffSession(toMockClinicProfile(activeClinic)).then((session) => {
      if (active) setLiffSession(session);
    });
    return () => {
      active = false;
    };
  }, [activeClinic]);

  // Drop cart items that the clinic disabled in Clinic Admin or are on price hold
  useEffect(() => {
    setCart((prev) => {
      const filtered = prev.filter(
        (entry) =>
          !isPriceHeld(entry.item.code) && isItemEnabledForClinic(activeClinic, entry.item.code)
      );
      return filtered.length === prev.length ? prev : filtered;
    });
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
    () =>
      cart.reduce(
        (sum, entry) => sum + getClinicSellingPrice(activeClinic, entry.item) * entry.quantity,
        0
      ),
    [cart, activeClinic]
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

  function handleSelectClinic(clinic: ClinicStorefront) {
    if (clinic.slug !== activeClinicSlug) {
      setCart([]);
    }
    setActiveClinicSlug(clinic.slug);
  }

  function handleClinicUpdated(updated: ClinicStorefront) {
    setClinics((prev) => prev.map((c) => (c.slug === updated.slug ? updated : c)));
  }

  function handleClinicsReplaced(list: ClinicStorefront[]) {
    setClinics(list);
    if (!list.some((c) => c.slug === activeClinicSlug) && list[0]) {
      setActiveClinicSlug(list[0].slug);
    }
  }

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

  function handleLoadReferralToCart(codes: string[]) {
    const byCode = new Map(catalogDataset.items.map((it) => [it.code, it]));
    const nextCart: CartEntry[] = [];
    for (const code of codes) {
      if (isPriceHeld(code)) continue;
      const found = byCode.get(code);
      if (found) nextCart.push({ item: found, quantity: 1 });
    }
    if (nextCart.length > 0) {
      setCart(nextCart);
      setTab('cart');
      switchMode('clinic');
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    const nextHash =
      next === 'dashboard'
        ? '#dashboard'
        : next === 'admin'
          ? '#admin'
          : next === 'clinic-admin'
            ? '#clinic-admin'
            : '';
    const url = new URL(window.location.href);
    url.searchParams.set('clinic', activeClinic.slug);
    url.hash = nextHash;
    window.history.replaceState(null, '', url.toString());
    loadOrders();
    loadClinics();
  }

  function handleAdminSubTabChange(nextSubTab: AdminSubTab) {
    switchMode(nextSubTab === 'dashboard' ? 'dashboard' : 'admin');
  }

  const isWideAdmin = mode === 'admin' || mode === 'dashboard' || mode === 'clinic-admin';
  const showFloatingCart = mode === 'clinic' && tab === 'catalog' && totalCartKits > 0;

  return (
    <div className="outer-page">
      <div className="prototype-bar">
        <div
          className={`prototype-bar-inner ${isWideAdmin ? 'inner-admin' : 'inner-clinic'}`}
        >
          <span className="prototype-bar-label">
            <span className="proto-label-full">ต้นแบบสมมติ</span>
            <span className="proto-label-short">สมมติ</span>
          </span>
          <div className="prototype-bar-switch" role="tablist" aria-label="สลับมุมมองสาธิต">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'clinic'}
              className={mode === 'clinic' ? 'active' : ''}
              onClick={() => switchMode('clinic')}
            >
              หน้าร้าน
            </button>
            <span className="prototype-bar-sep">|</span>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'clinic-admin'}
              className={mode === 'clinic-admin' ? 'active' : ''}
              onClick={() => switchMode('clinic-admin')}
            >
              หลังบ้านคลินิก
            </button>
            <span className="prototype-bar-sep">|</span>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'dashboard'}
              className={mode === 'dashboard' ? 'active' : ''}
              onClick={() => switchMode('dashboard')}
            >
              ยอดขาย
            </button>
            <span className="prototype-bar-sep">|</span>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'admin'}
              className={mode === 'admin' ? 'active' : ''}
              onClick={() => switchMode('admin')}
            >
              ATGG
            </button>
          </div>
        </div>
      </div>

      <div
        className={`app-container ${
          mode === 'dashboard' || mode === 'admin'
            ? 'container-admin container-dashboard'
            : isWideAdmin
              ? 'container-admin'
              : 'container-clinic'
        }`}
      >
        {mode === 'clinic' && (
          <header className="desktop-store-nav" aria-label="เมนูหลักบนคอมพิวเตอร์">
            <div className="desktop-store-nav-inner">
              <button
                type="button"
                className="desktop-store-brand"
                onClick={() => setTab('profile')}
                aria-label="ข้อมูลคลินิก"
              >
                <span className="desktop-store-logo">
                  {activeClinic.logoUrl ? (
                    <img src={activeClinic.logoUrl} alt={`โลโก้ ${activeClinic.name}`} />
                  ) : (
                    <Building2 size={18} strokeWidth={1.75} />
                  )}
                </span>
                <span className="desktop-store-brand-text">
                  <strong>{activeClinic.name}</strong>
                  <span>ATGG · ATGenes Storefront</span>
                </span>
              </button>

              <nav className="desktop-store-links" aria-label="นำทางหน้าร้านคลินิก">
                <button
                  type="button"
                  className={`desktop-nav-btn ${tab === 'catalog' ? 'active' : ''}`}
                  onClick={() => setTab('catalog')}
                >
                  <FlaskConical size={16} strokeWidth={1.85} />
                  <span>รายการตรวจ</span>
                </button>

                <button
                  type="button"
                  className={`desktop-nav-btn ${tab === 'advisor' ? 'active' : ''}`}
                  onClick={() => setTab('advisor')}
                  data-testid="desktop-tab-advisor"
                >
                  <Stethoscope size={16} strokeWidth={1.85} />
                  <span>ช่วยเลือกชุดตรวจ</span>
                </button>

                <button
                  type="button"
                  className={`desktop-nav-btn ${tab === 'cart' ? 'active' : ''}`}
                  onClick={() => setTab('cart')}
                >
                  <ShoppingCart size={16} strokeWidth={1.85} />
                  <span>ตะกร้า</span>
                  {totalCartKits > 0 && (
                    <span className="desktop-nav-badge tnum">{totalCartKits}</span>
                  )}
                </button>

                <button
                  type="button"
                  className={`desktop-nav-btn ${tab === 'orders' ? 'active' : ''}`}
                  onClick={() => {
                    loadOrders();
                    setTab('orders');
                  }}
                >
                  <ClipboardList size={16} strokeWidth={1.85} />
                  <span>คำสั่งซื้อ</span>
                  {activeClinicOrdersCount > 0 && (
                    <span className="desktop-nav-dot" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  className={`desktop-nav-btn ${tab === 'profile' ? 'active' : ''}`}
                  onClick={() => setTab('profile')}
                >
                  <Building2 size={16} strokeWidth={1.85} />
                  <span>ข้อมูลคลินิก</span>
                </button>
              </nav>
            </div>
          </header>
        )}

        <main className={`app-content ${showFloatingCart ? 'has-floating-cart' : ''}`}>
          {mode === 'admin' || mode === 'dashboard' ? (
            <div className="admin-wrapper">
              <AdminView
                orders={orders}
                clinics={clinics}
                loading={ordersLoading}
                activeTab={mode === 'dashboard' ? 'dashboard' : 'orders'}
                onChangeTab={handleAdminSubTabChange}
                onRefresh={loadOrders}
                onOrdersChanged={setOrders}
              />
            </div>
          ) : mode === 'clinic-admin' ? (
            <div className="admin-wrapper">
              <ClinicAdminView
                clinics={clinics}
                activeClinic={activeClinic}
                dataset={catalogDataset}
                orders={orders}
                initialSectionTab={clinicAdminTab}
                onSelectClinic={handleSelectClinic}
                onClinicUpdated={handleClinicUpdated}
                onClinicsReplaced={handleClinicsReplaced}
                onOrderCreatedFromReferral={(order) => setOrders((prev) => [order, ...prev])}
                onLoadReferralToCart={handleLoadReferralToCart}
                onPreviewStorefront={() => {
                  setTab('catalog');
                  switchMode('clinic');
                }}
                onOpenSuperAdmin={() => switchMode('admin')}
                onOpenDashboard={() => switchMode('dashboard')}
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
                  onOpenClinicAdmin={() => {
                    setClinicAdminTab('brand');
                    switchMode('clinic-admin');
                  }}
                />
              )}

              {tab === 'advisor' && (
                <AdvisorView
                  dataset={catalogDataset}
                  activeClinic={activeClinic}
                  onGoToCatalog={() => setTab('catalog')}
                  onOpenClinicAdminReferrals={() => {
                    setClinicAdminTab('referrals');
                    switchMode('clinic-admin');
                  }}
                  onReferralCreated={() => {}}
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
                  clinics={clinics}
                  activeClinic={activeClinic}
                  liffSession={liffSession}
                  onSelectClinic={handleSelectClinic}
                  onOpenClinicAdmin={() => switchMode('clinic-admin')}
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
              className={`tabbar-btn ${tab === 'advisor' ? 'active' : ''}`}
              onClick={() => setTab('advisor')}
              data-testid="tabbar-advisor"
            >
              <Stethoscope size={20} strokeWidth={1.75} />
              <span>ช่วยเลือก</span>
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
                  <span
                    className="tabbar-dot"
                    aria-label={`${activeClinicOrdersCount} รายการกำลังดำเนินการ`}
                  />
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
        activeClinic={activeClinic}
        currentCartQty={selectedItem ? cartQuantities[selectedItem.code] || 0 : 0}
        onClose={() => setSelectedItem(null)}
        onAdd={handleUpdateCart}
      />
    </div>
  );
}

export default App;
