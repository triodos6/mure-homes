import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import prisma from '@/lib/prisma';
import { CURRENCY_METADATA, formatPrice, resolveProductPrice } from '@/lib/currency/currency-service';
import { MARKETS } from '@/lib/markets/config';
import { getMessages, getMessage } from '@/i18n/get-messages';
import { getSession, signToken, setAuthCookie } from '@/lib/auth';

export async function POST(request) {
  try {
    const body = await request.json();
    const {
      cart,
      name,
      email,
      phone,
      country,
      address,
      city,
      state,
      pinCode,
      password,
      locale = 'es',
      market = 'ES',
      marketCode,
      currency = 'EUR',
    } = body;

    const normalizedCurrency = String(currency || 'EUR').toUpperCase();
    if (!CURRENCY_METADATA[normalizedCurrency]) {
      return NextResponse.json({ error: 'Unsupported currency' }, { status: 400 });
    }

    const finalMarket = country || marketCode || market || 'ES';
    const pricingMarket = marketCode && MARKETS[marketCode] ? marketCode : (MARKETS[finalMarket] ? finalMarket : 'ES');

    if (!Array.isArray(cart) || cart.length === 0) {
      return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
    }
    if (!email || !address || !state || !pinCode) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Validate every cart item ID & quantity before any DB/user mutation
    const objectIdRegex = /^[0-9a-fA-F]{24}$/;
    for (const item of cart) {
      if (!item || typeof item.id !== 'string' || !objectIdRegex.test(item.id)) {
        return NextResponse.json({ error: 'Invalid product in cart' }, { status: 400 });
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
        return NextResponse.json({ error: 'Invalid item quantity' }, { status: 400 });
      }
    }

    const session = await getSession();

    // Create user account or verify existing
    const existingUser = await prisma.user.findUnique({ where: { email } });
    let accountCreated = false;
    let userIdForToken = existingUser?.id;
    let userRoleForToken = existingUser?.role || 'USER';

    if (!existingUser) {
      if (!password) {
        return NextResponse.json({ error: 'Se requiere una contraseña para crear tu cuenta' }, { status: 400 });
      }
      const hashedPassword = await bcrypt.hash(password, 10);
      const nameParts = (name || '').trim().split(' ');
      const newUser = await prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          firstName: nameParts[0] || null,
          lastName: nameParts.slice(1).join(' ') || null,
          phone: phone || null,
          role: 'USER',
          preferredLocale: locale,
          preferredCurrency: normalizedCurrency,
        },
      });
      accountCreated = true;
      userIdForToken = newUser.id;
    } else {
      const isAuthenticatedOwner =
        session && (session.email === existingUser.email || session.userId === existingUser.id);
      if (!isAuthenticatedOwner) {
        if (!password) {
          return NextResponse.json(
            { error: 'Por favor, inicia sesión o introduce tu contraseña para continuar.' },
            { status: 401 }
          );
        }
        if (existingUser.password) {
          const valid = await bcrypt.compare(password, existingUser.password);
          if (!valid) {
            return NextResponse.json({ error: 'Contraseña incorrecta. Por favor, intenta de nuevo.' }, { status: 401 });
          }
        }
      }
    }

    // Build immutable historical snapshot for transaction preservation
    const validProductIds = [...new Set(cart.map(item => item.id))];
    const dbProducts = await prisma.product.findMany({
      where: { id: { in: validProductIds }, status: 'active' },
      select: { id: true, name: true, brand: true, category: true, price: true, marketPrices: true, translations: true }
    });
    const productMap = {};
    dbProducts.forEach(p => productMap[p.id] = p);

    for (const item of cart) {
      if (!productMap[item.id]) {
        return NextResponse.json({ error: 'One or more products are unavailable' }, { status: 400 });
      }
    }

    const snapshotItems = cart.map((item) => {
      const dbProd = productMap[item.id];
      const translatedName = dbProd.translations?.[locale]?.name || dbProd.name;

      const resolved = resolveProductPrice(dbProd, pricingMarket, normalizedCurrency);

      return {
        productId: dbProd.id,
        productNameSnapshot: translatedName,
        unitPriceSnapshot: resolved.price,
        originalUnitPriceSnapshot: resolved.originalPrice,
        discountPercentSnapshot: resolved.discountPercent,
        quantity: item.quantity,
        brand: dbProd.brand,
        category: dbProd.category,
        currency: normalizedCurrency,
        locale: locale,
        market: finalMarket,
      };
    });

    const computedTotal = snapshotItems.reduce((sum, item) => sum + item.unitPriceSnapshot * item.quantity, 0);
    if (!Number.isFinite(computedTotal) || computedTotal <= 0) {
      return NextResponse.json({ error: 'Invalid order total' }, { status: 400 });
    }

    const savedInquiry = await prisma.consultation.create({
      data: {
        customerName: name || 'Valued Client',
        customerEmail: email,
        customerPhone: phone || null,
        address,
        city: city || null,
        state,
        pinCode,
        totalPrice: computedTotal,
        items: snapshotItems,
        currency: normalizedCurrency,
        locale: locale,
        market: finalMarket,
        status: 'pending',
      },
    });

    const emailPass = process.env.EMAIL_APP_PASSWORD;

    if (!process.env.EMAIL_USER || !emailPass) {
      console.warn('Email credentials missing. Order saved but email skipped.');
      return NextResponse.json({ success: true, inquiryId: savedInquiry.id, accountCreated, emailSent: false });
    }

    const emailPort = parseInt(process.env.EMAIL_PORT || '465', 10);
    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'mail.privateemail.com',
      port: isNaN(emailPort) ? 465 : emailPort,
      secure: emailPort === 465,
      auth: { user: process.env.EMAIL_USER, pass: emailPass },
    });

    const formattedTotal = formatPrice(computedTotal, normalizedCurrency, locale);

    const messages = await getMessages(locale);
    const orderNum = savedInquiry.id.slice(-8).toUpperCase();
    const emailSubject = getMessage(messages, 'emails.orderConfirmation.subject', { orderNum }) || `Order Inquiry #${orderNum} | MuraHomes`;
    const emailHeaderTag = getMessage(messages, 'emails.orderConfirmation.headerTag', { orderNum }) || `Inquiry / Order #${orderNum}`;
    const emailGreeting = getMessage(messages, 'emails.orderConfirmation.greeting', { name: name || 'Valued Client' }) || `Dear ${name || 'Client'},`;
    const emailBody = getMessage(messages, 'emails.orderConfirmation.body') || 'We confirm that we have received your design selection. Thank you for choosing MuraHomes. Our concierge will contact you shortly with full delivery details.';
    const txtSelectionSummary = getMessage(messages, 'emails.orderConfirmation.selectionSummary') || 'Selection Summary';
    const txtQty = getMessage(messages, 'emails.orderConfirmation.qty') || 'Qty';
    const txtTotal = getMessage(messages, 'emails.orderConfirmation.total') || 'Total';
    const txtDeliveryDetails = getMessage(messages, 'emails.orderConfirmation.deliveryDetails') || 'Delivery Details';
    const txtAddress = getMessage(messages, 'emails.orderConfirmation.address') || 'Address';
    const txtRegionState = getMessage(messages, 'emails.orderConfirmation.regionState') || 'Region / State';
    const txtPostalCode = getMessage(messages, 'emails.orderConfirmation.postalCode') || 'Postal Code';
    const txtMarketCountry = getMessage(messages, 'emails.orderConfirmation.marketCountry') || 'Market / Country';
    const txtPhone = getMessage(messages, 'emails.orderConfirmation.phone') || 'Phone';

    const emailHtml = `
      <div style="font-family: 'Times New Roman', Times, serif; color: #1a1a1a; max-width: 620px; margin: 0 auto; background-color: #fcfbf9; border: 1px solid #e5e5e5;">
        <div style="background-color: #0a0a0a; padding: 36px 40px; text-align: center;">
          <h1 style="color: #fff; font-size: 22px; font-weight: normal; letter-spacing: 6px; text-transform: uppercase; margin: 0;">MuraHomes</h1>
          <p style="color: #888; font-size: 10px; letter-spacing: 3px; text-transform: uppercase; margin: 8px 0 0;">${emailHeaderTag}</p>
        </div>
        <div style="padding: 40px;">
          <p style="font-size: 17px; margin: 0 0 8px;">${emailGreeting}</p>
          <p style="font-size: 14px; line-height: 1.7; color: #555; margin: 0 0 32px;">
            ${emailBody}
          </p>
          <h3 style="font-size: 10px; text-transform: uppercase; letter-spacing: 3px; border-bottom: 1px solid #1a1a1a; padding-bottom: 10px; margin: 0 0 16px;">${txtSelectionSummary}</h3>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
            <tbody>
              ${snapshotItems.map(item => `
                <tr style="border-bottom: 1px solid #efefef;">
                  <td style="padding: 14px 0;">
                    <strong style="font-size: 15px; font-weight: normal;">${item.productNameSnapshot}</strong>
                    <span style="font-size: 11px; color: #888; display: block; margin-top: 3px;">${item.brand} | ${txtQty}: ${item.quantity}</span>
                  </td>
                  <td style="padding: 14px 0; text-align: right; font-size: 15px;">
                    ${formatPrice(item.unitPriceSnapshot * item.quantity, normalizedCurrency, locale)}
                    ${item.discountPercentSnapshot > 0 ? `<span style="display:block;font-size:11px;color:#999;text-decoration:line-through;">${formatPrice(item.originalUnitPriceSnapshot * item.quantity, normalizedCurrency, locale)}</span>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div style="text-align: right; border-top: 2px solid #1a1a1a; padding-top: 16px; margin-bottom: 32px;">
            <p style="font-size: 10px; text-transform: uppercase; letter-spacing: 2px; color: #888; margin: 0 0 4px;">${txtTotal}</p>
            <p style="font-size: 26px; font-weight: bold; margin: 0;">${formattedTotal}</p>
          </div>
          <h3 style="font-size: 10px; text-transform: uppercase; letter-spacing: 3px; border-bottom: 1px solid #e5e5e5; padding-bottom: 10px; margin: 0 0 16px;">${txtDeliveryDetails}</h3>
          <table style="width: 100%; font-size: 13px; color: #444; margin-bottom: 32px;">
            <tr><td style="padding: 5px 0; color: #888; width: 120px;">${txtAddress}</td><td>${address}${city ? ', ' + city : ''}</td></tr>
            <tr><td style="padding: 5px 0; color: #888;">${txtRegionState}</td><td>${state}</td></tr>
            <tr><td style="padding: 5px 0; color: #888;">${txtPostalCode}</td><td>${pinCode}</td></tr>
            <tr><td style="padding: 5px 0; color: #888;">${txtMarketCountry}</td><td>${market}</td></tr>
            ${phone ? `<tr><td style="padding: 5px 0; color: #888;">${txtPhone}</td><td>${phone}</td></tr>` : ''}
          </table>
        </div>
        <div style="background-color: #0a0a0a; color: #888; padding: 24px 40px; text-align: center;">
          <p style="font-size: 11px; margin: 0; letter-spacing: 2px; text-transform: uppercase; color: #fff;">MuraHomes</p>
          <p style="font-size: 10px; margin: 6px 0 0; color: #666;">Bo. Txiki-Erdi, 7, 20170 Usurbil, Gipuzkoa, Spain</p>
          <p style="font-size: 10px; margin: 4px 0 0; color: #555;">info@mura-homes.com | +34 627 080 811</p>
        </div>
      </div>
    `;

    let emailSent = false;
    try {
      await transporter.verify();
      const recipients = [email];
      if (process.env.EMAIL_USER && process.env.EMAIL_USER !== email) {
        recipients.push(process.env.EMAIL_USER);
      }
      await transporter.sendMail({
        from: `"MuraHomes" <${process.env.EMAIL_USER}>`,
        replyTo: process.env.EMAIL_USER,
        to: recipients,
        subject: emailSubject,
        text: `MuraHomes - ${emailHeaderTag}\n\n${emailGreeting}\n${emailBody}\n\n${txtTotal}: ${formattedTotal}`,
        html: emailHtml,
      });
      emailSent = true;
    } catch (mailError) {
      console.error('Nodemailer Error sending checkout confirmation:', mailError.message || mailError);
    }

    const responsePayload = {
      success: true,
      message: emailSent ? 'Order placed and confirmation sent.' : 'Order placed but email delivery failed.',
      inquiryId: savedInquiry.id,
      accountCreated,
      emailSent,
    };

    let response = NextResponse.json(responsePayload);

    // If password was provided, the user either created an account or logged in as a guest
    if (password && userIdForToken) {
      const token = await signToken({
        userId: userIdForToken,
        email: email,
        role: userRoleForToken,
      });
      response = await setAuthCookie(response, token);
    }

    return response;
  } catch (error) {
    console.error('Checkout Error:', error);
    return NextResponse.json({ error: 'System error during checkout' }, { status: 500 });
  }
}
