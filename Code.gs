/**
 * ============================================================================
 * SISTEM PENCATATAN KEUANGAN: TELEGRAM BOT + META WA -> GOOGLE SHEETS
 * Fitur:
 * - Pisah Saldo TUNAI (Cash) & BANK (Transfer / QRIS / Non-Tunai)
 * - Laporan: saldo, hari ini, bulan ini, riwayat (lengkap dengan ID)
 * - Koreksi: hapus (transaksi terakhir / by ID) & edit by ID
 * ============================================================================
 */

// ==================== KONFIGURASI ====================
const CONFIG = {
  SHEET_TRANSAKSI: 'Transaksi',
  SHEET_RINGKASAN: 'Ringkasan',
  TIMEZONE: 'Asia/Jakarta',
  DEFAULT_AKUN: 'TUNAI', // Default jika tidak menulis 'cash' atau 'tf/bank'
  OWNER_NAME: 'NAMA_LENGKAP_SESUAI_REKENING', // Nama pemilik rekening untuk deteksi transfer MASUK vs KELUAR

  WEB_APP_URL: 'ISI_URL_WEB_APP_EXEC_ANDA',

  // --- JALUR UTAMA: TELEGRAM BOT ---
  TELEGRAM_BOT_TOKEN: 'ISI_TOKEN_BOT_TELEGRAM_ANDA',
  // API Key Gratis dari Google AI Studio (https://aistudio.google.com/apikey)
  // Diperlukan untuk fitur baca foto bukti QRIS / struk belanja otomatis:
  GEMINI_API_KEY: 'ISI_GEMINI_API_KEY_ANDA',
  GEMINI_MODEL: 'gemini-4-hydrogen',
  ALLOWED_TELEGRAM_IDS: [],

  // --- JALUR OPSIONAL: META WHATSAPP CLOUD API ---
  ALLOWED_NUMBERS: [],
  META_VERIFY_TOKEN: 'ISI_VERIFY_TOKEN_BEBAS_ANDA',
  META_PHONE_NUMBER_ID: '',
  META_ACCESS_TOKEN: '',
  META_GRAPH_VERSION: 'v21.0',
  META_AUTO_REPLY: false,

  AUTO_REPLY: true,

  // --- KEAMANAN LOGIN WEBSITE (SHA-256 + SALT) ---
  WEB_LOGIN_USER: 'admin',
  WEB_LOGIN_SALT: 'ganti_salt_unik_anda',
  WEB_LOGIN_PASSWORD_HASH: 'cbf10df19c769e256bc6cbba5f39782c2a3c66b74da721fd50f80991e3a29de8' // Default password: admin123,
};

// ==================== SETUP AWAL SHEET & WEBHOOK ====================
function setupSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let sheetTrx = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  if (!sheetTrx) {
    sheetTrx = ss.insertSheet(CONFIG.SHEET_TRANSAKSI);
  }

  if (sheetTrx.getLastRow() === 0) {
    const headers = [
      'ID',
      'Tanggal',
      'Waktu',
      'Pengirim',
      'Tipe',
      'Kategori',
      'Keterangan',
      'Nominal',
      'Akun',
    ];
    sheetTrx.appendRow(headers);

    const headerRange = sheetTrx.getRange(1, 1, 1, headers.length);
    headerRange
      .setFontWeight('bold')
      .setBackground('#1f4e78')
      .setFontColor('#ffffff')
      .setHorizontalAlignment('center');

    sheetTrx.setFrozenRows(1);
    sheetTrx.setColumnWidth(1, 130);
    sheetTrx.setColumnWidth(2, 110);
    sheetTrx.setColumnWidth(3, 85);
    sheetTrx.setColumnWidth(4, 150);
    sheetTrx.setColumnWidth(5, 95);
    sheetTrx.setColumnWidth(6, 130);
    sheetTrx.setColumnWidth(7, 230);
    sheetTrx.setColumnWidth(8, 135);
    sheetTrx.setColumnWidth(9, 95);
  } else {
    ensureAkunColumn(sheetTrx);
  }

  let sheetSummary = ss.getSheetByName(CONFIG.SHEET_RINGKASAN);
  if (!sheetSummary) {
    sheetSummary = ss.insertSheet(CONFIG.SHEET_RINGKASAN);
  }

  // Hapus grafik lama sebelum rebuild dashboard
  const oldCharts = sheetSummary.getCharts();
  for (let c = 0; c < oldCharts.length; c++) {
    sheetSummary.removeChart(oldCharts[c]);
  }

  sheetSummary.clear();
  sheetSummary.setHiddenGridlines(true);

  const t = CONFIG.SHEET_TRANSAKSI;
  const maroon = '#6a1b4d';
  const navy = '#1f4e78';
  const currentMonth = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM');

  // Daftar pilihan bulan untuk dropdown interaktif (SEMUA + 6 bulan lalu s/d 12 bulan ke depan)
  const monthOptions = ['SEMUA'];
  const now = new Date();
  for (let m = -6; m <= 12; m++) {
    const d = new Date(now.getFullYear(), now.getMonth() + m, 1);
    monthOptions.push(Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM'));
  }

  // 1. Header & Dropdown Month (B1:B2) + Siklus Tgl (C1:C2) + Judul Besar (D1:I2)
  sheetSummary.getRange('B1').setValue('Month').setFontWeight('bold').setFontSize(10).setFontColor('#555555');
  const monthRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(monthOptions, true)
    .setAllowInvalid(true)
    .build();
  sheetSummary
    .getRange('B2')
    .setNumberFormat('@')
    .setValue(currentMonth)
    .setDataValidation(monthRule)
    .setFontWeight('bold')
    .setFontSize(11)
    .setHorizontalAlignment('center')
    .setBackground('#f3e5f5')
    .setBorder(true, true, true, true, false, false, maroon, SpreadsheetApp.BorderStyle.SOLID);

  sheetSummary.getRange('C1').setValue('Siklus Tgl').setFontWeight('bold').setFontSize(10).setFontColor('#555555');
  const cycleOptions = [];
  for (let d = 1; d <= 31; d++) {
    cycleOptions.push(String(d));
  }
  const cycleRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(cycleOptions, true)
    .setAllowInvalid(true)
    .build();
  sheetSummary
    .getRange('C2')
    .setValue(1)
    .setDataValidation(cycleRule)
    .setNumberFormat('0')
    .setFontWeight('bold')
    .setFontSize(11)
    .setHorizontalAlignment('center')
    .setBackground('#e0f2fe')
    .setBorder(true, true, true, true, false, false, navy, SpreadsheetApp.BorderStyle.SOLID);

  sheetSummary
    .getRange('D1:I2')
    .merge()
    .setValue('Monthly Budget Report')
    .setFontSize(22)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setFontColor('#1a1a1a');

  // Helper Start Date (K5) & End Date (K6) mendukung Siklus Tgl 1..31 (sama persis dengan Website)
  const baseMonthExpr = 'DATE(IF(ISNUMBER(B2),YEAR(B2),VALUE(LEFT(B2,4))),IF(ISNUMBER(B2),MONTH(B2),VALUE(RIGHT(B2,2))),1)';
  const prevMonthExpr = `EDATE(${baseMonthExpr},-1)`;
  sheetSummary
    .getRange('K5')
    .setFormula(`=IF(B2="SEMUA",DATE(2000,1,1),IF(N(C2)<=1,${baseMonthExpr},MIN(${prevMonthExpr}+N(C2)-1,EOMONTH(${prevMonthExpr},0))))`)
    .setFontColor('#ffffff');
  sheetSummary
    .getRange('K6')
    .setFormula(`=IF(B2="SEMUA",DATE(2099,12,31),IF(N(C2)<=1,EOMONTH($K$5,0),MIN(${baseMonthExpr}+N(C2)-1,EOMONTH(${baseMonthExpr},0))-1))`)
    .setFontColor('#ffffff');

  sheetSummary
    .getRange('B3:I3')
    .merge()
    .setFormula('=IF(B2="SEMUA","Menampilkan seluruh periode transaksi","Periode aktif: "&TEXT($K$5,"yyyy-mm-dd")&" s/d "&TEXT($K$6,"yyyy-mm-dd"))')
    .setFontSize(9)
    .setFontColor('#475569')
    .setHorizontalAlignment('left');

  // 2. Empat Kartu KPI Bulanan: Income | Saving | Expenses | Balance
  const startDt = '$K$5';
  const endDt = '$K$6';
  const sumByMonth = (tipe) =>
    `IF(B2="SEMUA",SUMIF(${t}!E:E,"${tipe}",${t}!H:H),SUMIFS(${t}!H:H,${t}!E:E,"${tipe}",${t}!B:B,">="&${startDt},${t}!B:B,"<="&${endDt}))`;

  const kpiCards = [
    {
      headerRange: 'B5:C5',
      valueRange: 'B6:C6',
      title: 'Income',
      formula: `=${sumByMonth('MASUK')}`,
    },
    {
      headerRange: 'D5:E5',
      valueRange: 'D6:E6',
      title: 'Saving / Invest',
      formula: `=${sumByMonth('INVEST')}-${sumByMonth('CAIR_INVEST')}`,
    },
    {
      headerRange: 'F5:G5',
      valueRange: 'F6:G6',
      title: 'Expenses',
      formula: `=${sumByMonth('KELUAR')}`,
    },
    {
      headerRange: 'H5:I5',
      valueRange: 'H6:I6',
      title: 'Balance',
      formula: '=B6-D6-F6',
    },
  ];

  for (let i = 0; i < kpiCards.length; i++) {
    const card = kpiCards[i];
    sheetSummary
      .getRange(card.headerRange)
      .merge()
      .setValue(card.title)
      .setBackground(maroon)
      .setFontColor('#ffffff')
      .setFontWeight('bold')
      .setFontSize(12)
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle')
      .setBorder(true, true, true, true, false, false, '#333333', SpreadsheetApp.BorderStyle.SOLID);

    sheetSummary
      .getRange(card.valueRange)
      .merge()
      .setFormula(card.formula)
      .setNumberFormat('"Rp "#,##0')
      .setFontSize(13)
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle')
      .setBackground('#ffffff')
      .setBorder(true, true, true, true, false, false, '#333333', SpreadsheetApp.BorderStyle.SOLID);
  }

  // 3. Bagian Kiri Bawah (B9:D15): Posisi Dompet & Kekayaan Real-Time (Keseluruhan)
  sheetSummary
    .getRange('B9:D9')
    .merge()
    .setValue('POSISI SALDO & KEKAYAAN (REAL-TIME)')
    .setBackground(navy)
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center');

  const walletRows = [
    ['Saldo Tunai (Cash)', `=(SUMIFS(${t}!H:H,${t}!E:E,"MASUK",${t}!I:I,"TUNAI")+SUMIFS(${t}!H:H,${t}!E:E,"MUTASI_MASUK",${t}!I:I,"TUNAI")+SUMIFS(${t}!H:H,${t}!E:E,"CAIR_INVEST",${t}!I:I,"TUNAI"))-(SUMIFS(${t}!H:H,${t}!E:E,"KELUAR",${t}!I:I,"TUNAI")+SUMIFS(${t}!H:H,${t}!E:E,"MUTASI_KELUAR",${t}!I:I,"TUNAI")+SUMIFS(${t}!H:H,${t}!E:E,"INVEST",${t}!I:I,"TUNAI"))`],
    ['Saldo Bank (Non-Tunai)', `=(SUMIFS(${t}!H:H,${t}!E:E,"MASUK",${t}!I:I,"BANK")+SUMIFS(${t}!H:H,${t}!E:E,"MUTASI_MASUK",${t}!I:I,"BANK")+SUMIFS(${t}!H:H,${t}!E:E,"CAIR_INVEST",${t}!I:I,"BANK"))-(SUMIFS(${t}!H:H,${t}!E:E,"KELUAR",${t}!I:I,"BANK")+SUMIFS(${t}!H:H,${t}!E:E,"MUTASI_KELUAR",${t}!I:I,"BANK")+SUMIFS(${t}!H:H,${t}!E:E,"INVEST",${t}!I:I,"BANK"))`],
    ['Total Saldo Kas', '=D10+D11'],
    ['Total Portofolio Investasi', `=SUMIF(${t}!E:E,"INVEST",${t}!H:H)-SUMIF(${t}!E:E,"CAIR_INVEST",${t}!H:H)`],
    ['Total Kekayaan (Kas + Invest)', '=D12+D13'],
    ['Total Transaksi Tercatat', `=COUNTA(${t}!A2:A)`],
  ];

  for (let r = 0; r < walletRows.length; r++) {
    const rowNum = 10 + r;
    sheetSummary.getRange(`B${rowNum}:C${rowNum}`).merge().setValue(walletRows[r][0]).setFontSize(10);
    sheetSummary
      .getRange(`D${rowNum}`)
      .setFormula(walletRows[r][1])
      .setFontSize(10)
      .setHorizontalAlignment('right')
      .setNumberFormat(r === 5 ? '#,##0' : '"Rp "#,##0');
  }
  sheetSummary.getRange('B10:D15').setBorder(true, true, true, true, true, true, '#d0d7de', SpreadsheetApp.BorderStyle.SOLID);
  sheetSummary.getRange('B12:D12').setFontWeight('bold').setBackground('#e8f5e9');
  sheetSummary.getRange('B14:D14').setFontWeight('bold').setBackground('#e3f2fd');

  // 4. Bagian Tengah Bawah (F9:G...): Pengeluaran per Kategori (Sesuai Bulan di B2)
  sheetSummary
    .getRange('F9:G9')
    .merge()
    .setValue('PENGELUARAN PER KATEGORI (BULAN TERPILIH)')
    .setBackground(maroon)
    .setFontColor('#ffffff')
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center');

  sheetSummary.getRange('F10:G10').setValues([['Kategori', 'Total']]).setFontWeight('bold').setBackground('#f5f5f5');
  sheetSummary
    .getRange('F11')
    .setFormula(`=IFERROR(UNIQUE(FILTER(${t}!F2:F, ${t}!E2:E="KELUAR")), "")`);

  for (let rowIdx = 11; rowIdx <= 60; rowIdx++) {
    const catFormula =
      `=IF(F${rowIdx}="","",IF(B2="SEMUA",` +
      `SUMIFS(${t}!H:H,${t}!E:E,"KELUAR",${t}!F:F,F${rowIdx}),` +
      `SUMIFS(${t}!H:H,${t}!E:E,"KELUAR",${t}!F:F,F${rowIdx},${t}!B:B,">="&${startDt},${t}!B:B,"<="&${endDt})))`;
    sheetSummary.getRange(`G${rowIdx}`).setFormula(catFormula).setNumberFormat('"Rp "#,##0');
  }
  sheetSummary.getRange('F10:G35').setBorder(true, true, true, true, true, true, '#e0e0e0', SpreadsheetApp.BorderStyle.SOLID);

  // 5. Data bantu tersembunyi untuk Grafik Ringkasan Bulanan (kolom K:L)
  sheetSummary.getRange('K1:L4').setValues([
    ['Komponen', 'Nilai'],
    ['Income', '=B6'],
    ['Saving', '=D6'],
    ['Expenses', '=F6'],
  ]);
  sheetSummary.getRange('K1:L4').setFontColor('#ffffff');

  // 6. Tambahkan Grafik Interaktif (otomatis ikut berubah saat Month di B2 diganti!)
  const barChart = sheetSummary
    .newChart()
    .setChartType(Charts.ChartType.COLUMN)
    .addRange(sheetSummary.getRange('K1:L4'))
    .setNumHeaders(1)
    .setPosition(17, 2, 0, 0)
    .setOption('title', 'Ringkasan Bulan Terpilih (Income vs Saving vs Expenses)')
    .setOption('legend', { position: 'none' })
    .setOption('colors', [maroon])
    .setOption('width', 440)
    .setOption('height', 260)
    .build();
  sheetSummary.insertChart(barChart);

  const pieChart = sheetSummary
    .newChart()
    .setChartType(Charts.ChartType.PIE)
    .addRange(sheetSummary.getRange('F10:G60'))
    .setNumHeaders(1)
    .setPosition(17, 6, 0, 0)
    .setOption('title', 'Proporsi Pengeluaran per Kategori')
    .setOption('pieHole', 0.4)
    .setOption('width', 420)
    .setOption('height', 260)
    .build();
  sheetSummary.insertChart(pieChart);

  // 7. Atur lebar kolom & tinggi baris agar proporsional
  sheetSummary.setColumnWidth(1, 24);
  sheetSummary.setColumnWidth(2, 115);
  sheetSummary.setColumnWidth(3, 115);
  sheetSummary.setColumnWidth(4, 125);
  sheetSummary.setColumnWidth(5, 115);
  sheetSummary.setColumnWidth(6, 150);
  sheetSummary.setColumnWidth(7, 130);
  sheetSummary.setColumnWidth(8, 115);
  sheetSummary.setColumnWidth(9, 115);
  sheetSummary.setRowHeight(1, 26);
  sheetSummary.setRowHeight(2, 34);
  sheetSummary.setRowHeight(5, 28);
  sheetSummary.setRowHeight(6, 34);
  Logger.log('Setup sheet selesai!');
}

