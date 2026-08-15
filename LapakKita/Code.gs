/**
 * LapakKita Backend Google Apps Script (Code.gs)
 * Integrated with Digiflazz Supplier API & Closed-Loop Wallet
 *
 * Spreadsheet Architecture:
 * - Sheet1 (Transaksi): [Timestamp, Ref ID, Customer No, SKU Code, Harga Modal, Harga Jual, Profit, Metode Pembayaran, Email, Status, SN / Note]
 * - Member            : [Timestamp, Nama, Email, Saldo]
 * - Mutasi            : [Timestamp, Email, Jenis, Nominal, Ref ID, Status, Keterangan]
 */

// ==========================================
// KONFIGURASI PENGATURAN AKUN DIGIFLAZZ
// ==========================================
const DIGIFLAZZ_USERNAME = "reyuhegv6aJg";
const DIGIFLAZZ_API_KEY  = "61c942d8-59a0-5f57-a415-5dfb45e0b90d";
const DIGIFLAZZ_URL      = "http://lapakkita.kesug.com/proxy.php";

const SHEET_TRANSAKSI = "Sheet1";
const SHEET_MEMBER    = "Member";
const SHEET_MUTASI    = "Mutasi";

const TX_HEADERS = ["Timestamp", "Ref ID", "Customer No", "SKU Code", "Harga Modal", "Harga Jual", "Profit", "Metode Pembayaran", "Email", "Status", "SN / Note"];

/**
 * Handle HTTP GET Requests
 * Actions supported:
 * - ?action=login&email=...&nama=...
 * - ?action=mutasi&email=...
 * - ?action=check_status&ref_id=...
 */
function doGet(e) {
  try {
    const params = e.parameter || {};
    const action = (params.action || '').toLowerCase();

    if (action === 'login') {
      return handleLogin(params);
    } else if (action === 'mutasi') {
      return handleGetMutasi(params);
    } else if (action === 'check_status' || action === 'status') {
      return handleCheckStatus(params);
    } else if (action === 'verify_admin_pin' || action === 'verify_pin' || action === 'check_pin') {
      return handleVerifyAdminPin(params);
    } else if (action === 'inquiry_pln' || action === 'inquirypln' || action === 'inquiry') {
      return responseJSON(inquiryPLNDigiflazz(params.customer_no || params.customerNo || params.customer_id));
    } else if (action === 'sync_katalog' || action === 'synckatalog' || action === 'sync_catalog') {
      return responseJSON(syncKatalogDigiflazz());
    } else if (action === 'webhook_qris' || action === 'qris_webhook' || action === 'webhook') {
      return handleQrisWebhook(params);
    } else if (action === 'katalog' || action === 'produk' || action === 'catalog' || action === 'get_katalog' || !action) {
      return handleGetKatalog(params);
    } else {
      return responseJSON({
        status: "sukses",
        message: "LapakKita API Webhook & Digiflazz Engine Aktif",
        serverTime: new Date().toISOString()
      });
    }
  } catch (err) {
    return responseJSON({ status: "gagal", message: err.toString() });
  }
}

/**
 * Handle HTTP POST Requests
 * Creates order, autodebits LapakPay balance, triggers Digiflazz API, handles auto-refund if failed, and logs transaction
 */
function doPost(e) {
  try {
    let contents = {};
    if (e && e.postData && e.postData.contents) {
      try {
        contents = JSON.parse(e.postData.contents);
      } catch (err) {
        contents = e.parameter || {};
      }
    } else if (e && e.parameter) {
      contents = e.parameter;
    }

    const action = contents.action || 'CREATE_ORDER';
    
    if (action === 'CREATE_TOPUP' || action === 'create_topup' || action === 'topup') {
      return handleCreateTopUp(contents);
    } else if (action === 'VERIFY_ADMIN_PIN' || action === 'verify_admin_pin' || action === 'verify_pin') {
      return handleVerifyAdminPin(contents);
    } else if (action === 'INQUIRY_PLN' || action === 'inquiry_pln' || action === 'inquirypln') {
      return responseJSON(inquiryPLNDigiflazz(contents.customer_no || contents.customerNo || contents.customer_id));
    } else if (action === 'SYNC_KATALOG' || action === 'sync_katalog' || action === 'synckatalog') {
      return responseJSON(syncKatalogDigiflazz());
    } else if (action === 'CREATE_ORDER' || action === 'create_order' || action === 'checkout') {
      return handleCreateOrder(contents);
    } else if (action === 'CHECK_STATUS' || action === 'check_status') {
      return handleCheckStatus(contents);
    } else if (action === 'webhook_digiflazz' || action === 'digiflazz_webhook' || (contents.data && (contents.data.ref_id || contents.data.rc))) {
      return handleDigiflazzWebhook(contents);
    } else {
      return handleCreateOrder(contents);
    }
  } catch (err) {
    return responseJSON({ status: "gagal", message: err.toString() });
  }
}

/**
 * Handle Top-Up Saldo LapakPay (QRIS Kode Unik)
 * 1. Generate ref_id TOPUP-XXXXXXXX
 * 2. Catat Mutasi "Pending" ke Sheet Mutasi: [Timestamp, Email, "TOPUP", Nominal, Ref ID, "Pending", "Top-Up Saldo via QRIS"]
 * 3. Catat Pesanan ke Sheet Transaksi (Sheet1) - 11 Kolom
 * 4. Return JSON response dengan status "sukses" & ref_id
 */
