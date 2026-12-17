import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Globe, Lock, Phone } from 'lucide-react';
import { apiFetch, apiUrl } from '../lib/api';
import { AuthUser, useAppStore } from '../store/useAppStore';
import { translations } from '../i18n/translations';
import { AppLogo } from '../components/AppLogo';

export const LoginPage: React.FC = () => {
  const { setUser, lang, setLang } = useAppStore();
  const t = translations[lang];
  const navigate = useNavigate();

  const [identifier, setIdentifier] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const cleanIdentifier = identifier.trim();
      const res = await apiFetch<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: cleanIdentifier, password }),
      });

      // Notify browser / Google Password Manager so it offers to save ID & password in SPAs
      try {
        const win = window as unknown as {
          PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential;
        };
        if (win.PasswordCredential && navigator.credentials?.store) {
          const cred = new win.PasswordCredential({
            id: cleanIdentifier,
            password,
            name: res.user.name || cleanIdentifier,
          });
          await Promise.race([
            navigator.credentials.store(cred),
            new Promise((resolve) => setTimeout(resolve, 150)),
          ]);
        }
      } catch {
        // Ignore if browser/context disallows Credential Management API
      }

      setUser(res.user);
      if (res.user.role === 'ADMIN') navigate('/admin/dashboard', { replace: true });
      else if (res.user.role === 'PRODUCTION') navigate('/production/orders', { replace: true });
      else navigate('/products', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col justify-center px-4 py-8">
      <div className="max-w-md w-full mx-auto bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <AppLogo />
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="min-h-[44px] px-3 rounded-lg border border-[#E4E7EC] text-xs font-semibold text-gray-700 flex items-center gap-1.5"
          >
            <Globe className="w-4 h-4 text-[#287A38]" />
            {lang === 'en' ? 'हिंदी' : 'EN'}
          </button>
        </div>

        <h1 className="text-xl font-bold text-[#17212B]">{t.loginTitle}</h1>
        <p className="text-sm text-gray-600 mt-1 mb-6">{t.loginSubtitle}</p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        <form
          name="login"
          method="post"
          action={apiUrl('/auth/login')}
          autoComplete="on"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div>
            <label htmlFor="login-identifier" className="block text-sm font-semibold text-[#17212B] mb-1.5">
              {t.identifierLabel}
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-identifier"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={t.identifierPlaceholder}
                className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-[#E4E7EC] bg-white text-base focus:outline-none focus:border-[#287A38]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold text-[#17212B] mb-1.5">
              {t.passwordLabel}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[48px] pl-10 pr-11 rounded-xl border border-[#E4E7EC] bg-white text-base focus:outline-none focus:border-[#287A38]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide' : 'Reveal'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-gray-500 hover:text-[#17212B]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[50px] rounded-xl bg-[#287A38] hover:bg-[#185A2A] disabled:opacity-60 text-white font-bold text-base transition-colors"
          >
            {loading ? t.loggingIn : t.loginButton}
          </button>
        </form>

        <p className="text-xs text-gray-500 text-center mt-6">
          Private B2B Portal · Amba Plastolite, Indore (M.P.)
        </p>
      </div>
    </div>
  );
};
