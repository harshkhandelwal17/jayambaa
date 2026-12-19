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

export const useAppStore = create<AppState>((set) => ({
  user: null,
  authChecked: false,
  lang: (localStorage.getItem('apl_lang') as Lang) || 'en',
  catalogueSearch: '',
  setUser: (user) => set({ user }),
  setAuthChecked: (authChecked) => set({ authChecked }),
  setLang: (lang) => {
    localStorage.setItem('apl_lang', lang);
    set({ lang });
  },
  setCatalogueSearch: (catalogueSearch) => set({ catalogueSearch }),
}));