function handleCreateTopUp(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const txSheet = getOrCreateSheet(ss, SHEET_TRANSAKSI, TX_HEADERS);
  const mutasiSheet = getOrCreateSheet(ss, SHEET_MUTASI, ["Timestamp", "Email", "Jenis", "Nominal", "Ref ID", "Status", "Keterangan"]);

  const email = String(payload.email || payload.customer_no || payload.targetId || "").trim();
  const nominal = Number(payload.nominal || payload.harga_jual || payload.price || 0);
  const paymentMethod = String(payload.payment_method || payload.paymentMethod || "QRIS").toUpperCase();
  const refId = payload.ref_id || "TOPUP-" + Math.floor(10000000 + Math.random() * 90000000);
  const timestamp = new Date();

  if (!email) {
    return responseJSON({ status: "gagal", message: "Email user tidak boleh kosong" });
  }

  if (nominal <= 0) {
    return responseJSON({ status: "gagal", message: "Nominal Top-Up harus lebih besar dari 0" });
  }

  // 1. Record Pending Mutation to Sheet Mutasi
  mutasiSheet.appendRow([
    timestamp,
    email,
    "TOPUP",
    nominal,
    refId,
    "Pending",
    "Top-Up Saldo via QRIS"
  ]);
  Logger.log("Top-Up pending dicatat ke Sheet Mutasi untuk " + email + " sebesar Rp" + nominal + " (Ref ID: " + refId + ")");

  // 2. Record Pending Transaction to Sheet Transaksi (Sheet1) - 11 Kolom
  txSheet.appendRow([
    timestamp,
    refId,
    email,
    "TOPUP_LAPAKPAY",
    "-",
    "-",
    "-",
    paymentMethod,
    email,
    "Pending",
    "Menunggu Pembayaran QRIS Top-Up"
  ]);
  Logger.log("Transaksi Top-Up " + refId + " berhasil dicatat ke Sheet1");

  return responseJSON({
    status: "sukses",
    message: "Instruksi Top-Up QRIS berhasil dibuat",
    ref_id: refId,
    data: {
      ref_id: refId,
      email: email,
      nominal: nominal,
      payment_method: paymentMethod,
      status: "Pending",
      timestamp: timestamp.toISOString()
    }
  });
}

/**
 * SINGLE TRANSACTION FLOW DENGAN INTEGRASI DIGIFLAZZ:
 * 1. Deduct Balance from Member Sheet (Saldo LapakPay)
 * 2. Record Initial Mutation to Mutasi Sheet
 * 3. HTTP POST Request to Digiflazz API
 * 4. Supplier Validation: If Digiflazz Fails -> Auto Refund to Member Sheet & Record Refund Mutation
 * 5. Record Final Transaction to Transaksi Sheet (Sheet1) - 11 Kolom
 */
function handleCreateOrder(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const txSheet = getOrCreateSheet(ss, SHEET_TRANSAKSI, TX_HEADERS);
  const memberSheet = getOrCreateSheet(ss, SHEET_MEMBER, ["Timestamp", "Nama", "Email", "Saldo"]);
  const mutasiSheet = getOrCreateSheet(ss, SHEET_MUTASI, ["Timestamp", "Email", "Jenis", "Nominal", "Ref ID", "Status", "Keterangan"]);

  const customerNo = String(payload.customer_no || payload.targetId || "").trim();
  const skuCode = String(payload.sku_code || payload.skuCode || "").trim();
  const hargaJual = Number(payload.harga_jual || payload.price || 0);
  const paymentMethod = String(payload.payment_method || payload.paymentMethod || "LAPAKPAY").toUpperCase();
  const email = String(payload.email || "").trim();
  const refId = payload.ref_id || "LK-" + Math.floor(10000000 + Math.random() * 90000000);
  const timestamp = new Date();

  const isLapakPay = paymentMethod === "LAPAKPAY" || paymentMethod === "SALDO";
  let memberRowIndex = -1;
  let previousBalance = 0;

  // 1. DEDUCT BALANCE (Potong Saldo di Sheet Member jika LapakPay)
  if (isLapakPay && email) {
    memberRowIndex = findRowIndex(memberSheet, 3, email); // Kolom 3 adalah Email

    if (memberRowIndex > -1) {
      previousBalance = Number(memberSheet.getRange(memberRowIndex, 4).getValue() || 0); // Kolom 4 adalah Saldo
      
      if (previousBalance < hargaJual) {
        return responseJSON({
          status: "gagal",
          message: "Saldo LapakPay Anda tidak mencukupi untuk melakukan transaksi ini.",
          saldo: previousBalance,
          harga: hargaJual
        });
      }

      // Potong saldo aktif di Sheet Member
      const newBalance = previousBalance - hargaJual;
      memberSheet.getRange(memberRowIndex, 4).setValue(newBalance);
      Logger.log("Saldo user " + email + " berhasil dipotong sebesar Rp" + hargaJual + ". Saldo sisa: Rp" + newBalance);
    } else {
      return responseJSON({
        status: "gagal",
        message: "Akun Member dengan email " + email + " tidak ditemukan di database backend Sheet Member."
      });
    }

    // 2. RECORD MUTATION (Catat Mutasi Pembelian di Sheet Mutasi)
    mutasiSheet.appendRow([
      timestamp,
      email,
      "PEMBELIAN",
      hargaJual,
      refId,
      "Sukses",
      "Pembelian " + skuCode + " (" + customerNo + ")"
    ]);
  }

  // 3. TEMBAK API DIGIFLAZZ (HTTP POST Supplier Digiflazz)
  const dfResult = callDigiflazzApi(skuCode, customerNo, refId);
  Logger.log("Digiflazz Execution Result: " + JSON.stringify(dfResult));

  let finalStatus = dfResult.status; // "Sukses", "Proses", atau "Gagal"
  let finalSn = dfResult.sn || "";
  let finalMsg = dfResult.message || "";

  // 4. PENANGANAN TRANSAKSI GAGAL (AUTOMATIC REFUND)
  if (!dfResult.success && !dfResult.isPending) {
    finalStatus = "Gagal";

    // Kembalikan Saldo jika transaksi dikirim via LapakPay
    if (isLapakPay && email && memberRowIndex > -1) {
      const currentBal = Number(memberSheet.getRange(memberRowIndex, 4).getValue() || 0);
      const refundedBal = currentBal + hargaJual;
      memberSheet.getRange(memberRowIndex, 4).setValue(refundedBal);

      // Catat baris REFUND di Sheet Mutasi
      mutasiSheet.appendRow([
        new Date(),
        email,
        "REFUND",
        hargaJual,
        refId,
        "Sukses",
        "Refund Otomatis - Gagal Supplier Digiflazz (" + finalMsg + ")"
      ]);
      Logger.log("Refund otomatis sebesar Rp" + hargaJual + " berhasil dikembalikan ke saldo user " + email);
    }
  }

  // 5. SINKRONISASI SHEET TRANSAKSI (Sheet1) - 11 Kolom
  const hargaModal = (dfResult.raw && dfResult.raw.price) ? Number(dfResult.raw.price) : 0;
  const profit = hargaModal > 0 ? (hargaJual - hargaModal) : 0;

  txSheet.appendRow([
    timestamp,
    refId,
    customerNo,
    skuCode,
    hargaModal,
    hargaJual,
    profit,
    paymentMethod,
    email,
    finalStatus,
    finalSn || finalMsg
  ]);
  Logger.log("Baris transaksi " + refId + " berhasil disimpan ke Sheet1 dengan status: " + finalStatus);

  return responseJSON({
    status: (finalStatus === "Sukses" || finalStatus === "Proses") ? "sukses" : "gagal",
    message: finalMsg,
    data: {
      ref_id: refId,
      customer_no: customerNo,
      sku_code: skuCode,
      harga_jual: hargaJual,
      payment_method: paymentMethod,
      email: email,
      status: finalStatus,
      sn: finalSn,
      message: finalMsg
    }
  });
}

