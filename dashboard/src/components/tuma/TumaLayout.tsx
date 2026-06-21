import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Smartphone,
  MessageSquare,
  Webhook,
  Key,
  BarChart3,
  CreditCard,
  LogOut,
} from 'lucide-react';
import { clearTumaAuth } from '../../services/tuma-api';

const navItems = [
  { to: '/tuma', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/tuma/connect', icon: Smartphone, label: 'Connect' },
  { to: '/tuma/messages', icon: MessageSquare, label: 'Messages' },
  { to: '/tuma/webhooks', icon: Webhook, label: 'Webhooks' },
  { to: '/tuma/api-keys', icon: Key, label: 'API Keys' },
  { to: '/tuma/usage', icon: BarChart3, label: 'Usage' },
  { to: '/tuma/billing', icon: CreditCard, label: 'Billing' },
];

export function TumaLayout() {
  const handleLogout = () => {
    clearTumaAuth();
    window.location.assign('/tuma');
  };

  return (
    <div className="tuma-layout">
      <aside className="tuma-sidebar">
        <div className="tuma-sidebar-header">
          <h2>Tuma</h2>
          <p>WhatsApp API Platform</p>
        </div>

        <nav className="tuma-sidebar-nav">
          {navItems.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `tuma-nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="tuma-sidebar-footer">
          <button className="tuma-logout-btn" onClick={handleLogout}>
            <LogOut size={20} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="tuma-main">
        <Outlet />
      </main>
    </div>
  );
}
