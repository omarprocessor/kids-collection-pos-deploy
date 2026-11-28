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

export default function MobileNav({ className = '' }) {
  const { staff } = useAuth();
  const links = NAV.filter((item) => hasPermission(staff, item.permission));

  return (
    <nav className={`fixed bottom-0 left-0 right-0 bg-surface border-t border-outline-variant z-[80] pb-[env(safe-area-inset-bottom)] ${className}`}>
      <div className="flex justify-start sm:justify-around items-center h-16 px-1 overflow-x-auto hide-scrollbar gap-0.5">
        {links.map(({ to, icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 min-w-[56px] shrink-0 min-h-[44px] px-2 rounded-lg transition-colors ${
                isActive ? 'text-primary' : 'text-on-surface-variant'
              }`
            }
          >
            <Icon name={icon} size={22} />
            <span className="text-[10px] font-medium">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