/**
 * HTTP POST Request ke Supplier Digiflazz API
 */
function callDigiflazzApi(skuCode, customerNo, refId) {
  // Jika credential belum diisi, gunakan mode simulasi yang valid
  if (!DIGIFLAZZ_USERNAME || DIGIFLAZZ_USERNAME === "YOUR_DIGIFLAZZ_USERNAME" || !DIGIFLAZZ_API_KEY || DIGIFLAZZ_API_KEY === "YOUR_DIGIFLAZZ_API_KEY") {
    Logger.log("Digiflazz credentials default. Running simulation response.");
    return {
      success: true,
      isPending: false,
      status: "Sukses",
      sn: "SN-DF-" + Math.floor(1000000000 + Math.random() * 9000000000),
      message: "Transaksi Sukses (Mode Simulasi Digiflazz)",
      rc: "00"
    };
  }

  const sign = generateDigiflazzSign(DIGIFLAZZ_USERNAME, DIGIFLAZZ_API_KEY, refId);
  const payload = {
    username: DIGIFLAZZ_USERNAME,
    buyer_sku_code: skuCode,
    customer_no: customerNo,
    ref_id: refId,
    sign: sign,
    testing: false
  };

  const options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  try {
    console.log("[Digiflazz Request] URL: " + DIGIFLAZZ_URL, payload);
    const res = UrlFetchApp.fetch(DIGIFLAZZ_URL, options);
    const json = JSON.parse(res.getContentText());
    console.log("[Digiflazz Response] Raw:", json);

    const dfData = (json && json.data) ? json.data : {};
    const dfStatus = String(dfData.status || "").toLowerCase();
    const dfRc = String(dfData.rc || "");
    const dfMessage = dfData.message || json.message || "";
    const dfSn = dfData.sn || "";

    const isSuccess = dfStatus === "sukses" || dfRc === "00";
    const isPending = dfStatus === "pending" || dfStatus === "proses" || dfRc === "03";

    return {
      success: isSuccess,
      isPending: isPending,
      status: isSuccess ? "Sukses" : (isPending ? "Proses" : "Gagal"),
      sn: dfSn,
      message: dfMessage || (isSuccess ? "Transaksi Sukses" : "Gagal dari Supplier"),
      rc: dfRc,
      raw: dfData
    };
  } catch (err) {
    console.error("[Digiflazz Exception] Error:", err.toString());
    return {
      success: false,
      isPending: false,
      status: "Gagal",
      sn: "",
      message: "Koneksi Supplier Gagal: " + err.toString(),
      rc: "99"
    };
  }
}

/**
 * Generate Signature MD5 untuk Digiflazz
 * Formula: md5(username + api_key + ref_id)
 */
function generateDigiflazzSign(username, apiKey, refId) {
  const rawString = username + apiKey + refId;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, rawString, Utilities.Charset.UTF_8);
  let sign = "";
  for (let i = 0; i < digest.length; i++) {
    let byteVal = digest[i];
    if (byteVal < 0) byteVal += 256;
    let byteHex = byteVal.toString(16);
    if (byteHex.length === 1) byteHex = "0" + byteHex;
    sign += byteHex;
  }
  return sign;
}

/**
 * Inquiry ID Pelanggan PLN Digiflazz
 * Endpoint: https://api.digiflazz.com/v1/inquiry-pln
 * Payload: username, customer_no, sign (MD5: username + apiKey + customerNo)
 *
 * @param {string} customerNo - Nomor Meter / ID Pelanggan PLN
 * @return {Object} Response Object berisi status, name, segment_power, message, & data
 */
