import { NavLink } from 'react-router-dom';
import Icon from './Icon';
import { useAuth } from '../hooks/useAuth';
import { hasPermission } from '../utils/permissions';

const NAV = [
  { to: '/pos', icon: 'point_of_sale', label: 'Sales', permission: 'pos' },
  { to: '/inventory', icon: 'inventory_2', label: 'Stock', permission: 'inventory' },
  { to: '/customers', icon: 'groups', label: 'Clients', permission: 'customers' },
  { to: '/dashboard', icon: 'analytics', label: 'Reports', permission: 'dashboard' },
  { to: '/settings', icon: 'settings', label: 'Settings', permission: 'settings' },
];

export default function Sidebar() {
  const { staff, logout } = useAuth();
  const links = NAV.filter((item) => hasPermission(staff, item.permission));

  return (
    <aside className="hidden lg:flex flex-col w-64 h-screen bg-surface border-r border-outline-variant fixed left-0 top-0 z-50">
      <div className="p-6 border-b border-outline-variant">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center">
            <Icon name="child_care" className="text-white text-2xl" />
          </div>
          <div>
            <h1 className="font-bold text-on-surface text-sm">Kids Collection</h1>
            <p className="text-label-sm text-outline uppercase tracking-wider">Boutique POS</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {links.map(({ to, icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-xl font-label-lg transition-all min-h-[44px] ${
                isActive
                  ? 'bg-primary/10 text-primary font-bold'
                  : 'text-on-surface-variant hover:bg-surface-container'
              }`
            }
          >
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
      </nav>
      <button
        type="button"
        onClick={logout}
        className="m-4 p-4 border-t border-outline-variant flex items-center gap-3 text-on-surface-variant hover:text-primary transition-colors text-left"
      >
        <div className="w-9 h-9 rounded-full bg-primary-container flex items-center justify-center font-bold text-primary text-sm">
          {staff?.name?.[0] || 'S'}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-sm truncate">{staff?.name}</p>
          <p className="text-label-sm text-outline">{staff?.role}</p>
        </div>
        <Icon name="logout" className="text-lg" />
      </button>
    </aside>
  );
}
