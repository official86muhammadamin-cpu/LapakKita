/**
 * LapakKita Google Authentication Manager
 * Uses Google Identity Services (GIS) library to handle Google Sign-In,
 * JWT decoding, user session state in localStorage, and balance management.
 */

const GOOGLE_CLIENT_ID = '75250125164-g9sljfdpbkd23aasahnk75onu7hjnv39.apps.googleusercontent.com';
const DEFAULT_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbxRgnDgrnXS_Gu2E1Gj7LYBG9tuBMdkTXWl-pJe0pfaPI_vjQXZ9HOXfksgBoru5zrALg/exec';

const LapakkitaAuth = (() => {

  /**
   * Helper function to decode JWT ID Token payload
   */
  const parseJwt = (token) => {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (e) {
      console.error('[LapakkitaAuth] Failed to decode JWT token:', e);
      return null;
    }
  };

  /**
   * Get logged-in user object from localStorage
   */
  const getUser = () => {
    try {
      const data = localStorage.getItem('lapakkita_user');
      return data ? JSON.parse(data) : null;
    } catch (e) {
      return null;
    }
  };

  /**
   * Check if user is currently logged in
   */
  const isLoggedIn = () => {
    return !!getUser();
  };

  /**
   * Get user balance from localStorage
   * Default balance set to 0 as requested until linked with backend
   */
  const getBalance = () => {
    const bal = localStorage.getItem('lapakkita_balance');
    return bal !== null ? parseInt(bal, 10) : 0;
  };

  /**
   * Set user balance in localStorage
   */
  const setBalance = (amount) => {
    localStorage.setItem('lapakkita_balance', amount.toString());
    window.dispatchEvent(new CustomEvent('lapakkita:auth-changed'));
  };

  /**
   * Send Google Sign-In user details to Google Apps Script Webhook
   * Payload schema: { action: "login", email: userEmail, nama: userName }
   */
  /**
   * Set skeleton shimmer loading state for balance elements in DOM
   */
  const setBalanceLoading = (isLoading = true) => {
    const userBalEls = document.querySelectorAll('#userBalance, .user-balance, [data-user-balance], #balanceAmount');
    userBalEls.forEach(el => {
      if (isLoading) {
        el.innerHTML = `<span class="inline-block animate-pulse bg-slate-300/60 dark:bg-slate-700/70 h-7 w-28 rounded-lg align-middle shadow-inner"></span>`;
      }
    });
  };

  /**
   * Helper function to trigger profile and auth UI re-render across pages
   */
  const updateProfileUI = () => {
    updateBalanceUI();
  };

  /**
   * Directly update user balance in localStorage and update DOM elements immediately
   */
  const updateBalanceUI = (newBalance) => {
    let balVal = newBalance;
    if (balVal === undefined || balVal === null) {
      balVal = getBalance();
    }
    const numBal = parseInt(balVal, 10) || 0;
    
    // 1. Save to localStorage
    localStorage.setItem('lapakkita_balance', numBal.toString());

    const formattedRupiah = (typeof formatRupiah === 'function') 
      ? formatRupiah(numBal) 
      : 'Rp' + numBal.toLocaleString('id-ID');

    // 2. Update DOM elements directly
    const userBalEls = document.querySelectorAll('#userBalance, .user-balance, [data-user-balance]');
    userBalEls.forEach(el => {
      el.textContent = formattedRupiah;
    });

    const balanceAmountEl = document.getElementById('balanceAmount');
    if (balanceAmountEl) {
      if (typeof window.isBalanceHidden !== 'undefined' && window.isBalanceHidden) {
        balanceAmountEl.textContent = '••••••••';
      } else {
        balanceAmountEl.textContent = formattedRupiah;
      }
    }

    const lapakpayLabelEl = document.getElementById('lapakpayBalanceLabel');
    if (lapakpayLabelEl) {
      lapakpayLabelEl.textContent = `Saldo LapakPay (${formattedRupiah})`;
    }

    // 3. Dispatch custom event
    window.dispatchEvent(new CustomEvent('lapakkita:auth-changed', { detail: { balance: numBal } }));

    // 4. Trigger UI render functions explicitly
    if (typeof renderProfileState === 'function') {
      try { renderProfileState(); } catch (e) {}
    }
    if (typeof renderAuthState === 'function') {
      try { renderAuthState(); } catch (e) {}
    }
  };

  /**
   * Send Google Sign-In user details to Google Apps Script Webhook
   * Payload schema: { action: "login", email: userEmail, nama: userName }
   */
  /**
   * Send Google Sign-In user details to Google Apps Script Webhook
   * Payload schema: { action: "login", email: userEmail, nama: userName }
   * @param {Object} userData User object containing email and name
   * @param {Boolean} isSilent If true, runs fetch silently in background without showing loading shimmer
   */
  const sendLoginWebhook = async (userData, isSilent = false) => {
    if (!userData || !userData.email) return;

    if (!isSilent) {
      setBalanceLoading(true);
    }

    const baseUrl = (typeof window.LapakkitaAPI !== 'undefined' && typeof window.LapakkitaAPI.getWebhookUrl === 'function')
      ? window.LapakkitaAPI.getWebhookUrl()
      : (localStorage.getItem('lapakkita_n8n_webhook_url') || DEFAULT_WEBHOOK_URL);

    const userEmail = userData.email || '';
    const userName = userData.name || '';

    const separator = baseUrl.includes('?') ? '&' : '?';
    const loginUrl = `${baseUrl}${separator}action=login&email=${encodeURIComponent(userEmail)}&nama=${encodeURIComponent(userName)}`;

    console.log(`[LapakkitaAuth] Sending login webhook GET request (${isSilent ? 'SILENT BACKGROUND' : 'NORMAL'}): ${loginUrl}`);

    try {
      const response = await fetch(loginUrl);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // 1. Terima response res.json() dari Apps Script
      let res = {};
      try {
        res = await response.json();
      } catch (e) {
        console.warn('[LapakkitaAuth] Webhook response was not JSON:', e);
      }

      console.log('[LapakkitaAuth] Google Apps Script login response JSON:', res);

      // 2. Ambil nilai saldo dari res.data.saldo (atau fallback ke res.saldo / res.data.balance / res.balance)
      let saldo = null;
      if (res) {
        if (res.data && res.data.saldo !== undefined && res.data.saldo !== null) {
          saldo = res.data.saldo;
        } else if (res.saldo !== undefined && res.saldo !== null) {
          saldo = res.saldo;
        } else if (res.data && res.data.balance !== undefined && res.data.balance !== null) {
          saldo = res.data.balance;
        } else if (res.balance !== undefined && res.balance !== null) {
          saldo = res.balance;
        }
      }

      // 3. Update localStorage dan panggil render UI secara eksplisit
      if (saldo !== null && saldo !== undefined) {
        const numBal = parseInt(saldo, 10);
        if (!isNaN(numBal)) {
          localStorage.setItem('lapakkita_balance', numBal.toString());
          console.log(`[LapakkitaAuth] Saldo diperbarui dari server database: Rp${numBal}`);
          updateBalanceUI(numBal);
        }
      }
    } catch (error) {
      console.warn('[LapakkitaAuth] Login webhook failed or offline:', error.message);
    } finally {
      updateBalanceUI();
    }
  };

  /**
   * Auto initialization on page load:
   * Syncs latest default Webhook URL and performs silent background balance sync if logged in
   */
  const initAuth = () => {
    // Ensure localStorage uses the updated default Webhook URL
    const storedUrl = localStorage.getItem('lapakkita_n8n_webhook_url');
    if (!storedUrl || storedUrl !== DEFAULT_WEBHOOK_URL) {
      localStorage.setItem('lapakkita_n8n_webhook_url', DEFAULT_WEBHOOK_URL);
    }

    if (isLoggedIn()) {
      const user = getUser();
      if (user) {
        sendLoginWebhook(user, true); // Silent background fetch without shimmer loading block
      }
    }
  };

  /**
   * Google Credential Callback handler
   */
  const handleCredentialResponse = async (response) => {
    console.log('[LapakkitaAuth] Received credential response from Google');
    if (!response || !response.credential) {
      if (typeof showToast === 'function') showToast('Gagal masuk dengan Google', 'error');
      return;
    }

    const payload = parseJwt(response.credential);
    if (!payload) {
      if (typeof showToast === 'function') showToast('Token Google tidak valid', 'error');
      return;
    }

    const userData = {
      googleId: payload.sub,
      name: payload.name || 'Pengguna Google',
      email: payload.email || '',
      picture: payload.picture || '',
      givenName: payload.given_name || '',
      familyName: payload.family_name || '',
      token: response.credential,
      loginTime: new Date().toISOString()
    };

    // Save user data in localStorage
    localStorage.setItem('lapakkita_user', JSON.stringify(userData));

    // Set default balance to 0 if not previously set
    if (localStorage.getItem('lapakkita_balance') === null) {
      localStorage.setItem('lapakkita_balance', '0');
    }

    console.log('[LapakkitaAuth] User logged in successfully:', userData);

    if (typeof showToast === 'function') {
      showToast(`Selamat datang, ${userData.name}!`, 'success');
    }

    // Immediately trigger UI refresh for logged-in user state
    updateProfileUI();

    // Dispatch fetch POST login notification to Google Apps Script Webhook and wait for balance update
    await sendLoginWebhook(userData, false);
  };

  /**
   * Logout user and clear session
   */
  const logout = () => {
    localStorage.removeItem('lapakkita_user');
    localStorage.removeItem('lapakkita_balance');
    if (window.google && window.google.accounts && window.google.accounts.id) {
      try {
        google.accounts.id.disableAutoSelect();
      } catch (e) {}
    }

    if (typeof showToast === 'function') {
      showToast('Anda telah keluar dari akun Google', 'info');
    }

    updateProfileUI();
  };

  /**
   * Initialize Google Identity Services
   */
  const initGoogleAuth = (buttonContainerId = 'googleBtnContainer') => {
    if (typeof window.google === 'undefined' || !window.google.accounts || !window.google.accounts.id) {
      console.warn('[LapakkitaAuth] Google Identity Services script not yet loaded. Retrying...');
      setTimeout(() => initGoogleAuth(buttonContainerId), 500);
      return;
    }

    try {
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredentialResponse,
        auto_select: false,
        cancel_on_tap_outside: true
      });

      const container = document.getElementById(buttonContainerId);
      if (container) {
        container.innerHTML = '';
        google.accounts.id.renderButton(container, {
          theme: 'outline',
          size: 'large',
          type: 'standard',
          shape: 'pill',
          text: 'signin_with',
          logo_alignment: 'left',
          width: 280
        });
      }
    } catch (err) {
      console.error('[LapakkitaAuth] Failed to initialize Google Auth:', err);
    }
  };

  return {
    CLIENT_ID: GOOGLE_CLIENT_ID,
    parseJwt,
    getUser,
    isLoggedIn,
    getBalance,
    setBalance,
    updateBalanceUI,
    handleCredentialResponse,
    sendLoginWebhook,
    updateProfileUI,
    logout,
    initGoogleAuth,
    initAuth
  };
})();

// Expose globally & trigger silent auth sync on DOM load
if (typeof window !== 'undefined') {
  window.LapakkitaAuth = LapakkitaAuth;
  window.updateBalanceUI = LapakkitaAuth.updateBalanceUI;
  if (typeof window.updateProfileUI === 'undefined') {
    window.updateProfileUI = LapakkitaAuth.updateProfileUI;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LapakkitaAuth.initAuth());
  } else {
    LapakkitaAuth.initAuth();
  }
}