function inquiryPLNDigiflazz(customerNo) {
  const no = String(customerNo || "").trim();
  if (!no) {
    return {
      status: "gagal",
      name: "",
      segment_power: "",
      message: "Nomor ID Pelanggan PLN / Meter tidak boleh kosong."
    };
  }

  // Jika credential Digiflazz default/belum dikonfigurasi, jalankan mode simulasi yang valid
  if (!DIGIFLAZZ_USERNAME || DIGIFLAZZ_USERNAME === "YOUR_DIGIFLAZZ_USERNAME" || !DIGIFLAZZ_API_KEY || DIGIFLAZZ_API_KEY === "YOUR_DIGIFLAZZ_API_KEY") {
    Logger.log("Digiflazz credentials default. Running PLN inquiry simulation.");
    return {
      status: "sukses",
      name: "SUGIARTO (SIMULASI)",
      segment_power: "R1M / 900 VA",
      message: "Inquiry PLN Sukses (Mode Simulasi)",
      data: {
        customer_no: no,
        name: "SUGIARTO (SIMULASI)",
        segment_power: "R1M / 900 VA",
        status: "SUKSES",
        message: "Inquiry PLN Sukses (Mode Simulasi)"
      }
    };
  }

  const sign = generateDigiflazzSign(DIGIFLAZZ_USERNAME, DIGIFLAZZ_API_KEY, no);
  const payload = {
    username: DIGIFLAZZ_USERNAME,
    customer_no: no,
    sign: sign
  };

  const options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const url = DIGIFLAZZ_URL + "?tipe=inquiry";

  try {
    Logger.log("[Digiflazz PLN Inquiry] Request to " + url + " Payload: " + JSON.stringify(payload));
    const res = UrlFetchApp.fetch(url, options);
    const resText = res.getContentText();
    Logger.log("[Digiflazz PLN Inquiry] Response Raw: " + resText);

    let json = {};
    try {
      json = JSON.parse(resText);
    } catch (e) {
      json = {};
    }

    const dfData = (json && json.data) ? json.data : {};
    const dfStatus = String(dfData.status || json.status || "").toLowerCase();
    const dfRc = String(dfData.rc || "");
    const message = dfData.message || json.message || dfData.note || "Gagal melakukan inquiry PLN";
    const name = dfData.name || dfData.customer_name || "";
    const segmentPower = dfData.segment_power || dfData.subscriber_segmentation || dfData.power || "";

    const isSuccess = (dfStatus === "sukses" || dfRc === "00" || (name && name.length > 0));

    if (isSuccess && name) {
      return {
        status: "sukses",
        name: name,
        segment_power: segmentPower,
        message: message || "Inquiry PLN Sukses",
        data: dfData
      };
    } else {
      return {
        status: "gagal",
        name: "",
        segment_power: "",
        message: message || "ID Pelanggan PLN tidak ditemukan / Gagal Inquiry",
        data: dfData
      };
    }
  } catch (err) {
    Logger.log("[Digiflazz PLN Inquiry Exception] Error: " + err.toString());
    return {
      status: "gagal",
      name: "",
      segment_power: "",
      message: "Gagal terhubung ke API Digiflazz: " + err.toString()
    };
  }
}

/**
 * Handle Login / Fetch & Sync Saldo Member
 */
function handleLogin(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const memberSheet = getOrCreateSheet(ss, SHEET_MEMBER, ["Timestamp", "Nama", "Email", "Saldo"]);

  const email = String(params.email || "").trim();
  const nama = params.nama || params.name || "User LapakKita";

  if (!email) {
    return responseJSON({ status: "gagal", message: "Email tidak boleh kosong" });
  }

  const rowIdx = findRowIndex(memberSheet, 3, email); // Kolom 3 adalah Email
  let saldo = 0;

  if (rowIdx > -1) {
    saldo = Number(memberSheet.getRange(rowIdx, 4).getValue() || 0); // Kolom 4 adalah Saldo
  } else {
    // Member baru: Daftarkan ke Sheet Member [Timestamp, Nama, Email, Saldo]
    saldo = 0;
    memberSheet.appendRow([new Date(), nama, email, saldo]);
  }

  return responseJSON({
    status: "sukses",
    data: {
      email: email,
      nama: nama,
      saldo: saldo
    }
  });
}

/**
 * Handle Fetch Riwayat Mutasi Saldo Member
 */
function handleGetMutasi(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const mutasiSheet = getOrCreateSheet(ss, SHEET_MUTASI, ["Timestamp", "Email", "Jenis", "Nominal", "Ref ID", "Status", "Keterangan"]);

  const email = String(params.email || "").trim();
  if (!email) {
    return responseJSON({ status: "gagal", message: "Email tidak boleh kosong", data: [] });
  }

  const rows = mutasiSheet.getDataRange().getValues();
  const list = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rowEmail = String(row[1] || '').trim();

    if (rowEmail.toLowerCase() === email.toLowerCase()) {
      list.unshift({
        timestamp: row[0] ? new Date(row[0]).toISOString() : new Date().toISOString(),
        email: row[1],
        jenis: row[2] || "MUTASI",
        nominal: Number(row[3] || 0),
        ref_id: row[4] || "",
        status: row[5] || "Sukses",
        keterangan: row[6] || (row[2] + " " + row[4])
      });
    }
  }

  return responseJSON({
    status: "sukses",
    data: list
  });
}

/**
 * Handle Check Transaction Status
 * Mapping Index 11 Kolom Sheet1:
 * row[0] = Timestamp
 * row[1] = Ref ID
 * row[2] = Customer No
 * row[3] = SKU Code
 * row[4] = Harga Modal
 * row[5] = Harga Jual
 * row[6] = Profit
 * row[7] = Metode Pembayaran
 * row[8] = Email
 * row[9] = Status
 * row[10] = SN / Note
 */
function handleCheckStatus(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const txSheet = getOrCreateSheet(ss, SHEET_TRANSAKSI, TX_HEADERS);

  const refId = String(params.ref_id || params.trxId || "").trim();
  if (!refId) {
    return responseJSON({ status: "gagal", message: "Ref ID tidak boleh kosong" });
  }

  const rowIdx = findRowIndex(txSheet, 2, refId); // Kolom 2 adalah Ref ID
  if (rowIdx > -1) {
    const row = txSheet.getRange(rowIdx, 1, 1, 11).getValues()[0];
    return responseJSON({
      status: "sukses",
      data: {
        timestamp: row[0],
        ref_id: row[1],
        customer_no: row[2],
        sku_code: row[3],
        harga_modal: row[4],
        harga_jual: row[5],
        profit: row[6],
        payment_method: row[7],
        email: row[8],
        status: row[9],
        sn: row[10] || "",
        message: row[10] || ""
      }
    });
  } else {
    return responseJSON({ status: "gagal", message: "Transaksi tidak ditemukan" });
  }
}

/**
 * Handle Webhook Konfirmasi Pembayaran QRIS dari MacroDroid (via HTTP GET)
 * Parameter: ?action=webhook_qris&nominal=10579
 */