function ensureAkunColumn(sheet) {
  const col9Header = String(sheet.getRange(1, 9).getValue() || '').trim();
  if (!col9Header) {
    sheet.getRange(1, 9)
      .setValue('Akun')
      .setFontWeight('bold')
      .setBackground('#1f4e78')
      .setFontColor('#ffffff')
      .setHorizontalAlignment('center');
    sheet.setColumnWidth(9, 95);
  }
}

function setupTelegramWebhook() {
  if (!CONFIG.TELEGRAM_BOT_TOKEN) {
    throw new Error('Isi TELEGRAM_BOT_TOKEN terlebih dahulu di bagian CONFIG!');
  }
  const webhookUrl = CONFIG.WEB_APP_URL;
  const apiUrl =
    `https://api.telegram.org/bot${CONFIG.TELEGRAM_BOT_TOKEN}/setWebhook` +
    `?url=${encodeURIComponent(webhookUrl)}&drop_pending_updates=true`;

  const res = UrlFetchApp.fetch(apiUrl, { muteHttpExceptions: true });
  Logger.log('Telegram Webhook: ' + res.getResponseCode() + ' ' + res.getContentText());
}

// ==================== WEBHOOK ENDPOINTS ====================
function doGet(e) {
  const params = (e && e.parameter) || {};

  if (params['hub.mode'] === 'subscribe') {
    if (params['hub.verify_token'] === CONFIG.META_VERIFY_TOKEN) {
      return ContentService.createTextOutput(params['hub.challenge'] || '').setMimeType(
        ContentService.MimeType.TEXT
      );
    }
    return ContentService.createTextOutput('Verify token mismatch').setMimeType(
      ContentService.MimeType.TEXT
    );
  }

  if (params.action === 'dashboard') {
    try {
      verifyWebSession(params.token);
    } catch (_) {
      return jsonResponse({ status: 'error', message: 'UNAUTHORIZED' });
    }
    const transactions = getAllTransactions();
    const summary = calculateSummary(transactions);
    return jsonResponse({
      status: 'ok',
      summary: summary,
      transactions: transactions,
      timestamp: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    });
  }

  if (params.page !== 'status') {
    try {
      return HtmlService.createHtmlOutputFromFile('index')
        .setTitle('Buku Keuangan — Monthly Budget Report')
        .addMetaTag('viewport', 'width=device-width, initial-scale=1')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    } catch (_) {
      // Fallback ke JSON status jika file HTML 'index' belum dibuat di Apps Script
    }
  }
  return ContentService.createTextOutput(
    JSON.stringify({
      status: 'ok',
      message: 'Webhook Pencatatan Keuangan (Telegram + Meta WA) aktif!',
      timestamp: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

// ==================== API & KEAMANAN SESI GOOGLE APPS SCRIPT HTML ====================
function sha256Hex(text) {
  const rawHash = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(text || ''),
    Utilities.Charset.UTF_8
  );
  return rawHash
    .map((b) => ('0' + ((b < 0 ? b + 256 : b).toString(16))).slice(-2))
    .join('');
}

function generatePasswordHash(plainPassword) {
  const hash = sha256Hex(CONFIG.WEB_LOGIN_SALT + String(plainPassword || ''));
  Logger.log('Password Hash: ' + hash);
  return hash;
}

function verifyWebSession(token) {
  const t = String(token || '').trim();
  if (!t) throw new Error('UNAUTHORIZED');
  const valid = CacheService.getScriptCache().get('web_sess_' + t);
  if (valid !== '1') throw new Error('UNAUTHORIZED');
  return true;
}

function loginWeb(username, password) {
  const u = String(username || '').trim();
  const pHash = sha256Hex(CONFIG.WEB_LOGIN_SALT + String(password || ''));
  if (u !== CONFIG.WEB_LOGIN_USER || pHash !== CONFIG.WEB_LOGIN_PASSWORD_HASH) {
    return { status: 'error', message: 'Username atau password salah.' };
  }
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('web_sess_' + token, '1', 21600);
  return { status: 'ok', token: token, user: u };
}

function logoutWeb(token) {
  const t = String(token || '').trim();
  if (t) CacheService.getScriptCache().remove('web_sess_' + t);
  return { status: 'ok' };
}

function getTrxVersion() {
  const cache = CacheService.getScriptCache();
  let v = cache.get('trx_version');
  if (!v) {
    v = String(Date.now());
    cache.put('trx_version', v, 21600);
  }
  return v;
}

function bumpTrxVersion() {
  CacheService.getScriptCache().put('trx_version', String(Date.now()), 21600);
}

function checkDataUpdate(token, clientVersion) {
  verifyWebSession(token);
  const current = getTrxVersion();
  return { changed: current !== String(clientVersion || ''), version: current };
}

function getDashboardData(token) {
  verifyWebSession(token);
  const transactions = getAllTransactions();
  return {
    status: 'ok',
    version: getTrxVersion(),
    summary: calculateSummary(transactions),
    transactions: transactions,
    timestamp: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
  };
}

function runWebCommand(cmd, token) {
  verifyWebSession(token);
  const replyText = handleCommand('Web Dashboard', String(cmd || ''));
  return { status: 'success', reply: replyText };
}

function askFinancialAdvisor(userMessage, monthFilter, history, token) {
  verifyWebSession(token);
  if (!CONFIG.GEMINI_API_KEY || CONFIG.GEMINI_API_KEY === 'ISI_GEMINI_API_KEY_ANDA') {
    return {
      status: 'error',
      reply: 'GEMINI_API_KEY belum diisi di Code.gs. Silakan isi terlebih dahulu agar Asisten AI aktif.',
    };
  }

  const question = String(userMessage || '').trim();
  if (!question) {
    return { status: 'error', reply: 'Pertanyaan tidak boleh kosong.' };
  }

  const allTransactions = getAllTransactions();
  const allSummary = calculateSummary(allTransactions);
  const activeMonth = monthFilter || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM');
  const monthList =
    activeMonth === 'SEMUA'
      ? allTransactions
      : allTransactions.filter((t) => (t.tanggal || '').startsWith(activeMonth));
  const mSummary = calculateSummary(monthList);

  const catOut = {};
  for (let i = 0; i < monthList.length; i++) {
    if (monthList[i].tipe === 'KELUAR') {
      const cat = monthList[i].kategori || 'Umum';
      catOut[cat] = (catOut[cat] || 0) + monthList[i].nominal;
    }
  }
  const topCats = Object.keys(catOut)
    .sort((a, b) => catOut[b] - catOut[a])
    .slice(0, 5)
    .map((k) => `${k}: ${formatRupiah(catOut[k])}`)
    .join(', ');

  const investRate = mSummary.masuk > 0 ? ((mSummary.totalInvest / mSummary.masuk) * 100).toFixed(1) : '0.0';
  const totalSaved = mSummary.masuk > 0 ? Math.max(0, mSummary.masuk - mSummary.keluar) : 0;
  const totalSaveRate = mSummary.masuk > 0 ? ((totalSaved / mSummary.masuk) * 100).toFixed(1) : '0.0';

  const recentTrx = allTransactions
    .slice(-10)
    .reverse()
    .map((t) => `- ${t.tanggal} | ${t.tipe} (${t.akun}) | ${t.kategori}: ${formatRupiah(t.nominal)} (${t.keterangan})`)
    .join('\n');

  const safeHistory = Array.isArray(history) ? history.slice(-6) : [];
  const historyText = safeHistory
    .map((h) => `${h.role === 'user' ? 'User' : 'Advisor'}: ${String(h.text || '').slice(0, 400)}`)
    .join('\n');

  const prompt =
    `Kamu adalah Asisten & Perencana Keuangan Pribadi yang ramah, cerdas, dan praktis untuk "${CONFIG.OWNER_NAME || 'Pemilik Buku Keuangan'}".\n` +
    `Jawab dalam Bahasa Indonesia yang santai namun profesional, langsung ke inti, dan gunakan angka nyata dari data di bawah ini.\n\n` +
    `=== RINGKASAN PERIODE (${activeMonth}) ===\n` +
    `- Pemasukan: ${formatRupiah(mSummary.masuk)}\n` +
    `- Tabungan / Investasi: ${formatRupiah(mSummary.totalInvest)} (${investRate}% dari pemasukan)\n` +
    `- Pengeluaran: ${formatRupiah(mSummary.keluar)}\n` +
    `- Sisa Cashflow Periode: ${formatRupiah(mSummary.masuk - mSummary.totalInvest - mSummary.keluar)}\n` +
    `- Total Potensi Saving Rate (Invest + Sisa Cashflow): ${totalSaveRate}%\n` +
    `- Top Pengeluaran: ${topCats || 'Belum ada pengeluaran'}\n\n` +
    `=== POSISI SALDO REAL-TIME (KESELURUHAN) ===\n` +
    `- Tunai (Cash): ${formatRupiah(allSummary.saldoTunai)}\n` +
    `- Bank (Non-Tunai): ${formatRupiah(allSummary.saldoBank)}\n` +
    `- Total Kas Tersedia: ${formatRupiah(allSummary.saldo)}\n` +
    `- Portofolio Investasi: ${formatRupiah(allSummary.totalInvest)}\n` +
    `- Total Kekayaan: ${formatRupiah(allSummary.totalKekayaan)}\n\n` +
    `=== 10 TRANSAKSI TERAKHIR ===\n${recentTrx || 'Belum ada transaksi'}\n\n` +
    (historyText ? `=== RIWAYAT DISKUSI ===\n${historyText}\n\n` : '') +
    `=== PERTANYAAN USER ===\n${question}\n\n` +
    `Berikan saran konkret, poin-poin rapi (maksimal 250 kata), dan bila relevan beri target persentase atau nominal Rupiah yang realistis.`;

  const parsedRes = callGeminiInteractions([{ type: 'text', text: prompt }], null);
  const replyText = findTextInGeminiResponse(parsedRes, '');
  if (!replyText) {
    throw new Error('Respons AI kosong. Keys: ' + Object.keys(parsedRes || {}).join(',') + ' | Out: ' + JSON.stringify((parsedRes && (parsedRes.outputs || parsedRes.output)) || parsedRes).slice(0, 350));
  }
  return { status: 'ok', reply: replyText };
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const payload = parseIncomingPayload(e);
    if (payload.ignored) {
      return HtmlService.createHtmlOutput('OK');
    }

    if (payload.source === 'telegram' && payload.updateId) {
      const cache = CacheService.getScriptCache();
      const cacheKey = 'tg_upd_' + payload.updateId;
      if (cache.get(cacheKey)) {
        return HtmlService.createHtmlOutput('OK');
      }
      cache.put(cacheKey, '1', 21600);
    }

    if (payload.source === 'telegram') {
      if (
        CONFIG.ALLOWED_TELEGRAM_IDS.length > 0 &&
        !CONFIG.ALLOWED_TELEGRAM_IDS.map(String).includes(String(payload.chatId))
      ) {
        return HtmlService.createHtmlOutput('OK');
      }
    } else if (payload.source === 'meta') {
      const senderPhone = normalizePhone(payload.sender);
      if (
        CONFIG.ALLOWED_NUMBERS.length > 0 &&
        !CONFIG.ALLOWED_NUMBERS.map(normalizePhone).includes(senderPhone)
      ) {
        return HtmlService.createHtmlOutput('OK');
      }
    }

    const senderLabel =
      payload.source === 'telegram'
        ? `${payload.senderName || 'TG'} (${payload.chatId})`
        : payload.source === 'web'
        ? 'Web Dashboard'
        : normalizePhone(payload.sender);

    if (payload.source === 'meta' && payload.messageId) {
      const cache = CacheService.getScriptCache();
      const metaKey = 'wa_msg_' + payload.messageId;
      if (cache.get(metaKey)) {
        return HtmlService.createHtmlOutput('OK');
      }
      cache.put(metaKey, '1', 21600);
    }

    let replyText = '';
    if (payload.isPhoto && payload.source === 'telegram') {
      replyText = processTelegramPhoto(senderLabel, payload.fileId, payload.caption || '');
    } else if (payload.isPhoto && payload.source === 'meta') {
      replyText = processMetaPhoto(senderLabel, payload.mediaId, payload.caption || '');
    } else {
      const message = (payload.message || '').trim();
      if (!message) {
        return HtmlService.createHtmlOutput('OK');
      }
      replyText = handleCommand(senderLabel, message);
    }

    try { lock.releaseLock(); } catch (_) {}

    if (CONFIG.AUTO_REPLY && replyText) {
      if (payload.source === 'telegram' && CONFIG.TELEGRAM_BOT_TOKEN && payload.chatId) {
        sendTelegramReply(payload.chatId, replyText);
      } else if (
        payload.source === 'meta' &&
        CONFIG.META_AUTO_REPLY &&
        CONFIG.META_PHONE_NUMBER_ID &&
        CONFIG.META_ACCESS_TOKEN
      ) {
        sendMetaWhatsAppReply(normalizePhone(payload.sender), replyText);
      }
    }

    if (payload.source === 'web') {
      return jsonResponse({ status: 'success', reply: replyText, summary: calculateSummary() });
    }
    return HtmlService.createHtmlOutput('OK');
  } catch (err) {
    Logger.log('Error doPost: ' + err.stack);
    return HtmlService.createHtmlOutput('OK');
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

// ==================== LOGIKA PARSING & PROSES ====================
function parseIncomingPayload(e) {
  let data = {};

  if (e && e.postData && e.postData.contents) {
    try {
      data = JSON.parse(e.postData.contents);
    } catch (_) {
      data = e.parameter || {};
    }
  } else if (e && e.parameter) {
    data = e.parameter;
  }

  if (typeof data.update_id !== 'undefined') {
    const msg = data.message || data.edited_message;
    if (!msg || !msg.chat) {
      return { ignored: true, source: 'telegram', reason: 'Update Telegram tanpa chat' };
    }
    const from = msg.from || {};
    const senderName =
      [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || 'Telegram';

    // Foto struk / bukti QRIS (atau dokumen gambar)
    if (Array.isArray(msg.photo) && msg.photo.length > 0) {
      const bestPhoto = msg.photo[msg.photo.length - 1];
      return {
        ignored: false,
        isPhoto: true,
        source: 'telegram',
        updateId: String(data.update_id),
        chatId: String(msg.chat.id),
        senderName: senderName,
        fileId: String(bestPhoto.file_id),
        caption: String(msg.caption || ''),
      };
    }

    if (msg.document && msg.document.mime_type && msg.document.mime_type.startsWith('image/')) {
      return {
        ignored: false,
        isPhoto: true,
        source: 'telegram',
        updateId: String(data.update_id),
        chatId: String(msg.chat.id),
        senderName: senderName,
        fileId: String(msg.document.file_id),
        caption: String(msg.caption || ''),
      };
    }

    if (!msg.text) {
      return { ignored: true, source: 'telegram', reason: 'Update Telegram non-teks/non-foto' };
    }

    return {
      ignored: false,
      isPhoto: false,
      source: 'telegram',
      updateId: String(data.update_id),
      chatId: String(msg.chat.id),
      senderName: senderName,
      message: String(msg.text),
    };
  }

  if (data.object === 'whatsapp_business_account' && Array.isArray(data.entry)) {
    const entry = data.entry[0] || {};
    const change = (entry.changes && entry.changes[0]) || {};
    const value = change.value || {};
    const messages = value.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return { ignored: true, source: 'meta', reason: 'Status webhook Meta (bukan pesan masuk)' };
    }

    const msgObj = messages[0];
    if (msgObj.type === 'image' && msgObj.image && msgObj.image.id) {
      return {
        ignored: false,
        isPhoto: true,
        source: 'meta',
        messageId: String(msgObj.id || ''),
        sender: String(msgObj.from || ''),
        mediaId: String(msgObj.image.id),
        caption: String(msgObj.image.caption || ''),
      };
    }

    if (msgObj.type !== 'text' || !msgObj.text || !msgObj.text.body) {
      return { ignored: true, source: 'meta', reason: 'Tipe pesan bukan teks/gambar: ' + msgObj.type };
    }

    return {
      ignored: false,
      isPhoto: false,
      source: 'meta',
      messageId: String(msgObj.id || ''),
      sender: String(msgObj.from || ''),
      message: String(msgObj.text.body || ''),
    };
  }

  // 3. Format request dari Web Dashboard
  if (data.source === 'web' && data.command) {
    return {
      ignored: false,
      isPhoto: false,
      source: 'web',
      message: String(data.command),
    };
  }

  return { ignored: true, source: 'unknown', reason: 'Format webhook tidak dikenal' };
}

function handleCommand(sender, message) {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  if (['/start', 'help', '/help', 'bantuan', 'menu', 'format'].includes(lower)) {
    return getHelpMessage();
  }

  if (['saldo', '/saldo', 'rekap', '/rekap', 'laporan', '/laporan', 'total'].includes(lower)) {
    return getSummaryMessage();
  }

  if (['hari ini', 'hariini', '/hariini', 'harian', 'today'].includes(lower)) {
    return getTodayReportMessage();
  }

  if (['minggu ini', 'mingguini', '/mingguini', 'mingguan', 'week'].includes(lower)) {
    return getWeekReportMessage(0);
  }

  if (['minggu lalu', 'minggulalu', '/minggulalu'].includes(lower)) {
    return getWeekReportMessage(-1);
  }

  if (['bulan ini', 'bulanini', '/bulanini', 'bulanan', 'month'].includes(lower)) {
    return getMonthReportMessage();
  }

  if (['riwayat', '/riwayat', 'terakhir', 'history', 'cek'].includes(lower)) {
    return getRecentTransactionsMessage(5);
  }

  if (['investasi', 'porto', 'portofolio', '/invest', '/porto', 'invest'].includes(lower)) {
    return getInvestReportMessage();
  }

  // Pencairan investasi: "cair invest 500rb bibit tf" / "jual invest 1jt emas" / "tarik invest 500rb"
  if (/^(?:cair|jual|tarik)\s+invest(?:asi)?\s+.+$/i.test(trimmed)) {
    const restText = trimmed.replace(/^(?:cair|jual|tarik)\s+invest(?:asi)?\s+/i, '');
    return handleCairInvestCommand(sender, restText);
  }

  if (['investasi', 'porto', 'portofolio', '/invest', '/porto', 'invest'].includes(lower)) {
    return getInvestReportMessage();
  }

  // Pencairan investasi: "cair invest 500rb bibit tf" / "jual invest 1jt emas" / "tarik invest 500rb"
  if (/^(?:cair|jual|tarik)\s+invest(?:asi)?\s+.+$/i.test(trimmed)) {
    const restText = trimmed.replace(/^(?:cair|jual|tarik)\s+invest(?:asi)?\s+/i, '');
    return handleCairInvestCommand(sender, restText);
  }

  // Perintah hapus transaksi: "hapus", "batal", "undo", atau "hapus TRX-261217..."
  if (/^(hapus|batal|undo)(\s+.+)?$/i.test(trimmed)) {
    const parts = trimmed.split(/\s+/);
    const targetId = parts[1] ? parts[1].toUpperCase() : null;
    return deleteTransactionCommand(targetId);
  }

  // Perintah Laporan Rentang Tanggal Custom:
  // Contoh: "report 27 des 2026-2 januari 2027", "report 01/12/2026 - 15/12/2026"
  if (/^(?:report|\/report|laporan|rekap)\s+.+$/i.test(trimmed)) {
    const rangeMatch = trimmed.match(/^(?:report|\/report|laporan|rekap)\s+(.+)$/i);
    if (rangeMatch) {
      return handleCustomReportCommand(rangeMatch[1]);
    }
  }

  // Perintah Tarik Tunai (Bank -> Tunai) atau Setor Tunai (Tunai -> Bank)
  // Contoh: "ambil 100 ribu ke bank cimb niaga", "tarik 200rb atm bca", "setor 500rb ke bank"
  if (/^(ambil|tarik|setor)(\s+tunai)?\s+.+$/i.test(trimmed)) {
    return handleMutasiCommand(sender, trimmed);
  }

  // Perintah edit transaksi: "edit TRX-261217... keluar 25000 sarapan tf"
  if (/^(edit|koreksi|ubah)\s+\S+\s+.+$/i.test(trimmed)) {
    const match = trimmed.match(/^(?:edit|koreksi|ubah)\s+(\S+)\s+(.+)$/i);
    if (match) {
      return editTransactionCommand(match[1].toUpperCase(), match[2]);
    }
  }

  const parsed = parseTransactionMessage(trimmed);
  if (!parsed) {
    return 'Format pesan tidak dikenali.\n\n' + getHelpMessage();
  }

  const trxId = saveTransaction(sender, parsed);
  const summary = calculateSummary();

  return (
    `*Transaksi Berhasil Dicatat!*\n` +
    `ID: \`${trxId}\`\n` +
    `Tipe: ${parsed.tipe} (${parsed.akun})\n` +
    `Kategori: ${parsed.kategori}\n` +
    `Keterangan: ${parsed.keterangan}\n` +
    `Nominal: ${formatRupiah(parsed.nominal)}\n\n` +
    `💵 Saldo Tunai: ${formatRupiah(summary.saldoTunai)}\n` +
    `🏦 Saldo Bank: ${formatRupiah(summary.saldoBank)}\n` +
    `📈 Total Investasi: ${formatRupiah(summary.totalInvest)}\n` +
    `💰 *Total Kas:* ${formatRupiah(summary.saldo)}`
  );
}

/**
 * Deteksi akun (TUNAI vs BANK) dari kata kunci di pesan,
 * lalu bersihkan kata kunci akun dari keterangan agar rapi.
 */
function extractAkunFromTokens(tokens, defaultAkun) {
  const bankKeywords = ['tf', 'transfer', 'tranfer', 'bank', 'qris', 'nontunai', 'bca', 'bri', 'bni', 'mandiri', 'cimb', 'seabank', 'debit'];
  const tunaiKeywords = ['cash', 'tunai', 'cas'];

  let detected = null;
  const cleaned = [];

  for (let i = 0; i < tokens.length; i++) {
    const cleanWord = tokens[i].toLowerCase().replace(/[()]/g, '');
    if (!detected && bankKeywords.includes(cleanWord)) {
      detected = 'BANK';
      continue;
    }
    if (!detected && tunaiKeywords.includes(cleanWord)) {
      detected = 'TUNAI';
      continue;
    }
    // Cek frasa "non tunai"
    if (
      !detected &&
      cleanWord === 'non' &&
      i + 1 < tokens.length &&
      tokens[i + 1].toLowerCase().replace(/[()]/g, '') === 'tunai'
    ) {
      detected = 'BANK';
      i++;
      continue;
    }
    cleaned.push(tokens[i]);
  }

  return {
    akun: detected || defaultAkun || CONFIG.DEFAULT_AKUN,
    cleanedTokens: cleaned,
  };
}

function normalizeNominalText(text) {
  return text
    .replace(/(\d+(?:[.,]\d+)?)\s*(ribu|rb)\b/gi, '$1rb')
    .replace(/(\d+(?:[.,]\d+)?)\s*(juta|jt)\b/gi, '$1jt')
    .replace(/(\d+(?:[.,]\d+)?)\s*k\b/gi, '$1k');
}

function handleMutasiCommand(sender, message) {
  const normalized = normalizeNominalText(message.trim());
  const tokens = normalized.split(/\s+/);
  const cmd = tokens[0].toLowerCase();
  const isSetor = cmd === 'setor';

  let idx = 1;
  if (tokens[1] && tokens[1].toLowerCase() === 'tunai') {
    idx = 2;
  }

  const nominal = tokens[idx] ? parseNominal(tokens[idx]) : 0;
  if (nominal <= 0) {
    return (
      `Format ${cmd} tidak valid.\n` +
      `Contoh: \`ambil 100 ribu ke bank cimb niaga\` atau \`setor 200rb ke bank bca\``
    );
  }

  const rawKet = tokens.slice(idx + 1).join(' ').replace(/^(ke|dari|di)\s+/i, '').trim();
  const dariAkun = isSetor ? 'TUNAI' : 'BANK';
  const keAkun = isSetor ? 'BANK' : 'TUNAI';
  const kategori = isSetor ? 'Setor Tunai' : 'Tarik Tunai';
  const keterangan = rawKet ? `${rawKet} (${dariAkun} -> ${keAkun})` : `${dariAkun} -> ${keAkun}`;

  const trxId = saveMutasiTransaction(sender, {
    kategori: kategori,
    keterangan: keterangan,
    nominal: nominal,
    dariAkun: dariAkun,
    keAkun: keAkun,
  });

  const summary = calculateSummary();
  return (
    `*${kategori} Berhasil Dicatat!*\n` +
    `ID: \`${trxId}\`\n` +
    `Perpindahan: ${dariAkun} ➡️ ${keAkun}\n` +
    `Keterangan: ${keterangan}\n` +
    `Nominal: ${formatRupiah(nominal)}\n\n` +
    `💵 Saldo Tunai: ${formatRupiah(summary.saldoTunai)}\n` +
    `🏦 Saldo Bank: ${formatRupiah(summary.saldoBank)}\n` +
    `💰 *Total Saldo:* ${formatRupiah(summary.saldo)}`
  );
}

function parseTransactionMessage(message) {
  const text = normalizeNominalText(message.trim());

  // Format 1: Pemisah '#' atau ',' -> KELUAR#Makan#25000#Nasi Goreng#TF
  const sep = text.includes('#') ? '#' : text.includes(',') ? ',' : null;
  if (sep) {
    const parts = text.split(sep).map((p) => p.trim());
    if (parts.length >= 3) {
      const tipe = normalizeType(parts[0]);
      const nominal = parseNominal(parts[2]);
      if (tipe && nominal > 0) {
        const restTokens = parts.slice(3).join(' ').split(/\s+/).filter(Boolean);
        const akunInfo = extractAkunFromTokens(restTokens, tipe === 'INVEST' ? 'BANK' : CONFIG.DEFAULT_AKUN);
        return {
          tipe: tipe,
          kategori: parts[1] || 'Umum',
          nominal: nominal,
          keterangan: akunInfo.cleanedTokens.join(' ') || parts[1] || '-',
          akun: akunInfo.akun,
        };
      }
    }
  }

  // Format 2: Spasi -> "keluar 20000 sarapan pagi cash" atau "keluar 20000 sarapan pagi tf"
  const tokens = text.split(/\s+/);
  if (tokens.length >= 2) {
    let tipe = normalizeType(tokens[0]);
    let nominalIndex = 1;

    if (!tipe && (tokens[0].startsWith('+') || tokens[0].startsWith('-'))) {
      tipe = tokens[0].startsWith('+') ? 'MASUK' : 'KELUAR';
      nominalIndex = 0;
    }

    if (tipe) {
      const rawNominal = tokens[nominalIndex].replace(/^[+-]/, '');
      const nominal = parseNominal(rawNominal);
      if (nominal > 0) {
        const rest = tokens.slice(nominalIndex + 1);
        const akunInfo = extractAkunFromTokens(rest, tipe === 'INVEST' ? 'BANK' : CONFIG.DEFAULT_AKUN);
        const clean = akunInfo.cleanedTokens;
        const kategori = clean[0] ? capitalize(clean[0]) : 'Umum';
        const keterangan = clean.length > 0 ? clean.join(' ') : '-';
        return {
          tipe: tipe,
          kategori: kategori,
          nominal: nominal,
          keterangan: keterangan,
          akun: akunInfo.akun,
        };
      }
    }
  }

  return null;
}

function normalizeType(str) {
  const s = (str || '').toLowerCase().trim();
  if (['masuk', 'pemasukan', 'in', 'income', 'debit', '+'].includes(s)) {
    return 'MASUK';
  }
  if (['keluar', 'pengeluaran', 'out', 'expense', 'kredit', '-'].includes(s)) {
    return 'KELUAR';
  }
  if (['invest', 'investasi', 'nabung'].includes(s)) {
    return 'INVEST';
  }
  return null;
}

function handleCairInvestCommand(sender, restText) {
  const parsed = parseTransactionMessage('invest ' + restText);
  if (!parsed) {
    return 'Format pencairan investasi salah.\nContoh: `cair invest 500rb bibit tf`';
  }
  parsed.tipe = 'CAIR_INVEST';
  const trxId = saveTransaction(sender, parsed);
  const summary = calculateSummary();
  return (
    `*Pencairan Investasi Dicatat!*\n` +
    `ID: \`${trxId}\`\n` +
    `Tipe: CAIR_INVEST (${parsed.akun})\n` +
    `Instrumen: ${parsed.keterangan}\n` +
    `Nominal: ${formatRupiah(parsed.nominal)}\n\n` +
    `💵 Saldo Tunai: ${formatRupiah(summary.saldoTunai)}\n` +
    `🏦 Saldo Bank: ${formatRupiah(summary.saldoBank)}\n` +
    `📈 Total Investasi: ${formatRupiah(summary.totalInvest)}\n` +
    `💰 *Total Kas:* ${formatRupiah(summary.saldo)}`
  );
}

function parseNominal(raw) {
  if (!raw) return 0;
  let str = String(raw).toLowerCase().replace(/rp/g, '').replace(/\s+/g, '');

  let multiplier = 1;
  if (str.endsWith('jt')) {
    multiplier = 1000000;
    str = str.slice(0, -2);
  } else if (str.endsWith('rb')) {
    multiplier = 1000;
    str = str.slice(0, -2);
  } else if (str.endsWith('k')) {
    multiplier = 1000;
    str = str.slice(0, -1);
  }

  if (multiplier === 1 || /^\d{1,3}([.,]\d{3})+$/.test(str)) {
    str = str.replace(/[.,]/g, '');
  } else {
    str = str.replace(',', '.');
  }

  const val = parseFloat(str);
  return isNaN(val) || val <= 0 ? 0 : Math.round(val * multiplier);
}

// ==================== OPERASI GOOGLE SHEETS (SIMPAN, HAPUS, EDIT) ====================
function saveTransaction(sender, trx) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  if (!sheet) {
    setupSheet();
    sheet = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  } else {
    ensureAkunColumn(sheet);
  }

  const now = new Date();
  const tanggal = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const waktu = Utilities.formatDate(now, CONFIG.TIMEZONE, 'HH:mm:ss');
  const trxId = 'TRX-' + Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyMMddHHmmss');

  sheet.appendRow([
    trxId,
    tanggal,
    waktu,
    sender || '-',
    trx.tipe,
    trx.kategori,
    trx.keterangan,
    trx.nominal,
    trx.akun || CONFIG.DEFAULT_AKUN,
  ]);

  const lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 8).setNumberFormat('"Rp "#,##0');
  bumpTrxVersion();

  return trxId;
}


function saveMutasiTransaction(sender, mutasi) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  if (!sheet) {
    setupSheet();
    sheet = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  } else {
    ensureAkunColumn(sheet);
  }

  const now = new Date();
  const tanggal = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const waktu = Utilities.formatDate(now, CONFIG.TIMEZONE, 'HH:mm:ss');
  const trxId = 'TRX-' + Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyMMddHHmmss');

  sheet.appendRow([
    trxId,
    tanggal,
    waktu,
    sender || '-',
    'MUTASI_KELUAR',
    mutasi.kategori,
    mutasi.keterangan,
    mutasi.nominal,
    mutasi.dariAkun,
  ]);
  sheet.getRange(sheet.getLastRow(), 8).setNumberFormat('"Rp "#,##0');

  sheet.appendRow([
    trxId,
    tanggal,
    waktu,
    sender || '-',
    'MUTASI_MASUK',
    mutasi.kategori,
    mutasi.keterangan,
    mutasi.nominal,
    mutasi.keAkun,
  ]);
  sheet.getRange(sheet.getLastRow(), 8).setNumberFormat('"Rp "#,##0');
  bumpTrxVersion();

  return trxId;
}
function deleteTransactionCommand(targetId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  if (!sheet || sheet.getLastRow() < 2) {
    return 'Belum ada transaksi yang bisa dihapus.';
  }

  const lastRow = sheet.getLastRow();
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const resolvedId = targetId || String(ids[ids.length - 1][0]).toUpperCase();
  const rowsToDelete = [];

  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]).toUpperCase() === resolvedId) {
      rowsToDelete.push(i + 2);
    }
  }

  if (rowsToDelete.length === 0) {
    return `Transaksi dengan ID \`${resolvedId}\` tidak ditemukan. Ketik \`riwayat\` untuk melihat ID transaksi.`;
  }

  const sampleRow = sheet.getRange(rowsToDelete[0], 1, 1, 9).getValues()[0];
  const deletedInfo = {
    id: String(sampleRow[0] || ''),
    tipe: String(sampleRow[4] || ''),
    kategori: String(sampleRow[5] || ''),
    keterangan: String(sampleRow[6] || ''),
    nominal: Number(sampleRow[7]) || 0,
    akun: String(sampleRow[8] || CONFIG.DEFAULT_AKUN),
  };

  for (let i = 0; i < rowsToDelete.length; i++) {
    sheet.deleteRow(rowsToDelete[i]);
  }
  bumpTrxVersion();
  const summary = calculateSummary();

  return (
    `*Transaksi Berhasil Dihapus!*\n` +
    `ID: \`${deletedInfo.id}\`\n` +
    `Detail: ${deletedInfo.tipe} (${deletedInfo.akun}) ${formatRupiah(deletedInfo.nominal)} - ${deletedInfo.keterangan}\n\n` +
    `Saldo Tunai: ${formatRupiah(summary.saldoTunai)}\n` +
    `Saldo Bank: ${formatRupiah(summary.saldoBank)}\n` +
    `*Total Saldo:* ${formatRupiah(summary.saldo)}`
  );
}

