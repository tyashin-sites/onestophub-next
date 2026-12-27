'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { BrandKitLogo } from '@/lib/brand-kit-css';

const BrandLogoContext = createContext<BrandKitLogo>({});

/** Carries the brand-kit logos (fetched once in the server layout) to client components. */
export function BrandLogoProvider({ logo, children }: { logo: BrandKitLogo; children: ReactNode }) {
  return <BrandLogoContext.Provider value={logo}>{children}</BrandLogoContext.Provider>;
}

export const useBrandLogo = () => useContext(BrandLogoContext);
