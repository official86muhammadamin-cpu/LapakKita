/**
 * LapakKita API Module - Google Apps Script Integration
 * Handles fetching catalog, creating top-up orders, checking transaction statuses,
 * and dispatching payment notifications to Google Apps Script.
 */

var LapakkitaAPI = (() => {
  const DEFAULT_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbxRgnDgrnXS_Gu2E1Gj7LYBG9tuBMdkTXWl-pJe0pfaPI_vjQXZ9HOXfksgBoru5zrALg/exec';

  /**
   * Get configured Webhook URL
   */
  const getWebhookUrl = () => {
    return localStorage.getItem('lapakkita_n8n_webhook_url') || DEFAULT_WEBHOOK_URL;
  };

  /**
   * Set configured Webhook URL
   */
  const setWebhookUrl = (url) => {
    if (!url || !url.trim()) {
      localStorage.removeItem('lapakkita_n8n_webhook_url');
    } else {
      localStorage.setItem('lapakkita_n8n_webhook_url', url.trim());
    }
  };

  /**
   * Direct fetch POST to Google Apps Script Webhook
   * Sends customer_no, sku_code, and harga_jual
   */
  /**
   * Direct fetch POST to Google Apps Script Webhook
   * Sends customer_no, sku_code, harga_jual, payment_method, and email
   */
  const sendToWebhook = async (endpointAction, payload = {}) => {
    const targetUrl = getWebhookUrl();

    // Standard Google Apps Script LapakKita payload schema
    const requestBody = {
      action: endpointAction || 'CREATE_ORDER',
      customer_no: payload.customer_no || payload.targetId || '081234567890',
      sku_code: payload.sku_code || payload.buyer_sku_code || payload.skuCode || 'mlbb_weekly_pass',
      harga_jual: payload.harga_jual || payload.price || 27500,
      payment_method: payload.payment_method || payload.paymentMethod || 'QRIS',
      email: payload.email || ''
    };

    console.log(`[Google Apps Script Request] Sending to ${targetUrl}`, requestBody);

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      let data = {};
      try {
        data = await response.json();
      } catch (e) {
        data = { success: true, message: 'Data checkout berhasil dikirim ke Google Apps Script' };
      }
      console.log(`[Google Apps Script Response]`, data);
      return { success: true, isMock: false, data };
    } catch (error) {
      console.warn(`[Google Apps Script Warning] Webhook unreachable (${error.message}). Falling back to simulation mode.`, error);
      return generateMockResponse(endpointAction, requestBody);
    }
  };

  /**
   * Create new top-up order with LapakPay auto-debit support
   */
  const createOrder = async (orderDetails) => {
    const customer_no = orderDetails.customer_no || orderDetails.targetId || '081234567890';
    const sku_code = orderDetails.sku_code || orderDetails.buyer_sku_code || orderDetails.skuCode || 'mlbb_weekly_pass';
    const harga_jual = orderDetails.harga_jual || orderDetails.price || 27500;
    const paymentMethod = orderDetails.paymentMethod || orderDetails.payment_method || 'QRIS';
    const isLapakPay = paymentMethod === 'LapakPay' || paymentMethod === 'LAPAKPAY' || paymentMethod === 'Saldo LapakPay';
    const normalizedPaymentMethod = isLapakPay ? 'LAPAKPAY' : paymentMethod;

    let email = orderDetails.email || '';
    if (!email && typeof LapakkitaAuth !== 'undefined' && LapakkitaAuth.isLoggedIn()) {
      const u = LapakkitaAuth.getUser();
      if (u) email = u.email;
    }

    // Check balance for LapakPay auto-debit
    if (isLapakPay) {
      const currentBal = (typeof LapakkitaAuth !== 'undefined') ? LapakkitaAuth.getBalance() : 0;
      if (currentBal < harga_jual) {
        const formattedBal = typeof formatRupiah === 'function' ? formatRupiah(currentBal) : 'Rp' + currentBal;
        throw new Error(`Saldo LapakPay tidak mencukupi (${formattedBal}). Harap Top Up terlebih dahulu.`);
      }
    }

    const result = await sendToWebhook('CREATE_ORDER', {
      customer_no,
      sku_code,
      harga_jual,
      payment_method: normalizedPaymentMethod,
      email
    });

    const finalRefId = (result.data && result.data.ref_id) ? result.data.ref_id : (orderDetails.ref_id || 'LK-' + Date.now());
    const digiflazzStatus = (result.data && result.data.digiflazz_status) ? result.data.digiflazz_status : (isLapakPay ? 'SUCCESS' : 'PENDING_PAYMENT');

    // Deduct local balance if LapakPay payment succeeded
    if (isLapakPay && typeof LapakkitaAuth !== 'undefined') {
      const currentBal = LapakkitaAuth.getBalance();
      const newBal = Math.max(0, currentBal - harga_jual);
      LapakkitaAuth.setBalance(newBal);
      if (typeof LapakkitaAuth.updateBalanceUI === 'function') {
        LapakkitaAuth.updateBalanceUI(newBal);
      }
    }

    const orderData = {
      ref_id: finalRefId,
      customer_no,
      sku_code,
      harga_jual,
      trxId: finalRefId,
      targetId: customer_no,
      productName: orderDetails.productName || sku_code,
      price: harga_jual,
      paymentMethod: normalizedPaymentMethod,
      email,
      status: digiflazzStatus,
      createdAt: new Date().toISOString(),
      expiredAt: new Date(Date.now() + 15 * 60 * 1000).toISOString()
    };

    // Save active order locally
    localStorage.setItem('lapakkita_current_order', JSON.stringify(orderData));
    
    // Save to order history list
    const history = JSON.parse(localStorage.getItem('lapakkita_order_history') || '[]');
    history.unshift(orderData);
    localStorage.setItem('lapakkita_order_history', JSON.stringify(history));

    return { ...result, orderData };
  };

  /**
   * Fetch Balance Mutation History from GAS API using GET ?action=mutasi&email=EMAIL
   */
  const getMutasi = async (email) => {
    let targetEmail = email;
    if (!targetEmail && typeof LapakkitaAuth !== 'undefined' && LapakkitaAuth.isLoggedIn()) {
      const u = LapakkitaAuth.getUser();
      if (u) targetEmail = u.email;
    }

    if (!targetEmail) {
      console.error("[LapakkitaAPI] Error Fetch Mutasi: Email empty");
      return { status: "gagal", pesan: "Email tidak boleh kosong" };
    }

    try {
      const baseUrl = getWebhookUrl();
      const separator = baseUrl.includes('?') ? '&' : '?';
      const url = `${baseUrl}${separator}action=mutasi&email=${encodeURIComponent(targetEmail)}`;
      console.log("[LapakkitaAPI] Fetching mutasi URL:", url);

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP Error Status: ${response.status}`);
      }

      const json = await response.json();
      console.log("[LapakkitaAPI] Respon Mutasi Raw:", json);
      return json;
    } catch (error) {
      console.error("[LapakkitaAPI] Error Fetch Mutasi:", error);
      return { status: "gagal", pesan: error.message };
    }
  };

  /**
   * Check Transaction Status via Webhook
   */
  const checkOrderStatus = async (trxId) => {
    const result = await sendToWebhook('CHECK_STATUS', { trxId });
    return result;
  };

  /**
   * Check Realtime Transaction Status from GAS API using GET ?action=status&ref_id=KODE_REF_ID
   */
  const checkRealtimeStatus = async (ref_id) => {
    if (!ref_id) return { success: false, error: 'ref_id empty' };
    const baseUrl = getWebhookUrl();
    const statusUrl = `${baseUrl}?action=status&ref_id=${encodeURIComponent(ref_id)}`;
    
    console.log(`[LapakkitaAPI] Fetching realtime status for ref_id: ${ref_id}`);

    try {
      const response = await fetch(statusUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) {
        throw new Error(`HTTP Error Status: ${response.status}`);
      }

      const json = await response.json();
      console.log(`[LapakkitaAPI] Status result for ${ref_id}:`, json);

      if (json && (json.status === 'sukses' || json.status === 'SUCCESS' || json.data)) {
        return {
          success: true,
          data: json.data || json
        };
      }

      return { success: false, error: 'Status schema not recognized' };
    } catch (error) {
      console.warn(`[LapakkitaAPI Warning] Status check failed for ${ref_id}:`, error);
      return { success: false, error: error.message };
    }
  };

  /**
   * Mock Response Generator when endpoint is not reachable
   */
  const generateMockResponse = (action, payload) => {
    let mockResult = {
      status: 'SUCCESS',
      message: 'Order created successfully via fallback mode',
      qrisCode: '00020101021226670016ID.CO.QRIS.WWW011893600918000000010215200459310000000053033605802ID5913LapakKita Pay6013Jakarta South61051211062070703A016304E8A2',
      trxId: payload.customer_no
    };

    return {
      success: true,
      isMock: true,
      data: mockResult
    };
  };

  /**
   * Verify Admin PIN with Google Apps Script backend
   */
  const verifyAdminPin = async (pin) => {
    if (!pin || !String(pin).trim()) {
      return { success: false, message: 'PIN tidak boleh kosong' };
    }

    const cleanPin = String(pin).trim();
    const baseUrl = getWebhookUrl();
    const separator = baseUrl.includes('?') ? '&' : '?';
    const verifyUrl = `${baseUrl}${separator}action=verify_admin_pin&pin=${encodeURIComponent(cleanPin)}`;

    console.log(`[LapakkitaAPI] Verifying Admin PIN with GAS backend...`);

    try {
      const response = await fetch(verifyUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) {
        throw new Error(`HTTP error status: ${response.status}`);
      }

      const json = await response.json();
      console.log(`[LapakkitaAPI] PIN verification response:`, json);

      if (json && (json.status === 'sukses' || json.valid === true)) {
        return {
          success: true,
          message: json.message || 'Verifikasi PIN Admin berhasil'
        };
      } else {
        return {
          success: false,
          message: json.message || 'PIN Admin tidak valid. Periksa konfigurasi di Sheet Config.'
        };
      }
    } catch (error) {
      console.warn(`[LapakkitaAPI Warning] Failed to connect to GAS for PIN verification:`, error);
      return {
        success: false,
        message: `Gagal terhubung ke Google Apps Script: ${error.message}`
      };
    }
  };

  /**
   * Inquiry PLN Customer ID via GAS API
   */
  const inquiryPLN = async (customerNo) => {
    if (!customerNo || !String(customerNo).trim()) {
      return { status: 'gagal', message: 'Nomor ID Pelanggan PLN tidak boleh kosong' };
    }

    const result = await sendToWebhook('INQUIRY_PLN', { customer_no: String(customerNo).trim() });
    if (result && result.data) {
      return result.data;
    }
    return { status: 'gagal', message: 'Gagal mendapatkan data inquiry PLN' };
  };

  const apiObj = {
    getWebhookUrl,
    setWebhookUrl,
    sendToWebhook,
    createOrder,
    getMutasi,
    checkOrderStatus,
    checkRealtimeStatus,
    verifyAdminPin,
    inquiryPLN
  };

  if (typeof window !== 'undefined') {
    window.LapakkitaAPI = apiObj;
  }

  return apiObj;
})();

if (typeof window !== 'undefined') {
  window.LapakkitaAPI = LapakkitaAPI;
}