function editTransactionCommand(targetId, newInputText) {
  const parsed = parseTransactionMessage(newInputText);
  if (!parsed) {
    return (
      `Format edit salah.\n` +
      `Contoh: \`edit ${targetId} keluar 25000 sarapan tf\``
    );
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  if (!sheet || sheet.getLastRow() < 2) {
    return 'Belum ada transaksi di sheet.';
  }

  const lastRow = sheet.getLastRow();
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let targetRow = -1;

  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]).toUpperCase() === targetId) {
      targetRow = i + 2;
      break;
    }
  }

  if (targetRow === -1) {
    return `Transaksi dengan ID \`${targetId}\` tidak ditemukan. Ketik \`riwayat\` untuk melihat ID.`;
  }

  ensureAkunColumn(sheet);
  sheet.getRange(targetRow, 5, 1, 5).setValues([
    [parsed.tipe, parsed.kategori, parsed.keterangan, parsed.nominal, parsed.akun],
  ]);
  sheet.getRange(targetRow, 8).setNumberFormat('"Rp "#,##0');
  bumpTrxVersion();

  const summary = calculateSummary();
  return (
    `*Transaksi Berhasil Diperbarui!*\n` +
    `ID: \`${targetId}\`\n` +
    `Baru: ${parsed.tipe} (${parsed.akun}) ${formatRupiah(parsed.nominal)} - ${parsed.keterangan}\n\n` +
    `Saldo Tunai: ${formatRupiah(summary.saldoTunai)}\n` +
    `Saldo Bank: ${formatRupiah(summary.saldoBank)}\n` +
    `*Total Saldo:* ${formatRupiah(summary.saldo)}`
  );
}

