import { create } from 'zustand';
import { Lang } from '../i18n/translations';

export interface AuthUser {
  id: string;
  identifier: string;
  name: string;
  role: 'ADMIN' | 'CUSTOMER' | 'PRODUCTION';
  permissions: string[];
  customer?: {
    _id: string;
    customerCode: string;
    contactName: string;
    companyName: string;
    mobile: string;
    billingAddress: string;
    deliveryAddress: string;
    city: string;
    state: string;
    gstNumber?: string;
    preferredLanguage?: 'en' | 'hi';
  } | null;
}

interface AppState {
  user: AuthUser | null;
  authChecked: boolean;
  lang: Lang;
  catalogueSearch: string;
  setUser: (user: AuthUser | null) => void;
  setAuthChecked: (checked: boolean) => void;
  setLang: (lang: Lang) => void;
  setCatalogueSearch: (catalogueSearch: string) => void;
}

function loadCachedUser(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem('apl_user_hint');
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

const initialUser = loadCachedUser();

export const useAppStore = create<AppState>((set) => ({
  user: initialUser,
  authChecked: Boolean(initialUser),
  lang: (localStorage.getItem('apl_lang') as Lang) || 'en',
  catalogueSearch: '',
  setUser: (user) => {
    try {
      if (user) {
        sessionStorage.setItem('apl_user_hint', JSON.stringify(user));
      } else {
        sessionStorage.removeItem('apl_user_hint');
        sessionStorage.removeItem('apl_cat_cache');
      }
    } catch {}
    set({ user });
  },
  setAuthChecked: (authChecked) => set({ authChecked }),
  setLang: (lang) => {
    localStorage.setItem('apl_lang', lang);
    set({ lang });
  },
  setCatalogueSearch: (catalogueSearch) => set({ catalogueSearch }),
}));
