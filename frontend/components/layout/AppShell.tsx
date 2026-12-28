'use client';
import { useState, useEffect } from 'react';
import { Sidebar } from './Sidebar';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions, ALL_MODULES } from '../../hooks/usePermissions';
import { usePathname, useRouter } from 'next/navigation';
import { AccessDenied } from '../AccessDenied';
import { NotificationDrawer } from './NotificationDrawer';
import { Menu, Zap } from 'lucide-react';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loading, user } = useAuth();
  const { canAccessPath, isSuperadmin } = usePermissions();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const isPublicPath = pathname === '/login' || pathname === '/forgot-password' || pathname === '/reset-password';
  const isUsersPath = pathname.startsWith('/users');

  useEffect(() => {
    if (!loading && !user && !isPublicPath) {
      router.push('/login');
    }
  }, [loading, user, pathname, router]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  if (loading) {
    return (
      <div
        className="flex min-h-[100dvh] h-[100dvh] items-center justify-center bg-vodacom-dark"
        style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', background: '#041521', margin: 0 }}
      >
        <div className="flex flex-col items-center gap-3" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div
            className="w-10 h-10 border-2 border-vodacom-blue border-t-vodacom-green rounded-full animate-spin"
            style={{ width: '40px', height: '40px', border: '3px solid #3665a8', borderTopColor: '#00cc00', borderRadius: '50%', animation: 'spin 1s linear infinite' }}
          />
          <span
            className="text-sm text-vodacom-muted font-medium animate-pulse"
            style={{ color: '#94a3b8', fontSize: '14px', fontFamily: 'system-ui, -apple-system, sans-serif' }}
          >Loading Vodacom ERP…</span>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  if (!user && isPublicPath) return <>{children}</>;
  if (!user) return null;

  // Block non-superadmins from /users
  const isUsersMgmtBlocked = isUsersPath && !isSuperadmin;

  // Block access to restricted modules
  const moduleInfo = ALL_MODULES.find(m => pathname === m.path || pathname.startsWith(m.path + '/'));
  const isModuleBlocked = moduleInfo ? !canAccessPath(pathname) : false;

  const isBlocked = isUsersMgmtBlocked || isModuleBlocked;
  const blockedPageName = isUsersMgmtBlocked
    ? 'User Management'
    : moduleInfo?.label;

  return (
    <div className="flex min-h-[100dvh] h-[100dvh] bg-vodacom-dark text-vodacom-text overflow-hidden w-full max-w-full relative">
      <Sidebar
        user={user}
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
      <div className="flex-1 flex flex-col overflow-hidden w-full max-w-full min-w-0">
        <TopBar onToggleMobileMenu={() => setMobileMenuOpen(prev => !prev)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-7 bg-gradient-to-br from-vodacom-dark to-vodacom-darker scroll-touch safe-area-bottom">
          {isBlocked ? <AccessDenied pageName={blockedPageName} /> : children}
        </main>
      </div>
    </div>
  );
}

// ── Top bar ──────────────────────────────────────────────────────────────────

function TopBar({ onToggleMobileMenu }: { onToggleMobileMenu: () => void }) {
  const pathname = usePathname();

  const pageTitle: Record<string, string> = {
    '/dashboard': 'Dashboard Overview',
    '/customers': 'Customer Directory',
    '/products':  'Inventory Management',
    '/invoices':  'Invoices & Billing',
    '/amc':       'AMC Contracts',
    '/service-work': 'Service Work Tracker',
    '/enquiries': 'Sales Enquiries & Quotes',
    '/vendors':   'Vendor Details',
    '/reminders': 'Reminders & Mail Logs',
    '/challan':         'Delivery Challans',
    '/purchase-orders': 'Purchase Orders',
    '/users':           'User Management',
  };

  const title =
    Object.entries(pageTitle).find(([path]) => pathname.startsWith(path))?.[1]
    ?? 'Vodacom ERP';

  return (
    <header className="min-h-[3.75rem] py-2 bg-vodacom-darker/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 lg:px-7 flex items-center justify-between flex-shrink-0 sticky top-0 z-30 safe-area-top">
      <div className="flex items-center gap-3">
        {/* Mobile Hamburger Toggle Button */}
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-vodacom-muted hover:text-white transition-colors cursor-pointer"
          title="Open menu"
        >
          <Menu size={20} />
        </button>

        <div className="flex items-center gap-2">
          <div className="lg:hidden w-6 h-6 rounded-lg bg-vodacom-blue/20 border border-vodacom-blue/40 flex items-center justify-center">
            <Zap size={13} className="text-vodacom-green" />
          </div>
          <div>
            <h1 className="text-xs sm:text-[15px] font-bold text-white leading-tight tracking-wide truncate max-w-[170px] sm:max-w-none">
              {title}
            </h1>
            <p className="text-[9px] text-vodacom-muted hidden sm:block">
              Vodacom Technologies Pvt. Ltd.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <NotificationDrawer />
      </div>
    </header>
  );
}