// ==================== LAPORAN ====================
function getAllTransactions() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET_TRANSAKSI);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).getValues();
  return values.map((row) => {
    const rawDate = row[1];
    const dateStr =
      rawDate instanceof Date
        ? Utilities.formatDate(rawDate, CONFIG.TIMEZONE, 'yyyy-MM-dd')
        : String(rawDate || '');
    const akunRaw = String(row[8] || '').toUpperCase().trim();
    return {
      id: String(row[0] || ''),
      tanggal: dateStr,
      waktu: String(row[2] || ''),
      pengirim: String(row[3] || ''),
      tipe: String(row[4] || '').toUpperCase(),
      kategori: String(row[5] || 'Umum'),
      keterangan: String(row[6] || '-'),
      nominal: Number(row[7]) || 0,
      akun: akunRaw === 'BANK' ? 'BANK' : 'TUNAI',
    };
  });
}

function calculateSummary(list) {
  const data = list || getAllTransactions();
  let masuk = 0;
  let keluar = 0;
  let investMasuk = 0;
  let investCair = 0;
  let tunaiMasuk = 0;
  let tunaiKeluar = 0;
  let bankMasuk = 0;
  let bankKeluar = 0;

  for (let i = 0; i < data.length; i++) {
    const t = data[i];
    if (t.tipe === 'MASUK') {
      masuk += t.nominal;
      if (t.akun === 'BANK') bankMasuk += t.nominal;
      else tunaiMasuk += t.nominal;
    } else if (t.tipe === 'KELUAR') {
      keluar += t.nominal;
      if (t.akun === 'BANK') bankKeluar += t.nominal;
      else tunaiKeluar += t.nominal;
    } else if (t.tipe === 'MUTASI_MASUK') {
      if (t.akun === 'BANK') bankMasuk += t.nominal;
      else tunaiMasuk += t.nominal;
    } else if (t.tipe === 'MUTASI_KELUAR') {
      if (t.akun === 'BANK') bankKeluar += t.nominal;
      else tunaiKeluar += t.nominal;
    } else if (t.tipe === 'INVEST') {
      investMasuk += t.nominal;
      if (t.akun === 'BANK') bankKeluar += t.nominal;
      else tunaiKeluar += t.nominal;
    } else if (t.tipe === 'CAIR_INVEST') {
      investCair += t.nominal;
      if (t.akun === 'BANK') bankMasuk += t.nominal;
      else tunaiMasuk += t.nominal;
    }
  }

  const saldoTunai = tunaiMasuk - tunaiKeluar;
  const saldoBank = bankMasuk - bankKeluar;
  const saldoKas = saldoTunai + saldoBank;
  const totalInvest = investMasuk - investCair;

  return {
    masuk: masuk,
    keluar: keluar,
    investPeriod: investMasuk,
    totalInvest: totalInvest,
    saldo: saldoKas,
    saldoTunai: saldoTunai,
    saldoBank: saldoBank,
    totalKekayaan: saldoKas + totalInvest,
    count: data.length,
  };
}

