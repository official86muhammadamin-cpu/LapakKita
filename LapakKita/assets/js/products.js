/**
 * LapakKita Product Management Module
 * Handles dynamic data fetching from Google Apps Script (GAS) Web App,
 * hybrid SKU-based image hotlinking via localStorage, and admin CRUD logic.
 * Differentiates clearly between 'Pulsa' and 'Paket Data'.
 */

const ProductManager = (() => {
  const STORAGE_KEY = 'lapakkita_products';

  // Default initial products catalog fallback
  const DEFAULT_PRODUCTS = [
    {
      id: 'prod-mlbb',
      name: 'Mobile Legends MLBB',
      category: 'Game',
      brand: 'MLBB',
      skuCode: 'mlbb_weekly_pass',
      description: 'Weekly Pass & Diamonds Direct Top-Up',
      icon: 'sports_esports',
      imageUrl: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=300&q=80',
      minPrice: 3500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'Weekly Diamond Pass', sku: 'mlbb_weekly_pass', priceModal: 26000, priceJual: 27500, isBest: true },
        { name: '86 Diamonds MLBB', sku: 'mlbb_86', priceModal: 20000, priceJual: 21500, isBest: false },
        { name: '172 Diamonds MLBB', sku: 'mlbb_172', priceModal: 40000, priceJual: 43000, isBest: false },
        { name: '257 Diamonds MLBB', sku: 'mlbb_257', priceModal: 60000, priceJual: 64500, isBest: false }
      ]
    },
    {
      id: 'prod-ff',
      name: 'Free Fire FF',
      category: 'Game',
      brand: 'FF',
      skuCode: 'ff_70',
      description: 'Direct Top Up Diamonds Instant',
      icon: 'local_fire_department',
      imageUrl: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=300&q=80',
      minPrice: 1000,
      isPopular: true,
      isActive: true,
      variants: [
        { name: '50 Diamonds FF', sku: 'ff_50', priceModal: 6500, priceJual: 7500, isBest: false },
        { name: '70 Diamonds FF', sku: 'ff_70', priceModal: 9000, priceJual: 10000, isBest: true },
        { name: '140 Diamonds FF', sku: 'ff_140', priceModal: 18000, priceJual: 19500, isBest: false },
        { name: '355 Diamonds FF', sku: 'ff_355', priceModal: 45000, priceJual: 48500, isBest: false }
      ]
    },
    {
      id: 'prod-pubg',
      name: 'PUBG Mobile',
      category: 'Game',
      brand: 'PUBG',
      skuCode: 'pubg_60',
      description: 'Unknown Cash (UC) Direct ID',
      icon: 'sports_kb',
      imageUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=300&q=80',
      minPrice: 14000,
      isPopular: false,
      isActive: true,
      variants: [
        { name: '60 UC PUBG', sku: 'pubg_60', priceModal: 13500, priceJual: 14500, isBest: false },
        { name: '325 UC PUBG', sku: 'pubg_325', priceModal: 68000, priceJual: 72000, isBest: true },
        { name: '660 UC PUBG', sku: 'pubg_660', priceModal: 138000, priceJual: 145000, isBest: false }
      ]
    },
    {
      id: 'prod-tsel-pulsa',
      name: 'Telkomsel Pulsa',
      category: 'Pulsa',
      brand: 'TELKOMSEL',
      skuCode: 'tsel_10k',
      description: 'Pulsa Reguler All Operator',
      icon: 'phone_android',
      imageUrl: '',
      minPrice: 5500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'Telkomsel Pulsa 5.000', sku: 'tsel_5k', priceModal: 5300, priceJual: 6000, isBest: false },
        { name: 'Telkomsel Pulsa 10.000', sku: 'tsel_10k', priceModal: 10200, priceJual: 11000, isBest: true },
        { name: 'Telkomsel Pulsa 25.000', sku: 'tsel_25k', priceModal: 24800, priceJual: 26000, isBest: false },
        { name: 'Telkomsel Pulsa 50.000', sku: 'tsel_50k', priceModal: 49500, priceJual: 51500, isBest: false }
      ]
    },
    {
      id: 'prod-byu-pulsa',
      name: 'by.U Pulsa',
      category: 'Pulsa',
      brand: 'BY.U',
      skuCode: 'byu_10k',
      description: 'Pulsa Reguler by.U',
      icon: 'phone_android',
      imageUrl: '',
      minPrice: 5500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'by.U Pulsa 5.000', sku: 'byu_5k', priceModal: 5200, priceJual: 6000, isBest: false },
        { name: 'by.U Pulsa 10.000', sku: 'byu_10k', priceModal: 10100, priceJual: 11000, isBest: true },
        { name: 'by.U Pulsa 25.000', sku: 'byu_25k', priceModal: 24900, priceJual: 26000, isBest: false },
        { name: 'by.U Pulsa 50.000', sku: 'byu_50k', priceModal: 49600, priceJual: 51500, isBest: false }
      ]
    },
    {
      id: 'prod-isat-pulsa',
      name: 'Indosat Pulsa',
      category: 'Pulsa',
      brand: 'INDOSAT',
      skuCode: 'isat_10k',
      description: 'Pulsa Reguler Indosat IM3',
      icon: 'phone_android',
      imageUrl: '',
      minPrice: 5500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'Indosat Pulsa 5.000', sku: 'isat_5k', priceModal: 5200, priceJual: 6000, isBest: false },
        { name: 'Indosat Pulsa 10.000', sku: 'isat_10k', priceModal: 10100, priceJual: 11000, isBest: true },
        { name: 'Indosat Pulsa 25.000', sku: 'isat_25k', priceModal: 24800, priceJual: 26000, isBest: false },
        { name: 'Indosat Pulsa 50.000', sku: 'isat_50k', priceModal: 49500, priceJual: 51500, isBest: false }
      ]
    },
    {
      id: 'prod-xl-pulsa',
      name: 'XL Pulsa',
      category: 'Pulsa',
      brand: 'XL',
      skuCode: 'xl_10k',
      description: 'Pulsa Reguler XL Axiata',
      icon: 'phone_android',
      imageUrl: '',
      minPrice: 5500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'XL Pulsa 5.000', sku: 'xl_5k', priceModal: 5250, priceJual: 6000, isBest: false },
        { name: 'XL Pulsa 10.000', sku: 'xl_10k', priceModal: 10150, priceJual: 11000, isBest: true },
        { name: 'XL Pulsa 25.000', sku: 'xl_25k', priceModal: 24900, priceJual: 26000, isBest: false },
        { name: 'XL Pulsa 50.000', sku: 'xl_50k', priceModal: 49600, priceJual: 51500, isBest: false }
      ]
    },
    {
      id: 'prod-tri-pulsa',
      name: 'Tri Pulsa',
      category: 'Pulsa',
      brand: 'TRI',
      skuCode: 'tri_10k',
      description: 'Pulsa Reguler Tri Three',
      icon: 'phone_android',
      imageUrl: '',
      minPrice: 5500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'Tri Pulsa 5.000', sku: 'tri_5k', priceModal: 5150, priceJual: 6000, isBest: false },
        { name: 'Tri Pulsa 10.000', sku: 'tri_10k', priceModal: 10050, priceJual: 11000, isBest: true },
        { name: 'Tri Pulsa 25.000', sku: 'tri_25k', priceModal: 24700, priceJual: 26000, isBest: false }
      ]
    },
    {
      id: 'prod-smart-pulsa',
      name: 'Smartfren Pulsa',
      category: 'Pulsa',
      brand: 'SMARTFREN',
      skuCode: 'smart_10k',
      description: 'Pulsa Reguler Smartfren',
      icon: 'phone_android',
      imageUrl: '',
      minPrice: 5500,
      isPopular: false,
      isActive: true,
      variants: [
        { name: 'Smartfren Pulsa 5.000', sku: 'smart_5k', priceModal: 5150, priceJual: 6000, isBest: false },
        { name: 'Smartfren Pulsa 10.000', sku: 'smart_10k', priceModal: 10050, priceJual: 11000, isBest: true },
        { name: 'Smartfren Pulsa 25.000', sku: 'smart_25k', priceModal: 24700, priceJual: 26000, isBest: false }
      ]
    },
    {
      id: 'prod-axis-pulsa',
      name: 'AXIS Pulsa',
      category: 'Pulsa',
      brand: 'AXIS',
      skuCode: 'axis_10k',
      description: 'Pulsa Reguler AXIS Instant',
      icon: 'phone_android',
      imageUrl: '',
      minPrice: 5500,
      isPopular: false,
      isActive: true,
      variants: [
        { name: 'Axis Pulsa 5.000', sku: 'ax5', priceModal: 5150, priceJual: 6150, isBest: false },
        { name: 'Axis Pulsa 10.000', sku: 'ax10', priceModal: 9927, priceJual: 10927, isBest: true }
      ]
    },
    {
      id: 'prod-tsel-data',
      name: 'Telkomsel Paket Data',
      category: 'Paket Data',
      brand: 'TELKOMSEL',
      skuCode: 'tsel_data_4gb',
      description: 'Kuota Internet OMG & Bulk Data',
      icon: 'wifi_tethering',
      imageUrl: '',
      minPrice: 12500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'Telkomsel Data 2.5 GB 3 Hari', sku: 'tsel_data_2gb', priceModal: 11500, priceJual: 12500, isBest: false },
        { name: 'Telkomsel Data OMG 4.5 GB 30 Hari', sku: 'tsel_data_4gb', priceModal: 28000, priceJual: 30000, isBest: true },
        { name: 'Telkomsel Data 10 GB 30 Hari', sku: 'tsel_data_10gb', priceModal: 52000, priceJual: 55000, isBest: false }
      ]
    },
    {
      id: 'prod-axis-data',
      name: 'AXIS Paket Data',
      category: 'Paket Data',
      brand: 'AXIS',
      skuCode: 'ax_aigo_1gb',
      description: 'Kuota Internet AIGO & Bronet',
      icon: 'wifi_tethering',
      imageUrl: '',
      minPrice: 7380,
      isPopular: false,
      isActive: true,
      variants: [
        { name: 'Aktivasi Voucher Axis 1GB 1Hari', sku: 'vax1', priceModal: 6380, priceJual: 7380, isBest: true },
        { name: 'Axis Data SS 2 GB 3 Hari', sku: 'axdss2', priceModal: 9630, priceJual: 10630, isBest: false },
        { name: 'Axis Data Jawa 2.5 GB 5 Hari', sku: 'axdj1', priceModal: 12723, priceJual: 13723, isBest: false }
      ]
    },
    {
      id: 'prod-pln',
      name: 'Token PLN Prabayar',
      category: 'PLN',
      brand: 'PLN',
      skuCode: 'pln_20k',
      description: 'Strum Listrik Prabayar Instant',
      icon: 'electric_bolt',
      imageUrl: '',
      minPrice: 20500,
      isPopular: true,
      isActive: true,
      variants: [
        { name: 'Token PLN Rp20.000', sku: 'pln_20k', priceModal: 20000, priceJual: 21500, isBest: true },
        { name: 'Token PLN Rp50.000', sku: 'pln_50k', priceModal: 50000, priceJual: 51500, isBest: false },
        { name: 'Token PLN Rp100.000', sku: 'pln_100k', priceModal: 100000, priceJual: 101500, isBest: false }
      ]
    }
  ];

  /**
   * Get all products from local storage, initialized with defaults if empty
   */
  const getAllProducts = () => {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PRODUCTS));
      return DEFAULT_PRODUCTS;
    }
    try {
      return JSON.parse(data);
    } catch (e) {
      console.error('Error parsing products from localStorage:', e);
      return DEFAULT_PRODUCTS;
    }
  };

  /**
   * Save products list to local storage
   */
  const saveProducts = (products) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
  };

  /**
   * FETCH DATA FROM GOOGLE APPS SCRIPT (GAS) GET API
   * Acts as Source of Truth for Products, Prices, SKUs, and Status
   */
  const fetchFromGas = async () => {
    const baseUrl = window.LapakkitaAPI ? window.LapakkitaAPI.getWebhookUrl() : 'https://script.google.com/macros/s/AKfycbxRgnDgrnXS_Gu2E1Gj7LYBG9tuBMdkTXWl-pJe0pfaPI_vjQXZ9HOXfksgBoru5zrALg/exec';
    const separator = baseUrl.includes('?') ? '&' : '?';
    const gasUrl = `${baseUrl}${separator}action=katalog`;
    
    console.log(`[ProductManager] Fetching live catalog from GAS API: ${gasUrl}`);

    try {
      const response = await fetch(gasUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) {
        throw new Error(`HTTP Error Status: ${response.status}`);
      }

      const json = await response.json();
      console.log('[ProductManager] GAS API Response Received:', json);

      if (json && (json.status === 'sukses' || json.status === 'SUCCESS' || Array.isArray(json.data))) {
        const rawItems = Array.isArray(json.data) ? json.data : (Array.isArray(json) ? json : []);

        if (rawItems.length > 0) {
          const processedProducts = processGasItemsToProducts(rawItems);
          saveProducts(processedProducts);
          return { success: true, isMock: false, products: processedProducts, rawCount: rawItems.length };
        }
      }

      throw new Error('Response JSON format from GAS API not matching schema');
    } catch (error) {
      console.warn('[ProductManager Warning] Unable to fetch live catalog from GAS. Using cached products.', error);
      return { success: false, isMock: true, products: getAllProducts(), error: error.message };
    }
  };

  /**
   * Process flat items from GAS API into structured products & variants
   * Separates 'Pulsa' and 'Paket Data' distinctly into different products
   */
  const processGasItemsToProducts = (items) => {
    const existingProducts = getAllProducts();
    const existingPopularSet = new Set(existingProducts.filter(p => p.isPopular).map(p => p.brand.toLowerCase()));

    // Group items by Category + Brand Key
    const brandGroups = {};

    items.forEach(item => {
      const categoryRaw = (item.kategori || item.category || '').trim();
      const catLower = categoryRaw.toLowerCase();
      const productName = (item.nama_produk || item.product_name || item.sku || '').trim();
      const prodNameLower = productName.toLowerCase();
      const sku = (item.sku || item.buyer_sku_code || 'sku_' + Date.now()).trim();

      // Intelligent Category Detection: Separate Pulsa vs Paket Data
      let category = 'Game';
      if (catLower.includes('game')) {
        category = 'Game';
      } else if (catLower.includes('pln') || catLower.includes('listrik')) {
        category = 'PLN';
      } else if (catLower.includes('wallet') || catLower.includes('money') || catLower.includes('emoney')) {
        category = 'E-Wallet';
      } else if (
        catLower.includes('data') || catLower.includes('kuota') || catLower.includes('internet') || catLower.includes('voucher data') || catLower.includes('perdana') ||
        prodNameLower.includes('data') || prodNameLower.includes('kuota') || prodNameLower.includes('gb') || prodNameLower.includes('aigo') || prodNameLower.includes('combo') || prodNameLower.includes('freedom') || prodNameLower.includes('bronet') || prodNameLower.includes('aktivasi')
      ) {
        category = 'Paket Data';
      } else if (catLower.includes('pulsa') || prodNameLower.includes('pulsa')) {
        category = 'Pulsa';
      } else {
        category = 'Pulsa';
      }

      const rawBrand = (item.brand || productName || 'BRAND').trim();
      let brandUpper = rawBrand.toUpperCase();

      // Dynamic brand normalization for all operators
      if (brandUpper.includes('BY.U') || brandUpper.includes('BYU')) brandUpper = 'BY.U';
      else if (brandUpper.includes('TELKOMSEL') || brandUpper.includes('TSEL') || brandUpper.includes('SIMPATI') || brandUpper.includes('AS')) brandUpper = 'TELKOMSEL';
      else if (brandUpper.includes('AXIS')) brandUpper = 'AXIS';
      else if (brandUpper.includes('INDOSAT') || brandUpper.includes('ISAT') || brandUpper.includes('IM3')) brandUpper = 'INDOSAT';
      else if (brandUpper.includes('XL')) brandUpper = 'XL';
      else if (brandUpper.includes('SMARTFREN') || brandUpper.includes('SMART')) brandUpper = 'SMARTFREN';
      else if (brandUpper.includes('TRI') || brandUpper.includes('THREE') || brandUpper === '3') brandUpper = 'TRI';

      const groupKey = `${category}_${brandUpper}`.toUpperCase();

      const hpp = typeof item.hpp === 'number' ? item.hpp : (parseInt(item.hpp) || 0);
      const hargaJual = typeof item.harga_jual === 'number' ? item.harga_jual : (parseInt(item.harga_jual) || hpp || 10000);
      const isActive = item.status !== 'Non-Aktif' && item.status !== 'nonaktif' && item.status !== 'OFF' && item.status !== false;

      // Dynamic Image/Logo from Spreadsheet Backend
      const imageUrl = String(item.imageUrl || item.image_url || item.logo || item.url_logo || '').trim();

      if (!brandGroups[groupKey]) {
        let icon = 'sports_esports';
        if (category === 'Pulsa') icon = 'phone_android';
        else if (category === 'Paket Data') icon = 'wifi_tethering';
        else if (category === 'PLN') icon = 'electric_bolt';
        else if (category === 'E-Wallet') icon = 'account_balance_wallet';

        // Formulate clean display title: e.g. "AXIS Pulsa" vs "AXIS Paket Data"
        let displayTitle = brandUpper;
        if (category === 'Pulsa' && !brandUpper.includes('PULSA')) {
          displayTitle = `${brandUpper} Pulsa`;
        } else if (category === 'Paket Data' && !brandUpper.includes('DATA') && !brandUpper.includes('KUOTA')) {
          displayTitle = `${brandUpper} Paket Data`;
        }

        brandGroups[groupKey] = {
          id: 'prod-' + groupKey.toLowerCase().replace(/[^a-z0-9]/g, '-'),
          name: displayTitle,
          category: category,
          brand: brandUpper,
          skuCode: sku,
          description: `${category} Top-Up Instant 24 Jam`,
          icon: icon,
          imageUrl: imageUrl,
          minPrice: hargaJual,
          isPopular: existingPopularSet.has(brandUpper.toLowerCase()),
          isActive: isActive,
          variants: []
        };
      }

      // Update minimum price and image if variant has image mapped
      if (hargaJual < brandGroups[groupKey].minPrice) {
        brandGroups[groupKey].minPrice = hargaJual;
      }
      if (!brandGroups[groupKey].imageUrl && imageUrl) {
        brandGroups[groupKey].imageUrl = imageUrl;
      }
      if (isActive) {
        brandGroups[groupKey].isActive = true;
      }

      const tipe = (item.tipe || item.type || item.jenis || 'Umum').trim();

      brandGroups[groupKey].variants.push({
        name: productName,
        sku: sku,
        priceModal: hpp,
        priceJual: hargaJual,
        tipe: tipe,
        isBest: brandGroups[groupKey].variants.length === 0
      });
    });

    const products = Object.values(brandGroups);
    return products;
  };

  /**
   * Get active products for storefront display
   */
  const getActiveProducts = (category = 'all', searchQuery = '') => {
    let products = getAllProducts().filter(p => p.isActive !== false);

    if (category && category !== 'all') {
      const catTarget = category.toLowerCase().trim();
      products = products.filter(p => (p.category || '').toLowerCase().trim() === catTarget);
    }

    if (searchQuery && searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase().trim();
      products = products.filter(p => 
        p.name.toLowerCase().includes(q) || 
        p.brand.toLowerCase().includes(q) || 
        p.category.toLowerCase().includes(q) ||
        p.skuCode.toLowerCase().includes(q)
      );
    }

    return products;
  };

  /**
   * Get popular products for home page banner
   */
  const getPopularProducts = () => {
    return getAllProducts().filter(p => p.isActive !== false && p.isPopular);
  };

  /**
   * Find product by brand or ID or name
   */
  const getProductByBrandOrId = (brandOrId) => {
    if (!brandOrId) return null;
    const products = getAllProducts();
    const target = brandOrId.toLowerCase();
    return products.find(p => p.id.toLowerCase() === target || p.brand.toLowerCase() === target || p.name.toLowerCase().includes(target));
  };

  /**
   * Save / Add new product
   */
  const addProduct = (productData) => {
    const products = getAllProducts();
    const skuCode = productData.skuCode || 'sku_' + Date.now();
    const logoUrl = String(productData.imageUrl || productData.logo || '').trim();

    const newProduct = {
      id: 'prod-' + Date.now(),
      name: productData.name || 'Produk Baru',
      category: productData.category || 'Game',
      brand: productData.brand || 'Custom',
      skuCode: skuCode,
      description: productData.description || 'Deskripsi Produk Digital',
      icon: productData.icon || 'view_in_ar',
      imageUrl: logoUrl,
      minPrice: productData.minPrice || 10000,
      isPopular: productData.isPopular || false,
      isActive: productData.isActive !== undefined ? productData.isActive : true,
      variants: productData.variants || [
        { name: productData.name, sku: skuCode, priceModal: productData.minPrice || 9000, priceJual: productData.minPrice || 10000, isBest: true }
      ]
    };
    products.unshift(newProduct);
    saveProducts(products);
    return newProduct;
  };

  /**
   * Update existing product
   */
  const updateProduct = (id, updatedFields) => {
    const products = getAllProducts();
    const index = products.findIndex(p => p.id === id);
    if (index !== -1) {
      products[index] = { ...products[index], ...updatedFields };
      saveProducts(products);
      return products[index];
    }
    return null;
  };

  /**
   * Toggle product active state
   */
  const toggleActive = (id) => {
    const products = getAllProducts();
    const product = products.find(p => p.id === id);
    if (product) {
      product.isActive = !product.isActive;
      saveProducts(products);
      return product.isActive;
    }
    return false;
  };

  /**
   * Toggle popular status
   */
  const togglePopular = (id) => {
    const products = getAllProducts();
    const product = products.find(p => p.id === id);
    if (product) {
      product.isPopular = !product.isPopular;
      saveProducts(products);
      return product.isPopular;
    }
    return false;
  };

  /**
   * Delete product by ID
   */
  const deleteProduct = (id) => {
    let products = getAllProducts();
    products = products.filter(p => p.id !== id);
    saveProducts(products);
  };

  /**
   * Reset products catalog back to initial defaults
   */
  const resetToDefault = () => {
    saveProducts(DEFAULT_PRODUCTS);
    return DEFAULT_PRODUCTS;
  };

  /**
   * Helper to render Product Thumbnail (Image URL or Icon fallback)
   */
  const renderProductThumbnailHtml = (product, isPopularBadge = false) => {
    const popularBadgeHtml = isPopularBadge ? '<span class="absolute top-2 right-2 bg-emerald-500 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full shadow-sm z-10">POPULER</span>' : '';
    const imageUrl = String((product && (product.imageUrl || product.logo)) || '').trim();

    if (imageUrl !== '') {
      return `
        <div class="w-full h-24 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-2 overflow-hidden relative group">
          ${popularBadgeHtml}
          <img src="${imageUrl}" alt="${product.name}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.style.display='none'; this.nextElementSibling.style.display='flex';"/>
          <div class="w-full h-full items-center justify-center hidden">
            <span class="material-symbols-outlined text-4xl text-emerald-500">${(product && product.icon) || 'view_in_ar'}</span>
          </div>
        </div>
      `;
    }
    return `
      <div class="w-full h-24 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-2 overflow-hidden relative">
        ${popularBadgeHtml}
        <span class="material-symbols-outlined text-4xl text-emerald-500">${(product && product.icon) || 'view_in_ar'}</span>
      </div>
    `;
  };

  return {
    getAllProducts,
    getActiveProducts,
    getPopularProducts,
    getProductByBrandOrId,
    fetchFromGas,
    addProduct,
    updateProduct,
    toggleActive,
    togglePopular,
    deleteProduct,
    resetToDefault,
    renderProductThumbnailHtml
  };
})();

// Global exposure
window.ProductManager = ProductManager;
