'use client';

import React from 'react';
import Link from 'next/link';
import { X, Sparkles } from 'lucide-react';
import { useI18n } from '@/context/I18nContext';
import { HOLIDAY_DISCOUNT } from '@/lib/discounts/holiday-discount';

function FestivePatternEdge({ side = 'left' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 260 44"
      className={`pointer-events-none hidden sm:block absolute top-0 ${side === 'left' ? 'left-0' : 'right-6 -scale-x-100'} h-full w-48 md:w-64 opacity-30`}
      fill="none"
    >
      {/* Delicate gold snowflake */}
      <g stroke="#e8b86d" strokeWidth="1.1" strokeLinecap="round">
        <path d="M28 4v24M16 16h24M19.5 7.5l17 17M36.5 7.5l-17 17" />
        <path d="M25 8l3 3 3-3M25 24l3-3 3 3M20 13l3 3-3 3M36 13l-3 3 3 3" />
      </g>
      {/* Subtle 8-point star */}
      <g stroke="#f3cf8a" strokeWidth="1" strokeLinecap="round">
        <path d="M84 10v10M79 15h10M80.5 11.5l7 7M87.5 11.5l-7 7" />
      </g>
      {/* Muted evergreen leaf accent */}
      <g fill="#2e5939" stroke="#4a7c59" strokeWidth="0.7">
        <path d="M56 38c3-7 9-10 15-9-2 6-8 10-15 9Z" />
        <path d="M56 38c-6-4-11-3-14 2 5 3 11 2 14-2Z" />
        <circle cx="56" cy="37" r="2" fill="#c93847" stroke="none" />
      </g>
      {/* Secondary snowflake */}
      <g stroke="#e8b86d" strokeWidth="0.9" strokeLinecap="round" opacity="0.8">
        <path d="M132 16v18M123 25h18M125.6 18.6l12.8 12.8M138.4 18.6l-12.8 12.8" />
      </g>
      {/* Small gold dots */}
      <circle cx="106" cy="28" r="1.3" fill="#f3cf8a" />
      <circle cx="164" cy="14" r="1.2" fill="#f3cf8a" />
      <circle cx="192" cy="30" r="1" fill="#f3cf8a" />
    </svg>
  );
}

export default function HolidayBanner({ visible = true, onDismiss }) {
  const { t, getLocalizedHref } = useI18n();

  if (!HOLIDAY_DISCOUNT.active || !visible) {
    return null;
  }

  const rawText = t('holiday.bannerText') || '30% OFF sitewide — Discount automatically applied';
  const discountToken = `-${HOLIDAY_DISCOUNT.percentage}%`;
  const parts = rawText.includes(discountToken)
    ? rawText.split(discountToken)
    : rawText.includes(`${HOLIDAY_DISCOUNT.percentage}%`)
      ? rawText.split(`${HOLIDAY_DISCOUNT.percentage}%`)
      : null;

  return (
    <div
      role="region"
      aria-label={t('holiday.bannerTitle') || 'Holiday Sale'}
      className="relative w-full overflow-hidden bg-gradient-to-r from-[#580b15] via-[#7c1321] to-[#580b15] text-white border-b border-[#e8b86d]/25"
    >
      <FestivePatternEdge side="left" />
      <FestivePatternEdge side="right" />

      <div className="relative z-10 max-w-7xl mx-auto px-3 sm:px-10 py-2 flex items-center justify-center pr-9">
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center text-[11px] sm:text-[13px] leading-tight">
          <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em] text-[#f3c677]">
            <Sparkles size={13} className="text-[#f3c677] shrink-0" aria-hidden="true" />
            <span>{t('holiday.bannerTitle') || 'HOLIDAY SALE'}</span>
          </span>

          <span className="text-white/95 font-normal">
            {parts ? (
              <>
                {parts[0]}
                <span className="font-semibold text-[#f3c677]">
                  {rawText.includes(discountToken) ? discountToken : `${HOLIDAY_DISCOUNT.percentage}%`}
                </span>
                {parts.slice(1).join(rawText.includes(discountToken) ? discountToken : `${HOLIDAY_DISCOUNT.percentage}%`)}
              </>
            ) : (
              rawText
            )}
          </span>

          <Link
            href={getLocalizedHref('/products')}
            prefetch={true}
            className="inline-flex items-center px-3.5 py-1 rounded-[3px] border border-white/40 bg-[#4b0912]/70 hover:bg-white hover:text-[#580b15] text-[10px] font-semibold uppercase tracking-[0.15em] transition-colors shrink-0 ml-1"
          >
            {t('holiday.bannerCta') || 'SHOP NOW'}
          </Link>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-1 rounded text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={t('holiday.closeBanner') || 'Close'}
            title={t('holiday.closeBanner') || 'Close'}
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        )}
      </div>
    </div>
  );
}
