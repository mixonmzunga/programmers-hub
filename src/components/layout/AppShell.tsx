import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Briefcase,
  Compass,
  FolderGit2,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Newspaper,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../common/BrandLogo';
import { Avatar } from '../common/Avatar';

export function AppShell({
  title,
  rightSidebar,
  children,
  fullWidth = false,
}: {
  title: string;
  rightSidebar?: React.ReactNode;
  children: React.ReactNode;
  fullWidth?: boolean;
}) {
  const { user, theme, toggleTheme, unreadNotifications, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      navigate(`/explore?q=${encodeURIComponent(q)}`);
      setMobileMenuOpen(false);
      setMobileSearchOpen(false);
    }
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: Home },
    { to: '/feed', label: 'Community Feed', icon: Newspaper },
    { to: '/explore', label: 'Explore', icon: Compass },
    { to: '/messages', label: 'Messages', icon: MessageSquare },
    { to: '/projects', label: 'Projects', icon: FolderGit2 },
    { to: '/communities', label: 'Communities', icon: Users },
    { to: '/questions', label: 'Q&A', icon: HelpCircle },
    { to: '/opportunities', label: 'Opportunities', icon: Briefcase },
    { to: '/resources', label: 'Resources', icon: BookOpen },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
    { to: user ? `/profile/${user.username}` : '/auth/signin', label: 'My Profile', icon: User },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const isStaff = user?.roles.includes('super_admin') || user?.roles.includes('moderator');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0D12] dark:text-slate-100 flex flex-col overflow-x-clip">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#111520]/95 backdrop-blur-md">
        <div className="h-14 max-w-[1600px] mx-auto px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-initial overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BrandLogo to={user ? '/dashboard' : '/'} size="sm" showIcon={false} />
          </div>

          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search developers, projects, code, Q&A..."
              className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0B0D12] pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
            />
          </form>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Toggle quick search"
              className={`md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                mobileSearchOpen
                  ? 'border-violet-500 bg-violet-500/10 text-violet-600 dark:text-violet-300'
                  : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <>
                <Link
                  to="/notifications"
                  aria-label="Notifications"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </span>
                  )}
                </Link>
                <Link
                  to={`/profile/${user.username}`}
                  className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                >
                  <Avatar name={user.full_name} src={user.avatar_url} size="xs" />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 max-w-[110px] truncate">
                    @{user.username}
                  </span>
                </Link>
              </>
            ) : (
              <Link
                to="/auth/signin"
                className="rounded-lg bg-violet-600 px-3 sm:px-3.5 py-1.5 text-xs font-medium text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>

        {mobileSearchOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-white/[0.08] px-3 py-2.5 bg-white dark:bg-[#111520]">
            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search developers, projects, code, Q&A..."
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0B0D12] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Main Workspace */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto flex min-w-0">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between border-r border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111520]/60 p-3 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto">
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-violet-600/12 text-violet-700 dark:bg-violet-600/20 dark:text-violet-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="text-xs font-mono tabular-nums text-violet-600 dark:text-violet-400">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}

            {user && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600/15 text-blue-600 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                  }`
                }
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{isStaff ? 'Admin Panel' : 'Admin Access'}</span>
              </NavLink>
            )}
          </nav>

          {user && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-2">
              <div className="flex items-center gap-2.5 px-2 py-1.5">
                <Avatar name={user.full_name} src={user.avatar_url} size="sm" isOnline />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.full_name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.country} · {user.experience_level}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-red-500/10 hover:text-red-500 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main Viewport */}
        <main className={`flex-1 min-w-0 pb-24 lg:pb-10 ${fullWidth ? 'p-0 pb-20 lg:pb-0' : 'p-3.5 sm:p-6'}`}>
          {!fullWidth && (
            <div className="mb-4 sm:mb-5 flex items-center justify-between gap-4">
              <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {title}
              </h1>
            </div>
          )}
          <div className={rightSidebar ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_310px] gap-5 sm:gap-6 items-start' : ''}>
            <div className="min-w-0">{children}</div>
            {rightSidebar && <aside className="space-y-5 min-w-0">{rightSidebar}</aside>}
          </div>
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-[1px]" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#111520] h-full p-4 flex flex-col justify-between overflow-y-auto border-r border-slate-200 dark:border-white/10">
            <div>
              <div className="flex items-center justify-between pb-3.5 border-b border-slate-200 dark:border-white/10">
                <BrandLogo to={user ? '/dashboard' : '/'} size="sm" />
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleSearch} className="mt-3 relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Global search..."
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0B0D12] pl-9 pr-3 py-2 text-sm"
                />
              </form>
              <nav className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                          isActive
                            ? 'bg-violet-600/15 text-violet-700 dark:bg-violet-600/20 dark:text-violet-300'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                        }`
                      }
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge ? <span className="text-xs font-mono tabular-nums">{item.badge}</span> : null}
                    </NavLink>
                  );
                })}
                {user && (
                  <NavLink
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-blue-600/15 text-blue-600 dark:text-blue-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                      }`
                    }
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>{isStaff ? 'Admin Panel' : 'Admin Access'}</span>
                  </NavLink>
                )}
              </nav>
            </div>
            {user && (
              <div className="pt-4 mt-4 border-t border-slate-200 dark:border-white/10 space-y-3">
                <div className="flex items-center gap-2.5 px-1">
                  <Avatar name={user.full_name} src={user.avatar_url} size="sm" isOnline />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.full_name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">@{user.username}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    setMobileMenuOpen(false);
                    navigate('/');
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 border border-red-500/25 hover:bg-red-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Compact Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-[3.75rem] pb-[env(safe-area-inset-bottom)] border-t border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#111520]/95 backdrop-blur-md grid grid-cols-5"
      >
        {[
          { to: '/feed', label: 'Feed', icon: Newspaper },
          { to: '/explore', label: 'Explore', icon: Compass },
          { to: '/messages', label: 'Chat', icon: MessageSquare },
          { to: '/projects', label: 'Projects', icon: FolderGit2 },
          { to: user ? `/profile/${user.username}` : '/auth/signin', label: 'Profile', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 py-2 min-h-[44px] text-[11px] font-medium transition-colors ${
                  isActive ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
