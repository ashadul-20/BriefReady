import { useEffect } from 'react';
import { BrandLogoIcon } from './StatusIcons.jsx';

const NAV_ITEMS = [
  {
    id: 'home',
    label: 'Home',
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M3.5 9.5L10 4l6.5 5.5v6.2a1 1 0 01-1 1h-3.6v-4.2a1.9 1.9 0 00-3.8 0v4.2H4.5a1 1 0 01-1-1V9.5z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'projects',
    label: 'My Projects',
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M3.5 6.2a1.5 1.5 0 011.5-1.5h3l1.6 1.8h5.4a1.5 1.5 0 011.5 1.5v6.8a1.5 1.5 0 01-1.5 1.5H5a1.5 1.5 0 01-1.5-1.5V6.2z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="2.6" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M10 3.2v1.6m0 10.4v1.6M3.2 10h1.6m10.4 0h1.6M5.2 5.2l1.1 1.1m7.4 7.4l1.1 1.1M14.8 5.2l-1.1 1.1m-7.4 7.4l-1.1 1.1"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'help',
    label: 'Help',
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="6.8" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M8.1 7.9a2 2 0 013.9.6c0 1.2-1.3 1.7-1.7 2.3-.2.3-.2.5-.2.9"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <circle cx="10.1" cy="14" r="0.95" fill="currentColor" />
      </svg>
    ),
  },
];

function SidebarContent({ activeNav, hasAnalysis, restoredFromStorage, onSelectNav }) {
  return (
    <div className="flex h-full flex-col justify-between px-4 py-5 text-slate-200">
      <div>
        <div className="flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-950/50">
            <BrandLogoIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block truncate text-base font-bold tracking-tight text-white">
              BriefReady
            </span>
            {restoredFromStorage ? (
              <span className="block truncate text-[10px] font-medium text-emerald-300">
                Saved workspace restored
              </span>
            ) : null}
          </div>
        </div>

        <nav aria-label="Main navigation" className="mt-8 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-600/80 to-violet-600/70 text-white shadow-xs ring-1 ring-white/15'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={isActive ? 'text-white' : 'text-slate-400'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {item.id === 'projects' && hasAnalysis ? (
                  <span
                    className="h-2 w-2 rounded-full bg-emerald-400"
                    title="Active local workspace saved"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-6">
        <div className="relative overflow-hidden rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#211E5E] via-[#2B226E] to-[#171642] p-4 shadow-sm">
          <div
            className="pointer-events-none -right-6 -bottom-6 h-24 w-24 rounded-full bg-violet-500/25 blur-xl absolute"
            aria-hidden="true"
          />
          <div className="mb-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/25">
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M10 2.2l1.6 4.7 4.7 1.6-4.7 1.6L10 14.8l-1.6-4.7-4.7-1.6 4.7-1.6L10 2.2z" />
            </svg>
          </div>
          <p className="text-xs font-semibold leading-snug text-white">
            AI-Powered.
            <br />
            Evidence-Driven.
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-indigo-200/90">
            Turn client requests into trusted project briefs without silent assumptions.
          </p>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({
  activeNav,
  hasAnalysis,
  restoredFromStorage,
  mobileMenuOpen,
  onToggleMobileMenu,
  onCloseMobileMenu,
  onSelectNav,
}) {
  useEffect(() => {
    if (!mobileMenuOpen) {
      return undefined;
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCloseMobileMenu();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen, onCloseMobileMenu]);

  function handleNavClick(id) {
    onSelectNav(id);
    onCloseMobileMenu();
  }

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-indigo-950/30 bg-[#10143A] lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen">
        <SidebarContent
          activeNav={activeNav}
          hasAnalysis={hasAnalysis}
          restoredFromStorage={restoredFromStorage}
          onSelectNav={handleNavClick}
        />
      </aside>

      {/* Mobile Compact Header + Hamburger */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-indigo-950/30 bg-[#10143A] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
            <BrandLogoIcon className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-white">BriefReady</span>
            {restoredFromStorage ? (
              <span className="ml-2 inline-flex rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                Restored
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-sidebar-drawer"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {mobileMenuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={onCloseMobileMenu}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
          />
          <aside
            id="mobile-sidebar-drawer"
            className="relative z-50 h-full w-72 max-w-[85vw] bg-[#10143A] shadow-2xl"
          >
            <SidebarContent
              activeNav={activeNav}
              hasAnalysis={hasAnalysis}
              restoredFromStorage={restoredFromStorage}
              onSelectNav={handleNavClick}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