function getSummaryMessage() {
  const s = calculateSummary();
  return (
    `*RINGKASAN KEUANGAN (SEMUA)*\n` +
    `Pemasukan: ${formatRupiah(s.masuk)}\n` +
    `Pengeluaran: ${formatRupiah(s.keluar)}\n\n` +
    `💵 Saldo Tunai (Cash): *${formatRupiah(s.saldoTunai)}*\n` +
    `🏦 Saldo Bank (Non-Tunai): *${formatRupiah(s.saldoBank)}*\n` +
    `💰 Total Saldo Kas: *${formatRupiah(s.saldo)}*\n` +
    `📈 Total Investasi: *${formatRupiah(s.totalInvest)}*\n` +
    `💎 Total Kekayaan: *${formatRupiah(s.totalKekayaan)}*\n` +
    `Total Transaksi: ${s.count}`
  );
}

function getInvestReportMessage() {
  const all = getAllTransactions().filter((t) => t.tipe === 'INVEST' || t.tipe === 'CAIR_INVEST');
  const s = calculateSummary(all);

  if (all.length === 0) {
    return (
      'Belum ada catatan investasi.\n' +
      'Contoh: `invest 500rb bibit tf` atau `invest 1jt emas`'
    );
  }

  const perKategori = {};
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    const key = t.kategori || 'Investasi';
    const delta = t.tipe === 'INVEST' ? t.nominal : -t.nominal;
    perKategori[key] = (perKategori[key] || 0) + delta;
  }

  let text =
    `*PORTOFOLIO INVESTASI*\n` +
    `📈 Total Investasi Aktif: *${formatRupiah(s.totalInvest)}*\n` +
    `Jumlah Transaksi: ${all.length}\n\n` +
    `*Per Instrumen/Kategori:*\n`;

  const keys = Object.keys(perKategori).sort((a, b) => perKategori[b] - perKategori[a]);
  for (let i = 0; i < keys.length; i++) {
    text += `• ${keys[i]}: ${formatRupiah(perKategori[keys[i]])}\n`;
  }

  text += `\n*Riwayat Investasi Terakhir:*\n`;
  const startIdx = Math.max(0, all.length - 8);
  for (let i = all.length - 1; i >= startIdx; i--) {
    const t = all[i];
    const label = t.tipe === 'INVEST' ? '➕' : '➖(Cair)';
    text += `• ${t.tanggal} ${label} ${formatRupiah(t.nominal)} [${t.akun}] — ${t.keterangan}\n`;
  }

  return text.trim();
}