function handleQrisWebhook(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const mutasiSheet = getOrCreateSheet(ss, SHEET_MUTASI, ["Timestamp", "Email", "Jenis", "Nominal", "Ref ID", "Status", "Keterangan"]);
  const memberSheet = getOrCreateSheet(ss, SHEET_MEMBER, ["Timestamp", "Nama", "Email", "Saldo"]);
  const txSheet = getOrCreateSheet(ss, SHEET_TRANSAKSI, TX_HEADERS);

  const nominal = Number(params.nominal || 0);

  if (!nominal || nominal <= 0) {
    return responseJSON({
      status: "gagal",
      message: "Parameter nominal tidak valid atau kosong"
    });
  }

  const mutasiRows = mutasiSheet.getDataRange().getValues();
  let foundIndex = -1;
  let targetEmail = "";
  let targetRefId = "";

  // Cari dari baris terbawah ke atas (bottom-to-top)
  for (let i = mutasiRows.length - 1; i >= 1; i--) {
    const row = mutasiRows[i];
    const jenis = String(row[2] || "").trim().toUpperCase();
    const rowNominal = Number(row[3] || 0);
    const status = String(row[5] || "").trim().toLowerCase();

    if (jenis === "TOPUP" && rowNominal === nominal && status === "pending") {
      foundIndex = i + 1; // 1-indexed row di Apps Script Sheet
      targetEmail = String(row[1] || "").trim();
      targetRefId = String(row[4] || "").trim();
      break;
    }
  }

  if (foundIndex > -1) {
    // a. Ubah status di kolom Status (kolom 6) pada Sheet Mutasi menjadi "Sukses"
    mutasiSheet.getRange(foundIndex, 6).setValue("Sukses");
    Logger.log("Status mutasi baris " + foundIndex + " diubah menjadi Sukses untuk nominal Rp" + nominal);

    // b. Email dari baris tersebut sudah disimpan di targetEmail

    // c. Buka Sheet Member, cari baris dengan Email tersebut, lalu tambahkan Saldo aktifnya (Saldo Lama + [nominal])
    if (targetEmail) {
      const memberRowIdx = findRowIndex(memberSheet, 3, targetEmail); // Kolom 3 adalah Email
      if (memberRowIdx > -1) {
        const currentSaldo = Number(memberSheet.getRange(memberRowIdx, 4).getValue() || 0); // Kolom 4 adalah Saldo
        const newSaldo = currentSaldo + nominal;
        memberSheet.getRange(memberRowIdx, 4).setValue(newSaldo);
        Logger.log("Saldo member " + targetEmail + " berhasil ditambah dari Rp" + currentSaldo + " menjadi Rp" + newSaldo);
      } else {
        Logger.log("Peringatan: Member dengan email " + targetEmail + " tidak ditemukan di Sheet Member");
      }
    }

    // d. Buka Sheet1 (Transaksi), cari baris dengan Ref ID / Nominal tersebut dan status "Pending", ubah jadi "Sukses"
    const txRows = txSheet.getDataRange().getValues();
    for (let j = txRows.length - 1; j >= 1; j--) {
      const txRow = txRows[j];
      const txRefId = String(txRow[1] || "").trim();
      const txStatus = String(txRow[9] || "").trim().toLowerCase(); // Status ada di index 9 (Kolom ke-10)

      const isMatch = (targetRefId && txRefId === targetRefId) || (txStatus === "pending" && (txRefId === targetRefId || String(txRow[8]).trim().toLowerCase() === targetEmail.toLowerCase()));
      if (isMatch && txStatus === "pending") {
        txSheet.getRange(j + 1, 10).setValue("Sukses"); // Kolom 10 adalah Status
        txSheet.getRange(j + 1, 11).setValue("Pembayaran QRIS Berhasil via Webhook"); // Kolom 11 adalah SN / Note
        Logger.log("Status transaksi " + txRefId + " di Sheet1 diubah menjadi Sukses");
        break;
      }
    }

    // e. Kembalikan response JSON sukses
    return responseJSON({
      status: "sukses",
      message: "Saldo " + targetEmail + " berhasil ditambah otomatis sebesar " + nominal
    });

  } else {
    // Jika TIDAK DITEMUKAN
    return responseJSON({
      status: "gagal",
      message: "Tiket pending dengan nominal " + nominal + " tidak ditemukan"
    });
  }
}

/**
 * Helper: Find Row Index by Column Value (1-indexed)
 */
function findRowIndex(sheet, colNum, searchValue) {
  const data = sheet.getDataRange().getValues();
  const searchStr = String(searchValue).trim().toLowerCase();
  for (let i = 1; i < data.length; i++) {
    const val = String(data[i][colNum - 1] || '').trim().toLowerCase();
    if (val === searchStr) {
      return i + 1;
    }
  }
  return -1;
}

/**
 * Helper: Get or Auto-create Sheet with Headers
 */
function getOrCreateSheet(ss, sheetName, headers) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    if (headers && headers.length > 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    }
  }
  return sheet;
}

/**
 * Helper: Format Output JSON Response
 */
