/**
 * LapakKita Storefront JS Handler
 * Directly sends JSON payload (customer_no, sku_code, harga_jual) 
 * via fetch() POST to Google Apps Script Web App
 */

const WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbxRgnDgrnXS_Gu2E1Gj7LYBG9tuBMdkTXWl-pJe0pfaPI_vjQXZ9HOXfksgBoru5zrALg/exec';

/**
 * Main Buy Handler called when 'Beli Sekarang' / 'Bayar' button is clicked
 * Awaits the HTTP POST fetch request to Google Apps Script Web App to finish FIRST before performing page navigation.
 */
async function buyNow(customerNo, skuCode, hargaJual = 27500, redirectUrl = null) {
  const generatedRefId = ('LK-' + Math.floor(10000000 + Math.random() * 90000000));
  const targetCustomerNo = customerNo || '081234567890';
  const targetSkuCode = skuCode || 'mlbb_weekly_pass';
  const targetHargaJual = typeof hargaJual === 'number' ? hargaJual : (parseInt(hargaJual) || 27500);

  const payload = {
    customer_no: targetCustomerNo,
    sku_code: targetSkuCode,
    harga_jual: targetHargaJual
  };

  console.log(`[Storefront] Dispatching order to ${WEBHOOK_URL}:`, payload);

  if (typeof showToast === 'function') {
    showToast(`Mengirim transaksi (${targetSkuCode}) ke Google Apps Script...`, 'info');
  }

  let result = null;
  let isMock = false;

  try {
    // 1. AWAIT the fetch HTTP POST request to Google Apps Script Web App completely first
    const response = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    try {
      result = await response.json();
    } catch (e) {
      result = { status: 'SUCCESS', message: 'Data checkout berhasil dikirim ke Google Apps Script' };
    }
    console.log('[Storefront] Google Apps Script response received:', result);

    if (typeof showToast === 'function') {
      showToast('Pesanan berhasil diterima Google Apps Script!', 'success');
    }
  } catch (error) {
    console.warn('[Storefront Webhook Error] Google Apps Script Webhook offline or CORS blocked. Utilizing local state fallback.', error);
    isMock = true;

    if (typeof showToast === 'function') {
      showToast('Google Apps Script Webhook offline. Menggunakan mode simulasi.', 'info');
    }
  }

  const finalRefId = (result && result.ref_id) ? result.ref_id : generatedRefId;
  const digiflazzStatus = (result && result.digiflazz_status) ? result.digiflazz_status : 'PENDING_PAYMENT';

  // Save order data for UI tracking
  const orderData = {
    ref_id: finalRefId,
    customer_no: targetCustomerNo,
    sku_code: targetSkuCode,
    harga_jual: targetHargaJual,
    trxId: finalRefId,
    targetId: targetCustomerNo,
    productName: targetSkuCode,
    price: targetHargaJual,
    paymentMethod: 'QRIS',
    status: digiflazzStatus,
    createdAt: new Date().toISOString()
  };
  localStorage.setItem('lapakkita_current_order', JSON.stringify(orderData));

  // 2. Perform page navigation ONLY AFTER the HTTP POST fetch request has completed
  if (redirectUrl) {
    window.location.href = redirectUrl;
  }

  return { success: true, isMock, payload, result };
}

// Global exposure
window.buyNow = buyNow;
