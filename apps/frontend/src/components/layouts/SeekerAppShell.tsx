'use client';
// FILE: src/components/layouts/SeekerAppShell.tsx
// Client shell for the seeker audience — verbatim adaptation of the Vite
// AppLayoutModern. The (seeker) server layout seeds SeekerProvider and wraps its
// children in this shell, which renders TopNav + Footer + BottomNav (mobile)
// + the SkillsEditor overlay. Nav prop wiring stays identical to the Vite
// version (D_gap_1): TopNav is a stateless presentational component fed from
// SeekerContext + ThemeProvider + useViewport here.
import { useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Briefcase, Building2, GraduationCap, Globe, Home as HomeIcon, User, BookOpen } from 'lucide-react';
import { useTheme } from '../../context/theme/ThemeProvider';
import { useSeeker } from '../../context/seeker/SeekerContext';
import SkillsEditor from '../seeker/SkillsEditor';
import PrivacyUpdateMessage from '../seeker/legal/PrivacyUpdateMessage';
import Footer from './Footer';
import TopNav from './parts/TopNav';
import BottomNav from './parts/BottomNav';
import { useViewport } from '../../hooks/shared/useViewport';
import type { NavItem } from './parts/types';

interface ShellProps {
  children: ReactNode;
  /** Hire half of the product is live. Off hides every door into it. */
  employerSideEnabled: boolean;
}

export default function SeekerAppShell({ children, employerSideEnabled }: ShellProps) {
  const { mode, toggle } = useTheme();
  const {
    currentUser, logout, skillsEditorOpen, openSkillsEditor, closeSkillsEditor,
    todayCount, streak,
  } = useSeeker();

  const vp = useViewport();
  const isMobile = vp.w < 768;
  const isCompact = vp.w < 1024;

  const pathname = usePathname();
  // Reset scroll on route change so a new page never paints mid-scroll over the old one.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  // The guest landing page brings its own nav and footer (monochrome, scoped
  // tokens — see components/seeker/home/HomeClient). The shared chrome would
  // paint in the app palette above it, so the shell steps aside on "/".
  // Sign-in is a full-screen split with its own wordmark (LoginScreen), so it
  // goes without the chrome too — the same as the employer and admin logins.
  const isLanding = pathname === '/' || pathname === '/hire'
    || pathname === '/find-work' || pathname === '/companies' || pathname === '/login';

  // Blog is in the nav, not only the footer. It was reachable solely through a
  // footer link, which meant readers never found it and the section earned no
  // internal link equity — the pages that rank for a job board are the ones the
  // site itself links to from somewhere people look.
  const navItems: NavItem[] = currentUser ? [
    { to: '/jobs', label: 'Jobs', icon: <Briefcase size={18} /> },
    { to: '/opportunities', label: 'Opportunities', icon: <GraduationCap size={18} />, isHiddenOnPhoneBar: true },
    { to: '/explore', label: 'Explore', icon: <Globe size={18} />, isHiddenOnPhoneBar: true },
    { to: '/today', label: 'Today', icon: <HomeIcon size={18} /> },
    { to: '/directory', label: 'Companies', icon: <Building2 size={18} /> },
    { to: '/blog', label: 'Guides', icon: <BookOpen size={18} /> },
    { to: '/profile', label: 'Profile', icon: <User size={18} /> },
  ] : [
    { to: '/', label: 'Home', icon: <HomeIcon size={18} /> },
    { to: '/jobs', label: 'Jobs', icon: <Briefcase size={18} /> },
    { to: '/opportunities', label: 'Opportunities', icon: <GraduationCap size={18} />, isHiddenOnPhoneBar: true },
    { to: '/explore', label: 'Explore', icon: <Globe size={18} />, isHiddenOnPhoneBar: true },
    { to: '/directory', label: 'Companies', icon: <Building2 size={18} /> },
    { to: '/blog', label: 'Guides', icon: <BookOpen size={18} /> },
  ];

  return (
    <div
      // The fixed BottomNav needs room below the footer, not just the page.
      className={isMobile && !isLanding ? 'has-bottom-nav' : undefined}
      style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}
    >
      {/* Ambient washes behind every app page so glass surfaces have depth to blur. */}
      {!isLanding && <div className="app-ambient" aria-hidden />}
      {!isLanding && <TopNav
        isMobile={isMobile}
        isCompact={isCompact}
        navItems={navItems}
        currentUser={currentUser}
        todayCount={todayCount}
        streak={streak}
        themeMode={mode}
        onToggleTheme={toggle}
        onOpenSkillsEditor={openSkillsEditor}
        onLogout={logout}
        employerSideEnabled={employerSideEnabled}
      />}
      {!isLanding && currentUser && <PrivacyUpdateMessage />}

      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {/* key by path forces a clean unmount/remount per route — prevents the
            previous page's nodes from lingering/overlapping during navigation. */}
        <div key={pathname} className={isLanding ? undefined : 'page-enter'} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          {children}
        </div>
      </main>

      {!isLanding && <Footer />}
      {!isLanding && isMobile && <BottomNav items={navItems.filter((item) => !item.isHiddenOnPhoneBar)} />}

      {skillsEditorOpen && <SkillsEditor onClose={closeSkillsEditor} />}
    </div>
  );
}