function responseJSON(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

const SHEET_KATALOG = "Katalog";

/**
 * Handle Fetch Data Produk Katalog dari Sheet "Katalog"
 * Membaca SELURUH baris tanpa .slice() atau batasan baris manual.
 * Membaca kolom "URL Logo" (properti imageUrl & logo) dari database Spreadsheet.
 * Mengembalikan seluruh produk yang berstatus "Aktif".
 */
function handleGetKatalog(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const catalogSheet = getOrCreateSheet(ss, SHEET_KATALOG, ["SKU Code", "Brand", "Kategori", "Nama Produk", "Harga Jual", "HPP", "Status", "Tipe", "Keterangan", "URL Logo"]);

  const rows = catalogSheet.getDataRange().getValues();
  const list = [];

  if (rows.length > 1) {
    const headers = rows[0].map(h => String(h || '').trim().toLowerCase());
    
    let skuIdx = headers.findIndex(h => h.includes('sku'));
    let brandIdx = headers.findIndex(h => h.includes('brand') || h.includes('operator'));
    let katIdx = headers.findIndex(h => h.includes('kategori') || h.includes('category'));
    let nameIdx = headers.findIndex(h => h.includes('nama') || h.includes('produk') || h.includes('product'));
    let priceIdx = headers.findIndex(h => h.includes('harga') || h.includes('price') || h.includes('jual'));
    let hppIdx = headers.findIndex(h => h.includes('hpp') || h.includes('modal'));
    let statusIdx = headers.findIndex(h => h.includes('status'));
    let typeIdx = headers.findIndex(h => h.includes('tipe') || h.includes('type') || h.includes('jenis'));
    let descIdx = headers.findIndex(h => h.includes('ket') || h.includes('desc') || h.includes('note'));
    let logoIdx = headers.findIndex(h => h.includes('logo') || h.includes('url') || h.includes('gambar') || h.includes('image'));

    if (skuIdx === -1) skuIdx = 0;
    if (brandIdx === -1) brandIdx = 1;
    if (katIdx === -1) katIdx = 2;
    if (nameIdx === -1) nameIdx = (rows[0].length > 3 ? 3 : 1);
    if (priceIdx === -1) priceIdx = (rows[0].length > 4 ? 4 : 3);
    if (statusIdx === -1) statusIdx = (rows[0].length > 6 ? 6 : 4);
    if (logoIdx === -1 && rows[0].length >= 10) logoIdx = 9;

    // Membaca SELURUH baris (mulai indeks 1) tanpa .slice() atau batasan baris manual
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const skuVal = String(row[skuIdx] || '').trim();
      if (!skuVal) continue; // Skip baris kosong

      const statusVal = String(row[statusIdx] !== undefined ? row[statusIdx] : 'Aktif').trim();
      const statusLower = statusVal.toLowerCase();

      // Hanya kirim produk berstatus Aktif
      const isAktif = !statusVal || statusLower === 'aktif' || statusLower === 'active' || statusVal === '1' || statusLower === 'true';

      if (isAktif) {
        const logoUrlVal = logoIdx !== -1 ? String(row[logoIdx] || '').trim() : '';

        list.push({
          sku: skuVal,
          buyer_sku_code: skuVal,
          brand: String(row[brandIdx] || '').trim(),
          kategori: String(row[katIdx] || '').trim(),
          nama_produk: String(row[nameIdx] || row[brandIdx] || skuVal).trim(),
          harga_jual: Number(row[priceIdx] || 0),
          hpp: Number(hppIdx !== -1 ? row[hppIdx] : 0),
          status: 'Aktif',
          tipe: typeIdx !== -1 ? String(row[typeIdx] || 'Umum').trim() : 'Umum',
          keterangan: descIdx !== -1 ? String(row[descIdx] || '').trim() : '',
          imageUrl: logoUrlVal,
          logo: logoUrlVal
        });
      }
    }
  }

  return responseJSON({
    status: "sukses",
    data: list
  });
}

/**
 * Sinkronisasi Daftar Harga Produk Prepaid / Prabayar dari Digiflazz ke Sheet "Katalog"
 * Endpoint: https://api.digiflazz.com/v1/price-list
 * Parameters: cmd: "prepaid", username: DIGIFLAZZ_USERNAME, sign: md5(username + apiKey + "pricelist")
 *
 * Filter: Simpan HANYA produk dengan buyer_product_status: true dan seller_product_status: true
 * Update: Update HPP/Harga Modal jika SKU sudah ada tanpa menghapus/mengubah Harga Jual manual.
 *
 * @return {Object} Response status & statistik sinkronisasi
 */
