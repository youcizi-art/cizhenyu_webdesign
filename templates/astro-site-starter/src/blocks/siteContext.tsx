import React, { createContext, useContext } from 'react';
import type {
  ArticleItem,
  CaseStudyItem,
  CompanyProfile,
  FaqItem,
  ProductItem,
} from '@/data/loaders/site-loader';

export interface PuckSiteDataContextValue {
  locale: string;
  isEditor?: boolean;
  company: CompanyProfile;
  products: ProductItem[];
  articles: ArticleItem[];
  cases: CaseStudyItem[];
  faqs: FaqItem[];
}

const DEFAULT_COMPANY: CompanyProfile = {
  name: 'Cizhenyu Brand',
  slogan: 'Precision Engineering for Global Partners',
  summary: 'Modern industrial solutions built for performance, reliability, and global delivery.',
  short_answer: 'A verified global manufacturer delivering precision components with ISO quality control.',
  email: 'sales@example.com',
  phone: '+1 (555) 010-2026',
  address: 'Global Industrial Park',
  highlights: [
    { metric: '15+', label: 'Years Experience' },
    { metric: '60+', label: 'Export Countries' },
    { metric: 'ISO 9001', label: 'Quality Certified' },
    { metric: '24h', label: 'Engineering Response' },
  ],
};

const PuckSiteDataContext = createContext<PuckSiteDataContextValue>({
  locale: 'en-US',
  isEditor: false,
  company: DEFAULT_COMPANY,
  products: [],
  articles: [],
  cases: [],
  faqs: [],
});

export function PuckSiteDataProvider({
  value,
  children,
}: {
  value: PuckSiteDataContextValue;
  children: React.ReactNode;
}) {
  return (
    <PuckSiteDataContext.Provider value={value}>
      {children}
    </PuckSiteDataContext.Provider>
  );
}

export function usePuckSiteData() {
  return useContext(PuckSiteDataContext);
}

export function localizePath(locale: string, href: string): string {
  const clean = String(href || '/').trim();
  if (!clean || clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('#') || clean.startsWith('mailto:')) {
    return clean || '/';
  }
  const normalized = clean.startsWith('/') ? clean : `/${clean}`;
  if (normalized.startsWith(`/${locale}/`) || normalized === `/${locale}`) {
    return normalized;
  }
  return `/${locale}${normalized === '/' ? '' : normalized}`;
}