function getTodayReportMessage() {
  const todayStr = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const all = getAllTransactions().filter((t) => t.tanggal === todayStr);
  const s = calculateSummary(all);

  let text =
    `*LAPORAN HARI INI (${todayStr})*\n` +
    `Pemasukan: ${formatRupiah(s.masuk)}\n` +
    `Pengeluaran: ${formatRupiah(s.keluar)}\n` +
    `Transaksi: ${s.count}\n`;

  if (all.length > 0) {
    text += `\n*Rincian:*\n`;
    const limit = Math.min(all.length, 10);
    for (let i = 0; i < limit; i++) {
      const t = all[i];
      const tanda = t.tipe === 'MASUK' ? '+' : '-';
      text += `• [${t.akun}] ${tanda}${formatRupiah(t.nominal)} — ${t.keterangan}\n`;
    }
  }
  return text.trim();
}

function getWeekReportMessage(weekOffset) {
  const offset = weekOffset || 0;
  // Hitung hari dalam seminggu (0 = Minggu .. 6 = Sabtu) sesuai TIMEZONE
  const now = new Date();
  const todayParts = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd').split('-');
  const localMidnight = new Date(Number(todayParts[0]), Number(todayParts[1]) - 1, Number(todayParts[2]));
  const dayOfWeek = localMidnight.getDay(); // 0 = Minggu, 6 = Sabtu

  const startOfWeek = new Date(localMidnight);
  startOfWeek.setDate(localMidnight.getDate() - dayOfWeek + offset * 7);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);

  const startStr = Utilities.formatDate(startOfWeek, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const endStr = Utilities.formatDate(endOfWeek, CONFIG.TIMEZONE, 'yyyy-MM-dd');

  const all = getAllTransactions().filter((t) => t.tanggal >= startStr && t.tanggal <= endStr);
  const s = calculateSummary(all);

  const kategoriKeluar = {};
  for (let i = 0; i < all.length; i++) {
    if (all[i].tipe === 'KELUAR') {
      const k = all[i].kategori || 'Umum';
      kategoriKeluar[k] = (kategoriKeluar[k] || 0) + all[i].nominal;
    }
  }

  const label = offset === 0 ? 'MINGGU INI' : 'MINGGU LALU';
  let text =
    `*LAPORAN ${label}*\n` +
    `Periode: ${startStr} (Min) s/d ${endStr} (Sab)\n` +
    `Pemasukan: ${formatRupiah(s.masuk)}\n` +
    `Pengeluaran: ${formatRupiah(s.keluar)}\n` +
    `Selisih: *${formatRupiah(s.saldo)}*\n` +
    `Transaksi: ${s.count}\n`;

  const keys = Object.keys(kategoriKeluar);
  if (keys.length > 0) {
    text += `\n*Pengeluaran per Kategori:*\n`;
    keys.sort((a, b) => kategoriKeluar[b] - kategoriKeluar[a]);
    for (let i = 0; i < keys.length; i++) {
      text += `• ${keys[i]}: ${formatRupiah(kategoriKeluar[keys[i]])}\n`;
    }
  }

  if (all.length > 0) {
    text += `\n*Rincian Transaksi:*\n`;
    const startIdx = Math.max(0, all.length - 15);
    for (let i = all.length - 1; i >= startIdx; i--) {
      const t = all[i];
      const tanda = t.tipe === 'MASUK' ? '+' : '-';
      text += `• ${t.tanggal} [${t.akun}] ${tanda}${formatRupiah(t.nominal)} — ${t.keterangan}\n`;
    }
    if (all.length > 15) {
      text += `_...dan ${all.length - 15} transaksi lainnya_\n`;
    }
  }

  return text.trim();
}
function getMonthReportMessage() {
  const monthPrefix = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM');
  const all = getAllTransactions().filter((t) => t.tanggal.startsWith(monthPrefix));
  const s = calculateSummary(all);

  const kategoriKeluar = {};
  for (let i = 0; i < all.length; i++) {
    if (all[i].tipe === 'KELUAR') {
      const k = all[i].kategori || 'Umum';
      kategoriKeluar[k] = (kategoriKeluar[k] || 0) + all[i].nominal;
    }
  }

  let text =
    `*LAPORAN BULAN INI (${monthPrefix})*\n` +
    `Pemasukan: ${formatRupiah(s.masuk)}\n` +
    `Pengeluaran: ${formatRupiah(s.keluar)}\n` +
    `Selisih: *${formatRupiah(s.saldo)}*\n` +
    `Transaksi: ${s.count}\n`;

  const keys = Object.keys(kategoriKeluar);
  if (keys.length > 0) {
    text += `\n*Pengeluaran per Kategori:*\n`;
    keys.sort((a, b) => kategoriKeluar[b] - kategoriKeluar[a]);
    for (let i = 0; i < keys.length; i++) {
      text += `• ${keys[i]}: ${formatRupiah(kategoriKeluar[keys[i]])}\n`;
    }
  }
  return text.trim();
}