function syncKatalogDigiflazz() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const catalogHeaders = ["SKU Code", "Brand", "Kategori", "Nama Produk", "Harga Jual", "HPP", "Status", "Tipe", "Keterangan", "URL Logo"];
  const catalogSheet = getOrCreateSheet(ss, SHEET_KATALOG, catalogHeaders);

  // 1. Persiapkan MD5 Sign: md5(username + apiKey + "pricelist")
  const sign = generateDigiflazzSign(DIGIFLAZZ_USERNAME, DIGIFLAZZ_API_KEY, "pricelist");
  const payload = {
    cmd: "prepaid",
    username: DIGIFLAZZ_USERNAME,
    sign: sign
  };

  const options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const url = DIGIFLAZZ_URL + "?tipe=katalog";
  let productList = [];

  // Jika credential Digiflazz default/belum dikonfigurasi, jalankan mode simulasi yang valid
  if (!DIGIFLAZZ_USERNAME || DIGIFLAZZ_USERNAME === "YOUR_DIGIFLAZZ_USERNAME" || !DIGIFLAZZ_API_KEY || DIGIFLAZZ_API_KEY === "YOUR_DIGIFLAZZ_API_KEY") {
    Logger.log("Digiflazz credentials default. Running catalog sync simulation.");
    productList = [
      { buyer_sku_code: "pln_20k", brand: "PLN", category: "PLN", product_name: "Token PLN Rp20.000", price: 20000, buyer_product_status: true, seller_product_status: true, type: "Umum", desc: "Token Listrik PLN 20k" },
      { buyer_sku_code: "pln_50k", brand: "PLN", category: "PLN", product_name: "Token PLN Rp50.000", price: 50000, buyer_product_status: true, seller_product_status: true, type: "Umum", desc: "Token Listrik PLN 50k" },
      { buyer_sku_code: "pln_100k", brand: "PLN", category: "PLN", product_name: "Token PLN Rp100.000", price: 100000, buyer_product_status: true, seller_product_status: true, type: "Umum", desc: "Token Listrik PLN 100k" },
      { buyer_sku_code: "mlbb_weekly_pass", brand: "Mobile Legends", category: "Games", product_name: "Weekly Diamond Pass MLBB", price: 26000, buyer_product_status: true, seller_product_status: true, type: "Membership", desc: "MLBB Weekly Diamond Pass" },
      { buyer_sku_code: "mlbb_86", brand: "Mobile Legends", category: "Games", product_name: "86 Diamonds MLBB", price: 20000, buyer_product_status: true, seller_product_status: true, type: "Diamond", desc: "86 Diamonds Mobile Legends" }
    ];
  } else {
    try {
      Logger.log("[Digiflazz Sync Katalog] Requesting price list to " + url);
      const res = UrlFetchApp.fetch(url, options);
      const resText = res.getContentText();
      const json = JSON.parse(resText);

      if (json && json.data && Array.isArray(json.data)) {
        productList = json.data;
      } else {
        return {
          status: "gagal",
          message: json.message || "Gagal menarik katalog harga dari Digiflazz"
        };
      }
    } catch (err) {
      Logger.log("[Digiflazz Sync Katalog Exception] " + err.toString());
      return {
        status: "gagal",
        message: "Gagal terhubung ke API Digiflazz: " + err.toString()
      };
    }
  }

  // 2. Filter HANYA produk dengan buyer_product_status: true dan seller_product_status: true
  const validProducts = productList.filter(item => {
    const buyerOk = item.buyer_product_status === true || String(item.buyer_product_status) === 'true' || item.buyer_product_status === 1;
    const sellerOk = item.seller_product_status === true || String(item.seller_product_status) === 'true' || item.seller_product_status === 1;
    return buyerOk && sellerOk && item.buyer_sku_code;
  });

  if (validProducts.length === 0) {
    return {
      status: "gagal",
      message: "Tidak ada produk aktif (buyer_product_status & seller_product_status = true) dari Digiflazz."
    };
  }

  // 3. Baca data eksis dari Sheet "Katalog" untuk mapping SKU
  const existingRows = catalogSheet.getDataRange().getValues();
  const skuMap = new Map(); // Key: uppercase SKU Code -> Value: { rowIndex, rowData }

  if (existingRows.length > 1) {
    const headers = existingRows[0].map(h => String(h || '').trim().toLowerCase());
    let skuIdx = headers.findIndex(h => h.includes('sku'));
    if (skuIdx === -1) skuIdx = 0;

    for (let i = 1; i < existingRows.length; i++) {
      const skuVal = String(existingRows[i][skuIdx] || '').trim().toUpperCase();
      if (skuVal) {
        skuMap.set(skuVal, {
          rowIndex: i + 1,
          rowData: existingRows[i]
        });
      }
    }
  }

  let updatedCount = 0;
  let addedCount = 0;

  // 4. Update / Tambahkan produk ke Sheet Katalog
  validProducts.forEach(prod => {
    const skuCode = String(prod.buyer_sku_code || '').trim();
    const skuUpper = skuCode.toUpperCase();
    const brand = String(prod.brand || prod.category || '').trim();
    const category = String(prod.category || prod.brand || '').trim();
    const productName = String(prod.product_name || prod.name || skuCode).trim();
    const hpp = Number(prod.price || 0);
    const type = String(prod.type || 'Umum').trim();
    const desc = String(prod.desc || '').trim();

    if (skuMap.has(skuUpper)) {
      // Update baris eksis: perbarui HPP & info, pertahankan Harga Jual & URL Logo yang sudah ada
      const existing = skuMap.get(skuUpper);
      const rIdx = existing.rowIndex;
      const rData = existing.rowData;

      const currentHargaJual = Number(rData[4] || 0);
      const currentLogo = String(rData[9] || '').trim();
      const currentStatus = String(rData[6] || 'Aktif').trim();

      // Jika Harga Jual belum di-set / 0, buat default markup 5% dari HPP
      const newHargaJual = currentHargaJual > 0 ? currentHargaJual : Math.ceil(hpp * 1.05);

      // Sheet columns: [SKU Code, Brand, Kategori, Nama Produk, Harga Jual, HPP, Status, Tipe, Keterangan, URL Logo]
      catalogSheet.getRange(rIdx, 1, 1, 10).setValues([[
        skuCode,
        brand,
        category,
        productName,
        newHargaJual,
        hpp,
        currentStatus || "Aktif",
        type,
        desc,
        currentLogo
      ]]);
      updatedCount++;
    } else {
      // Tambah baris baru jika SKU belum ada di Sheet
      const defaultHargaJual = Math.ceil(hpp * 1.05);
      catalogSheet.appendRow([
        skuCode,
        brand,
        category,
        productName,
        defaultHargaJual,
        hpp,
        "Aktif",
        type,
        desc,
        ""
      ]);
      addedCount++;
    }
  });

  Logger.log("Sinkronisasi Katalog Digiflazz Berhasil. Total: " + validProducts.length + " (Updated: " + updatedCount + ", Added: " + addedCount + ")");

  return {
    status: "sukses",
    message: "Berhasil menyinkronkan " + validProducts.length + " produk dari Digiflazz API.",
    data: {
      total_items: validProducts.length,
      updated_count: updatedCount,
      added_count: addedCount
    }
  };
}

const SHEET_CONFIG = "Config";

/**
 * Handle Verifikasi PIN Admin dari Sheet "Config"
 * Membaca Sheet "Config" dan mencari baris dengan Key "ADMIN_PIN"
 */
