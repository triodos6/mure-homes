'use client';

import React from 'react';
import { useMarket } from '@/context/MarketContext';
import { useI18n } from '@/context/I18nContext';

export default function ProductPrice({ product, className = 'text-2xl font-medium text-foreground' }) {
  const { formatPrice, resolvePrice, currency } = useMarket();
  const { t } = useI18n();
  const priceInfo = resolvePrice(product);
  const displayPrice = priceInfo.price;
  const { originalPrice, hasDiscount, discountPercent, savings } = priceInfo;

  return (
    <div className="mb-8 space-y-1.5">
      <div className="flex flex-wrap items-baseline gap-3">
        <p className={`${className} ${hasDiscount ? '!text-[#8b1322] font-semibold' : ''}`}>
          {formatPrice(displayPrice)}
        </p>
        {hasDiscount && (
          <span className="text-base sm:text-lg text-muted-foreground line-through">
            {formatPrice(originalPrice)}
          </span>
        )}
        {hasDiscount && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-[#7f1220] text-white">
            -{discountPercent}%
          </span>
        )}
        {priceInfo.isConverted && (
          <span className="text-xs text-muted-foreground font-mono">
            ({currency})
          </span>
        )}
      </div>
      {hasDiscount && (
        <p className="text-xs font-medium text-[#7f1220]">
          {t('holiday.discountLabel') || `Holiday Discount (-${discountPercent}%)`} ·{' '}
          {t('holiday.saveAmount', { amount: formatPrice(savings) }) || `You save ${formatPrice(savings)}`}
        </p>
      )}
    </div>
  );
}