function handleCustomReportCommand(rangeText) {
  const cleaned = rangeText.trim();
  const parts = cleaned
    .split(/\s*(?:\bs\/d\b|\bsd\b|\bsampai\b|\bto\b|\s+-\s+|(?<=\d{4})-(?=\d)|(?<=[a-zA-Z])-(?=\d))\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const nowYear = Number(Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy'));
  let startStr = '';
  let endStr = '';

  if (parts.length === 1) {
    startStr = parseFlexibleDate(parts[0], nowYear);
    endStr = startStr;
  } else if (parts.length >= 2) {
    // Jika tanggal akhir punya tahun eksplisit, pakai sebagai fallback tahun tanggal awal jika tanggal awal tanpa tahun
    endStr = parseFlexibleDate(parts[1], nowYear);
    const endYear = endStr ? Number(endStr.slice(0, 4)) : nowYear;
    startStr = parseFlexibleDate(parts[0], endYear);
  }

  if (!startStr || !endStr) {
    return (
      'Format tanggal tidak dikenali.\n' +
      'Contoh penggunaan:\n' +
      '• `report 27 des 2026 - 2 januari 2027`\n' +
      '• `report 27/12/2026 - 02/01/2027`\n' +
      '• `report 2026-12-27 - 2027-01-02`'
    );
  }

  if (startStr > endStr) {
    return `Tanggal awal (${startStr}) tidak boleh lebih besar dari tanggal akhir (${endStr}).`;
  }

  const allTransactions = getAllTransactions();
  const filtered = allTransactions.filter((t) => t.tanggal >= startStr && t.tanggal <= endStr);
  const periodSummary = calculateSummary(filtered);
  const totalSummary = calculateSummary(allTransactions);

  const kategoriKeluar = {};
  for (let i = 0; i < filtered.length; i++) {
    if (filtered[i].tipe === 'KELUAR') {
      const k = filtered[i].kategori || 'Umum';
      kategoriKeluar[k] = (kategoriKeluar[k] || 0) + filtered[i].nominal;
    }
  }

  let text =
    `*LAPORAN PERIODE*\n` +
    `Periode: ${startStr} s/d ${endStr}\n` +
    `Pemasukan Periode: ${formatRupiah(periodSummary.masuk)}\n` +
    `Pengeluaran Periode: ${formatRupiah(periodSummary.keluar)}\n` +
    `Selisih Periode: *${formatRupiah(periodSummary.saldo)}*\n` +
    `Transaksi: ${periodSummary.count}\n`;

  const keys = Object.keys(kategoriKeluar);
  if (keys.length > 0) {
    text += `\n*Pengeluaran per Kategori:*\n`;
    keys.sort((a, b) => kategoriKeluar[b] - kategoriKeluar[a]);
    for (let i = 0; i < keys.length; i++) {
      text += `• ${keys[i]}: ${formatRupiah(kategoriKeluar[keys[i]])}\n`;
    }
  }

  if (filtered.length > 0) {
    text += `\n*Rincian Transaksi:*\n`;
    const startIdx = Math.max(0, filtered.length - 20);
    for (let i = filtered.length - 1; i >= startIdx; i--) {
      const t = filtered[i];
      const tanda = t.tipe === 'MASUK' || t.tipe === 'MUTASI_MASUK' ? '+' : '-';
      text += `• ${t.tanggal} [${t.akun}] ${tanda}${formatRupiah(t.nominal)} — ${t.keterangan}\n`;
    }
    if (filtered.length > 20) {
      text += `_...dan ${filtered.length - 20} transaksi lainnya_\n`;
    }
  } else {
    text += `\n_Tidak ada transaksi pada rentang tanggal ini._\n`;
  }

  text +=
    `\n*Saldo Total Saat Ini (Keseluruhan):*\n` +
    `💵 Saldo Tunai (Cash): *${formatRupiah(totalSummary.saldoTunai)}*\n` +
    `🏦 Saldo Bank (Non-Tunai): *${formatRupiah(totalSummary.saldoBank)}*\n` +
    `💰 Total Saldo Kas: *${formatRupiah(totalSummary.saldo)}*\n` +
    `📈 Total Investasi: *${formatRupiah(totalSummary.totalInvest)}*\n` +
    `💎 Total Kekayaan: *${formatRupiah(totalSummary.totalKekayaan)}*`;

  return text.trim();
}

function parseFlexibleDate(str, defaultYear) {
  if (!str) return '';
  const s = str.trim().toLowerCase();

  // 1. Format YYYY-MM-DD atau YYYY/MM/DD
  let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
  if (m) {
    return formatYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // 2. Format DD/MM/YYYY atau DD-MM-YYYY
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (m) {
    return formatYmd(Number(m[3]), Number(m[2]), Number(m[1]));
  }

  // 3. Format DD MMM YYYY atau DD MMM (Indonesia & Inggris)
  m = s.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/);
  if (m) {
    const day = Number(m[1]);
    const monthMap = {
      jan: 1, januari: 1, january: 1,
      feb: 2, februari: 2, february: 2,
      mar: 3, maret: 3, march: 3,
      apr: 4, april: 4,
      mei: 5, may: 5,
      jun: 6, juni: 6, june: 6,
      jul: 7, juli: 7, july: 7,
      agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
      sep: 9, sept: 9, september: 9,
      okt: 10, oktober: 10, oct: 10, october: 10,
      nov: 11, november: 11,
      des: 12, desember: 12, dec: 12, december: 12,
    };
    const month = monthMap[m[2]];
    const year = m[3] ? Number(m[3]) : defaultYear;
    if (month && day >= 1 && day <= 31 && year >= 2000) {
      return formatYmd(year, month, day);
    }
  }

  return '';
}

function formatYmd(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return '';
  }
  const mm = month < 10 ? '0' + month : String(month);
  const dd = day < 10 ? '0' + day : String(day);
  return `${year}-${mm}-${dd}`;
}
function getRecentTransactionsMessage(limitCount) {
  const all = getAllTransactions();
  if (all.length === 0) {
    return 'Belum ada transaksi yang tercatat.';
  }

  const start = Math.max(0, all.length - (limitCount || 5));
  let text = `*${all.length - start} TRANSAKSI TERAKHIR*\n\n`;
  for (let i = all.length - 1; i >= start; i--) {
    const t = all[i];
    const tanda = t.tipe === 'MASUK' ? '+' : '-';
    text += `• \`${t.id}\`\n  [${t.akun}] ${tanda}${formatRupiah(t.nominal)} — ${t.keterangan} (${t.tanggal})\n`;
  }
  text += `\n_Ketik \`hapus\` untuk hapus terakhir, atau \`hapus ID\` / \`edit ID ...\`_`;
  return text.trim();
}

// ==================== BACA BUKTI QRIS / STRUK (GEMINI AI) ====================
function processTelegramPhoto(sender, fileId, caption) {
  try {
    const getFileUrl = `https://api.telegram.org/bot${CONFIG.TELEGRAM_BOT_TOKEN}/getFile?file_id=${encodeURIComponent(fileId)}`;
    const fileMeta = JSON.parse(UrlFetchApp.fetch(getFileUrl).getContentText());
    if (!fileMeta.ok || !fileMeta.result || !fileMeta.result.file_path) {
      return 'Gagal mengambil file gambar dari Telegram.';
    }

    const fileUrl = `https://api.telegram.org/file/bot${CONFIG.TELEGRAM_BOT_TOKEN}/${fileMeta.result.file_path}`;
    const blob = UrlFetchApp.fetch(fileUrl).getBlob();
    const base64Data = Utilities.base64Encode(blob.getBytes());
    const rawMime = blob.getContentType() || '';
    const filePathLower = fileMeta.result.file_path.toLowerCase();
    const mimeType = rawMime.startsWith('image/')
      ? rawMime
      : filePathLower.endsWith('.png')
      ? 'image/png'
      : 'image/jpeg';

    return processReceiptImage(sender, base64Data, mimeType, caption);
  } catch (err) {
    Logger.log('Error processTelegramPhoto: ' + err.stack);
    return 'Gagal memproses gambar: ' + err.message;
  }
}

function processMetaPhoto(sender, mediaId, caption) {
  try {
    const metaUrl = `https://graph.facebook.com/${CONFIG.META_GRAPH_VERSION}/${encodeURIComponent(mediaId)}`;
    const metaRes = UrlFetchApp.fetch(metaUrl, {
      headers: { Authorization: 'Bearer ' + CONFIG.META_ACCESS_TOKEN },
      muteHttpExceptions: true,
    });
    const mediaInfo = JSON.parse(metaRes.getContentText());
    if (!mediaInfo.url) {
      Logger.log('Meta media info gagal: ' + metaRes.getContentText());
      return 'Gagal mengambil URL gambar dari Meta.';
    }

    const imgRes = UrlFetchApp.fetch(mediaInfo.url, {
      headers: { Authorization: 'Bearer ' + CONFIG.META_ACCESS_TOKEN },
      muteHttpExceptions: true,
    });
    const blob = imgRes.getBlob();
    const base64Data = Utilities.base64Encode(blob.getBytes());
    const rawMime = mediaInfo.mime_type || blob.getContentType() || '';
    const mimeType = rawMime.startsWith('image/') ? rawMime : 'image/jpeg';

    return processReceiptImage(sender, base64Data, mimeType, caption);
  } catch (err) {
    Logger.log('Error processMetaPhoto: ' + err.stack);
    return 'Gagal memproses gambar WA: ' + err.message;
  }
}

function processReceiptImage(sender, base64Data, mimeType, caption) {
  if (!CONFIG.GEMINI_API_KEY) {
    return (
      'Fitur baca bukti QRIS belum aktif karena `GEMINI_API_KEY` belum diisi di `Code.gs`.\n\n' +
      'Cara aktifkan gratis (1 menit):\n' +
      '1. Buka https://aistudio.google.com/apikey -> Create API Key\n' +
      '2. Tempel ke `GEMINI_API_KEY` di `Code.gs` lalu Deploy New Version.'
    );
  }

  const extracted = extractReceiptWithGemini(base64Data, mimeType, caption);
  const parsedNominal = extracted ? Number(String(extracted.nominal || 0).replace(/[^\d]/g, '')) : 0;
  if (!extracted || !extracted.is_receipt || parsedNominal <= 0) {
    return (
      'Maaf, saya tidak menemukan nominal transaksi yang jelas pada gambar tersebut.\n' +
      'Pastikan foto bukti QRIS / struk terlihat jelas, atau catat manual (contoh: `keluar 25000 makan tf`).\n' +
      `Debug: ${JSON.stringify(extracted)}`
    );
  }

  const trx = {
    tipe: extracted.tipe === 'MASUK' ? 'MASUK' : 'KELUAR',
    kategori: capitalize(extracted.kategori || 'QRIS'),
    keterangan: extracted.keterangan || 'Pembayaran QRIS',
    nominal: parsedNominal,
    akun: extracted.akun === 'TUNAI' ? 'TUNAI' : 'BANK',
  };

  const trxId = saveTransaction(sender, trx);
  const summary = calculateSummary();

  return (
    `*Bukti QRIS / Struk Berhasil Dicatat!*\n` +
    `ID: \`${trxId}\`\n` +
    `Tipe: ${trx.tipe} (${trx.akun})\n` +
    `Kategori: ${trx.kategori}\n` +
    `Keterangan: ${trx.keterangan}\n` +
    `Nominal: ${formatRupiah(trx.nominal)}\n\n` +
    `💵 Saldo Tunai: ${formatRupiah(summary.saldoTunai)}\n` +
    `🏦 Saldo Bank: ${formatRupiah(summary.saldoBank)}\n` +
    `💰 *Total Saldo:* ${formatRupiah(summary.saldo)}\n\n` +
    `_Salah baca? Ketik \`hapus\` atau \`edit ${trxId} ...\`_`
  );
}
function findTextInGeminiResponse(node, requiredSubstring) {
  if (!node) return '';
  if (Array.isArray(node)) {
    for (let i = node.length - 1; i >= 0; i--) {
      const found = findTextInGeminiResponse(node[i], requiredSubstring);
      if (found) return found;
    }
    return '';
  }
  if (typeof node === 'object') {
    if (node.type === 'thought' || node.thought === true) return '';
    const textKeys = ['output_text', 'text', 'content', 'value'];
    for (let i = 0; i < textKeys.length; i++) {
      const v = node[textKeys[i]];
      if (typeof v === 'string') {
        const s = v.trim();
        if (s && (!requiredSubstring || s.includes(requiredSubstring))) return s;
      }
    }
    const skipKeys = ['id', 'status', 'model', 'role', 'type', 'object', 'usage', 'input', 'created_at', 'updated_at', 'mime_type', 'modality'];
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (skipKeys.includes(k)) continue;
      const val = node[k];
      if (val && typeof val === 'object') {
        const found = findTextInGeminiResponse(val, requiredSubstring);
        if (found) return found;
      }
    }
  }
  return '';
}

