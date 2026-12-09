import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronsLeft, ChevronsRight, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import { visibleNav, type NavItem } from '@/features/auth/navigation';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { DemoBanner } from './DemoBanner';

/** One shell shared by the Management Portal (admin/teacher/staff) and the Student Portal. */
export function AppShell({ items, portalName, basePath }: { items: NavItem[]; portalName: string; basePath: string }) {
  const { state, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);          // mobile drawer
  const [collapsed, setCollapsed] = useState(false); // desktop rail
  useEffect(() => setOpen(false), [location.pathname]);
  const nav = state ? visibleNav(items, state.role, state.permissions) : [];
  const current = nav.find((i) => i.to === location.pathname) ?? nav.find((i) => i.to !== basePath && location.pathname.startsWith(i.to));

  const unread = useQuery({
    queryKey: ['notifications', 'unread', state?.profile.id],
    enabled: Boolean(state),
    queryFn: async () => {
      const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      if (error) throw error;
      return count ?? 0;
    },
    staleTime: 60_000,
  });

  if (!state) return null;
  // UX guard: a URL typed by hand that is not in this user's menu goes back home (the database still enforces access).
  const known = items.filter((i) => i.to === location.pathname);
  if (known.length && !known.some((i) => nav.includes(i))) return <Navigate to={basePath} replace />;

  const links = (
    <ul className="space-y-1">
      {nav.map((i) => (
        <li key={i.label}>
          <NavLink to={i.to} end={i.to === basePath} title={i.label}
            className={({ isActive }) => cn('flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white', isActive && 'bg-gold text-navy-2 hover:bg-gold hover:text-navy-2')}>
            <i.icon className="h-5 w-5 shrink-0" aria-hidden />
            <span className={cn(collapsed && 'lg:hidden')}>{i.label}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );

  const logout = async () => { await signOut(); navigate('/login', { replace: true }); };

  return (
    <div className="min-h-screen"><DemoBanner /><div className="lg:flex">
      {/* desktop sidebar */}
      <aside className={cn('hidden shrink-0 flex-col bg-navy p-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:self-start', collapsed ? 'w-[76px]' : 'w-64')}>
        <Link to={basePath} className="mb-4 flex items-center gap-2 rounded-xl bg-white p-2"><img src={`${import.meta.env.BASE_URL}logo.png`} alt="Akshaya Educational Foundation" className="h-9 w-auto" /></Link>
        <nav aria-label={`${portalName} navigation`} className="flex-1 overflow-y-auto">{links}</nav>
        <button onClick={() => setCollapsed((c) => !c)} className="mt-2 flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm text-white/70 hover:bg-white/10" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <ChevronsRight className="h-5 w-5" /> : <><ChevronsLeft className="h-5 w-5" /><span>Collapse</span></>}
        </button>
      </aside>

      {/* mobile drawer */}
      {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside className={cn('fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transform bg-navy p-3 transition-transform lg:hidden', open ? 'translate-x-0' : '-translate-x-full')} aria-label={`${portalName} navigation`} aria-hidden={!open}>
        <div className="mb-3 flex items-center justify-between">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Akshaya Educational Foundation" className="h-9 rounded-lg bg-white p-1" />
          <button onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center text-white" aria-label="Close menu"><X /></button>
        </div>
        <nav aria-label={`${portalName} navigation`} className="max-h-[calc(100vh-5rem)] overflow-y-auto">{links}</nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-white/95 px-4 py-2 backdrop-blur">
          <button onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-xl text-navy hover:bg-gold-soft lg:hidden" aria-label="Open menu" aria-expanded={open}><Menu /></button>
          <nav aria-label="Breadcrumb" className="min-w-0 flex-1 truncate text-sm text-muted">
            <span>{portalName}</span>{current && current.to !== basePath && <> <span aria-hidden>/</span> <span className="font-semibold text-navy">{current.label}</span></>}
          </nav>
          <span className="relative grid h-11 w-11 place-items-center text-navy" title="Unread notifications" aria-label={`${unread.data ?? 0} unread notifications`}>
            <Bell className="h-5 w-5" aria-hidden />
            {!!unread.data && <span className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-navy-2">{unread.data}</span>}
          </span>
          <div className="hidden text-right text-sm leading-tight sm:block">
            <p className="font-semibold text-navy">{state.profile.full_name}</p><p className="capitalize text-muted">{state.role}</p>
          </div>
          <button onClick={logout} aria-label="Logout" className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-gold-soft"><LogOut className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Logout</span></button>
        </header>
        <main className="mx-auto w-full max-w-[1400px] p-4 sm:p-6 xl:p-8"><Outlet /></main>
      </div>
    </div></div>
  );
}