function handleVerifyAdminPin(params) {
  try {
    const inputPin = String(params.pin || params.admin_pin || '').trim();
    if (!inputPin) {
      return responseJSON({
        status: "gagal",
        valid: false,
        message: "PIN tidak boleh kosong"
      });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const configSheet = getOrCreateSheet(ss, SHEET_CONFIG, ["Key", "Value", "Keterangan"]);
    const rows = configSheet.getDataRange().getValues();

    let actualPin = "";
    let found = false;

    if (rows.length > 1) {
      const headers = rows[0].map(h => String(h || '').trim().toLowerCase());
      let keyIdx = headers.findIndex(h => h.includes('key') || h.includes('kunci') || h.includes('nama'));
      let valIdx = headers.findIndex(h => h.includes('val') || h.includes('nilai') || h.includes('isi'));

      if (keyIdx === -1) keyIdx = 0;
      if (valIdx === -1) valIdx = 1;

      for (let i = 1; i < rows.length; i++) {
        const key = String(rows[i][keyIdx] || '').trim().toUpperCase();
        if (key === 'ADMIN_PIN' || key === 'PIN_ADMIN' || key === 'ADMINPIN') {
          actualPin = String(rows[i][valIdx] || '').trim();
          found = true;
          break;
        }
      }
    }

    // Jika belum ada row ADMIN_PIN pada Sheet Config, buatkan default '123456'
    if (!found) {
      actualPin = "123456";
      configSheet.appendRow(["ADMIN_PIN", "123456", "PIN Keamanan Dashboard Admin"]);
    }

    if (inputPin === actualPin) {
      return responseJSON({
        status: "sukses",
        valid: true,
        message: "Verifikasi PIN Admin berhasil!"
      });
    } else {
      return responseJSON({
        status: "gagal",
        valid: false,
        message: "PIN Admin tidak valid. Periksa konfigurasi di Sheet Config."
      });
    }
  } catch (err) {
    return responseJSON({
      status: "gagal",
      valid: false,
      message: "Gagal memverifikasi PIN: " + err.toString()
    });
  }
}

/**
 * Handle Webhook Notification dari Digiflazz (HTTP POST)
 * Mendengarkan laporan callback real-time dari Digiflazz, memperbarui status di Sheet Transaksi,
 * dan memproses Refund Susulan (Late Refund) jika transaksi akhirnya Gagal.
 */
function handleDigiflazzWebhook(payload) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = getOrCreateSheet(ss, SHEET_TRANSAKSI, TX_HEADERS);
    const memberSheet = getOrCreateSheet(ss, SHEET_MEMBER, ["Timestamp", "Nama", "Email", "Saldo"]);
    const mutasiSheet = getOrCreateSheet(ss, SHEET_MUTASI, ["Timestamp", "Email", "Jenis", "Nominal", "Ref ID", "Status", "Keterangan"]);

    // 1. Tangkap object data dari Digiflazz: payload.data || payload
    const data = (payload && payload.data) ? payload.data : (payload || {});

    // 2. Ekstrak ref_id, status (lowercase), sn atau message
    const refId = String(data.ref_id || data.refId || "").trim();
    const rawStatus = String(data.status || "").trim().toLowerCase();
    const rc = String(data.rc || "").trim();
    const sn = String(data.sn || "").trim();
    const message = String(data.message || "").trim();
    const noteVal = sn || message;

    if (!refId) {
      return responseJSON({ status: "gagal", message: "Parameter ref_id tidak ditemukan di payload webhook" });
    }

    // Tentukan status akhir untuk Sheet Transaksi
    let finalStatus = "Proses";
    if (rawStatus === "sukses" || rc === "00") {
      finalStatus = "Sukses";
    } else if (rawStatus === "gagal" || rc === "02" || rc === "01" || rawStatus.includes("gagal") || rawStatus.includes("fail")) {
      finalStatus = "Gagal";
    } else if (rawStatus === "pending" || rawStatus === "proses" || rc === "03") {
      finalStatus = "Proses";
    }

    // 3. Gunakan findRowIndex untuk mencari baris di txSheet (Sheet1) berdasarkan ref_id (Kolom 2)
    const txRowIdx = findRowIndex(txSheet, 2, refId);

    if (txRowIdx > -1) {
      const txRowData = txSheet.getRange(txRowIdx, 1, 1, 11).getValues()[0];
      const previousStatus = String(txRowData[9] || "").trim(); // Kolom 10 (Status saat ini)
      const hargaJual = Number(txRowData[5] || 0); // Kolom 6 (Harga Jual)
      const paymentMethod = String(txRowData[7] || "").trim().toUpperCase(); // Kolom 8 (Metode Pembayaran)
      const email = String(txRowData[8] || "").trim(); // Kolom 9 (Email)

      // Update Kolom 10 (Status) & Kolom 11 (SN / Note)
      txSheet.getRange(txRowIdx, 10).setValue(finalStatus);
      if (noteVal) {
        txSheet.getRange(txRowIdx, 11).setValue(noteVal);
      }
      Logger.log("[Digiflazz Webhook] Baris " + txRowIdx + " (Ref ID: " + refId + ") diubah statusnya menjadi: " + finalStatus);

      // 4. Logika Refund Susulan (Late Refund) jika status berubah menjadi Gagal
      if (finalStatus === "Gagal" && previousStatus !== "Gagal") {
        const isLapakPay = paymentMethod === "LAPAKPAY" || paymentMethod === "SALDO";

        if (isLapakPay && email && hargaJual > 0) {
          const memberRowIdx = findRowIndex(memberSheet, 3, email); // Kolom 3 adalah Email di Sheet Member
          if (memberRowIdx > -1) {
            const currentBalance = Number(memberSheet.getRange(memberRowIdx, 4).getValue() || 0); // Kolom 4 (Saldo)
            const refundedBalance = currentBalance + hargaJual;
            memberSheet.getRange(memberRowIdx, 4).setValue(refundedBalance);
            Logger.log("[Digiflazz Webhook] Refund susulan sebesar Rp" + hargaJual + " berhasil dikembalikan ke saldo user " + email);

            // Catat pengembalian ke Sheet Mutasi dengan jenis "REFUND SUSULAN"
            mutasiSheet.appendRow([
              new Date(),
              email,
              "REFUND SUSULAN",
              hargaJual,
              refId,
              "Sukses",
              "Refund Susulan Webhook Digiflazz - Gagal Supplier (" + (noteVal || "Gagal") + ")"
            ]);
          } else {
            Logger.log("[Digiflazz Webhook] Peringatan: Email member " + email + " tidak ditemukan untuk refund susulan.");
          }
        }
      }

      return responseJSON({ status: "sukses", message: "Webhook processed" });
    } else {
      Logger.log("[Digiflazz Webhook] Transaksi dengan Ref ID " + refId + " tidak ditemukan di Sheet1");
      return responseJSON({ status: "gagal", message: "Ref ID " + refId + " tidak ditemukan di Sheet Transaksi" });
    }
  } catch (err) {
    Logger.log("[Digiflazz Webhook Exception] Error: " + err.toString());
    return responseJSON({ status: "gagal", message: "Gagal memproses webhook: " + err.toString() });
  }
}
