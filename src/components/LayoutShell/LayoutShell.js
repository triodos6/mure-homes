'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '@/components/Navbar/Navbar';
import Footer from '@/components/Footer/Footer';
import NavigationProgressBar from '@/components/NavigationProgressBar/NavigationProgressBar';
import { pageview } from '@/lib/pixel';
import { HOLIDAY_DISCOUNT } from '@/lib/discounts/holiday-discount';

const HOLIDAY_BANNER_DISMISSED_KEY = 'murahomes_holiday_banner_dismissed';

export default function LayoutShell({ children, dbRole, serverUserId, detectedCountry }) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith('/admin');
  const [holidayBannerVisible, setHolidayBannerVisible] = useState(HOLIDAY_DISCOUNT.active);

  useEffect(() => {
    pageview();
  }, [pathname]);

  useEffect(() => {
    if (!HOLIDAY_DISCOUNT.active) return;
    try {
      if (sessionStorage.getItem(HOLIDAY_BANNER_DISMISSED_KEY) === '1') {
        queueMicrotask(() => setHolidayBannerVisible(false));
      }
    } catch { }
  }, []);

  const handleDismissHolidayBanner = () => {
    setHolidayBannerVisible(false);
    try {
      sessionStorage.setItem(HOLIDAY_BANNER_DISMISSED_KEY, '1');
    } catch { }
  };

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <div className="flex flex-col min-h-screen">
      <NavigationProgressBar />
      <Navbar
        dbRole={dbRole}
        serverUserId={serverUserId}
        detectedCountry={detectedCountry}
        holidayBannerVisible={holidayBannerVisible}
        onDismissHolidayBanner={handleDismissHolidayBanner}
      />
      <main className={`flex-grow transition-[padding] duration-300 ${holidayBannerVisible ? 'pt-[116px] sm:pt-[118px]' : 'pt-20'}`}>
        {children}
      </main>
      <Footer />
    </div>
  );
}