function callGeminiInteractions(inputContent, responseFormat) {
  const models = [
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3.8-flash',
    CONFIG.GEMINI_MODEL || 'gemini-4-hydrogen',
  ];

  let code = 0;
  let body = '';
  let lastErr = '';

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const url = 'https://generativelanguage.googleapis.com/v1beta/interactions';
    const headers = {
      'x-goog-api-key': CONFIG.GEMINI_API_KEY,
      'Api-Revision': '2026-05-20',
    };
    const payload = {
      model: model,
      input: inputContent,
    };
    if (responseFormat) {
      payload.response_format = responseFormat;
    }

    try {
      const res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: headers,
        payload: JSON.stringify(payload),
        muteHttpExceptions: true,
      });

      code = res.getResponseCode();
      body = res.getContentText();
      Logger.log(`Gemini (interactions/${model}) Status: ${code}`);

      if (code >= 200 && code < 300) {
        return JSON.parse(body);
      }

      try {
        const errObj = JSON.parse(body);
        lastErr = `HTTP ${code}: ${(errObj.error && errObj.error.message) || body.slice(0, 120)}`;
      } catch (_) {
        lastErr = `HTTP ${code}`;
      }
    } catch (fetchErr) {
      lastErr = fetchErr.message;
      Logger.log(`Gemini (interactions/${model}) Fetch Error: ${lastErr}`);
    }

    if (i < models.length - 1) {
      Utilities.sleep(800);
    }
  }

  throw new Error('Gemini API error (' + (lastErr || code) + ')');
}

function extractReceiptWithGemini(base64Data, mimeType, caption) {
  const ownerName = CONFIG.OWNER_NAME || 'Ignasius Andrian Oktaviano';
  const prompt =
    `Analisa gambar ini (bukti pembayaran QRIS, transfer bank, e-wallet, atau struk belanja). Pemilik buku keuangan ini bernama "${ownerName}". ` +
    (caption ? `Catatan tambahan dari user: "${caption}". ` : '') +
    'Kembalikan HANYA JSON valid dengan struktur:\n' +
    '{"is_receipt": boolean, "tipe": "KELUAR"|"MASUK", "nominal": number, "kategori": string, "keterangan": string, "akun": "BANK"|"TUNAI"}\n' +
    'Aturan PENTING:\n' +
    '- is_receipt: true jika gambar adalah bukti pembayaran/transfer/struk yang punya nominal uang.\n' +
    `- tipe: Perhatikan bagian "Dari/Transfer from/Pengirim" vs "Ke/Transfer to/Penerima":\n` +
    `  * Jika "${ownerName}" (atau singkatannya) ada di bagian "Ke / Transfer to / Penerima" -> WAJIB "MASUK".\n` +
    `  * Jika "${ownerName}" (atau singkatannya) ada di bagian "Dari / Transfer from / Pengirim" -> WAJIB "KELUAR".\n` +
    `  * Jika struk belanja/QRIS kasir tanpa nama pemilik -> "KELUAR".\n` +
    '- nominal: angka bulat total pembayaran dalam Rupiah (contoh 10000, tanpa titik/koma/Rp). Jangan ambil nomor referensi/rekening.\n' +
    '- kategori: 1 kata kategori singkat bahasa Indonesia (Makan, Minum, Belanja, Transport, Tagihan, Hiburan, Kesehatan, Transfer, atau Umum).\n' +
    `- keterangan: jika MASUK tulis nama pengirim + catatan (misal "Dari Yescitito Obed"); jika KELUAR tulis nama penerima/merchant + catatan (jangan tulis ulang nama ${ownerName}). Maks 6 kata.\n` +
    '- akun: "BANK" untuk QRIS, transfer bank, e-wallet (CIMB/SeaBank/BCA/Mandiri/BNI/BRI/GoPay/OVO/Dana/ShopeePay), atau debit; "TUNAI" hanya jika tertulis bayar cash/tunai.';

  const parsedRes = callGeminiInteractions(
    [
      { type: 'text', text: prompt },
      { type: 'image', data: base64Data, mime_type: mimeType },
    ],
    {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          is_receipt: { type: 'boolean' },
          tipe: { type: 'string' },
          nominal: { type: 'number' },
          kategori: { type: 'string' },
          keterangan: { type: 'string' },
          akun: { type: 'string' },
        },
        required: ['is_receipt', 'tipe', 'nominal', 'kategori', 'keterangan', 'akun'],
      },
    }
  );

  const textOut = findTextInGeminiResponse(parsedRes, 'is_receipt');
  if (!textOut) {
    throw new Error('Respons Gemini kosong');
  }
  const cleanJson = textOut.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const obj = JSON.parse(cleanJson);
  return Array.isArray(obj) ? obj[0] : obj;
}
// ==================== BALAS OTOMATIS & UTILITAS ====================
function sendTelegramReply(chatId, message) {
  try {
    const url = `https://api.telegram.org/bot${CONFIG.TELEGRAM_BOT_TOKEN}/sendMessage`;
    let res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'Markdown',
      }),
      muteHttpExceptions: true,
    });
    // Fallback ke plain text jika Markdown gagal (misal ada karakter '_' di pesan)
    if (res.getResponseCode() >= 400) {
      res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          chat_id: chatId,
          text: message,
        }),
        muteHttpExceptions: true,
      });
    }
    Logger.log('Telegram Reply Status: ' + res.getResponseCode() + ' ' + res.getContentText());
  } catch (err) {
    Logger.log('Gagal kirim balasan Telegram: ' + err.message);
  }
}

function sendMetaWhatsAppReply(target, message) {
  try {
    const url = `https://graph.facebook.com/${CONFIG.META_GRAPH_VERSION}/${CONFIG.META_PHONE_NUMBER_ID}/messages`;
    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + CONFIG.META_ACCESS_TOKEN },
      payload: JSON.stringify({
        messaging_product: 'whatsapp',
        to: target,
        type: 'text',
        text: { body: message },
      }),
      muteHttpExceptions: true,
    });
    Logger.log('Meta Reply Status: ' + res.getResponseCode() + ' ' + res.getContentText());
  } catch (err) {
    Logger.log('Gagal kirim balasan Meta WA: ' + err.message);
  }
}

function getHelpMessage() {
  return (
    `*PANDUAN BOT KEUANGAN*\n\n` +
    `*1. Input Transaksi (Tunai / Bank):*\n` +
    `• \`keluar 20000 sarapan pagi cash\` (Tunai)\n` +
    `• \`keluar 20000 sarapan pagi tf\` (Bank/Non-Tunai)\n` +
    `• \`masuk 500rb jualan cash\`\n` +
    `• \`masuk 5jt gaji transfer\`\n` +
    `• \`ambil 100 ribu ke bank cimb niaga\` (Tarik Tunai)\n` +
    `• \`setor 100 ribu ke bank bca\` (Setor Tunai)\n` +
    `• \`invest 500rb bibit tf\` (Catat Investasi)\n` +
    `• \`cair invest 500rb bibit tf\` (Cairkan ke Saldo)\n\n` +
    `*2. Cek Laporan:*\n` +
    `• \`saldo\` — Saldo Tunai, Bank & Total\n` +
    `• \`hari ini\` — Rincian transaksi hari ini\n` +
    `• \`minggu ini\` / \`minggu lalu\` — Rekap Minggu–Sabtu\n` +
    `• \`bulan ini\` — Rekap & kategori bulan ini\n` +
    `• \`report 27 des 2026 - 2 jan 2027\` — Laporan rentang tanggal\n` +
    `• \`riwayat\` — 5 transaksi terakhir + ID\n\n` +
    `*3. Hapus / Koreksi Jika Salah Tulis:*\n` +
    `• \`hapus\` — Hapus transaksi terakhir\n` +
    `• \`hapus TRX-...\` — Hapus berdasarkan ID\n` +
    `• \`edit TRX-... keluar 25000 makan tf\``
  );
}

function normalizePhone(phone) {
  let p = String(phone || '').replace(/\D/g, '');
  if (p.startsWith('0')) {
    p = '62' + p.slice(1);
  }
  return p;
}

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
