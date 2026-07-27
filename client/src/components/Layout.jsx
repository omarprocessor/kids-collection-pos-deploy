import Sidebar from './Sidebar';
import MobileNav from './MobileNav';

export default function Layout({ children, showMobileNav = true, noPadding = false }) {
  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <Sidebar />
      <main className={`lg:ml-64 min-h-screen min-w-0 ${noPadding ? '' : 'pb-20 lg:pb-0'}`}>
        {children}
      </main>
      {showMobileNav && <MobileNav className="lg:hidden" />}
    </div>
  );
}
