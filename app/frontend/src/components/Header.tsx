import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { LogOut, LayoutDashboard, Shield, Crown } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { client } from '@/lib/api';
import { useI18n } from '@/contexts/I18nContext';
import LanguageToggle from '@/components/LanguageToggle';

// The platform owner's email. This account always sees Platform Admin + Firm
// Admin buttons regardless of the backend check, so a stale DB state can never
// hide the entry point.
const PLATFORM_OWNER_EMAIL = 'fslalmulla@gmail.com';

export default function Header() {
  const { user, loading, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isLanding = location.pathname === '/';
  const isDashboard = !isLanding;

  // Is the current logged-in user the hardcoded platform owner by email?
  const isOwnerEmail =
    !!user?.email &&
    user.email.toLowerCase().trim() === PLATFORM_OWNER_EMAIL;

  // Final decision for showing the Platform Admin button: either the email
  // matches the owner, or the backend has confirmed is_super_admin=true.
  const showSuperAdmin = isOwnerEmail || isSuperAdmin;

  // Track scroll position on the landing page so the nav can switch from a
  // transparent navy bar (top of page) to a white bar with a subtle bottom
  // border once the user starts scrolling.
  useEffect(() => {
    if (!isLanding) return;
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isLanding]);

  // Check super admin status when user is available. This ALSO auto-promotes
  // the owner's profile (is_super_admin=true, role=admin) on the backend.
  useEffect(() => {
    if (!user) {
      setIsSuperAdmin(false);
      return;
    }
    const checkAdmin = async () => {
      // Invoke the check endpoint — it is also responsible for auto-promoting
      // the platform owner if their profile isn't flagged yet.
      try {
        const resp = await client.apiCall.invoke({
          url: '/api/v1/super-admin/check',
          method: 'GET',
          data: {},
        });
        const data = resp.data as { is_super_admin: boolean };
        setIsSuperAdmin(!!data.is_super_admin);
        return;
      } catch (err) {
        console.warn('[Header] primary super-admin check failed:', err);
      }

      // Fallback: raw fetch with JWT token from localStorage (covers the
      // email/password login flow where Atoms' built-in client may not pick
      // up our custom token automatically).
      try {
        const token = localStorage.getItem('token');
        if (token) {
          const resp = await fetch('/api/v1/super-admin/check', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (resp.ok) {
            const data = await resp.json();
            setIsSuperAdmin(!!data.is_super_admin);
            return;
          }
        }
      } catch (err) {
        console.warn('[Header] fallback super-admin check failed:', err);
      }
      setIsSuperAdmin(false);
    };
    checkAdmin();
  }, [user]);

  // Dashboard header: white bg, navy text, gold active states
  if (isDashboard) {
    return (
      <header className="sticky top-0 z-50 bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
            >
              <span
                className="text-gold"
                style={{
                  fontFamily: "'Playfair Display', serif",
                  fontSize: '28px',
                  fontWeight: 900,
                  letterSpacing: '-0.01em',
                  lineHeight: 1,
                }}
              >
                QaydReady
              </span>
            </button>

            <div className="flex items-center gap-3">
              {loading ? (
                <div className="w-20 h-9 bg-gray-100 animate-pulse" />
              ) : user ? (
                <>
                  {/* Show Dashboard link when not on dashboard */}
                  {location.pathname !== '/dashboard' &&
                    location.pathname !== '/' && (
                      <Button
                        size="sm"
                        onClick={() => navigate('/dashboard')}
                        style={{ backgroundColor: '#1B2A4A', color: '#FFFFFF' }}
                        className="font-body font-semibold hover:opacity-90"
                      >
                        <LayoutDashboard className="w-4 h-4 mr-2" style={{ color: '#FFFFFF' }} />
                        {t('nav.dashboard')}
                      </Button>
                    )}

                  {/* Show Firm Admin link only when the user is an admin of a
                      specific firm (role=admin AND firm_id is set). This
                      prevents unassigned users from seeing an Admin entry. */}
                  {user.role === 'admin' &&
                    user.firm_id != null &&
                    location.pathname !== '/firm-admin' && (
                      <Button
                        size="sm"
                        onClick={() => navigate('/firm-admin')}
                        style={{ backgroundColor: '#C9A84C', color: '#1B2A4A' }}
                        className="font-body font-semibold hover:opacity-90"
                      >
                        <Shield className="w-4 h-4 mr-2" style={{ color: '#1B2A4A' }} />
                        {t('nav.firmAdmin')}
                      </Button>
                    )}

                  {/* Show Super Admin link for super admins or platform owner email */}
                  {showSuperAdmin && location.pathname !== '/super-admin' && (
                    <Button
                      size="sm"
                      onClick={() => navigate('/super-admin')}
                      style={{ backgroundColor: '#2D2D2D', color: '#FFFFFF' }}
                      className="font-body font-semibold hover:opacity-90"
                    >
                      <Crown className="w-4 h-4 mr-2" style={{ color: '#FFFFFF' }} />
                      {t('nav.platformAdmin')}
                    </Button>
                  )}

                  {/* Language toggle — placed immediately to the left of
                      Sign Out per spec so it appears consistently on every
                      authenticated page. */}
                  <LanguageToggle tone="dark" />

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={logout}
                    className="border-navy/20 text-navy hover:bg-navy/5 font-body font-semibold"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    {t('nav.signOut')}
                  </Button>
                </>
              ) : (
                <>
                  <LanguageToggle tone="dark" />
                  <Button
                    onClick={() => navigate('/login')}
                    size="sm"
                    className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
                  >
                    {t('nav.signIn')}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>
    );
  }

  // Landing page header — switches from navy (top of page) to white with a
  // 1px bottom border once the user scrolls down.
  const navClass = scrolled
    ? 'sticky top-0 z-50 bg-white border-b border-gray-200 transition-colors duration-300'
    : 'sticky top-0 z-50 bg-navy transition-colors duration-300';
  const logoClass = scrolled ? 'text-navy' : 'text-gold';
  const linkClass = scrolled
    ? 'text-sm font-body text-navy/70 hover:text-navy transition-colors'
    : 'text-sm font-body text-white/80 hover:text-white transition-colors';
  const demoLinkClass = scrolled
    ? 'text-sm font-body text-gold hover:text-gold/80 transition-colors font-semibold'
    : 'text-sm font-body text-gold hover:text-gold/80 transition-colors';
  const loginBtnClass = scrolled
    ? '!bg-transparent border border-navy/30 text-navy font-body font-semibold hover:!bg-navy/5 hover:border-navy/60 transition-all hover:scale-[1.02]'
    : '!bg-transparent border border-white/40 text-white font-body font-semibold hover:!bg-white/10 hover:border-white/60 transition-all hover:scale-[1.02]';

  return (
    <header className={navClass}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* 3-section flex layout: left (logo) | center (nav links, visually
            centered between left and right groups) | right (action buttons).
            The center nav uses flex-1 + justify-center so it always sits in
            the middle of the navbar regardless of how wide the left/right
            groups are. */}
        <div className="flex items-center h-16 gap-4">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 hover:opacity-80 transition-opacity flex-shrink-0"
          >
            <span
              className="transition-colors duration-300 text-gold"
              style={{
                fontFamily: "'Playfair Display', serif",
                fontSize: '28px',
                fontWeight: 900,
                letterSpacing: '-0.01em',
                lineHeight: 1,
                color: '#C9A84C',
              }}
            >
              QaydReady
            </span>
          </button>

          <nav className="hidden md:flex flex-1 items-center justify-center gap-10 lg:gap-14">
            <a href="#how" className={linkClass}>
              {t('nav.howItWorks')}
            </a>
            <a href="#features" className={linkClass}>
              {t('nav.features')}
            </a>
            <a href="#pricing" className={linkClass}>
              {t('nav.forFirms')}
            </a>
            <button onClick={() => navigate('/demo')} className={demoLinkClass}>
              {t('nav.demo')}
            </button>
          </nav>

          {/* Spacer for mobile so the right group still pushes to the edge
              when the centered nav is hidden. */}
          <div className="flex-1 md:hidden" />

          <div className="flex items-center gap-3 flex-shrink-0">
            {loading ? (
              <div
                className={`w-20 h-9 animate-pulse ${
                  scrolled ? 'bg-gray-200' : 'bg-white/10'
                }`}
              />
            ) : user ? (
              <>
                <Button
                  size="sm"
                  onClick={() => navigate('/dashboard')}
                  style={{ backgroundColor: '#1B2A4A', color: '#FFFFFF' }}
                  className="font-body font-semibold hover:opacity-90 transition-all hover:scale-[1.02]"
                >
                  <LayoutDashboard className="w-4 h-4 mr-2" style={{ color: '#FFFFFF' }} />
                  {t('nav.dashboard')}
                </Button>
                {/* Platform Admin button intentionally hidden on the public
                    landing page per spec — visible only inside the app for
                    logged-in super admins. */}
                {/* Language toggle sits to the left of the Sign Out icon. */}
                <LanguageToggle tone={scrolled ? 'dark' : 'light'} />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={logout}
                  className={
                    scrolled
                      ? 'text-navy/70 hover:text-navy hover:bg-navy/5'
                      : 'text-white/70 hover:text-white hover:bg-white/10'
                  }
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </>
            ) : (
              <>
                <LanguageToggle tone={scrolled ? 'dark' : 'light'} />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/login')}
                  className={loginBtnClass}
                >
                  {t('nav.login')}
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate('/signup')}
                  className="bg-gold text-navy font-body font-semibold hover:bg-gold/90 transition-all hover:scale-[1.02]"
                >
                  {t('nav.signUp')}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}