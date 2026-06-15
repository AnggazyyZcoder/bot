


"use strict";

// ═══════════════════════════════════════════════════════════════════════════
//  IMPORTS
// ═══════════════════════════════════════════════════════════════════════════
const { Telegraf, session } = require("telegraf");
const fs = require("fs");
const path = require("path");
const chalk = require("chalk");
const crypto = require("crypto");
const config = require("./config.js");
const nodemailer = require("nodemailer");
const Imap = require('imap');
const { simpleParser } = require('mailparser');


// Memory optimization - prevent memory leaks
let activeTimeouts = new Set();
let activeMessages = new Map();

// Function to clear timeouts and prevent memory leaks
function clearTimeoutSafe(timeoutId) {
    if (timeoutId && activeTimeouts.has(timeoutId)) {
        clearTimeout(timeoutId);
        activeTimeouts.delete(timeoutId);
    }
}

function addTimeout(callback, delay) {
    const timeoutId = setTimeout(() => {
        activeTimeouts.delete(timeoutId);
        callback();
    }, delay);
    activeTimeouts.add(timeoutId);
    return timeoutId;
}

// Library deteksi negara (semua negara support)
let parsePhoneNumber, countryEmoji;
try {
    parsePhoneNumber = require('libphonenumber-js').parsePhoneNumber;
} catch {
    parsePhoneNumber = null;
    console.log(chalk.yellow('[WARN] libphonenumber-js not installed. Run: npm install libphonenumber-js country-emoji'));
}
try {
    countryEmoji = require('country-emoji');
} catch {
    countryEmoji = null;
}

// ═══════════════════════════════════════════════════════════════════════════
//  CONSTANTS - CHANNEL & GROUP
// ═══════════════════════════════════════════════════════════════════════════
const REQUIRED_CHANNEL_ID = "-1002754399777";
const REQUIRED_CHANNEL_LINK = "https://t.me/anggazyy66x";
const REQUIRED_GROUP1_ID = "-1003953572287";
const REQUIRED_GROUP1_LINK = "https://t.me/checkbiobotwa";
const REQUIRED_GROUP2_ID = "-1003727603800";
const REQUIRED_GROUP2_LINK = "https://t.me/allmonitoringbotfixmerah";
const NOTIFICATION_GROUP_ID = "-1003727603800";

// Payment Configuration
const PAKASIR_URL = "https://app.pakasir.com/api";
const PAKASIR_API_KEY = "9tHW5B1be5xBJdP4WkMLTdfTMelSmUC9"; // Ganti dengan API key Anda
const PAKASIR_PROJECT = "anggazyy"; // Ganti dengan project ID Anda

// Plan Configuration
const PLAN_CONFIG = {
    "10limit": { limit: 10, price: 3500, label: "𝟭𝟬 𝗟𝗶𝗺𝗶𝘁" },
    "15limit": { limit: 15, price: 5000, label: "𝟭𝟱 𝗟𝗶𝗺𝗶𝘁" },
    "20limit": { limit: 20, price: 7500, label: "𝟮𝟬 𝗟𝗶𝗺𝗶𝘁" },
    "25limit": { limit: 25, price: 12000, label: "𝟮𝟱 𝗟𝗶𝗺𝗶𝘁" },
    "30limit": { limit: 30, price: 15000, label: "𝟯𝟬 𝗟𝗶𝗺𝗶𝘁" }
};

// Target emails for WhatsApp support
const TARGET_EMAILS = [
    "android@support.whatsapp.com",
    "support@whatsapp.com",
    "support@support.whatsapp.com",
    "smb@support.whatsapp.com",
    "smb_web@support.whatsapp.com",
    "accessibility@support.whatsapp.com",
    "businesscomplaints@support.whatsapp.com"
];

// Transaction storage
let pendingTransactions = new Map();
let transactionHistory = [];

// Maintenance mode state
let MAINTENANCE_MODE = false;

// ═══════════════════════════════════════════════════════════════════════════
//  SMTP DATABASE & SYSTEM
// ═══════════════════════════════════════════════════════════════════════════
const SMTP_FILE = "./smtp.json";
const USER_SMTP_FILE = "./user_smtp.json";
const REQUEST_STATS_FILE = "./request_stats.json";
const USER_LIMIT_FILE = "./user_limit.json";
const USER_METHOD_FILE = "./user_method.json";
const COUNTRY_STATS_FILE = "./country_stats.json";
const PREMIUM_USERS_FILE = "./premium_users.json";

const DEFAULT_SYSTEM_SMTP = [
    {"email": "skayywingss@gmail.com", "pass": "cqotvxfaynafyjtv"},
    {"email": "redfingstokk@gmail.com", "pass": "wuekceqtbzpfnsbj"},
    {"email": "redfingstok4@gmail.com", "pass": "vynxumargdvgpeso"},
    {"email": "redfingstok2@gmail.com", "pass": "ligqymdeoxvmzteh"},
    {"email": "redfingstok9@gmail.com", "pass": "zmbsyczdbeoemnso"},
    {"email": "redfingstok@gmail.com", "pass": "yfboszypcgjuhtqz"}
];

// Metode text yang tersedia
const METHODS = {
    'russian': {
        name: '𝗠𝗘𝗧𝗢𝗗𝗘 𝗩𝟭',
        code: 'russian',
        content: (number) => `Best wishes to the WhatsApp Team and Meta AI. I would like to ask if the team would be willing to take the time to review and answer questions raised by WhatsApp users. I really appreciate any response and help from the team.
${number}
        `
    },
    'arabic': {
        name: '𝗔𝗿𝗮𝗯𝗶𝗰',
        code: 'arabic',
        content: (number) => `
السلام عليكم ورحمة الله وبركاته

اسمي [Anggazyy] أود أن أستعرض المشاكل التي أواجهها

لقد حاولت التحقق من الرقم ولكن هناك نص "Login not available now" عندما أكون مالك الرقم، يرجى مراجعته على الفور. هذا هو رقمي
${number}

السلام عليكم ورحمة الله وبركاته، شكرا لكم.
        `
    },
    'indonesia': {
        name: '𝗜𝗻𝗱𝗼𝗻𝗲𝘀𝗶𝗮',
        code: 'indonesia',
        content: (number) => `
Halo Tim Dukungan WhatsApp,

Saya ingin meminta bantuan terkait akun saya. Saat mencoba masuk ke WhatsApp, saya menerima pemberitahuan bahwa login tidak tersedia sehingga proses verifikasi tidak dapat dilanjutkan.

Mohon dilakukan pengecekan terhadap nomor saya dan diinformasikan apabila terdapat kendala pada akun tersebut.

Nomor:
${number}

Terima kasih atas bantuannya.
        `
    },
    'german': {
        name: '𝗝𝗲𝗿𝗺𝗮𝗻',
        code: 'german',
        content: (number) => `
Hallo WhatsApp Support,

Beim Anmeldeversuch erscheint die Meldung "Login not available now". Die Telefonnummer gehört mir persönlich und ist aktiv.

Daher bitte ich Sie, den Status meiner Nummer zu überprüfen und sicherzustellen, dass sie ordnungsgemäß für die Anmeldung verwendet werden kann.

Telefonnummer:
${number}

Vielen Dank für Ihre Unterstützung.
        `
    },
    'france': {
        name: '𝗙𝗿𝗮𝗻𝗰𝗲',
        code: 'france',
        content: (number) => `
Bonjour l'équipe WhatsApp,

Depuis plusieurs tentatives de connexion, je reçois le message "Login not available now" et je ne peux pas accéder à mon compte.

Je souhaiterais connaître la raison de ce blocage temporaire et savoir si une action est nécessaire de ma part pour résoudre la situation.

Numéro :
${number}

Merci pour votre aide.
        `
    },
    'random': {
        name: '𝗥𝗮𝗻𝗱𝗼𝗺',
        code: 'random',
        content: null
    }
};

// Email content for business verification
function getBusinessEmailContent(number) {
    return `Please check my phone number because i can't login without "Login Not Available Right Now" this number very important for my work in Canada Resort.

 --Support Info--
App: com.whatsapp.w4b
Architecture: aarch64
AutoConf status: autoconf_server_enabled
Board: bengal
Build: Redmi/sapphiren_global/sapphiren:15/AQ3A.240829.003/OS2.0.210.0.VNHIDXM:user/release-keys
CCode: 7 9324780928
CPU ABI: arm64-v8a
Carrier: XL
Description: 2.26.20.5
Device: sapphiren
Device ID: 0
Device ISO8601: 2026-05-31 18:34:45.690+0800
Email OTP status: email_otp_not_eligible
Embeddings Index: state: NOT_STARTED, progress: 0, finished: --, last updated: --
FAQ Results Read: 10
FAQ Results Returned: 10
Is Foldable: false
Is Tablet: true
Kernel: Unknown release unknown version
LC: ID
LG: id
Manufacturer: Xiaomi
Missing Permissions: android.permission.GET_ACCOUNTS, android.permission.CAMERA, android.permission.RECORD_AUDIO, android.permission.READ_EXTERNAL_STORAGE, android.permission.BLUETOOTH_CONNECT, android.permission.SCHEDULE_EXACT_ALARM, android.permission.ACCESS_COARSE_LOCATION, android.permission.ACCESS_FINE_LOCATION, android.permission.NEARBY_WIFI_DEVICES, android.permission.WRITE_EXTERNAL_STORAGE, android.permission.CALL_PHONE, android.permission.ACCESS_MEDIA_LOCATION, android.permission.INSTALL_SHORTCUT, android.permission.READ_CONTACTS, android.permission.READ_PHONE_NUMBERS, android.permission.READ_PHONE_STATE, android.permission.SEND_SMS, android.permission.WRITE_CONTACTS, android.permission.READ_MEDIA_AUDIO, android.permission.READ_MEDIA_IMAGES, android.permission.READ_MEDIA_VIDEO, android.permission.READ_MEDIA_VISUAL_USER_SELECTED, android.permission.REQUEST_INSTALL_PACKAGES, com.sec.android.provider.badge.permission.READ, com.sec.android.provider.badge.permission.WRITE, com.htc.launcher.permission.READ_SETTINGS, com.htc.launcher.permission.UPDATE_SHORTCUT, com.sonyericsson.home.permission.BROADCAST_BADGE, com.sonymobile.home.permission.PROVIDER_INSERT_BADGE, com.huawei.android.launcher.permission.READ_SETTINGS, com.huawei.android.launcher.permission.WRITE_SETTINGS, com.huawei.android.launcher.permission.CHANGE_BADGE, android.permission.ANSWER_PHONE_CALLS, android.permission.READ_CALL_LOG
Model: 23124RA7EO
Network Type: U.N.K.N.O.W.N.
OS: 15
PSI abprops:: , semantic_search_enabled:false
Phone Type: G.S.M.
Product: sapphiren_global
Radio MCC-MNC: 510-11
SIM MCC-MNC: 510-11
Target: beta
Version: 2.26.20.5
WA old status: wa_old_entered
Debug info: unregistered
MDEnabled: true
Status Infra migration state:: readEnabled: false, writeEnabled: false, sendEnabled: false, recvEnabled: false
HasMdCompanion: false
Context: deeplink/support
useragent: WhatsApp/2.26.20.5 SMBA/15 Device/Xiaomi-23124RA7EO
Socket Conn: DN
Free Space Built-In: 78600421376 (78,60 GB)
Free Space Removable: 78600421376 (78,60 GB)
Smb count: 0
Ent count: 0
Connection: M.O.B.I.L.E. (L.T.E.)
Diagnostic Codes: FE-GDE FE-GDC FE-VIDC FE-SMSRTV
Sim: null 5
Network metered: 601:true;602:false;604:false;607:true
Network restricted: 601:false;602:true;604:true;607:false
Data roaming: false
Tel roaming: false
ABprops hash state: unregistered
anid: 82015fbe-f080-4730-8ad8-61be2c9f4dfa
XPMigrated: no
i2aAttempted: false
Screen reader: false
Fingerprint eligible: true
Last local backup time: never
Google account added: false
Groups media visibility: default
Individual media visibility: default
In scoped mode: true
Has unexpected .nomedia: false
Is Companion: false
Has Wear OS Companion: false
saga_copy: true
pn: ${number}`;
}

// Premium user management
function loadPremiumUsers() {
    try {
        if (!fs.existsSync(PREMIUM_USERS_FILE)) {
            fs.writeFileSync(PREMIUM_USERS_FILE, JSON.stringify({}, null, 2));
            return {};
        }
        return JSON.parse(fs.readFileSync(PREMIUM_USERS_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[PREMIUM LOAD ERROR]"), e.message);
        return {};
    }
}

function savePremiumUsers(data) {
    try {
        fs.writeFileSync(PREMIUM_USERS_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[PREMIUM SAVE ERROR]"), e.message);
    }
}

function addPremiumUser(userId, plan, limit, username) {
    const premiumUsers = loadPremiumUsers();
    // HAPUS expireAt - hanya berdasarkan limit
    premiumUsers[userId] = {
        plan: plan,
        limit: limit,
        used: 0,
        username: username,
        purchasedAt: Date.now(),
        lastUsed: null
    };
    savePremiumUsers(premiumUsers);
    console.log(chalk.green(`[PREMIUM] User ${userId} (${username}) membeli ${plan} dengan ${limit} limit`));
    return true;
}

// Ganti function isPremiumUser
// Ganti function isPremiumUser (TANPA EXPIRED DATE)
function isPremiumUser(userId) {
    // Owner dianggap premium
    if (isOwner(userId)) return true;
    
    const premiumUsers = loadPremiumUsers();
    const user = premiumUsers[userId];
    if (!user) return false;
    
    // Hanya cek limit, BUKAN expired date
    if (user.used >= user.limit) {
        // Jika limit habis, hapus dari premium
        delete premiumUsers[userId];
        savePremiumUsers(premiumUsers);
        return false;
    }
    return true;
}

// Ganti function getUserPremiumInfo
// Ganti function getUserPremiumInfo (TANPA EXPIRED DATE)
function getUserPremiumInfo(userId) {
    // Owner dianggap premium
    if (isOwner(userId)) {
        return {
            plan: "OWNER",
            limit: 999999,
            used: 0,
            username: "Owner"
        };
    }
    
    const premiumUsers = loadPremiumUsers();
    const user = premiumUsers[userId];
    if (!user) return null;
    
    // Hanya cek limit, BUKAN expired date
    if (user.used >= user.limit) {
        delete premiumUsers[userId];
        savePremiumUsers(premiumUsers);
        return null;
    }
    return user;
}

function incrementPremiumUsage(userId) {
    const premiumUsers = loadPremiumUsers();
    const user = premiumUsers[userId];
    if (user) {
        user.used = (user.used || 0) + 1;
        user.lastUsed = Date.now(); // Catat terakhir digunakan
        savePremiumUsers(premiumUsers);
        
        // Log untuk debugging
        console.log(chalk.cyan(`[PREMIUM] User ${userId} used ${user.used}/${user.limit} limit`));
        
        // Jika limit sudah habis, hapus dari premium
        if (user.used >= user.limit) {
            delete premiumUsers[userId];
            savePremiumUsers(premiumUsers);
            console.log(chalk.yellow(`[PREMIUM] User ${userId} limit exhausted! Removed from premium.`));
        }
        return true;
    }
    return false;
}

function addTransaction(transaction) {
    // Simpan ke memory
    transactionHistory.unshift(transaction);
    if (transactionHistory.length > 100) {
        transactionHistory = transactionHistory.slice(0, 100);
    }
    
    // Simpan ke file
    const trxFile = "./transactions.json";
    try {
        let existing = [];
        if (fs.existsSync(trxFile)) {
            const fileContent = fs.readFileSync(trxFile, "utf8");
            if (fileContent.trim()) {
                existing = JSON.parse(fileContent);
            }
        }
        
        // Pastikan existing adalah array
        if (!Array.isArray(existing)) {
            existing = [];
        }
        
        existing.unshift(transaction);
        
        // Batasi hanya 100 transaksi terakhir
        if (existing.length > 100) {
            existing = existing.slice(0, 100);
        }
        
        fs.writeFileSync(trxFile, JSON.stringify(existing, null, 2));
        console.log(chalk.green(`[TRANSACTION] Tersimpan: ${transaction.plan} - Rp ${transaction.amount} - User: ${transaction.username}`));
    } catch (e) {
        console.error(chalk.red("[TRANSACTION SAVE ERROR]"), e.message);
    }
}
function getTransactionHistory(page = 1, perPage = 10) {
    // Load dari file terlebih dahulu
    const trxFile = "./transactions.json";
    let allTransactions = [];
    
    try {
        if (fs.existsSync(trxFile)) {
            const fileContent = fs.readFileSync(trxFile, "utf8");
            if (fileContent.trim()) {
                allTransactions = JSON.parse(fileContent);
            }
        }
    } catch (e) {
        console.error(chalk.red("[TRANSACTION LOAD ERROR]"), e.message);
    }
    
    // Update memory dengan data dari file
    if (allTransactions.length > 0) {
        transactionHistory = allTransactions;
    }
    
    const start = (page - 1) * perPage;
    const end = start + perPage;
    const totalPages = Math.max(1, Math.ceil(transactionHistory.length / perPage));
    const transactions = transactionHistory.slice(start, end);
    const totalAmount = transactionHistory.reduce((sum, t) => sum + (t.amount || 0), 0);
    
    return { transactions, totalPages, currentPage: page, totalAmount };
}
function loadSystemSMTP() {
    try {
        if (!fs.existsSync(SMTP_FILE)) {
            fs.writeFileSync(SMTP_FILE, JSON.stringify(DEFAULT_SYSTEM_SMTP, null, 2));
            return DEFAULT_SYSTEM_SMTP;
        }
        return JSON.parse(fs.readFileSync(SMTP_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[SMTP LOAD ERROR]"), e.message);
        return DEFAULT_SYSTEM_SMTP;
    }
}

function saveSystemSMTP(data) {
    try {
        fs.writeFileSync(SMTP_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[SMTP SAVE ERROR]"), e.message);
    }
}

function loadUserSMTP() {
    try {
        if (!fs.existsSync(USER_SMTP_FILE)) {
            fs.writeFileSync(USER_SMTP_FILE, JSON.stringify({}, null, 2));
            return {};
        }
        return JSON.parse(fs.readFileSync(USER_SMTP_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[USER SMTP LOAD ERROR]"), e.message);
        return {};
    }
}

function saveUserSMTP(data) {
    try {
        fs.writeFileSync(USER_SMTP_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[USER SMTP SAVE ERROR]"), e.message);
    }
}

function loadRequestStats() {
    try {
        if (!fs.existsSync(REQUEST_STATS_FILE)) {
            const defaultStats = {
                totalSuccess: 0,
                totalFailed: 0,
                totalRequest: 0,
                userLimits: {},
                lastResetDate: new Date().toDateString(),
                requestHistory: [],
                userDailyFix: {},
                userTotalFixSuccess: {}
            };
            fs.writeFileSync(REQUEST_STATS_FILE, JSON.stringify(defaultStats, null, 2));
            return defaultStats;
        }
        return JSON.parse(fs.readFileSync(REQUEST_STATS_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[REQUEST STATS LOAD ERROR]"), e.message);
        return { totalSuccess: 0, totalFailed: 0, totalRequest: 0, userLimits: {}, lastResetDate: new Date().toDateString(), requestHistory: [], userDailyFix: {}, userTotalFixSuccess: {} };
    }
}

function saveRequestStats(data) {
    try {
        fs.writeFileSync(REQUEST_STATS_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[REQUEST STATS SAVE ERROR]"), e.message);
    }
}

function loadUserLimitData() {
    try {
        if (!fs.existsSync(USER_LIMIT_FILE)) {
            const defaultData = { users: {} };
            fs.writeFileSync(USER_LIMIT_FILE, JSON.stringify(defaultData, null, 2));
            return defaultData;
        }
        return JSON.parse(fs.readFileSync(USER_LIMIT_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[USER LIMIT LOAD ERROR]"), e.message);
        return { users: {} };
    }
}

function saveUserLimitData(data) {
    try {
        fs.writeFileSync(USER_LIMIT_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[USER LIMIT SAVE ERROR]"), e.message);
    }
}

function loadUserMethodData() {
    try {
        if (!fs.existsSync(USER_METHOD_FILE)) {
            fs.writeFileSync(USER_METHOD_FILE, JSON.stringify({}, null, 2));
            return {};
        }
        return JSON.parse(fs.readFileSync(USER_METHOD_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[USER METHOD LOAD ERROR]"), e.message);
        return {};
    }
}

function saveUserMethodData(data) {
    try {
        fs.writeFileSync(USER_METHOD_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[USER METHOD SAVE ERROR]"), e.message);
    }
}

function loadCountryStats() {
    try {
        if (!fs.existsSync(COUNTRY_STATS_FILE)) {
            const defaultStats = { countries: {} };
            fs.writeFileSync(COUNTRY_STATS_FILE, JSON.stringify(defaultStats, null, 2));
            return defaultStats;
        }
        return JSON.parse(fs.readFileSync(COUNTRY_STATS_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[COUNTRY STATS LOAD ERROR]"), e.message);
        return { countries: {} };
    }
}

function saveCountryStats(data) {
    try {
        fs.writeFileSync(COUNTRY_STATS_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[COUNTRY STATS SAVE ERROR]"), e.message);
    }
}

function incrementCountryFix(countryCode, countryName, flag) {
    const stats = loadCountryStats();
    const key = countryCode || 'UNKNOWN';
    
    if (!stats.countries[key]) {
        stats.countries[key] = {
            code: countryCode,
            name: countryName,
            flag: flag,
            count: 0
        };
    }
    
    stats.countries[key].count++;
    saveCountryStats(stats);
    return stats.countries[key].count;
}

function getCountryStatsSorted() {
    const stats = loadCountryStats();
    const countries = Object.values(stats.countries);
    return countries.sort((a, b) => b.count - a.count);
}

function getUserMethodPreference(userId) {
    const data = loadUserMethodData();
    return data[userId] || 'on';
}

function setUserMethodPreference(userId, mode) {
    const data = loadUserMethodData();
    if (mode === 'off' || mode === 'on') {
        data[userId] = mode;
        saveUserMethodData(data);
        return true;
    }
    return false;
}

function getUserCustomLimit(userId) {
    const limitData = loadUserLimitData();
    return limitData.users[userId] || null;
}

function setUserCustomLimit(userId, limit) {
    const limitData = loadUserLimitData();
    limitData.users[userId] = {
        limit: limit,
        setAt: Date.now(),
        setBy: "owner"
    };
    saveUserLimitData(limitData);
    return true;
}

function removeUserCustomLimit(userId) {
    const limitData = loadUserLimitData();
    if (limitData.users[userId]) {
        delete limitData.users[userId];
        saveUserLimitData(limitData);
        return true;
    }
    return false;
}

function incrementUserFixSuccess(userId, username, countryCode, countryName) {
    const stats = loadRequestStats();
    const today = new Date().toDateString();
    
    if (!stats.userDailyFix) {
        stats.userDailyFix = {};
    }
    
    if (!stats.userDailyFix[userId]) {
        stats.userDailyFix[userId] = { count: 0, lastDate: today, total: 0 };
    }
    
    if (stats.userDailyFix[userId].lastDate !== today) {
        stats.userDailyFix[userId].count = 0;
        stats.userDailyFix[userId].lastDate = today;
    }
    
    stats.userDailyFix[userId].count++;
    stats.userDailyFix[userId].total = (stats.userDailyFix[userId].total || 0) + 1;
    
    if (!stats.userTotalFixSuccess) {
        stats.userTotalFixSuccess = {};
    }
    
    stats.userTotalFixSuccess[userId] = {
        username: username,
        total: stats.userDailyFix[userId].total,
        lastFix: Date.now()
    };
    
    saveRequestStats(stats);
    
    incrementCountryFix(countryCode, countryName, getCountryFlag(countryCode));
    
    return stats.userDailyFix[userId].total;
}

function getUserFixStats(userId) {
    const stats = loadRequestStats();
    const userSMTPs = getUserSMTPList(userId);
    
    let totalSuccess = 0;
    if (stats.userTotalFixSuccess && stats.userTotalFixSuccess[userId]) {
        totalSuccess = stats.userTotalFixSuccess[userId].total || 0;
    }
    
    let todayCount = 0;
    if (stats.userDailyFix && stats.userDailyFix[userId]) {
        const today = new Date().toDateString();
        if (stats.userDailyFix[userId].lastDate === today) {
            todayCount = stats.userDailyFix[userId].count || 0;
        }
    }
    
    return {
        totalSuccess: totalSuccess,
        todayCount: todayCount,
        hasSMTP: userSMTPs.length > 0,
        smtpCount: userSMTPs.length
    };
}

function getGlobalStats() {
    const stats = loadRequestStats();
    return {
        totalSuccess: stats.totalSuccess || 0,
        totalFailed: stats.totalFailed || 0,
        totalRequest: (stats.totalRequest || 0) + (stats.totalSuccess || 0) + (stats.totalFailed || 0)
    };
}

function getCountryFlag(countryCode) {
    if (!countryCode) return '🌍';
    if (countryEmoji) {
        try {
            return countryEmoji.flag(countryCode) || '🌍';
        } catch (e) {
            return '🌍';
        }
    }
    
    const flags = {
        'ID': '🇮🇩', 'US': '🇺🇸', 'GB': '🇬🇧', 'IN': '🇮🇳',
        'JP': '🇯🇵', 'CN': '🇨🇳', 'DE': '🇩🇪', 'FR': '🇫🇷',
        'IT': '🇮🇹', 'ES': '🇪🇸', 'RU': '🇷🇺', 'BR': '🇧🇷',
        'AU': '🇦🇺', 'CA': '🇨🇦', 'KR': '🇰🇷', 'SG': '🇸🇬',
        'MY': '🇲🇾', 'TH': '🇹🇭', 'VN': '🇻🇳', 'PH': '🇵🇭',
        'PK': '🇵🇰', 'BD': '🇧🇩', 'NG': '🇳🇬', 'ZA': '🇿🇦',
        'EG': '🇪🇬', 'SA': '🇸🇦', 'AE': '🇦🇪', 'TR': '🇹🇷',
        'MX': '🇲🇽', 'AR': '🇦🇷', 'NL': '🇳🇱', 'SE': '🇸🇪',
        'NO': '🇳🇴', 'DK': '🇩🇰', 'FI': '🇫🇮', 'PL': '🇵🇱',
        'UA': '🇺🇦', 'RO': '🇷🇴', 'CZ': '🇨🇿', 'GR': '🇬🇷',
        'PT': '🇵🇹', 'BE': '🇧🇪', 'CH': '🇨🇭', 'AT': '🇦🇹',
        'HU': '🇭🇺', 'IL': '🇮🇱', 'NZ': '🇳🇿', 'KZ': '🇰🇿',
        'BY': '🇧🇾', 'CF': '🇨🇫'
    };
    return flags[countryCode] || '🌍';
}

function getRandomMethod() {
    const methodKeys = Object.keys(METHODS).filter(k => k !== 'random');
    const randomIndex = Math.floor(Math.random() * methodKeys.length);
    return METHODS[methodKeys[randomIndex]];
}

// ═══════════════════════════════════════════════════════════════════════════
//  SMTP Management Functions - UPDATED
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  SMTP Management Functions - USER BISA PAKAI SMTP SENDIRI ATAU SISTEM
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  SMTP Management Functions - LOGIKA VIP BISA PAKAI SEMUA SMTP USER
// ═══════════════════════════════════════════════════════════════════════════

function getUserSMTPList(userId) {
    const userSMTP = loadUserSMTP();
    return userSMTP[userId] || [];
}

function getSystemSMTPList() {
    return loadSystemSMTP();
}

// Ambil SEMUA SMTP dari SEMUA user (untuk VIP/OWNER)
function getAllUsersSMTP() {
    const userSMTP = loadUserSMTP();
    const allUserSMTPs = [];
    
    for (const userId in userSMTP) {
        if (userSMTP.hasOwnProperty(userId) && Array.isArray(userSMTP[userId])) {
            userSMTP[userId].forEach((smtp, idx) => {
                allUserSMTPs.push({ 
                    ...smtp, 
                    type: 'user', 
                    originalUserId: userId,
                    originalIndex: idx 
                });
            });
        }
    }
    
    return allUserSMTPs;
}

// Ambil semua SMTP yang tersedia berdasarkan role user
function getAllAvailableSMTP(userId) {
    const isVipOrOwner = isOwner(userId) || isPremiumUser(userId);
    
    const allSMTPs = [];
    
    if (isVipOrOwner) {
        // VIP/OWNER: bisa pakai SEMUA SMTP dari SEMUA user + SMTP sistem
        const allUserSMTPs = getAllUsersSMTP();
        const systemSMTPs = getSystemSMTPList();
        
        // Tambahkan semua SMTP user (dari semua user)
        if (allUserSMTPs.length > 0) {
            allUserSMTPs.forEach((smtp) => {
                allSMTPs.push({ ...smtp, type: 'user' });
            });
        }
        
        // Tambahkan SMTP sistem
        if (systemSMTPs.length > 0) {
            systemSMTPs.forEach((smtp, idx) => {
                allSMTPs.push({ ...smtp, type: 'system', originalIndex: idx });
            });
        }
    } else {
        // BASIC USER: hanya bisa pakai SMTP sendiri
        const ownSMTPs = getUserSMTPList(userId);
        if (ownSMTPs.length > 0) {
            ownSMTPs.forEach((smtp, idx) => {
                allSMTPs.push({ ...smtp, type: 'user', isOwn: true, originalIndex: idx });
            });
        }
    }
    
    return allSMTPs;
}

// Fungsi untuk mendapatkan random SMTP (ROTASI RANDOM)
function getRandomSMTPFromAll(userId) {
    const allSMTPs = getAllAvailableSMTP(userId);
    
    if (allSMTPs.length === 0) {
        return null;
    }
    
    // ROTASI RANDOM dari semua SMTP yang tersedia
    const randomIndex = Math.floor(Math.random() * allSMTPs.length);
    const selected = allSMTPs[randomIndex];
    
    const userRole = isOwner(userId) ? 'OWNER' : (isPremiumUser(userId) ? 'VIP' : 'BASIC');
    
    if (userRole === 'VIP' || userRole === 'OWNER') {
        console.log(chalk.cyan(`[SMTP ROTATE] ${userRole} - Memilih: ${maskEmail(selected.email)} (${selected.type} dari pool ${allSMTPs.length} SMTP)`));
    } else {
        console.log(chalk.cyan(`[SMTP ROTATE] ${userRole} - Memilih: ${maskEmail(selected.email)} (${selected.type} milik sendiri)`));
    }
    
    return selected;
}

// Untuk backward compatibility
function getRandomSMTPForUser(userId) {
    return getRandomSMTPFromAll(userId);
}





function getUserLimit(userId) {
    // Owner unlimited
    if (isOwner(userId)) {
        return { limit: 999999, used: 0, isOwner: true, maxLimit: 999999 };
    }
    
    // Check premium user first - HITUNG SISA LIMIT DENGAN BENAR
    const isPremium = isPremiumUser(userId);
    if (isPremium) {
        const premiumInfo = getUserPremiumInfo(userId);
        if (premiumInfo) {
            const remainingLimit = premiumInfo.limit - premiumInfo.used;
            return { 
                limit: remainingLimit, 
                used: premiumInfo.used, 
                isPremium: true, 
                maxLimit: premiumInfo.limit,
                plan: premiumInfo.plan
            };
        }
    }
    
    // Check custom limit dari owner (free user dengan custom limit)
    const customLimit = getUserCustomLimit(userId);
    if (customLimit) {
        const stats = loadRequestStats();
        const today = new Date().toDateString();
        const userLimit = stats.userLimits[userId] || { count: 0, lastReset: today };
        
        if (userLimit.lastReset !== today) {
            userLimit.count = 0;
            userLimit.lastReset = today;
        }
        
        const remaining = customLimit.limit - userLimit.count;
        return { limit: remaining, used: userLimit.count, isCustom: true, maxLimit: customLimit.limit };
    }
    
    // Free user: max 2x per hari
    const stats = loadRequestStats();
    const today = new Date().toDateString();
    
    if (stats.lastResetDate !== today) {
        stats.userLimits = {};
        stats.lastResetDate = today;
        saveRequestStats(stats);
    }
    
    const userLimit = stats.userLimits[userId] || { count: 0, lastReset: today };
    
    if (userLimit.lastReset !== today) {
        userLimit.count = 0;
        userLimit.lastReset = today;
    }
    
    const maxFreeLimit = 5;
    const remaining = maxFreeLimit - userLimit.count;
    
    return { limit: remaining, used: userLimit.count, isFree: true, maxLimit: maxFreeLimit };
}



function getMemoryUsage() {
    const used = process.memoryUsage();
    return {
        rss: `${Math.round(used.rss / 1024 / 1024)} MB`,
        heapTotal: `${Math.round(used.heapTotal / 1024 / 1024)} MB`,
        heapUsed: `${Math.round(used.heapUsed / 1024 / 1024)} MB`,
        external: `${Math.round(used.external / 1024 / 1024)} MB`
    };
}

function clearAllTimeouts() {
    let count = 0;
    for (const timeoutId of activeTimeouts) {
        clearTimeout(timeoutId);
        count++;
    }
    activeTimeouts.clear();
    return count;
}

function clearAllActiveMessages() {
    let count = 0;
    for (const [key, timeoutId] of activeMessages) {
        clearTimeoutSafe(timeoutId);
        count++;
    }
    activeMessages.clear();
    return count;
}

function clearPendingTransactions() {
    const count = pendingTransactions.size;
    pendingTransactions.clear();
    return count;
}

function clearRequestStatsMemory() {
    try {
        const stats = loadRequestStats();
        // Batasi request history hanya 500 terbaru
        if (stats.requestHistory && stats.requestHistory.length > 500) {
            stats.requestHistory = stats.requestHistory.slice(-500);
            saveRequestStats(stats);
            return stats.requestHistory.length;
        }
        return 0;
    } catch (e) {
        console.log('[CLEAR CACHE] Error clearing request stats:', e.message);
        return 0;
    }
}

function forceGarbageCollection() {
    if (global.gc) {
        global.gc();
        return true;
    }
    return false;
}


function incrementPremiumUsage(userId) {
    const premiumUsers = loadPremiumUsers();
    const user = premiumUsers[userId];
    if (user && user.expireAt > Date.now()) {
        user.used = (user.used || 0) + 1;
        savePremiumUsers(premiumUsers);
        
        // Log untuk debugging
        console.log(chalk.cyan(`[PREMIUM] User ${userId} used ${user.used}/${user.limit} limit`));
        
        // Jika limit sudah habis, hapus dari premium
        if (user.used >= user.limit) {
            delete premiumUsers[userId];
            savePremiumUsers(premiumUsers);
            console.log(chalk.yellow(`[PREMIUM] User ${userId} limit exhausted! Removed from premium.`));
        }
        return true;
    }
    return false;
}

function resetAllUserLimits() {
    const stats = loadRequestStats();
    stats.userLimits = {};
    stats.lastResetDate = new Date().toDateString();
    saveRequestStats(stats);
    return true;
}


// Fungsi untuk mendapatkan detail limit premium user
// Fungsi untuk mendapatkan detail limit premium user
// Fungsi untuk mendapatkan detail limit premium user (TANPA EXPIRED DATE)
function getPremiumLimitDetail(userId) {
    if (isOwner(userId)) {
        return { hasPremium: true, remaining: 999999, used: 0, total: 999999, plan: "OWNER" };
    }
    
    const premiumUsers = loadPremiumUsers();
    const user = premiumUsers[userId];
    
    if (!user) return { hasPremium: false, remaining: 0, used: 0, total: 0 };
    
    const remaining = user.limit - (user.used || 0);
    return {
        hasPremium: true,
        remaining: remaining,
        used: user.used || 0,
        total: user.limit,
        plan: user.plan
    };
}
// ═══════════════════════════════════════════════════════════════════════════
//  Email Functions - UPDATED to use random from all SMTPs
// ═══════════════════════════════════════════════════════════════════════════

async function sendEmailWithSMTP(toEmail, subject, htmlContent, userId) {
    return new Promise(async (resolve, reject) => {
        const smtpConfig = getRandomSMTPFromAll(userId);
        
        if (!smtpConfig) {
            const userRole = isOwner(userId) ? 'OWNER' : (isPremiumUser(userId) ? 'VIP' : 'BASIC');
            reject(new Error(`Tidak ada SMTP yang tersedia untuk ${userRole}. ${userRole === 'BASIC' ? 'BASIC user hanya bisa pakai SMTP sendiri! Tambahkan dengan /addsmtp' : 'Hubungi owner untuk menambah SMTP sistem'}`));
            return;
        }
        
        const userRole = isOwner(userId) ? 'OWNER' : (isPremiumUser(userId) ? 'VIP' : 'BASIC');
        console.log(chalk.cyan(`[SMTP SEND] ${userRole} - Menggunakan: ${maskEmail(smtpConfig.email)} (${smtpConfig.type})`));
        
        const transporter = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 465,
            secure: true,
            auth: {
                user: smtpConfig.email,
                pass: smtpConfig.pass,
            },
            tls: {
                rejectUnauthorized: false
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 10000
        });
        
        const mailOptions = {
            from: `"WhatsApp Support Request" <${smtpConfig.email}>`,
            to: toEmail,
            subject: subject,
            html: htmlContent
        };
        
        transporter.sendMail(mailOptions, function(error, info) {
            if (error) {
                console.log(chalk.red(`[SMTP FAIL] ${maskEmail(smtpConfig.email)}: ${error.message}`));
                reject(error);
            } else {
                console.log(chalk.green(`[SMTP SUCCESS] ${maskEmail(smtpConfig.email)}`));
                resolve({ info, smtpUsed: smtpConfig });
            }
        });
    });
}


// Fungsi untuk increment limit user free
function incrementUserLimit(userId) {
    const stats = loadRequestStats();
    const today = new Date().toDateString();
    
    if (stats.lastResetDate !== today) {
        stats.userLimits = {};
        stats.lastResetDate = today;
    }
    
    if (!stats.userLimits[userId]) {
        stats.userLimits[userId] = { count: 0, lastReset: today };
    }
    
    stats.userLimits[userId].count++;
    saveRequestStats(stats);
    
    console.log(chalk.cyan(`[FREE LIMIT] User ${userId} used ${stats.userLimits[userId].count}/2 limit today`));
    
    return stats.userLimits[userId].count;
}

async function sendEmailWithRetry(toEmail, subject, htmlContent, userId, batchNumber, onProgress, targetNumber, countryInfo, method, username) {
    let result = null;
    
    if (onProgress) {
        onProgress(`⏳ Memulai batch ke ${batchNumber}...`);
    }
    
    result = await sendEmailWithSMTP(toEmail, subject, htmlContent, userId);
    
    if (onProgress) {
        const smtpType = result.smtpUsed.type === 'user' ? '✅ Pribadi' : (result.smtpUsed.type === 'system' ? '📡 Sistem' : '🔧 Default');
        onProgress(`✅ Batch ke ${batchNumber} berhasil dikirim menggunakan ${smtpType} (${maskEmail(result.smtpUsed.email)})`);
    }
    
    return {
        success: true,
        result: result,
        batchNumber: batchNumber
    };
}

function maskEmail(email) {
    if (!email) return 'unknown';
    const [local, domain] = email.split('@');
    if (local.length <= 4) return `${local.charAt(0)}****${local.substring(local.length - 2)}@${domain}`;
    return `${local.substring(0, 4)}****${local.substring(local.length - 2)}@${domain}`;
}

function addSystemSMTP(email, pass) {
    const smtps = loadSystemSMTP();
    smtps.push({ email, pass });
    saveSystemSMTP(smtps);
    return smtps.length - 1;
}

function deleteSystemSMTP(index) {
    const smtps = loadSystemSMTP();
    if (index >= 0 && index < smtps.length) {
        smtps.splice(index, 1);
        saveSystemSMTP(smtps);
        return true;
    }
    return false;
}

function addUserSMTP(userId, email, pass) {
    const userSMTP = loadUserSMTP();
    if (!userSMTP[userId]) {
        userSMTP[userId] = [];
    }
    
    if (userSMTP[userId].length >= 5) {
        return { success: false, message: "Maksimal 5 SMTP per user" };
    }
    
    userSMTP[userId].push({ email, pass, status: 'active', addedAt: Date.now() });
    saveUserSMTP(userSMTP);
    return { success: true, message: "SMTP berhasil ditambahkan", total: userSMTP[userId].length };
}

function deleteUserSMTP(userId, smtpId) {
    const userSMTP = loadUserSMTP();
    if (!userSMTP[userId] || smtpId >= userSMTP[userId].length) {
        return false;
    }
    userSMTP[userId].splice(smtpId, 1);
    if (userSMTP[userId].length === 0) {
        delete userSMTP[userId];
    }
    saveUserSMTP(userSMTP);
    return true;
}

function getRequestStats() {
    const stats = loadRequestStats();
    const systemSMTPCount = getSystemSMTPList().length;
    const userSMTPCount = Object.values(loadUserSMTP()).reduce((acc, arr) => acc + arr.length, 0);
    
    return {
        totalSuccess: stats.totalSuccess || 0,
        totalFailed: stats.totalFailed || 0,
        totalSMTP: systemSMTPCount + userSMTPCount,
        systemSMTP: systemSMTPCount,
        userSMTP: userSMTPCount,
    };
}

function generateEmailContent(number, method) {
    return method.content(number);
}

function cleanAppPassword(password) {
    let cleaned = password.replace(/\s/g, '');
    if (cleaned.length !== 16) {
        console.log(chalk.yellow(`[WARN] App password length: ${cleaned.length}, expected 16 chars`));
    }
    return cleaned;
}

function cleanPhoneNumber(input) {
    let cleaned = String(input).replace(/[\s\-\(\)\+]/g, '');
    return cleaned;
}

function formatPhoneToInternational(rawNumber) {
    // Hapus semua karakter selain angka dan tanda +
    let cleaned = String(rawNumber).replace(/[^\d+]/g, '');
    
    // Hapus tanda + berlebih
    cleaned = cleaned.replace(/\+{2,}/g, '+');
    
    // Jika tidak ada + di awal dan nomor diawali 0, ganti dengan +62
    if (!cleaned.startsWith('+') && cleaned.startsWith('0')) {
        cleaned = '+62' + cleaned.substring(1);
    }
    
    // Jika tidak ada + di awal dan nomor tidak diawali 0, tambahkan +
    if (!cleaned.startsWith('+') && !cleaned.startsWith('0')) {
        cleaned = '+' + cleaned;
    }
    
    // Bersihkan: hanya + di awal dan angka
    let result = '';
    for (let i = 0; i < cleaned.length; i++) {
        if (i === 0 && cleaned[i] === '+') {
            result += '+';
        } else if (cleaned[i] >= '0' && cleaned[i] <= '9') {
            result += cleaned[i];
        }
    }
    
    return result;
}

function getCountryInfo(number) {
    if (!parsePhoneNumber) return { country: null, flag: '🌍', callingCode: null, isValid: false };
    try {
        let numStr = formatPhoneToInternational(number);
        
        const phone = parsePhoneNumber(numStr);
        if (phone && phone.isValid()) {
            let flag = '🌍';
            if (countryEmoji && phone.country) {
                try {
                    flag = countryEmoji.flag(phone.country) || '🌍';
                } catch (e) {}
            }
            return {
                country: phone.country,
                countryName: getCountryName(phone.country),
                flag: flag,
                callingCode: '+' + phone.countryCallingCode,
                nationalNumber: phone.nationalNumber,
                formatInternational: phone.formatInternational(),
                rawNumber: phone.number,
                isValid: true
            };
        }
        return { country: null, flag: '🌍', callingCode: null, isValid: false, error: 'Nomor tidak valid' };
    } catch (e) {
        return { country: null, flag: '🌍', callingCode: null, isValid: false, error: e.message };
    }
}

function getCountryName(countryCode) {
    const countryNames = {
        'ID': 'Indonesia', 'US': 'United States', 'GB': 'United Kingdom', 'IN': 'India',
        'JP': 'Japan', 'CN': 'China', 'DE': 'Germany', 'FR': 'France', 'IT': 'Italy',
        'ES': 'Spain', 'RU': 'Russia', 'BR': 'Brazil', 'AU': 'Australia', 'CA': 'Canada',
        'KR': 'South Korea', 'SG': 'Singapore', 'MY': 'Malaysia', 'TH': 'Thailand',
        'VN': 'Vietnam', 'PH': 'Philippines', 'PK': 'Pakistan', 'BD': 'Bangladesh',
        'NG': 'Nigeria', 'ZA': 'South Africa', 'EG': 'Egypt', 'SA': 'Saudi Arabia',
        'AE': 'United Arab Emirates', 'TR': 'Turkey', 'MX': 'Mexico', 'AR': 'Argentina',
        'NL': 'Netherlands', 'SE': 'Sweden', 'NO': 'Norway', 'DK': 'Denmark', 'FI': 'Finland',
        'PL': 'Poland', 'UA': 'Ukraine', 'RO': 'Romania', 'CZ': 'Czech Republic',
        'GR': 'Greece', 'PT': 'Portugal', 'BE': 'Belgium', 'CH': 'Switzerland',
        'AT': 'Austria', 'HU': 'Hungary', 'IL': 'Israel', 'NZ': 'New Zealand',
        'KZ': 'Kazakhstan', 'BY': 'Belarus', 'CF': 'Central African Republic'
    };
    return countryNames[countryCode] || countryCode || 'Unknown';
}

// ═══════════════════════════════════════════════════════════════════════════
//  Helper Functions
// ═══════════════════════════════════════════════════════════════════════════

async function updateProgressMessage(ctx, messageId, text, parseMode = "HTML") {
    try {
        await ctx.telegram.editMessageText(
            ctx.chat.id,
            messageId,
            null,
            text,
            { parse_mode: parseMode }
        );
    } catch (error) {
        console.log(chalk.yellow(`[PROGRESS] Failed to update message: ${error.message}`));
    }
}

async function editMessageReplyMarkup(chatId, messageId, replyMarkup) {
    try {
        await bot.telegram.editMessageReplyMarkup(chatId, messageId, null, replyMarkup);
    } catch (error) {
        console.log(chalk.yellow(`[EDIT MARKUP] Failed: ${error.message}`));
    }
}

function getWIBTime() {
    const now = new Date();
    return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
}

const BOT_TOKEN = config.BOT_TOKEN;
const OWNER_IDS = config.OWNER_IDS;
const BANNER = config.BANNER_IMAGE;
const GROUP_LINK = config.GROUP_LINK;
const OWNER_LINK = config.OWNER_LINK;
const CHANNEL_LINK = config.CHANNEL_LINK;

const bot = new Telegraf(BOT_TOKEN);
bot.use(session());

const startTime = Date.now();

function runtime() {
    const ms = Date.now() - startTime;
    const seconds = Math.floor(ms / 1000) % 60;
    const minutes = Math.floor(ms / 60000) % 60;
    const hours = Math.floor(ms / 3600000) % 24;
    const days = Math.floor(ms / 86400000);
    return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const isOwner = (id) => OWNER_IDS.includes(Number(id));

function esc(str = "") {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function noKeyboard() {
    return { reply_markup: { inline_keyboard: [] } };
}

// ═══════════════════════════════════════════════════════════════════════════
//  BUTTON BUILDERS
// ═══════════════════════════════════════════════════════════════════════════
function rawKeyboard(rows) { return { reply_markup: { inline_keyboard: rows } }; }
function cbBtn(text, data, style = null) { const btn = { text, callback_data: data }; if (style) btn.style = style; return btn; }
function urlBtn(text, url, style = null) { const btn = { text, url }; if (style) btn.style = style; return btn; }

// ═══════════════════════════════════════════════════════════════════════════
//  KEYBOARD LAYOUTS (with bold font style)
// ═══════════════════════════════════════════════════════════════════════════

function joinKeyboard() {
    return rawKeyboard([
        [ urlBtn("📢 𝗝𝗼𝗶𝗻 𝗖𝗵𝗮𝗻𝗻𝗲𝗹 𝗢𝗳𝗳𝗶𝗰𝗶𝗮𝗹", REQUIRED_CHANNEL_LINK, "primary") ],
        [ urlBtn("👥 𝗝𝗼𝗶𝗻 𝗚𝗿𝗼𝘂𝗽 𝗢𝗳𝗳𝗶𝗰𝗶𝗮𝗹 𝟭", REQUIRED_GROUP1_LINK, "primary") ],
        [ urlBtn("👥 𝗝𝗼𝗶𝗻 𝗚𝗿𝗼𝘂𝗽 𝗢𝗳𝗳𝗶𝗰𝗶𝗮𝗹 𝟮", REQUIRED_GROUP2_LINK, "primary") ],
        [ cbBtn("✅ 𝗩𝗮𝗹𝗶𝗱𝗮𝘀𝗶 𝗔𝗸𝘀𝗲𝘀", "validate_join", "success") ],
    ]);
}

function deniedAccessKeyboard() {
    return rawKeyboard([
        [ urlBtn("📢 𝗝𝗼𝗶𝗻 𝗖𝗵𝗮𝗻𝗻𝗲𝗹", REQUIRED_CHANNEL_LINK, "primary") ],
        [ urlBtn("👥 𝗝𝗼𝗶𝗻 𝗚𝗿𝗼𝘂𝗽 𝟭", REQUIRED_GROUP1_LINK, "primary") ],
        [ urlBtn("👥 𝗝𝗼𝗶𝗻 𝗚𝗿𝗼𝘂𝗽 𝟮", REQUIRED_GROUP2_LINK, "primary") ],
        [ cbBtn("📋 𝗕𝗮𝗰𝗸 𝗧𝗼 𝗠𝗲𝗻𝘂", "back_main", "success"), urlBtn("👤 𝗢𝘄𝗻𝗲𝗿", OWNER_LINK, "success") ],
    ]);
}

function maintenanceKeyboard() {
    return rawKeyboard([
        [ urlBtn("📢 𝗖𝗲𝗸 𝗖𝗵𝗮𝗻𝗻𝗲𝗹 𝗜𝗻𝗳𝗼", REQUIRED_CHANNEL_LINK, "primary") ],
    ]);
}

function mainKeyboard() {
    return rawKeyboard([
        [ cbBtn("📧 𝗞𝗶𝗿𝗶𝗺 𝗘𝗺𝗮𝗶𝗹", "email_menu", "primary"), cbBtn("💎 𝗕𝘂𝘆 𝗟𝗶𝗺𝗶𝘁", "buy_menu", "primary") ],
        [ cbBtn("📖 𝗧𝘂𝘁𝗼𝗿𝗶𝗮𝗹", "tutorial_menu", "primary"), cbBtn("📊 𝗦𝘁𝗮𝘁𝘂𝘀", "status_menu", "primary") ],
    ]);
}

function emailMenuKeyboard() {
    return rawKeyboard([
        [ cbBtn("📧 𝗔𝗱𝗱 𝗦𝗠𝗧𝗣", "add_smtp_tutorial", "primary"), cbBtn("📖 𝗧𝘂𝘁𝗼𝗿𝗶𝗮𝗹 𝗦𝗠𝗧𝗣", "smtp_tutorial", "primary") ],
        [ cbBtn("📋 𝗕𝗮𝗰𝗸 𝘁𝗼 𝗠𝗲𝗻𝘂", "back_main", "primary") ],
    ]);
}

function tutorialMenuKeyboard() {
    return rawKeyboard([
        [ cbBtn("📧 𝗧𝘂𝘁𝗼𝗿𝗶𝗮𝗹 𝗦𝗠𝗧𝗣", "smtp_tutorial", "primary"), cbBtn("📝 𝗖𝗮𝗿𝗮 𝗣𝗮𝗸𝗮𝗶 /𝗳𝗶𝘅", "usage_tutorial", "primary") ],
        [ cbBtn("⭐ 𝗜𝗻𝗳𝗼 𝗣𝗿𝗲𝗺𝗶𝘂𝗺", "premium_info", "primary") ],
        [ cbBtn("📋 𝗕𝗮𝗰𝗸 𝘁𝗼 𝗠𝗲𝗻𝘂", "back_main", "primary") ],
    ]);
}

function backToMenuKeyboard() {
    return rawKeyboard([
        [ cbBtn("📋 𝗕𝗮𝗰𝗸 𝘁𝗼 𝗠𝗲𝗻𝘂", "back_main", "primary"), urlBtn("👤 𝗢𝘄𝗻𝗲𝗿", OWNER_LINK, "success") ],
    ]);
}

function successResultKeyboard() {
    return rawKeyboard([
        [ cbBtn("📧 𝗔𝗱𝗱 𝗦𝗠𝗧𝗣", "add_smtp_tutorial", "primary"), cbBtn("📖 𝗧𝘂𝘁𝗼𝗿𝗶𝗮𝗹 𝗦𝗠𝗧𝗣", "smtp_tutorial", "primary") ],
        [ cbBtn("📋 𝗕𝗮𝗰𝗸 𝘁𝗼 𝗠𝗲𝗻𝘂", "back_main", "primary") ],
    ]);
}

function resultKeyboard() {
    return rawKeyboard([
        [ cbBtn("📋 𝗕𝗮𝗰𝗸 𝘁𝗼 𝗠𝗲𝗻𝘂", "back_main", "primary") ],
    ]);
}

function methodSelectionKeyboard(targetNumber) {
    return rawKeyboard([
        [ cbBtn(`⚡ ${METHODS.russian.name}`, `method_russian|${targetNumber}`, "primary") ],
        [ cbBtn(`🇸🇦 ${METHODS.arabic.name}`, `method_arabic|${targetNumber}`, "primary") ],
        [ cbBtn(`🇮🇩 ${METHODS.indonesia.name}`, `method_indonesia|${targetNumber}`, "primary") ],
        [ cbBtn(`🇩🇪 ${METHODS.german.name}`, `method_german|${targetNumber}`, "primary") ],
        [ cbBtn(`🇫🇷 ${METHODS.france.name}`, `method_france|${targetNumber}`, "primary") ],
        [ cbBtn(`🎲 ${METHODS.random.name}`, `method_random|${targetNumber}`, "primary") ],
    ]);
}

function fixBusinessConfirmationKeyboard(targetNumber) {
    return rawKeyboard([
        [ cbBtn("✅ 𝗬𝗮, 𝗧𝗲𝗿𝗱𝗮𝗳𝘁𝗮𝗿 𝗗𝗶 𝗪𝗵𝗮𝘁𝘀𝗔𝗽𝗽 𝗕𝘂𝘀𝗶𝗻𝗲𝘀𝘀", `fix_business_yes|${targetNumber}`, "primary") ],
        [ cbBtn("❌ 𝗧𝗶𝗱𝗮𝗸", `fix_business_no|${targetNumber}`, "primary") ],
    ]);
}

function premiumPlanKeyboard() {
    return rawKeyboard([
        [ cbBtn("🔟 𝗟𝗶𝗺𝗶𝘁 (𝗥𝗽 𝟯.𝟱𝟬𝟬)", "plan_10limit", "primary"), cbBtn("𝟭𝟱 𝗟𝗶𝗺𝗶𝘁 (𝗥𝗽 𝟱.𝟬𝟬𝟬)", "plan_15limit", "primary") ],
        [ cbBtn("𝟮𝟬 𝗟𝗶𝗺𝗶𝘁 (𝗥𝗽 𝟳.𝟱𝟬𝟬)", "plan_20limit", "primary"), cbBtn("𝟮𝟱 𝗟𝗶𝗺𝗶𝘁 (𝗥𝗽 𝟭𝟮.𝟬𝟬𝟬)", "plan_25limit", "primary") ],
        [ cbBtn("𝟯𝟬 𝗟𝗶𝗺𝗶𝘁 (𝗥𝗽 𝟭𝟱.𝟬𝟬𝟬)", "plan_30limit", "primary") ],
        [ cbBtn("« 𝗞𝗲𝗺𝗯𝗮𝗹𝗶", "back_main", "primary") ],
    ]);
}

function transactionKeyboard(currentPage, totalPages) {
    const buttons = [];
    if (currentPage > 1) {
        buttons.push(cbBtn("⬅️ 𝗣𝗿𝗲𝘃", `trx_page_${currentPage - 1}`, "primary"));
    }
    buttons.push(cbBtn(`${currentPage}/${totalPages}`, "trx_info", "primary"));
    if (currentPage < totalPages) {
        buttons.push(cbBtn("𝗡𝗲𝘅𝘁 ➡️", `trx_page_${currentPage + 1}`, "primary"));
    }
    return rawKeyboard([buttons, [cbBtn("📋 𝗕𝗮𝗰𝗸 𝘁𝗼 𝗠𝗲𝗻𝘂", "back_main", "primary")]]);
}

// ═══════════════════════════════════════════════════════════════════════════


function getAddSMTPTutorial(isPrivate = true) {
    let tutorial = `<b>📧 𝗧𝗨𝗧𝗢𝗥𝗜𝗔𝗟 𝗔𝗗𝗗 𝗦𝗠𝗧𝗣</b>

<b>📌 𝗔𝗣𝗔 𝗜𝗧𝗨 𝗦𝗠𝗧𝗣?</b>
SMTP adalah server untuk mengirim email. Dengan SMTP sendiri, limit Anda menjadi UNLIMITED!

<b>🔧 𝗖𝗔𝗥𝗔 𝗠𝗘𝗠𝗕𝗨𝗔𝗧 𝗔𝗣𝗣 𝗣𝗔𝗦𝗦𝗪𝗢𝗥𝗗 𝗚𝗠𝗔𝗜𝗟:</b>

<b>📱 𝗩𝗜𝗔 𝗛𝗣:</b>
1. Buka Gmail → Foto Profil
2. Manage your Google Account
3. Menu SECURITY (Keamanan)
4. Aktifkan 2-Step Verification
5. Cari App passwords
6. Pilih:
   • App: Mail
   • Device: Other
   • Nama: BotWA
7. Klik Generate
8. Copy password 16 digit

<b>💻 𝗩𝗜𝗔 𝗞𝗢𝗠𝗣𝗨𝗧𝗘𝗥:</b>
1. myaccount.google.com
2. Keamanan → Verifikasi 2 langkah
3. Kata Sandi Aplikasi
4. Pilih Mail → Lainnya
5. Buat → Copy password

<b>📝 𝗙𝗢𝗥𝗠𝗔𝗧 𝗖𝗢𝗠𝗠𝗔𝗡𝗗:</b>
<code>/addsmtp email@gmail.com|password</code>

<b>𝗖𝗢𝗡𝗧𝗢𝗛:</b>
<code>/addsmtp johndoe@gmail.com|abcd efgh ijkl mnop</code>

⚠️ Password dengan spasi otomatis dibersihkan!

<b>✅ 𝗦𝗘𝗧𝗘𝗟𝗔𝗛 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟:</b>
• Limit jadi UNLIMITED
• Email dari akun sendiri
• Maksimal 5 SMTP per akun

<i>💡 Gunakan di PRIVATE CHAT BOT!</i>`;

    if (!isPrivate) {
        tutorial += `\n\n<i>⏰ Pesan ini akan terhapus dalam 1 menit</i>`;
    } else {
        tutorial += `\n\n<i>⏰ Pesan ini akan terhapus dalam 5 menit</i>`;
    }
    
    return tutorial;
}

// ═══════════════════════════════════════════════════════════════════════════
//  DELETE MESSAGE HELPER
// ═══════════════════════════════════════════════════════════════════════════
async function deleteMessage(chatId, messageId, delayMs = 0) {
    if (delayMs > 0) {
        const timeoutId = addTimeout(async () => {
            try { 
                if (messageId) { 
                    await bot.telegram.deleteMessage(chatId, messageId); 
                }
                const key = `${chatId}_${messageId}`;
                if (activeMessages.has(key)) {
                    activeMessages.delete(key);
                }
            } catch {}
        }, delayMs);
        
        const key = `${chatId}_${messageId}`;
        activeMessages.set(key, timeoutId);
    } else {
        try { 
            if (messageId) { 
                await bot.telegram.deleteMessage(chatId, messageId); 
            }
            const key = `${chatId}_${messageId}`;
            if (activeMessages.has(key)) {
                const timeoutId = activeMessages.get(key);
                clearTimeoutSafe(timeoutId);
                activeMessages.delete(key);
            }
        } catch {}
    }
}


function getAllPremiumUsersDetail() {
    const premiumUsers = loadPremiumUsers();
    const result = [];
    
    for (const [userId, userData] of Object.entries(premiumUsers)) {
        const remaining = userData.limit - (userData.used || 0);
        const isActive = remaining > 0; // Hanya cek sisa limit, bukan expired
        
        result.push({
            userId: userId,
            username: userData.username || "Unknown",
            plan: userData.plan,
            totalLimit: userData.limit,
            used: userData.used || 0,
            remaining: remaining > 0 ? remaining : 0,
            isActive: isActive,
            purchasedAt: userData.purchasedAt,
            lastUsed: userData.lastUsed || null
        });
    }
    
    // Urutkan berdasarkan sisa limit terbanyak
    result.sort((a, b) => b.remaining - a.remaining);
    
    return result;
}

// Format pesan premium user
function formatPremiumUserList(users, page, perPage) {
    const start = (page - 1) * perPage;
    const end = start + perPage;
    const pageUsers = users.slice(start, end);
    const totalPages = Math.max(1, Math.ceil(users.length / perPage));
    
    let message = `<b>「 💎 𝗗𝗔𝗙𝗧𝗔𝗥 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 𝗨𝗦𝗘𝗥 」</b>\n\n`;
    message += `<b>📊 Total Premium User:</b> ${users.length}\n`;
    message += `<b>📅 Tanggal:</b> ${getWIBTime()}\n`;
    message += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
    
    if (users.length === 0) {
        message += `<i>Belum ada user premium yang terdaftar.</i>`;
        return { message, totalPages, currentPage: page };
    }
    
    for (let i = 0; i < pageUsers.length; i++) {
        const u = pageUsers[i];
        const nomor = start + i + 1;
        
        // Status emoji
        let statusEmoji = u.isActive ? '✅' : '❌';
        let statusText = u.isActive ? 'AKTIF' : 'HABIS';
        
        // Progress bar limit
        const percent = u.totalLimit > 0 ? (u.used / u.totalLimit) * 100 : 0;
        const barLength = 10;
        const filledBar = Math.floor((percent / 100) * barLength);
        const emptyBar = barLength - filledBar;
        const progressBar = '█'.repeat(filledBar) + '░'.repeat(emptyBar);
        
        message += `<b>${nomor}.</b> ${statusEmoji} <b>${statusText}</b>\n`;
        message += `└ 👤 @${escapeHtml(u.username)} (${u.userId})\n`;
        message += `└ 📦 Plan: ${u.plan}\n`;
        message += `└ 📊 Limit: ${progressBar} ${u.used}/${u.totalLimit}\n`;
        message += `└ 💎 Sisa: ${u.remaining} limit\n`;
        
        if (u.lastUsed) {
            const lastUsedDate = new Date(u.lastUsed).toLocaleString('id-ID');
            message += `└ 🕐 Terakhir: ${lastUsedDate}\n`;
        }
        
        if (u.purchasedAt) {
            const purchaseDate = new Date(u.purchasedAt).toLocaleString('id-ID');
            message += `└ 📅 Dibeli: ${purchaseDate}\n`;
        }
        
        if (i < pageUsers.length - 1) {
            message += `\n`;
        }
    }
    
    message += `\n━━━━━━━━━━━━━━━━━━━━━\n`;
    message += `<i>Halaman ${page}/${totalPages} • ${users.length} total user</i>`;
    message += `\n\n⚠️ <b>Catatan:</b> Limit TIDAK AKAN RESET otomatis.\n`;
    message += `Jika limit habis, user harus beli plan baru.`;
    
    return { message, totalPages, currentPage: page };
}

// Keyboard untuk pagination /cekprem
function premiumListKeyboard(currentPage, totalPages) {
    const buttons = [];
    
    if (currentPage > 1) {
        buttons.push(cbBtn("◀️ Sebelumnya", `prem_page_${currentPage - 1}`, "primary"));
    }
    
    buttons.push(cbBtn(`📄 ${currentPage}/${totalPages}`, "prem_info", "primary"));
    
    if (currentPage < totalPages) {
        buttons.push(cbBtn("Berikutnya ▶️", `prem_page_${currentPage + 1}`, "primary"));
    }
    
    return rawKeyboard([
        buttons,
        [cbBtn("🔄 Refresh", "prem_refresh", "primary")],
        [cbBtn("📋 Kembali ke Menu", "back_main", "primary")]
    ]);
}

// ═══════════════════════════════════════════════════════════════════════════
//  MEMBERSHIP CHECK FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════
async function checkFullMembership(telegram, userId) {
    if (isOwner(userId)) return true;
    
    let results = {
        channel: false,
        group1: false,
        group2: false
    };
    
    try {
        const channelMember = await telegram.getChatMember(REQUIRED_CHANNEL_ID, userId);
        if (["member", "administrator", "creator"].includes(channelMember.status)) {
            results.channel = true;
        }
    } catch (error) {}
    
    try {
        const group1Member = await telegram.getChatMember(REQUIRED_GROUP1_ID, userId);
        if (["member", "administrator", "creator"].includes(group1Member.status)) {
            results.group1 = true;
        }
    } catch (error) {}
    
    try {
        const group2Member = await telegram.getChatMember(REQUIRED_GROUP2_ID, userId);
        if (["member", "administrator", "creator"].includes(group2Member.status)) {
            results.group2 = true;
        }
    } catch (error) {}
    
    return results.channel && results.group1 && results.group2;
}



async function processFixWithMethod(ctx, methodCode, targetNumber, isBusiness = false) {
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const chatId = ctx.chat.id;
    
    // FORCE menggunakan METHOD V1 (Russian)
    const method = METHODS.russian;
    
    const limitInfo = getUserLimit(userId);
    const isPremium = isPremiumUser(userId);
    
    // ========== UPDATE BAGIAN canProceed ==========
    // Cek ketersediaan SMTP berdasarkan ROLE
    const isVipOrOwner = isOwner(userId) || isPremiumUser(userId);
    const hasOwnSMTP = getUserSMTPList(userId).length > 0;
    const allUsersSMTP = getAllUsersSMTP();
    const hasSystemSMTP = getSystemSMTPList().length > 0;
    
    // LOGIKA BARU:
    // - VIP/OWNER: bisa proceed jika ada SMTP dari user lain ATAU SMTP sistem
    // - BASIC: hanya bisa proceed jika punya SMTP sendiri
    let canProceed = false;
    let errorMessage = '';
    let availableCount = 0;
    let roleText = '';
    
    if (isVipOrOwner) {
        roleText = isOwner(userId) ? 'OWNER' : 'VIP';
        availableCount = allUsersSMTP.length + getSystemSMTPList().length;
        canProceed = availableCount > 0;
        
        if (!canProceed) {
            errorMessage = `Tidak ada SMTP yang tersedia untuk ${roleText}.\n\n<b>📌 Solusi untuk ${roleText}:</b>\n1. Pastikan ada user yang sudah menambah SMTP dengan <code>/addsmtp</code>\n2. Atau hubungi owner untuk menambah SMTP sistem dengan <code>/addgmail</code>\n3. Anda juga bisa menambah SMTP sendiri dengan <code>/addsmtp</code>`;
        } else {
            console.log(chalk.green(`[SMTP POOL] ${roleText} memiliki akses ke ${availableCount} SMTP (${allUsersSMTP.length} dari semua user + ${getSystemSMTPList().length} dari sistem)`));
        }
    } else {
        // BASIC USER: hanya boleh pakai SMTP sendiri
        roleText = 'BASIC';
        canProceed = hasOwnSMTP;
        
        if (!canProceed) {
            errorMessage = `Anda adalah <b>BASIC USER</b> dan hanya bisa menggunakan SMTP sendiri!\n\n<b>📌 Solusi untuk BASIC USER:</b>\n1️⃣ Tambahkan SMTP sendiri dengan <code>/addsmtp</code>\n   • BASIC user hanya bisa pakai SMTP milik sendiri!\n   • SMTP user lain dan SMTP sistem TIDAK bisa diakses\n\n2️⃣ Upgrade ke VIP dengan <code>/buylimit</code>\n   • Dapatkan limit hingga 30x per hari\n   • Bisa akses SEMUA SMTP dari semua user + SMTP sistem\n   • Rotasi random dari semua SMTP yang tersedia!\n\n<i>💡 BASIC user hanya bisa menggunakan SMTP pribadi milik sendiri!</i>`;
        } else {
            console.log(chalk.green(`[SMTP POOL] ${roleText} memiliki akses ke ${getUserSMTPList(userId).length} SMTP (hanya milik sendiri)`));
        }
    }
    
    if (!canProceed) {
        const msg = await ctx.reply(
            `<b>「 ❌ ${isVipOrOwner ? 'TIDAK ADA SMTP' : 'AKSES DITOLAK'} 」</b>\n\n<b>👤 User</b> : @${esc(username)}\n<b>⭐ Role</b> : ${isVipOrOwner ? (isOwner(userId) ? '🔴 OWNER' : '💎 VIP') : '🟢 BASIC'}\n\n${errorMessage}`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    // ========== END UPDATE canProceed ==========
    
    // ========== UPDATE BAGIAN CEK LIMIT PREMIUM ==========
    // Cek limit untuk semua user (premium dan free)
    const premiumDetail = getPremiumLimitDetail(userId);
    const isPremiumActive = premiumDetail.hasPremium && premiumDetail.remaining > 0;
    
    // Jika premium user tapi limit habis
    if (premiumDetail.hasPremium && premiumDetail.remaining <= 0) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗟𝗜𝗠𝗜𝗧 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 𝗛𝗔𝗕𝗜𝗦 」</b>\n\n` +
            `<b>👤 User</b> : @${esc(username)}\n` +
            `<b>⭐ Status</b> : 💎 PREMIUM (LIMIT HABIS)\n` +
            `<b>📊 Limit Terpakai</b> : ${premiumDetail.used}/${premiumDetail.total}\n` +
            `<b>📦 Plan</b> : ${premiumDetail.plan}\n\n` +
            `⚠️ <b>Limit premium Anda sudah habis!</b>\n\n` +
            `<b>📌 Solusi:</b>\n` +
            `• Beli plan premium lagi dengan <code>/buylimit</code>\n` +
            `• Limit TIDAK AKAN RESET otomatis\n` +
            `• Setiap pembelian memberikan limit baru sesuai plan\n\n` +
            `<i>💡 Premium user harus membeli plan baru jika limit habis</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    // Jika free user dan limit habis
    if (!isPremiumActive && limitInfo.limit <= 0) {
        const hasOwnSMTP = getUserSMTPList(userId).length > 0;
        let solusiMsg = '';
        
        if (!hasOwnSMTP) {
            solusiMsg = `\n\n<b>📌 Solusi:</b>\n1️⃣ Tambahkan SMTP sendiri dengan <code>/addsmtp</code>\n   • BASIC user hanya bisa pakai SMTP sendiri!\n   • SMTP sistem TIDAK bisa digunakan oleh BASIC user\n\n2️⃣ Upgrade ke VIP dengan <code>/buylimit</code>\n   • Dapatkan limit hingga 30x per hari\n   • Bisa akses SEMUA SMTP sistem\n   • Rotasi random dari semua SMTP yang tersedia!`;
        } else {
            solusiMsg = `\n\n<b>📌 Solusi:</b>\n• Upgrade ke VIP dengan <code>/buylimit</code>\n• Dapatkan limit hingga 30x per hari\n• Bisa akses SEMUA SMTP dari semua user + SMTP sistem\n• Rotasi random dari semua SMTP yang tersedia!`;
        }
        
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗟𝗜𝗠𝗜𝗧 𝗛𝗔𝗕𝗜𝗦 」</b>\n\n<b>👤 User</b> : @${esc(username)}\n<b>⭐ Role</b> : 🟢 FREE USER\n<b>📊 Limit</b> : ${limitInfo.used}/${limitInfo.maxLimit} hari ini\n\n⏰ Limit akan reset jam 00:00 WIB${solusiMsg}`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    // ========== END UPDATE CEK LIMIT PREMIUM ==========
    
    // Format nomor telepon
    let formattedNumber = formatPhoneToInternational(targetNumber);
    
    let countryInfo = null;
    let isValidNumber = false;
    
    if (parsePhoneNumber) {
        try {
            const phone = parsePhoneNumber(formattedNumber);
            if (phone && phone.isValid()) {
                isValidNumber = true;
                formattedNumber = phone.number;
                countryInfo = {
                    country: phone.country,
                    countryName: getCountryName(phone.country),
                    flag: getCountryFlag(phone.country),
                    callingCode: '+' + phone.countryCallingCode,
                    isValid: true
                };
            } else {
                isValidNumber = false;
                countryInfo = { isValid: false, error: 'Nomor tidak valid' };
            }
        } catch (e) {
            isValidNumber = false;
            countryInfo = { isValid: false, error: e.message };
        }
    } else {
        let digitsOnly = formattedNumber.replace(/[^\d]/g, '');
        if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
            isValidNumber = true;
            countryInfo = { isValid: true, country: null, countryName: 'Unknown', flag: '🌍', callingCode: null };
        } else {
            isValidNumber = false;
            countryInfo = { isValid: false, error: 'Nomor tidak valid' };
        }
    }
    
    if (!isValidNumber) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗡𝗢𝗠𝗢𝗥 𝗧𝗜𝗗𝗔𝗞 𝗩𝗔𝗟𝗜𝗗 」</b>\n\n<b>Error:</b> ${countryInfo?.error || 'Format nomor tidak dikenali'}\n\n<b>Contoh format yang benar:</b>\n• <code>/fix +628123456789</code>\n• <code>/fix +380917665741</code>\n• <code>/fix +79123456789</code>`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const targetNumberForEmail = formattedNumber;
    const displayNumber = formattedNumber;
    
    // Buat konten email dengan METHOD V1
    const emailContent = generateEmailContent(targetNumberForEmail, method);
    const subject = "Best Question From Meta Ai Support";
    const targetEmail = "android@support.whatsapp.com";
    
    // Buat pesan progress
    const processMsg = await ctx.reply(
        `<b>「 🚀 𝗠𝗘𝗠𝗨𝗟𝗔𝗜 𝗣𝗥𝗢𝗦𝗘𝗦 𝗣𝗘𝗡𝗚𝗜𝗥𝗜𝗠𝗔𝗡 」</b>\n\n<b>📱 Nomor</b> : <code>${displayNumber}</code>\n<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n<b>🎯 Metode</b> : ${METHODS.russian.name}\n<b>📨 Target</b> : ${maskEmail(targetEmail)}\n\n<i>⏳ Mengirim email...</i>`,
        { parse_mode: "HTML" }
    );
    
    let sendSuccess = false;
    let smtpUsed = null;
    
    
    // Kirim email
    try {
        const result = await sendEmailWithSMTP(targetEmail, subject, emailContent, userId);
        sendSuccess = true;
        smtpUsed = result.smtpUsed;
        
        // SIMPAN DATA TERAKHIR UNTUK /cekreply
        updateUserLastFix(userId, displayNumber, smtpUsed);
        
        await updateProgressMessage(ctx, processMsg.message_id,
            `<b>「 ✅ 𝗘𝗠𝗔𝗜𝗟 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 𝗗𝗜𝗞𝗜𝗥𝗜𝗠 」</b>\n\n<b>📱 Nomor</b> : <code>${displayNumber}</code>\n<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n<b>🎯 Metode</b> : ${METHODS.russian.name}\n<b>📧 SMTP</b> : ${smtpUsed.type === 'user' ? '✅ Pribadi' : (smtpUsed.type === 'system' ? '📡 Sistem' : '🔧 Default')}\n<b>📨 Email</b> : ${maskEmail(smtpUsed.email)}\n\n✅ Email request verifikasi telah dikirim ke tim support WhatsApp!\n\n⚠️ Proses banding: 30 detik - 1 menit\n\n<i>📅 ${getWIBTime()} WIB</i>`
        );
        
        await sendSuccessNotification(bot, username, userId, displayNumber, countryInfo, METHODS.russian.name, smtpUsed, "Single email");
        
    } catch (error) {
        sendSuccess = false;
        errorMessage = error.message;
        
        await updateProgressMessage(ctx, processMsg.message_id,
            `<b>「 ❌ 𝗘𝗠𝗔𝗜𝗟 𝗚𝗔𝗚𝗔𝗟 𝗗𝗜𝗞𝗜𝗥𝗜𝗠 」</b>\n\n<b>📱 Nomor</b> : <code>${displayNumber}</code>\n<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n<b>🎯 Metode</b> : ${METHODS.russian.name}\n\n❌ Error: ${errorMessage.substring(0, 200)}\n\n━━━━━━━━━━━━━━━━━━━━━\n<b>📌 𝗧𝗨𝗧𝗢𝗥𝗜𝗔𝗟 & 𝗦𝗢𝗟𝗨𝗦𝗜:</b>\n\n<b>🔧 𝗣𝗘𝗡𝗬𝗘𝗕𝗔𝗕 𝗞𝗘𝗚𝗔𝗚𝗔𝗟𝗔𝗡:</b>\n\n1️⃣ <b>𝗦𝗠𝗧𝗣 𝗚𝗔𝗚𝗔𝗟/𝗧𝗜𝗗𝗔𝗞 𝗩𝗔𝗟𝗜𝗗</b>\n   • Gunakan /addsmtp untuk tambah SMTP pribadi\n   • Pastikan Verifikasi 2 Langkah Gmail AKTIF\n\n2️⃣ <b>𝗨𝗣𝗚𝗥𝗔𝗗𝗘 𝗞𝗘 𝗣𝗥𝗘𝗠𝗜𝗨𝗠</b>\n   • Premium user bisa menggunakan SMTP sistem\n   • Gunakan /buylimit untuk upgrade\n\n━━━━━━━━━━━━━━━━━━━━━\n<i>💡 Ketik /buylimit untuk upgrade premium</i>`,
            { parse_mode: "HTML" }
        );
    }
    
    // ========== UPDATE STATISTIK ==========
    const stats = loadRequestStats();
    
    if (sendSuccess) {
        stats.totalSuccess = (stats.totalSuccess || 0) + 1;
    } else {
        stats.totalFailed = (stats.totalFailed || 0) + 1;
    }
    stats.totalRequest = (stats.totalRequest || 0) + 1;
    
    if (!stats.requestHistory) stats.requestHistory = [];
    stats.requestHistory.push({
        userId, username, number: displayNumber,
        country: countryInfo?.country || 'Unknown',
        method: METHODS.russian.name,
        success: sendSuccess, error: errorMessage,
        timestamp: Date.now()
    });
    
    if (stats.requestHistory.length > 1000) {
        stats.requestHistory = stats.requestHistory.slice(-1000);
    }
    
    saveRequestStats(stats);
    
    // ========== UPDATE PENGGUNAAN LIMIT (DIPERBAIKI) ==========
    // Untuk premium user: increment usage
    if (isPremiumActive && sendSuccess) {
        incrementPremiumUsage(userId);
        console.log(chalk.cyan(`[PREMIUM USAGE] User ${userId} menggunakan premium limit (${premiumDetail.remaining - 1}/${premiumDetail.total} tersisa)`));
    }
    
    // Untuk free user (non-premium)
    if (!isPremiumActive && sendSuccess) {
        incrementUserLimit(userId);
    }
    
    if (sendSuccess) {
        incrementUserFixSuccess(userId, username, countryInfo?.country, countryInfo?.countryName);
    }
    
    const newLimitInfo = getUserLimit(userId);
    
    // === AUTO CEK BALASAN TERBARU JIKA EMAIL SUKSES ===
    if (sendSuccess && smtpUsed) {
        const isVipOrOwner = isOwner(userId) || isPremium;
        
        if (isVipOrOwner) {
            // VIP/OWNER: Gunakan Auto Retry (2 menit cek, kirim ulang jika perlu)
            await autoRetryForVIP(ctx, processMsg, smtpUsed, displayNumber, countryInfo, username, userId, newLimitInfo, isPremium, emailContent, subject);
        } else {
            // BASIC USER: Cek sekali saja (tanpa retry)
            await autoCheckReplyWithProgress(ctx, processMsg, smtpUsed, displayNumber, countryInfo, username, userId, newLimitInfo, isPremium);
        }
    }
    
    try {
        await ctx.telegram.editMessageReplyMarkup(chatId, processMsg.message_id, null, successResultKeyboard().reply_markup);
    } catch (e) {}
    
    console.log(chalk.green(`[FIX] ${username} mengirim email untuk ${displayNumber} - Success: ${sendSuccess}`));
}

const USER_LIST_FILE = "./user_list.json";

// Load daftar user yang pernah start ke bot
function loadUserList() {
    try {
        if (!fs.existsSync(USER_LIST_FILE)) {
            fs.writeFileSync(USER_LIST_FILE, JSON.stringify([], null, 2));
            return [];
        }
        return JSON.parse(fs.readFileSync(USER_LIST_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[USER LIST LOAD ERROR]"), e.message);
        return [];
    }
}

// Save daftar user
function saveUserList(users) {
    try {
        fs.writeFileSync(USER_LIST_FILE, JSON.stringify(users, null, 2));
    } catch (e) {
        console.error(chalk.red("[USER LIST SAVE ERROR]"), e.message);
    }
}

// Tambah user ke daftar (ketika /start)
function addUserToList(userId, username, firstName) {
    const users = loadUserList();
    const existing = users.find(u => u.id === userId);
    
    if (!existing) {
        users.push({
            id: userId,
            username: username || firstName || "Unknown",
            firstName: firstName || "Unknown",
            joinedAt: Date.now()
        });
        saveUserList(users);
        console.log(chalk.green(`[USER LIST] User baru: ${userId} (${username || firstName})`));
    } else {
        existing.username = username || existing.username;
        existing.firstName = firstName || existing.firstName;
        saveUserList(users);
    }
}

// Format pesan broadcast
function formatBroadcastMessage(message, isTest = false) {
    const now = getWIBTime();
    const testLabel = isTest ? "[TEST MODE]" : "";
    
    return `<b>📢 ${testLabel} INFORMASI SUPERBOT ${testLabel}</b>

━━━━━━━━━━━━━━━━━━━━━━━━━━━

<b>✉️ Pesan dari Developer:</b>

${escapeHtml(message)}

━━━━━━━━━━━━━━━━━━━━━━━━━━━

<b>💡 TIPS MENGGUNAKAN BOT:</b>

📧 Gunakan SMTP / EMAIL SENDIRI lebih praktis!

Cara menambahkan SMTP sendiri:
1. Aktifkan Verifikasi 2 Langkah di Gmail
2. Buat App Password (16 digit)
3. /addsmtp email@gmail.com|password

Keuntungan pakai SMTP sendiri:
✅ Limit menjadi lebih besar
✅ Email dari akun Anda sendiri
✅ Rotasi random dengan SMTP sistem (untuk VIP)

━━━━━━━━━━━━━━━━━━━━━━━━━━━

<b>📌 COMMAND PENTING:</b>
├ /fix +62xxx - Kirim email request
├ /status - Cek status akun
├ /buylimit - Upgrade ke VIP
├ /cekreply - Cek balasan email
├ /listsmtp - Lihat SMTP terdaftar
└ /addsmtp - Tambah SMTP sendiri

━━━━━━━━━━━━━━━━━━━━━━━━━━━

<i>📅 ${now} WIB</i>

<i>💡 Balas pesan ini jika ada pertanyaan</i>`;
}

// Kirim broadcast ke semua user
async function sendBroadcast(message, ownerId) {
    const users = loadUserList();
    let success = 0;
    let failed = 0;
    let blocked = 0;
    
    const broadcastMessage = formatBroadcastMessage(message, false);
    
    for (const user of users) {
        try {
            await bot.telegram.sendMessage(user.id, broadcastMessage, { 
                parse_mode: "HTML",
                disable_web_page_preview: true
            });
            success++;
            await delay(100);
        } catch (error) {
            if (error.response && error.response.error_code === 403) {
                blocked++;
                console.log(chalk.yellow(`[BROADCAST] User ${user.id} (${user.username}) telah memblokir bot`));
            } else {
                failed++;
                console.log(chalk.red(`[BROADCAST] Gagal kirim ke ${user.id}: ${error.message}`));
            }
        }
    }
    
    return { success, failed, blocked, total: users.length };
}

// Fungsi ini tidak dipakai lagi karena /fix hanya di private chat
// Tapi biarkan saja untuk kompatibilitas
async function canUseFixInGroup(telegram, userId, chatId) {
    return false; // SELALU FALSE karena /fix hanya di private chat
}

function isPrivateChat(chatType) {
    return chatType === "private";
}

async function checkMaintenanceMode(ctx) {
    if (MAINTENANCE_MODE && !isOwner(ctx.from.id)) {
        const msg = await ctx.reply(
            `<b>「 🔧 𝗠𝗔𝗜𝗡𝗧𝗘𝗡𝗔𝗡𝗖𝗘 𝗠𝗢𝗗𝗘 」</b>

⚠️ <b>Bot sedang dalam masa maintenance!</b>

📌 <b>Informasi:</b>
Bot sedang diperbaiki / diupdate oleh Owner.

<i>Mohon coba lagi nanti atau cek channel info bot untuk informasi lebih lanjut.</i>

📢 <a href="${REQUIRED_CHANNEL_LINK}">Klik untuk cek channel official</a>`,
            { parse_mode: "HTML", disable_web_page_preview: true }
        );
        if (msg && msg.message_id) {
            deleteMessage(ctx.chat.id, msg.message_id, 5000);
        }
        return false;
    }
    return true;
}

// ═══════════════════════════════════════════════════════════════════════════
//  NOTIFICATION FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════
async function sendSuccessNotification(bot, username, userId, targetNumber, countryInfo, methodUsed, smtpUsed, batchInfo) {
    const cleanNumber = targetNumber.replace(/\s/g, '');
    const countryDisplay = countryInfo && countryInfo.isValid ? `${countryInfo.flag} ${countryInfo.countryName || countryInfo.country}` : '🌍 Unknown';
    const timestamp = getWIBTime();
    
    // HITUNG USER ROLE & LIMIT
    const isUserPremium = isPremiumUser(userId);
    const isUserOwner = isOwner(userId);
    let userRole = '🟢 BASIC';
    let roleText = 'BASIC';
    
    if (isUserOwner) {
        userRole = '🔴 OWNER';
        roleText = 'OWNER';
    } else if (isUserPremium) {
        userRole = '💎 VIP';
        roleText = 'VIP';
    }
    
    // Hitung sisa limit
    let remainingLimit = 0;
    let totalLimit = 0;
    
    if (isUserOwner) {
        remainingLimit = 999999;
        totalLimit = 999999;
    } else if (isUserPremium) {
        const premiumDetail = getPremiumLimitDetail(userId);
        remainingLimit = premiumDetail.remaining;
        totalLimit = premiumDetail.total;
    } else {
        const limitInfo = getUserLimit(userId);
        remainingLimit = limitInfo.limit;
        totalLimit = limitInfo.maxLimit;
    }
    
    const limitDisplay = `${remainingLimit}/${totalLimit}`;
    
    // Buat link direct ke bot (bukan command /fix)
    const botUsername = bot.botInfo.username;
    const directBotLink = `https://t.me/${botUsername}`;
    
    // NOTIFICATION FORMAT BARU - Tanpa garis ━━━━━
    const notificationText = `<b>✅ 𝗦𝗨𝗞𝗦𝗘𝗦 𝗞𝗜𝗥𝗜𝗠 𝗘𝗠𝗔𝗜𝗟</b>

👤 <b>User</b> : @${esc(username)}
🆔 <b>ID</b>   : <code>${userId}</code>
📱 <b>Nomor</b> : <code>${cleanNumber}</code>
🌍 <b>Negara</b> : ${countryDisplay}
🎯 <b>Metode</b> : ${methodUsed}
📦 <b>Batch</b>  : ${batchInfo}
📧 <b>SMTP</b>   : ${smtpUsed.type === 'user' ? '✅ Pribadi' : (smtpUsed.type === 'system' ? '📡 Sistem' : '🔧 Default')}
📨 <b>Email</b>  : ${maskEmail(smtpUsed.email)}

⭐ <b>USER ROLE</b> : ${userRole}
📊 <b>LIMIT</b>    : ${limitDisplay}

📅 <b>Waktu</b> : ${timestamp} WIB

<b>Bot WhatsApp Fixer</b>`;
    
    // KIRIM KE GROUP dengan tombol FIX NOW
    const keyboard = {
        reply_markup: {
            inline_keyboard: [
                [{ text: "🔴 𝗙𝗜𝗫 𝗡𝗢𝗪", url: directBotLink }]
            ]
        }
    };
    
    try {
        await bot.telegram.sendMessage(NOTIFICATION_GROUP_ID, notificationText, { 
            parse_mode: "HTML",
            ...keyboard
        });
    } catch (error) {
        try {
            await bot.telegram.sendMessage(REQUIRED_GROUP2_ID, notificationText, { 
                parse_mode: "HTML",
                ...keyboard
            });
        } catch (e) {}
    }
}

async function sendPremiumPurchaseNotification(bot, username, userId, plan, amount, limit) {
    const timestamp = getWIBTime();
    
    const notificationText = `<b>「 💎 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 𝗣𝗨𝗥𝗖𝗛𝗔𝗦𝗘 」</b>

<b>👤 User</b> : @${esc(username)}
<b>🆔 ID</b>   : <code>${userId}</code>
<b>📦 Plan</b>  : ${plan}
<b>💰 Harga</b> : Rp ${amount.toLocaleString()}
<b>📊 Limit</b> : ${limit} requests
<b>📅 Waktu</b> : ${timestamp} WIB

━━━━━━━━━━━━━━━━━━━━━
<i>Pembelian premium berhasil!</i>`;
    
    for (const ownerId of OWNER_IDS) {
        try {
            await bot.telegram.sendMessage(ownerId, notificationText, { parse_mode: "HTML" });
        } catch (e) {}
    }
    
    try {
        await bot.telegram.sendMessage(NOTIFICATION_GROUP_ID, notificationText, { parse_mode: "HTML" });
    } catch (error) {
        try {
            await bot.telegram.sendMessage(REQUIRED_GROUP2_ID, notificationText, { parse_mode: "HTML" });
        } catch (e) {}
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  CAPTION / MESSAGE FORMATS
// ═══════════════════════════════════════════════════════════════════════════

function formatFixAccessDeniedCaption() {
    return `<b>「 ❌ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗧𝗢𝗟𝗔𝗞 」</b>

🔒 <b>/fix</b> HANYA tersedia di:
├ <b>PRIVATE CHAT BOT</b>
└ <b>GROUP OFFICIAL 1</b>

❌ Tidak bisa digunakan di group lain!

<i>Silakan buka chat pribadi dengan bot atau join group official 1</i>`;
}

function formatFixOnlyPrivateCaption() {
    return `<b>「 ❌ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗧𝗢𝗟𝗔𝗞 」</b>

🔒 <b>/fix</b> HANYA bisa digunakan di <b>GROUP OFFICIAL</b>!

❌ Tidak bisa digunakan di <b>PRIVATE CHAT</b>!

📌 <b>Silakan bergabung dan gunakan di group official:</b>
├ <a href="${REQUIRED_GROUP1_LINK}">Group Official 1</a>
└ <a href="${REQUIRED_GROUP2_LINK}">Group Official 2</a>

<i>💡 Bot hanya merespon perintah /fix di dalam group official</i>`;
}

function formatSMTPOnlyPrivateCaption() {
    return `<b>「 ❌ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗧𝗢𝗟𝗔𝗞 」</b>

🔒 <b>Command SMTP</b> HANYA tersedia di <b>PRIVATE CHAT BOT</b>.

❌ Tidak bisa digunakan di group!

<b>Command yang tidak tersedia di group:</b>
• /addsmtp
• /listsmtp
• /delsmtp

<i>Silakan buka chat pribadi dengan bot ini untuk menggunakan command SMTP</i>`;
}

function formatStartAccessDeniedCaption() {
    return `<b>「 ❌ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗧𝗢𝗟𝗔𝗞 」</b>

🔒 <b>/start</b> hanya dapat diakses setelah bergabung ke:

✅ <b>Channel Official</b>
✅ <b>Group Official 1</b>
✅ <b>Group Official 2</b>

👇 <b>Klik tombol di bawah untuk bergabung:</b>`;
}

function formatGroupNotAllowedCaption() {
    return `<b>「 🚫 𝗣𝗘𝗥𝗜𝗡𝗚𝗔𝗧𝗔𝗡 」</b>

⚠️ Bot tidak dapat digunakan di GROUP!

📌 <b>Informasi:</b>
• Fitur SMTP hanya di PRIVATE CHAT
• Command /fix bisa di PRIVATE CHAT & GROUP OFFICIAL 1

<i>Silakan buka chat pribadi untuk menggunakan bot</i>`;
}

function formatMethodRequestCaption(targetNumber) {
    return `<b>「 🌍 𝗣𝗜𝗟𝗜𝗛 𝗠𝗘𝗧𝗢𝗗𝗘 𝗕𝗔𝗡𝗗𝗜𝗡𝗚 」</b>

<b>📱 Nomor Target:</b> <code>${targetNumber}</code>

<b>📝 Silakan pilih metode banding:</b>

<i>💡 Tips:</i>
• Pilih metode sesuai negara nomor target
• Metode Random akan dipilihkan secara acak
• Gunakan <code>/metode off</code> untuk auto-random
• Gunakan <code>/metode on</code> untuk pilihan manual

<b>📌 Available Methods:</b>
🇷🇺 𝗥𝘂𝘀𝘀𝗶𝗮
🇸🇦 𝗔𝗿𝗮𝗯𝗶𝗰  
🇮🇩 𝗜𝗻𝗱𝗼𝗻𝗲𝘀𝗶𝗮
🇩🇪 𝗚𝗲𝗿𝗺𝗮𝗻𝘆
🇫🇷 𝗙𝗿𝗮𝗻𝗰𝗲
🎲 𝗥𝗮𝗻𝗱𝗼𝗺`;
}

function formatBusinessConfirmationCaption(targetNumber) {
    return `<b>「 🔍 𝗞𝗢𝗡𝗙𝗜𝗥𝗠𝗔𝗦𝗜 𝗪𝗛𝗔𝗧𝗦𝗔𝗣𝗣 𝗕𝗨𝗦𝗜𝗡𝗘𝗦𝗦 」</b>

<b>📱 Nomor Target:</b> <code>${targetNumber}</code>

<b>❓ Apakah nomor ini adalah nomor yang terdaftar di aplikasi WhatsApp Business?</b>

<i>Pilih salah satu opsi di bawah:</i>`;
}

function mainCaption() {
    const globalStats = getGlobalStats();
    const countryStats = getCountryStatsSorted();
    
    let countryList = "";
    const topCountries = countryStats.slice(0, 5);
    for (const country of topCountries) {
        countryList += `└ ${country.flag || '🌍'} ${country.name} : ${country.count.toLocaleString()}\n`;
    }
    
    if (countryList === "") {
        countryList = "└ Belum ada data fix\n";
    }
    
    return `
<b># 𝗘𝗠𝗔𝗜𝗟 𝗖𝗢𝗠𝗠𝗔𝗡𝗗𝗦</b>
─▢ /fix +62xxx
─▢ /addsmtp email|pass
─▢ /listsmtp
─▢ /delsmtp [id]

<b># 𝗜𝗡𝗙𝗢 𝗖𝗢𝗠𝗠𝗔𝗡𝗗𝗦</b>
─▢ /status
─▢ /premiuminfo
─▢ /metode on/off
─▢ /buylimit

<b># 𝗢𝗪𝗡𝗘𝗥 𝗖𝗢𝗠𝗠𝗔𝗡𝗗𝗦</b>
─▢ /addgmail email|pass
─▢ /listgmail
─▢ /delgmail {id}
─▢ /resetlimit
─▢ /smtpstats
─▢ /addlimit {id} {limit}
─▢ /lockall on/off
─▢ /listtrx

<i>Klik tombol di bawah untuk navigasi</i>

⚠️ <b>Catatan:</b> 
• Command SMTP HANYA di PRIVATE CHAT
• /fix bisa di PRIVATE CHAT & GROUP OFFICIAL 1`;
}

function welcomeCaption(username, userId) {
    const userStats = getUserFixStats(userId);
    const globalStats = getGlobalStats();
    const countryStats = getCountryStatsSorted();
    const premiumInfo = getUserPremiumInfo(userId);
    
    let countryList = "";
    const topCountries = countryStats.slice(0, 5);
    for (const country of topCountries) {
        countryList += `└ ${country.flag || '🌍'} ${country.name} : ${country.count.toLocaleString()}\n`;
    }
    
    if (countryList === "") {
        countryList = "└ Belum ada data fix\n";
    }
    
    let maintenanceStatus = MAINTENANCE_MODE ? "🔧 MAINTENANCE ACTIVE" : "✅ Normal";
    let premiumStatus = premiumInfo ? `✅ Premium (${premiumInfo.used}/${premiumInfo.limit} limit)` : "❌ Free User";
    
    return `<b>「 👋 𝗦𝗘𝗟𝗔𝗠𝗔𝗧 𝗗𝗔𝗧𝗔𝗡𝗚 」</b>

<b>👤 Welcome</b> : @${esc(username)}!
<b>🆔 User ID</b> : <code>${userId}</code>
<b>🔧 Bot Status</b> : ${maintenanceStatus}
<b>💎 Premium Status</b> : ${premiumStatus}

<b>🏆 𝗧𝗢𝗣 𝗖𝗢𝗨𝗡𝗧𝗥𝗬 𝗙𝗜𝗫</b>
${countryList}
<b>📈 𝗚𝗟𝗢𝗕𝗔𝗟</b>
├ Global Request : ${globalStats.totalRequest.toLocaleString()}
├ Total Success  : ${globalStats.totalSuccess.toLocaleString()}
└ Total Failed   : ${globalStats.totalFailed.toLocaleString()}
${mainCaption()}`;
}

function formatEmailInfoCaption() {
    return `<b>「 ✉️ 𝗞𝗜𝗥𝗜𝗠 𝗘𝗠𝗔𝗜𝗟 𝗥𝗘𝗤𝗨𝗘𝗦𝗧 」</b>

<b>📝 Cara penggunaan:</b>
─▢ <code>/fix +628123456789</code>
─▢ <code>/fix 628123456789</code>
─▢ <code>/fix 08123456789</code>

<b>⚠️ PENTING:</b>
🔒 <b>/fix</b> bisa digunakan di:
├ <b>PRIVATE CHAT BOT</b>
└ <b>GROUP OFFICIAL 1</b>

🔒 <b>Command SMTP</b> HANYA di PRIVATE CHAT!

<b>📌 Keterangan:</b>
Bot akan mengirim email permintaan verifikasi akun ke WhatsApp Support.

<b>⚠️ NOTE:</b>
• Nomor tidak terdaftar tetap diproses
• Proses banding 30 detik - 1 menit
• Maksimal 2x kirim per hari (free)
• UNLIMITED dengan membeli limit premium

<i>💡 Gunakan /buylimit untuk mendapatkan limit premium!</i>`;
}

function formatStatusCaption(userId, username) {
    const userStats = getUserFixStats(userId);
    const globalStats = getGlobalStats();
    const limitInfo = getUserLimit(userId);
    const userSMTPs = getUserSMTPList(userId);
    const premiumInfo = getUserPremiumInfo(userId);
    
    let smtpDisplay = "Tidak ada";
    if (userSMTPs.length > 0) {
        smtpDisplay = `${userSMTPs.length} SMTP aktif\n`;
        for (let i = 0; i < Math.min(userSMTPs.length, 3); i++) {
            smtpDisplay += `   └ ${maskEmail(userSMTPs[i].email)}\n`;
        }
        if (userSMTPs.length > 3) {
            smtpDisplay += `   └ dan ${userSMTPs.length - 3} lainnya\n`;
        }
    }
    
    const methodPref = getUserMethodPreference(userId);
    const methodStatus = methodPref === 'on' ? '✅ Manual (pilih metode)' : '🎲 Auto-random';
    
    let maintenanceStatus = MAINTENANCE_MODE ? "🔧 Maintenance Active" : "✅ Normal";
    
    let limitDisplay = "";
    if (premiumInfo) {
        limitDisplay = `💎 Premium: ${premiumInfo.used}/${premiumInfo.limit} limit tersisa`;
    } else if (limitInfo.isFree) {
        limitDisplay = `📊 Free: ${limitInfo.used}/${limitInfo.maxLimit} hari ini`;
    } else if (limitInfo.isCustom) {
        limitDisplay = `👑 Custom: ${limitInfo.used}/${limitInfo.maxLimit} hari ini`;
    }
    
    return `<b>「 📊 𝗦𝗧𝗔𝗧𝗨𝗦 𝗨𝗦𝗘𝗥 」</b>

<b>👤 User</b>        : @${esc(username)}
<b>🆔 ID</b>          : <code>${userId}</code>
<b>🔧 Bot Status</b>   : ${maintenanceStatus}

<b>📊 𝗦𝗧𝗔𝗧𝗜𝗦𝗧𝗜𝗞 𝗙𝗜𝗫</b>
├ Today Request : ${userStats.todayCount} kali
├ Total Success : ${userStats.totalSuccess}
└ ${limitDisplay}

<b>📧 𝗦𝗠𝗧𝗣 𝗜𝗡𝗙𝗢</b>
├ Status        : ${userStats.hasSMTP ? '✅ Memiliki SMTP' : '❌ Tidak ada SMTP'}
├ SMTP Terdaftar: ${smtpDisplay}
└ Metode Banding: ${methodStatus}

<b>🤖 𝗕𝗢𝗧 𝗜𝗡𝗙𝗢</b>
├ Version       : ${config.VERSION}
├ Uptime        : ${runtime()}
├ Time (WIB)    : ${getWIBTime()}

<b>📈 𝗚𝗟𝗢𝗕𝗔𝗟</b>
├ Total Success : ${globalStats.totalSuccess.toLocaleString()}
├ Total Failed  : ${globalStats.totalFailed.toLocaleString()}
└ Total Request : ${globalStats.totalRequest.toLocaleString()}

<i>📢 Gunakan /metode on/off untuk setting metode banding</i>`;
}

function formatPremiumInfoCaption(userId, username) {
    const premiumInfo = getUserPremiumInfo(userId);
    const userSMTPs = getUserSMTPList(userId);
    const limitInfo = getUserLimit(userId);
    
    if (premiumInfo) {
        const remainingDays = Math.ceil((premiumInfo.expireAt - Date.now()) / (1000 * 60 * 60 * 24));
        return `<b>「 ⭐ 𝗦𝗧𝗔𝗧𝗨𝗦 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>

<b>👤 User</b>        : @${esc(username)}
<b>🏷️ Status</b>      : ✅ <b>PREMIUM ACTIVE</b>
<b>📦 Plan</b>         : ${premiumInfo.plan}
<b>📊 Limit</b>        : ${premiumInfo.used}/${premiumInfo.limit} digunakan
<b>⏰ Expired</b>      : ${remainingDays} hari lagi

<i>Terima kasih telah menjadi member premium!</i>`;
    } else if (userSMTPs.length > 0) {
        return `<b>「 ⭐ 𝗦𝗧𝗔𝗧𝗨𝗦 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>

<b>👤 User</b>       : @${esc(username)}
<b>🏷️ Status</b>     : 🆓 <b>FREE USER (dengan SMTP)</b>
<b>📊 Batas Kirim</b> : ${limitInfo.used}/${limitInfo.maxLimit} hari ini

<b>💎 Upgrade ke Premium untuk limit lebih besar!</b>

Gunakan <code>/buylimit</code> untuk membeli limit premium.

<i>📖 Ketik /buylimit untuk info lebih lanjut</i>`;
    } else {
        return `<b>「 ⭐ 𝗦𝗧𝗔𝗧𝗨𝗦 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>

<b>👤 User</b>       : @${esc(username)}
<b>🏷️ Status</b>     : ❌ <b>FREE USER</b>
<b>📊 Batas Kirim</b> : ${limitInfo.used}/${limitInfo.maxLimit} hari ini

<b>💎 Ingin UNLIMITED?</b>

Upgrade ke Premium:
<code>/buylimit</code>

✅ Limit hingga 30 request
✅ Bisa menggunakan SMTP sistem
✅ Support prioritas

<i>📖 Ketik /buylimit untuk info lebih lanjut</i>`;
    }
}

function formatEmailSendSuccess(username, userId, targetNumber, countryInfo, smtpUsed, limitRemaining, isUnlimited, methodUsed, batchInfo) {
    const limitText = isUnlimited ? "♾️ Unlimited" : `${limitRemaining}/2 hari ini`;
    const countryDisplay = countryInfo && countryInfo.isValid ? `${countryInfo.flag} ${countryInfo.countryName || countryInfo.country}` : '🌍 Unknown';
    const cleanNumber = targetNumber.replace(/\s/g, '');
    
    return `<b>「 ✅ 𝗘𝗠𝗔𝗜𝗟 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 𝗗𝗜𝗞𝗜𝗥𝗜𝗠 」</b>

<b>👤 Request By</b> : @${esc(username)} (${userId})
<b>📱 Nomor</b>      : <code>${cleanNumber}</code>
<b>🌍 Negara</b>     : ${countryDisplay}
<b>📊 Sisa Limit</b> : ${limitText}
<b>📧 Menggunakan</b> : ${smtpUsed.type === 'user' ? 'SMTP Pribadi' : (smtpUsed.type === 'system' ? 'SMTP Sistem' : 'SMTP Default')}
<b>📨 Email Dari</b>  : ${maskEmail(smtpUsed.email)}
<b>🎯 Metode</b>      : ${methodUsed}
<b>📦 Batch</b>       : ${batchInfo}

✅ Email request verifikasi akun telah dikirim ke tim support WhatsApp.

⚠️ Proses banding: 30 detik - 1 menit

${!isUnlimited ? '\n💡 <i>Ingin limit lebih besar? Gunakan /buylimit untuk upgrade premium</i>' : '<i>💡 Anda sudah premium! Terima kasih sudah menggunakan layanan kami</i>'}

<i>📅 ${getWIBTime()} WIB</i>`;
}

// ═══════════════════════════════════════════════════════════════════════════
//  OWNER COMMAND - /lockall (Maintenance Mode)
// ═══════════════════════════════════════════════════════════════════════════
bot.command("lockall", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    if (!args[0] || (args[0] !== 'on' && args[0] !== 'off')) {
        return ctx.reply(
            `<b>「 🔧 𝗟𝗢𝗖𝗞𝗔𝗟𝗟 𝗖𝗢𝗠𝗠𝗔𝗡𝗗 」</b>

<b>📌 Status Saat Ini:</b>
${MAINTENANCE_MODE ? '🔧 MAINTENANCE MODE ACTIVE' : '✅ NORMAL MODE'}

<b>📝 Cara Penggunaan:</b>
• <code>/lockall on</code>  - Aktifkan maintenance mode (kunci semua fitur user)
• <code>/lockall off</code> - Nonaktifkan maintenance mode

<b>ℹ️ Keterangan:</b>
Ketika maintenance mode aktif:
• Semua command user akan ditolak
• User akan melihat pesan "Bot Sedang Maintenance"
• Owner tetap bisa menggunakan semua command

<i>💡 Gunakan saat ingin melakukan perbaikan/update bot</i>`,
            { parse_mode: "HTML" }
        );
    }
    
    const mode = args[0];
    if (mode === 'on') {
        MAINTENANCE_MODE = true;
        await ctx.reply(
            `<b>「 🔧 𝗠𝗔𝗜𝗡𝗧𝗘𝗡𝗔𝗡𝗖𝗘 𝗠𝗢𝗗𝗘 𝗔𝗖𝗧𝗜𝗩𝗔𝗧𝗘𝗗 」</b>

✅ Semua command user telah dikunci!
✅ User akan melihat pesan maintenance.
✅ Owner tetap dapat mengakses semua command.

<i>Gunakan /lockall off untuk menonaktifkan</i>`,
            { parse_mode: "HTML" }
        );
        
        try {
            await bot.telegram.sendMessage(NOTIFICATION_GROUP_ID, 
                `<b>「 🔧 𝗠𝗔𝗜𝗡𝗧𝗘𝗡𝗔𝗡𝗖𝗘 𝗠𝗢𝗗𝗘 」</b>

⚠️ Bot sedang dalam maintenance!
📌 Semua fitur user sementara dinonaktifkan.

<i>Mohon tunggu hingga maintenance selesai.</i>`,
                { parse_mode: "HTML" }
            );
        } catch (e) {}
        
        console.log(chalk.red("[MAINTENANCE] Maintenance mode ACTIVATED"));
    } else {
        MAINTENANCE_MODE = false;
        await ctx.reply(
            `<b>「 ✅ 𝗠𝗔𝗜𝗡𝗧𝗘𝗡𝗔𝗡𝗖𝗘 𝗠𝗢𝗗𝗘 𝗗𝗘𝗔𝗖𝗧𝗜𝗩𝗔𝗧𝗘𝗗 」</b>

✅ Semua command user telah dibuka kembali!
✅ Bot kembali normal.

<i>User sekarang dapat menggunakan bot kembali.</i>`,
            { parse_mode: "HTML" }
        );
        
        try {
            await bot.telegram.sendMessage(NOTIFICATION_GROUP_ID, 
                `<b>「 ✅ 𝗕𝗢𝗧 𝗡𝗢𝗥𝗠𝗔𝗟 𝗞𝗘𝗠𝗕𝗔𝗟𝗜 」</b>

✅ Bot telah kembali normal!
✅ Semua fitur sudah dapat digunakan.

<i>Terima kasih atas kesabarannya.</i>`,
                { parse_mode: "HTML" }
            );
        } catch (e) {}
        
        console.log(chalk.green("[MAINTENANCE] Maintenance mode DEACTIVATED"));
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  OWNER COMMAND - /listtrx
// ═══════════════════════════════════════════════════════════════════════════
bot.command("listtrx", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    let page = 1;
    if (args[0] && !isNaN(parseInt(args[0]))) {
        page = parseInt(args[0]);
    }
    
    const { transactions, totalPages, currentPage, totalAmount } = getTransactionHistory(page, 10);
    
    if (transactions.length === 0) {
        return ctx.reply(
            `<b>「 📋 𝗗𝗔𝗙𝗧𝗔𝗥 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 」</b>

<i>Belum ada transaksi yang tercatat.</i>

<b>💰 Total Pendapatan: Rp 0</b>`,
            { parse_mode: "HTML", ...resultKeyboard() }
        );
    }
    
    let transactionList = "";
    for (let i = 0; i < transactions.length; i++) {
        const trx = transactions[i];
        const date = new Date(trx.completedAt).toLocaleString('id-ID');
        transactionList += `<b>${i + 1}.</b> 🧾 <b>${trx.plan}</b> - Rp ${trx.amount.toLocaleString()}\n`;
        transactionList += `   └ @${esc(trx.username)} | ${date}\n`;
    }
    
    await ctx.reply(
        `<b>「 📋 𝗗𝗔𝗙𝗧𝗔𝗥 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 」</b>

${transactionList}

<b>💰 Total Pendapatan: Rp ${totalAmount.toLocaleString()}</b>
<b>📊 Halaman: ${currentPage}/${totalPages}</b>

<i>Gunakan tombol di bawah untuk navigasi</i>`,
        { parse_mode: "HTML", ...transactionKeyboard(currentPage, totalPages) }
    );
});

// ═══════════════════════════════════════════════════════════════════════════
//  TRANSACTION PAGE CALLBACK
// ═══════════════════════════════════════════════════════════════════════════
bot.action(/trx_page_(\d+)/, async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.answerCbQuery("❌ Akses ditolak!", { show_alert: true });
    }
    
    const page = parseInt(ctx.match[1]);
    const { transactions, totalPages, currentPage, totalAmount } = getTransactionHistory(page, 10);
    
    if (transactions.length === 0) {
        await ctx.answerCbQuery("Tidak ada transaksi di halaman ini", { show_alert: true });
        return;
    }
    
    let transactionList = "";
    for (let i = 0; i < transactions.length; i++) {
        const trx = transactions[i];
        const date = new Date(trx.completedAt).toLocaleString('id-ID');
        transactionList += `<b>${i + 1}.</b> 🧾 <b>${trx.plan}</b> - Rp ${trx.amount.toLocaleString()}\n`;
        transactionList += `   └ @${esc(trx.username)} | ${date}\n`;
    }
    
    await ctx.editMessageText(
        `<b>「 📋 𝗗𝗔𝗙𝗧𝗔𝗥 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 」</b>

${transactionList}

<b>💰 Total Pendapatan: Rp ${totalAmount.toLocaleString()}</b>
<b>📊 Halaman: ${currentPage}/${totalPages}</b>

<i>Gunakan tombol di bawah untuk navigasi</i>`,
        { parse_mode: "HTML", ...transactionKeyboard(currentPage, totalPages) }
    );
    
    await ctx.answerCbQuery();
});

// ═══════════════════════════════════════════════════════════════════════════
//  START COMMAND
// ═══════════════════════════════════════════════════════════════════════════
bot.start(async (ctx) => {
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "Unknown";
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    const firstName = ctx.from.first_name || "";
    
    addUserToList(userId, username, firstName);
    
    if (chatType !== "private") {
        const msg = await ctx.reply(formatGroupNotAllowedCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const welcomeMsg = welcomeCaption(username, userId);
    
    return ctx.replyWithPhoto(BANNER, { 
        caption: welcomeMsg, 
        parse_mode: "HTML", 
        ...mainKeyboard() 
    });
});

// ═══════════════════════════════════════════════════════════════════════════
//  VALIDATE JOIN CALLBACK
// ═══════════════════════════════════════════════════════════════════════════
bot.action("validate_join", async (ctx) => {
    const userId = ctx.from.id;
    const isFullMember = await checkFullMembership(ctx.telegram, userId);
    
    if (!isFullMember) {
        return ctx.answerCbQuery("❌ Kamu belum bergabung! Join Channel & 2 Group Official dulu ya.", { show_alert: true });
    }
    
    await ctx.answerCbQuery("✅ Akses terverifikasi!");
    
    try { 
        await ctx.editMessageCaption(`<b>「 ✅ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗩𝗘𝗥𝗜𝗙𝗜𝗞𝗔𝗦𝗜 」</b>

Selamat, kamu sudah bergabung dengan:
✅ Channel Official
✅ Group Official 1
✅ Group Official 2

<i>Menu akan terbuka dalam 5 detik...</i>`, { parse_mode: "HTML", ...noKeyboard() }); 
    } catch {}
    
    await delay(5000); 
    
    try { 
        await ctx.deleteMessage(); 
    } catch {}
    
    const username = ctx.from.username || ctx.from.first_name || "Unknown";
    const welcomeMsg = welcomeCaption(username, userId);
    
    await ctx.replyWithPhoto(BANNER, { 
        caption: welcomeMsg, 
        parse_mode: "HTML", 
        ...mainKeyboard() 
    });
});

// ═══════════════════════════════════════════════════════════════════════════
//  CALLBACKS
// ═══════════════════════════════════════════════════════════════════════════
bot.action("back_main", async (ctx) => {
    await ctx.answerCbQuery();
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "Unknown";
    const welcomeMsg = welcomeCaption(username, userId);
    try { 
        await ctx.editMessageCaption(welcomeMsg, { parse_mode: "HTML", ...mainKeyboard() });
    } catch { 
        await ctx.replyWithPhoto(BANNER, { caption: welcomeMsg, parse_mode: "HTML", ...mainKeyboard() });
    }
});

bot.action("status_menu", async (ctx) => {
    await ctx.answerCbQuery();
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "Unknown";
    const caption = formatStatusCaption(userId, username);
    try { 
        await ctx.editMessageCaption(caption, { parse_mode: "HTML", ...resultKeyboard() });
    } catch { 
        await ctx.replyWithPhoto(BANNER, { caption: caption, parse_mode: "HTML", ...resultKeyboard() });
    }
});

bot.action("buy_menu", async (ctx) => {
    await ctx.answerCbQuery();
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    
    const caption = `<b>「 💎 𝗕𝗨𝗬 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 𝗟𝗜𝗠𝗜𝗧 」</b>

<b>👤 User</b> : @${esc(username)}

<b>💰 Harga & Plan:</b>
• 10 Limit  : Rp 3.500
• 15 Limit  : Rp 5.000
• 20 Limit  : Rp 7.500
• 25 Limit  : Rp 12.000
• 30 Limit  : Rp 15.000

<b>💎 Keuntungan Premium:</b>
• Limit request sesuai plan yang dipilih
• Bisa menggunakan SMTP sistem (jika tidak punya SMTP sendiri)
• Proses lebih cepat (batch 3x pengiriman)
• Support prioritas

<b>📌 Catatan Penting:</b>
• Premium berlaku selama 30 hari
• Limit akan reset setiap hari
• Wajib memiliki minimal 1 SMTP sendiri jika tidak mau pakai SMTP sistem

<i>Pilih plan yang kamu inginkan 👇</i>`;
    
    try { 
        await ctx.editMessageCaption(caption, { parse_mode: "HTML", ...premiumPlanKeyboard() });
    } catch { 
        await ctx.replyWithPhoto(BANNER, { caption: caption, parse_mode: "HTML", ...premiumPlanKeyboard() });
    }
});

bot.action("email_menu", async (ctx) => {
    await ctx.answerCbQuery();
    try { 
        await ctx.editMessageCaption(formatEmailInfoCaption(), { parse_mode: "HTML", ...emailMenuKeyboard() });
    } catch { 
        await ctx.replyWithPhoto(BANNER, { caption: formatEmailInfoCaption(), parse_mode: "HTML", ...emailMenuKeyboard() });
    }
});

bot.action("tutorial_menu", async (ctx) => {
    await ctx.answerCbQuery();
    const caption = `<b>「 📖 𝗧𝗨𝗧𝗢𝗥𝗜𝗔𝗟 𝗠𝗘𝗡𝗨 」</b>

Pilih tutorial yang ingin Anda lihat:

<i>Klik tombol di bawah untuk memilih</i>`;
    try { 
        await ctx.editMessageCaption(caption, { parse_mode: "HTML", ...tutorialMenuKeyboard() });
    } catch { 
        await ctx.replyWithPhoto(BANNER, { caption: caption, parse_mode: "HTML", ...tutorialMenuKeyboard() });
    }
});

bot.action("smtp_tutorial", async (ctx) => {
    await ctx.answerCbQuery();
    const chatId = ctx.chat.id;
    const isPrivate = ctx.chat.type === "private";
    const timeout = isPrivate ? 300000 : 60000;
    
    let msgId = null;
    try { 
        const sent = await ctx.replyWithPhoto(BANNER, { caption: formatSMTPTutorial(), parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    } catch { 
        const sent = await ctx.reply(formatSMTPTutorial(), { parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    }
    if (msgId) deleteMessage(chatId, msgId, timeout);
});

function formatSMTPTutorial() {
    return `<b>「 📖 𝗧𝗨𝗧𝗢𝗥𝗜𝗔𝗟 𝗦𝗠𝗧𝗣 𝗟𝗘𝗡𝗚𝗞𝗔𝗣 」</b>

<b>📌 Apa itu SMTP?</b>
SMTP adalah protokol untuk mengirim email.

<b>🔧 Cara Membuat App Password Gmail:</b>

<b>📱 VIA HP (Android/iOS):</b>
1. Buka Gmail → Foto Profil
2. Kelola Akun Google → Keamanan
3. Aktifkan Verifikasi 2 langkah
4. Cari Kata Sandi Aplikasi
5. Pilih:
   • Aplikasi: Email/Mail
   • Perangkat: Lainnya
   • Nama: BotWA
6. Klik Buat/Generate
7. Copy password 16 digit

<b>💻 VIA KOMPUTER:</b>
1. myaccount.google.com
2. Keamanan → Verifikasi 2 langkah
3. Kata Sandi Aplikasi
4. Pilih Mail → Lainnya
5. Buat → Copy password

<b>⚠️ Syarat App Password:</b>
• Verifikasi 2 Langkah AKTIF
• Akun Google aktif

<b>📋 Command SMTP:</b>
• /addsmtp email|pass - Tambah SMTP
• /listsmtp - Lihat daftar SMTP
• /delsmtp [id] - Hapus SMTP
• /fix +62xxx - Kirim email

<i>💡 Hanya bisa di PRIVATE CHAT BOT!</i>`;
}

function formatUsageTutorial() {
    return `<b>「 📝 𝗖𝗔𝗥𝗔 𝗣𝗔𝗞𝗔𝗜 /𝗳𝗶𝘅 」</b>

<b>📌 Format Penggunaan:</b>
─▢ <code>/fix +628123456789</code>
─▢ <code>/fix 628123456789</code>
─▢ <code>/fix 08123456789</code>

<b>⚠️ PENTING:</b>
🔒 <b>/fix</b> bisa digunakan di:
├ <b>PRIVATE CHAT BOT</b>
└ <b>GROUP OFFICIAL 1</b>

<b>📌 Contoh Nomor Berbagai Negara:</b>
• Indonesia : +628123456789
• Ukraina   : +380917665741
• Rusia     : +79123456789
• Jerman    : +4915123456789

<b>⚡ Proses:</b>
1. Bot mengirim email ke WhatsApp Support
2. Tunggu 30 detik - 1 menit
3. Cek email untuk hasil banding

<b>💎 Limit Pengiriman:</b>
• Free User : 2x per hari
• Premium   : Sesuai plan yang dibeli

<i>📢 Gunakan /buylimit untuk upgrade premium!</i>`;
}

bot.action("add_smtp_tutorial", async (ctx) => {
    await ctx.answerCbQuery();
    const chatId = ctx.chat.id;
    const isPrivate = ctx.chat.type === "private";
    const timeout = isPrivate ? 300000 : 60000;
    
    let msgId = null;
    try { 
        const sent = await ctx.replyWithPhoto(BANNER, { caption: getAddSMTPTutorial(isPrivate), parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    } catch { 
        const sent = await ctx.reply(getAddSMTPTutorial(isPrivate), { parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    }
    if (msgId) deleteMessage(chatId, msgId, timeout);
});

bot.action("usage_tutorial", async (ctx) => {
    await ctx.answerCbQuery();
    const chatId = ctx.chat.id;
    const isPrivate = ctx.chat.type === "private";
    const timeout = isPrivate ? 300000 : 60000;
    
    let msgId = null;
    try { 
        const sent = await ctx.replyWithPhoto(BANNER, { caption: formatUsageTutorial(), parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    } catch { 
        const sent = await ctx.reply(formatUsageTutorial(), { parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    }
    if (msgId) deleteMessage(chatId, msgId, timeout);
});

bot.action("premium_info", async (ctx) => {
    await ctx.answerCbQuery();
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const caption = formatPremiumInfoCaption(userId, username);
    const chatId = ctx.chat.id;
    const isPrivate = ctx.chat.type === "private";
    const timeout = isPrivate ? 300000 : 60000;
    
    let msgId = null;
    try { 
        const sent = await ctx.replyWithPhoto(BANNER, { caption: caption, parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    } catch { 
        const sent = await ctx.reply(caption, { parse_mode: "HTML", ...backToMenuKeyboard() }); 
        msgId = sent.message_id; 
    }
    if (msgId) deleteMessage(chatId, msgId, timeout);
});

// ═══════════════════════════════════════════════════════════════════════════
//  PREMIUM PLAN CALLBACKS
// ═══════════════════════════════════════════════════════════════════════════
bot.action(/plan_(\d+limit)/, async (ctx) => {
    const plan = ctx.match[1];
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const chatId = ctx.chat.id;
    
    const planConfig = PLAN_CONFIG[plan];
    if (!planConfig) {
        return ctx.answerCbQuery("Plan tidak tersedia!", { show_alert: true });
    }
    
    await ctx.answerCbQuery(`Memilih ${planConfig.label} - Rp ${planConfig.price.toLocaleString()}`);
    
    const warningMsg = await ctx.reply(
        `<b>「 ⚠️ 𝗞𝗢𝗡𝗙𝗜𝗥𝗠𝗔𝗦𝗜 𝗣𝗘𝗠𝗕𝗘𝗟𝗜𝗔𝗡 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>

<b>👤 User</b> : @${esc(username)}

<b>📦 Plan Dipilih</b> : ${planConfig.label}
<b>💰 Harga</b>       : Rp ${planConfig.price.toLocaleString()}
<b>📊 Limit</b>        : ${planConfig.limit} request/hari

<b>📢 𝗣𝗘𝗥𝗜𝗡𝗚𝗔𝗧𝗔𝗡 𝗣𝗘𝗡𝗧𝗜𝗡𝗚:</b>
• ❌ <b>Jangan membuat transaksi palsu!</b>
• ❌ <b>Jangan iseng/buat-buat transaksi tanpa bayar!</b>
• ⚠️ Jika melanggar, anda akan di<b>BANNED 5 JAM</b> dari bot!
• ⚠️ Setelah 5 jam, banned akan otomatis dibuka.

<b>Apakah anda yakin ingin membeli premium?</b>

<i>Wajib baca ketentuan di atas dengan teliti!</i>`,
        { parse_mode: "HTML", ...rawKeyboard([[ cbBtn("𝗬𝗮, 𝘀𝗮𝘆𝗮 𝘆𝗮𝗸𝗶𝗻 𝗶𝗻𝗴𝗶𝗻 𝗺𝗲𝗺𝗯𝗲𝗹𝗶", `confirm_buy_${plan}`, "primary") ]]) }
    );
    
    setTimeout(async () => {
        try {
            await ctx.deleteMessage(warningMsg.message_id);
        } catch (e) {}
    }, 30000);
});

bot.action(/confirm_buy_(\d+limit)/, async (ctx) => {
    const plan = ctx.match[1];
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const chatId = ctx.chat.id;
    
    const planConfig = PLAN_CONFIG[plan];
    if (!planConfig) {
        return ctx.answerCbQuery("Plan tidak tersedia!", { show_alert: true });
    }
    
    await ctx.answerCbQuery("Memproses pembayaran...");
    
    const orderId = `WA_${userId}_${Date.now()}`;
    const amount = planConfig.price;
    
    try {
        // Kirim pesan loading
        const loadingMsg = await ctx.reply(
            `<b>「 ⏳ 𝗠𝗘𝗠𝗣𝗥𝗢𝗦𝗘𝗦 𝗣𝗘𝗠𝗕𝗔𝗬𝗔𝗥𝗔𝗡 」</b>\n\nSedang membuat transaksi...\nMohon tunggu sebentar.`,
            { parse_mode: "HTML" }
        );
        
        const result = await createPakasirTransaction(amount, orderId);
        
        if (result.status !== "success") {
            await ctx.deleteMessage(loadingMsg.message_id);
            return ctx.reply(
                `<b>「 ❌ 𝗚𝗔𝗚𝗔𝗟 𝗠𝗘𝗠𝗣𝗥𝗢𝗦𝗘𝗦 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 」</b>\n\nError: ${result.message}\n\n<i>Silakan coba lagi atau hubungi owner.</i>`,
                { parse_mode: "HTML", ...backToMenuKeyboard() }
            );
        }
        
        pendingTransactions.set(orderId, {
            userId: userId,
            plan: plan,
            limit: planConfig.limit,
            amount: amount,
            chatId: chatId,
            username: username,
            messageId: null,
            expiryTime: Date.now() + 5 * 60 * 1000,
            paymentUrl: result.payment_url
        });
        
        // Hapus loading message
        await ctx.deleteMessage(loadingMsg.message_id);
        
        // Kirim URL pembayaran
        const paymentMsg = await ctx.reply(
            `<b>「 💳 𝗣𝗘𝗠𝗕𝗔𝗬𝗔𝗥𝗔𝗡 𝗩𝗜𝗔 𝗣𝗔𝗞𝗔𝗦𝗜𝗥 」</b>\n\n` +
            `<b>👤 User</b> : @${esc(username)}\n` +
            `<b>📦 Plan</b>  : ${planConfig.label}\n` +
            `<b>💰 Total</b> : Rp ${amount.toLocaleString()}\n` +
            `<b>🆔 Order</b> : <code>${orderId}</code>\n\n` +
            `<b>📌 Cara Pembayaran:</b>\n` +
            `1. Klik tombol <b>Bayar Sekarang</b> di bawah\n` +
            `2. Scan QRIS yang muncul\n` +
            `3. Lakukan pembayaran\n` +
            `4. Klik tombol <b>Cek Status</b> setelah transfer\n\n` +
            `<b>⏰ Transaksi akan expired dalam 5 menit!</b>\n` +
            `<i>Jangan lupa screenshot bukti pembayaran</i>`,
            { 
                parse_mode: "HTML",
                ...rawKeyboard([
                    [urlBtn("💳 𝗕𝗮𝘆𝗮𝗿 𝗦𝗲𝗸𝗮𝗿𝗮𝗻𝗴", result.payment_url, "primary")],
                    [cbBtn("✅ 𝗖𝗲𝗸 𝗦𝘁𝗮𝘁𝘂𝘀 𝗣𝗲𝗺𝗯𝗮𝘆𝗮𝗿𝗮𝗻", `check_payment_${orderId}`, "primary")]
                ])
            }
        );
        
        // Update transaction with messageId
        const transaction = pendingTransactions.get(orderId);
        if (transaction) {
            transaction.messageId = paymentMsg.message_id;
            pendingTransactions.set(orderId, transaction);
        }
        
        // Start checking payment status
        startPaymentInterval(orderId, amount, Date.now() + 5 * 60 * 1000, chatId, paymentMsg.message_id);
        
    } catch (error) {
        console.error(chalk.red("[PAYMENT ERROR]"), error);
        await ctx.reply(
            `<b>「 ❌ 𝗚𝗔𝗚𝗔𝗟 𝗠𝗘𝗠𝗣𝗥𝗢𝗦𝗘𝗦 𝗣𝗘𝗠𝗕𝗔𝗬𝗔𝗥𝗔𝗡 」</b>\n\nError: ${error.message}\n\n<i>Silakan coba lagi atau hubungi owner.</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
    }
});
bot.action(/check_payment_(.+)/, async (ctx) => {
    const orderId = ctx.match[1];
    const transaction = pendingTransactions.get(orderId);
    
    if (!transaction) {
        return ctx.answerCbQuery("Transaksi tidak ditemukan atau sudah expired!", { show_alert: true });
    }
    
    await ctx.answerCbQuery("Memeriksa status pembayaran...");
    
    const result = await checkPakasirTransaction(orderId, transaction.amount);
    
    if (result.status === "success" && result.data.status === "PAID") {
        await processPaymentSuccess(orderId);
        await ctx.reply(
            `<b>「 ✅ 𝗣𝗘𝗠𝗕𝗔𝗬𝗔𝗥𝗔𝗡 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 」</b>

Premium anda telah aktif! Gunakan /status untuk melihat limit anda.`,
            { parse_mode: "HTML" }
        );
        try {
            await ctx.deleteMessage();
        } catch (e) {}
    } else {
        await ctx.reply(
            `<b>「 ⏳ 𝗠𝗘𝗡𝗨𝗡𝗚𝗚𝗨 𝗣𝗘𝗠𝗕𝗔𝗬𝗔𝗥𝗔𝗡 」</b>

Status: <b>${result.data?.status || "PENDING"}</b>

Silakan selesaikan pembayaran terlebih dahulu.
Transaksi akan expired dalam ${Math.ceil((transaction.expiryTime - Date.now()) / 60000)} menit.`,
            { parse_mode: "HTML" }
        );
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  PAYMENT FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

// Upload ke Catbox

// Helper function untuk fetch dengan timeout
async function fetchWithTimeout(url, options = {}, timeout = 15000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            throw new Error('Request timeout');
        }
        throw error;
    }
}

// Generate QR Code dan upload ke Catbox
// Import yang diperlukan di bagian atas file
;
// Import yang diperlukan


// Helper function untuk fetch dengan timeout
async function fetchWithTimeout(url, options = {}, timeout = 15000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            throw new Error('Request timeout');
        }
        throw error;
    }
}

// Generate QR Code dan upload ke Qu.ax
async function generateQRCodeImage(data, size = 400) {
    try {
        const encodedData = encodeURIComponent(data);
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodedData}&margin=10`;
        
        const response = await fetchWithTimeout(qrUrl, {
            method: 'GET'
        }, 15000);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const arrayBuffer = await response.arrayBuffer();
        const imageBuffer = Buffer.from(arrayBuffer);
        
        // Upload ke Qu.ax
        const uploadResult = await uploadToQuax(imageBuffer, 'qrcode.png');
        
        return {
            success: true,
            imageUrl: uploadResult.url,
            imageBuffer: imageBuffer,
            url: qrUrl
        };
    } catch (error) {
        console.error("QR Code Generation Error:", error.message);
        return { success: false, error: error.message };
    }
}
async function createPakasirTransaction(amount, orderId) {
    try {
        console.log(`[PAKASIR] Creating transaction: OrderID=${orderId}, Amount=${amount}, Project=${PAKASIR_PROJECT}`);
        
        const response = await fetchWithTimeout(`${PAKASIR_URL}/transactioncreate/qris`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                project: PAKASIR_PROJECT,
                order_id: orderId,
                amount: Math.round(amount),
                api_key: PAKASIR_API_KEY
            })
        }, 15000);

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const data = await response.json();

        if (data && data.payment) {
            const payment = data.payment;
            // 🔥 PERUBAHAN: Tambahkan &qris_only=1 ke URL
            const paymentUrl = `https://app.pakasir.com/pay/${PAKASIR_PROJECT}/${Math.round(amount)}?order_id=${orderId}&qris_only=1`;
            
            return {
                status: "success",
                payment_url: paymentUrl,
                qr_string: payment.payment_number,
                order_id: payment.order_id,
                amount: payment.amount,
                total_payment: payment.total_payment,
                expired_at: payment.expired_at,
                payment_method: payment.payment_method
            };
        } else {
            return { 
                status: "error", 
                message: data?.message || "Respon tidak valid dari Pakasir" 
            };
        }
    } catch (error) {
        console.error("[PAKASIR] API Error:", error.message);
        return { 
            status: "error", 
            message: error.message 
        };
    }
}

async function checkPakasirTransaction(orderId, amount) {
    try {
        const url = new URL(`${PAKASIR_URL}/transactiondetail`);
        url.searchParams.append('project', PAKASIR_PROJECT);
        url.searchParams.append('amount', Math.round(Number(amount)));
        url.searchParams.append('order_id', orderId);
        url.searchParams.append('api_key', PAKASIR_API_KEY);
        
        const response = await fetchWithTimeout(url.toString(), {
            method: 'GET'
        }, 15000);

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const data = await response.json();

        if (data && data.transaction) {
            const transaction = data.transaction;
            const isPaid = transaction.status === "completed" || transaction.status === "paid" || transaction.status === "success";
            
            return {
                status: "success",
                data: {
                    status: isPaid ? "PAID" : "PENDING",
                    raw_status: transaction.status,
                    amount: transaction.amount,
                    paid_at: transaction.paid_at
                }
            };
        } else {
            return { 
                status: "error", 
                message: data?.message || "Transaksi tidak ditemukan di Pakasir" 
            };
        }
    } catch (error) {
        console.error("[PAKASIR] Check Error:", error.message);
        return { 
            status: "error", 
            message: error.message || "Gagal mengecek status pembayaran" 
        };
    }
}

async function processPaymentSuccess(trxId) {
    const transaction = pendingTransactions.get(trxId);
    if (!transaction) {
        console.log(chalk.red(`[PAYMENT] Transaksi ${trxId} tidak ditemukan!`));
        return false;
    }
    
    const { userId, plan, limit, chatId, messageId, username, amount } = transaction;
    
    console.log(chalk.cyan(`[PAYMENT] Memproses pembayaran untuk ${username} - Plan: ${plan} - Amount: ${amount}`));
    
    // HAPUS expireAt parameter
    addPremiumUser(userId, PLAN_CONFIG[plan].label, limit, username);
    
    // Buat objek transaksi
    const transactionData = {
        trxId: trxId,
        userId: userId,
        username: username,
        plan: PLAN_CONFIG[plan].label,
        limit: limit,
        amount: amount,
        status: "completed",
        completedAt: Date.now()
    };
    
    // Simpan transaksi
    addTransaction(transactionData);
    
    // Hapus pesan pembayaran
    try {
        await bot.telegram.deleteMessage(chatId, messageId);
    } catch (e) {
        console.log(chalk.yellow(`[PAYMENT] Gagal hapus pesan: ${e.message}`));
    }
    
    // Kirim notifikasi ke user
    await bot.telegram.sendMessage(userId,
        `<b>「 ✅ 𝗣𝗘𝗠𝗕𝗘𝗟𝗜𝗔𝗡 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 」</b>

<b>🎉 Selamat! Pembelian premium anda berhasil!</b>

<b>📅 Plan</b>      : ${PLAN_CONFIG[plan].label}
<b>📊 Limit</b>      : ${limit} request

<b>💎 Keuntungan Premium:</b>
• Limit request hingga ${limit}x (sekali beli)
• Bisa menggunakan SMTP sistem
• Proses lebih cepat

<i>Terima kasih telah menjadi member premium!</i>

📌 Gunakan /ceklimit untuk melihat sisa limit anda`,
        { parse_mode: "HTML", ...resultKeyboard() }
    );
    
    // Kirim notifikasi ke owner
    await sendPremiumPurchaseNotification(bot, username, userId, PLAN_CONFIG[plan].label, amount, limit);
    
    // Hapus dari pending
    pendingTransactions.delete(trxId);
    
    console.log(chalk.green(`[PAYMENT] Sukses! ${username} (${userId}) membeli ${PLAN_CONFIG[plan].label}`));
    
    return true;
}
function startPaymentInterval(orderId, amount, expiryTime, chatId, messageId) {
    const checkInterval = setInterval(async () => {
        const transaction = pendingTransactions.get(orderId);
        if (!transaction) {
            clearInterval(checkInterval);
            return;
        }
        
        if (Date.now() > expiryTime) {
            clearInterval(checkInterval);
            
            try {
                await bot.telegram.deleteMessage(chatId, messageId);
            } catch (e) {}
            
            await bot.telegram.sendMessage(transaction.userId,
                `<b>「 ❌ 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 𝗘𝗫𝗣𝗜𝗥𝗘𝗗 」</b>

<b>⚠️ Transaksi anda telah expired (5 menit).</b>

<b>🚫 Anda telah dibanned selama 5 JAM dari bot ini.</b>

<i>Banned akan otomatis dibuka setelah 5 jam.</i>

<b>📌 Jangan membuat transaksi palsu/ngaret!</b>`,
                { parse_mode: "HTML" }
            );
            
            pendingTransactions.delete(orderId);
            return;
        }
        
        const result = await checkPakasirTransaction(orderId, amount);
        
        if (result.status === "success" && result.data.status === "PAID") {
            clearInterval(checkInterval);
            await processPaymentSuccess(orderId);
        }
    }, 5000);
}

// ═══════════════════════════════════════════════════════════════════════════
//  METHOD SELECTION CALLBACKS
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  MODIFIED PROCESS FIX WITH METHOD - Hanya Method V1, Auto Check Reply
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  PROCESS FIX WITH METHOD - HANYA METHOD V1 + AUTO CEK BALASAN TERBARU
// ═══════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════
//  CEK BALASAN TERBARU DARI WHATSAPP SUPPORT (IMAP) - FIXED
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  CEK BALASAN TERBARU DARI WHATSAPP SUPPORT (IMAP) - FULLY FIXED
// ═══════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════
//  CEK BALASAN TERBARU DARI WHATSAPP SUPPORT (IMAP) - FULLY FIXED
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  CEK BALASAN TERBARU DARI WHATSAPP SUPPORT (IMAP) - FINAL FIX
// ═══════════════════════════════════════════════════════════════════════════

const USER_LAST_FIX_FILE = "./user_last_fix.json";

function loadUserLastFix() {
    try {
        if (!fs.existsSync(USER_LAST_FIX_FILE)) {
            fs.writeFileSync(USER_LAST_FIX_FILE, JSON.stringify({}, null, 2));
            return {};
        }
        return JSON.parse(fs.readFileSync(USER_LAST_FIX_FILE, "utf8"));
    } catch (e) {
        console.error(chalk.red("[USER LAST FIX LOAD ERROR]"), e.message);
        return {};
    }
}

function saveUserLastFix(data) {
    try {
        fs.writeFileSync(USER_LAST_FIX_FILE, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error(chalk.red("[USER LAST FIX SAVE ERROR]"), e.message);
    }
}

function updateUserLastFix(userId, phoneNumber, smtpUsed) {
    const data = loadUserLastFix();
    data[userId] = {
        phoneNumber: phoneNumber,
        smtpEmail: smtpUsed.email,
        smtpPass: smtpUsed.pass,
        smtpType: smtpUsed.type,
        timestamp: Date.now()
    };
    saveUserLastFix(data);
}

function getUserLastFix(userId) {
    const data = loadUserLastFix();
    return data[userId] || null;
}

// ═══════════════════════════════════════════════════════════════════════════
//  CEK BALASAN TERBARU DARI WHATSAPP SUPPORT (IMAP) - AKURAT
// ═══════════════════════════════════════════════════════════════════════════

async function checkLatestEmailReply(userEmail, appPassword, phoneNumber) {
    return new Promise((resolve, reject) => {
        console.log(`[IMAP] Mencoba connect dengan email: ${userEmail}`);
        
        const imap = new Imap({
            host: 'imap.gmail.com',
            port: 993,
            tls: true,
            tlsOptions: { rejectUnauthorized: false },
            user: userEmail,
            password: appPassword
        });
        
        let timeoutId;
        let isResolved = false;
        
        timeoutId = setTimeout(() => {
            if (!isResolved) {
                isResolved = true;
                console.log('[IMAP] Timeout - tidak ada response');
                imap.end();
                resolve({ status: 'timeout', message: 'Waktu pemeriksaan habis' });
            }
        }, 30000);
        
        imap.once('ready', () => {
            console.log('[IMAP] Connected! Membuka INBOX...');
            
            imap.openBox('INBOX', false, (err, box) => {
                if (err) {
                    console.error('[IMAP] Open box error:', err.message);
                    clearTimeout(timeoutId);
                    if (!isResolved) {
                        isResolved = true;
                        imap.end();
                        resolve({ status: 'error', message: `Gagal buka inbox: ${err.message}` });
                    }
                    return;
                }
                
                console.log(`[IMAP] INBOX opened! Total messages: ${box.messages.total}`);
                
                const startSeq = Math.max(1, box.messages.total - 99);
                const endSeq = box.messages.total;
                
                const fetch = imap.fetch([`${startSeq}:${endSeq}`], { 
                    bodies: ['HEADER.FIELDS (FROM SUBJECT DATE)'],
                    struct: true 
                });
                
                let emailsFromWhatsApp = [];
                let processedCount = 0;
                
                fetch.on('message', (msg, seqno) => {
                    let emailData = {
                        from: '',
                        subject: '',
                        date: '',
                        seqno: seqno
                    };
                    
                    msg.on('body', (stream, info) => {
                        let buffer = '';
                        stream.on('data', (chunk) => { buffer += chunk.toString('utf8'); });
                        stream.once('end', () => {
                            const lines = buffer.split('\r\n');
                            for (const line of lines) {
                                const lowerLine = line.toLowerCase();
                                if (lowerLine.startsWith('from:')) {
                                    emailData.from = line.substring(5).trim();
                                } else if (lowerLine.startsWith('subject:')) {
                                    emailData.subject = line.substring(8).trim();
                                } else if (lowerLine.startsWith('date:')) {
                                    emailData.date = line.substring(5).trim();
                                }
                            }
                        });
                    });
                    
                    msg.once('end', () => {
                        const whatsappKeywords = [
                            'whatsapp.com', 'support.whatsapp.com', 'noreply.whatsapp.com',
                            'android@support.whatsapp.com', 'smb@support.whatsapp.com',
                            'businesscomplaints@support.whatsapp.com', 'whatsapp@support.whatsapp.com'
                        ];
                        
                        let isFromWhatsApp = false;
                        for (const keyword of whatsappKeywords) {
                            if (emailData.from.toLowerCase().includes(keyword)) {
                                isFromWhatsApp = true;
                                break;
                            }
                        }
                        
                        if (isFromWhatsApp) {
                            emailsFromWhatsApp.push({
                                seqno: emailData.seqno,
                                from: emailData.from,
                                subject: emailData.subject,
                                date: emailData.date
                            });
                        }
                        processedCount++;
                    });
                });
                
                fetch.once('error', (err) => {
                    console.error('[IMAP] Fetch error:', err.message);
                    clearTimeout(timeoutId);
                    if (!isResolved) {
                        isResolved = true;
                        imap.end();
                        resolve({ status: 'error', message: err.message });
                    }
                });
                
                fetch.once('end', () => {
                    if (emailsFromWhatsApp.length === 0) {
                        console.log('[IMAP] No emails from WhatsApp Support found');
                        clearTimeout(timeoutId);
                        if (!isResolved) {
                            isResolved = true;
                            imap.end();
                            resolve({ status: 'no_reply', message: 'Belum ada email dari WhatsApp Support' });
                        }
                        return;
                    }
                    
                    console.log(`[IMAP] Found ${emailsFromWhatsApp.length} emails from WhatsApp Support`);
                    
                    const latestEmails = emailsFromWhatsApp.sort((a, b) => b.seqno - a.seqno).slice(0, 15);
                    const seqnos = latestEmails.map(e => e.seqno);
                    
                    console.log(`[IMAP] Fetching full content of ${seqnos.length} latest emails`);
                    
                    const fetchFull = imap.fetch(seqnos, {
                        bodies: ['TEXT'],
                        struct: true
                    });
                    
                    let emails = [];
                    let fetchCount = 0;
                    let fetchError = null;
                    
                    fetchFull.on('message', (msg, seqno) => {
                        let emailContent = '';
                        let emailFrom = '';
                        let emailSubject = '';
                        let emailDate = '';
                        
                        const meta = latestEmails.find(e => e.seqno === seqno);
                        if (meta) {
                            emailFrom = meta.from;
                            emailSubject = meta.subject;
                            emailDate = meta.date;
                        }
                        
                        msg.on('body', (stream, info) => {
                            let buffer = '';
                            stream.on('data', (chunk) => { buffer += chunk.toString('utf8'); });
                            stream.once('end', () => {
                                emailContent = buffer;
                            });
                        });
                        
                        msg.once('end', () => {
                            // ========== PERBAIKAN TOTAL CLEANING EMAIL CONTENT ==========
                            let cleanContent = emailContent;
                            
                            // 1. Decode Quoted-Printable
                            const qpDecode = (str) => {
                                return str.replace(/=([0-9A-F]{2})/gi, (match, hex) => {
                                    return String.fromCharCode(parseInt(hex, 16));
                                });
                            };
                            cleanContent = qpDecode(cleanContent);
                            
                            // 2. Hapus HTML tags dan CSS
                            cleanContent = cleanContent.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
                            cleanContent = cleanContent.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
                            cleanContent = cleanContent.replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '');
                            cleanContent = cleanContent.replace(/<[^>]*>/g, ' ');
                            
                            // 3. Decode HTML entities
                            const htmlEntities = {
                                '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>',
                                '&quot;': '"', '&#39;': "'", '&copy;': '©', '&reg;': '®',
                                '&euro;': '€', '&pound;': '£', '&yen;': '¥', '&mdash;': '—',
                                '&ndash;': '–', '&hellip;': '...', '&ldquo;': '"', '&rdquo;': '"'
                            };
                            for (const [entity, char] of Object.entries(htmlEntities)) {
                                cleanContent = cleanContent.replace(new RegExp(entity, 'g'), char);
                            }
                            
                            // 4. Bersihkan extra whitespace
                            cleanContent = cleanContent.replace(/\r\n/g, '\n');
                            cleanContent = cleanContent.replace(/\r/g, '\n');
                            cleanContent = cleanContent.replace(/\n{3,}/g, '\n\n');
                            cleanContent = cleanContent.replace(/[ \t]+/g, ' ');
                            
                            // 5. Ekstrak konten utama (dari "Hi" sampai "This is what you wrote")
                            let extractedText = cleanContent;
                            
                            // Cari mulai dari "Hi,"
                            const hiMatch = cleanContent.match(/Hi[,!]?\s*\n?([\s\S]*?)(?=This is what you wrote|$)/i);
                            if (hiMatch) {
                                extractedText = hiMatch[1].trim();
                            }
                            
                            // Hapus bagian "This is what you wrote" dan quote dari user
                            const userQuoteIndex = extractedText.indexOf('This is what you wrote');
                            if (userQuoteIndex > 0) {
                                extractedText = extractedText.substring(0, userQuoteIndex).trim();
                            }
                            
                            // Hapus baris Ticket number
                            extractedText = extractedText.replace(/Ticket number:\s*\d+/gi, '');
                            extractedText = extractedText.replace(/---+/g, '');
                            
                            // Hapus link dan URL
                            extractedText = extractedText.replace(/https?:\/\/[^\s]+/g, '[LINK]');
                            
                            // Bersihkan extra spaces
                            extractedText = extractedText.replace(/\s+/g, ' ').trim();
                            
                            // Split menjadi baris-baris untuk formatting
                            let formattedText = '';
                            const lines = extractedText.split(/\n+|\.\s+/);
                            for (const line of lines) {
                                const trimmed = line.trim();
                                if (trimmed.length > 0 && trimmed !== '.' && !trimmed.match(/^[#_\-*]+$/)) {
                                    formattedText += trimmed + '\n\n';
                                }
                            }
                            
                            if (formattedText.length === 0 && extractedText.length > 0) {
                                formattedText = extractedText;
                            }
                            
                            const cleanNumber = phoneNumber.replace(/[^0-9]/g, '');
                            const phoneWithPlus = phoneNumber.startsWith('+') ? phoneNumber : '+' + phoneNumber;
                            const phoneWithoutPlus = phoneNumber.replace('+', '');
                            
                            const containsNumber = cleanContent.includes(cleanNumber) || 
                                                  cleanContent.includes(phoneNumber) ||
                                                  cleanContent.includes(phoneWithPlus) ||
                                                  cleanContent.includes(phoneWithoutPlus);
                            
                            // Deteksi jenis balasan
                            let replyType = 'unknown';
                            let hasVerificationLink = false;
                            let isNoSupport = false;
                            
                            const lowerContent = cleanContent.toLowerCase();
                            
                            if (lowerContent.includes("don't provide chat") || 
                                lowerContent.includes("no longer provide") ||
                                lowerContent.includes("replies to this message won't be read")) {
                                replyType = 'no_support';
                                isNoSupport = true;
                            }
                            else if (lowerContent.includes("verify") || lowerContent.includes("verification")) {
                                replyType = 'verification';
                                hasVerificationLink = true;
                            }
                            
                            let verificationLink = '';
                            if (hasVerificationLink) {
                                const urlMatch = cleanContent.match(/https?:\/\/[^\s<>"]+/g);
                                if (urlMatch && urlMatch.length > 0) {
                                    verificationLink = urlMatch[0];
                                }
                            }
                            
                            if (containsNumber) {
                                emails.push({
                                    from: emailFrom,
                                    subject: emailSubject,
                                    date: emailDate,
                                    body: formattedText || cleanContent.substring(0, 2000),
                                    rawBody: cleanContent.substring(0, 3000),
                                    hasLink: hasVerificationLink,
                                    verificationLink: verificationLink,
                                    replyType: replyType,
                                    isNoSupport: isNoSupport
                                });
                            }
                            fetchCount++;
                        });
                    });
                    
                    fetchFull.once('error', (err) => {
                        console.error('[IMAP] Fetch full error:', err.message);
                        fetchError = err;
                    });
                    
                    fetchFull.once('end', () => {
                        clearTimeout(timeoutId);
                        if (!isResolved) {
                            isResolved = true;
                            imap.end();
                            
                            if (fetchError) {
                                resolve({ status: 'error', message: fetchError.message });
                                return;
                            }
                            
                            emails.sort((a, b) => {
                                const dateA = new Date(a.date);
                                const dateB = new Date(b.date);
                                return dateB - dateA;
                            });
                            
                            if (emails.length > 0) {
                                console.log(`[IMAP] Found ${emails.length} replies for number ${phoneNumber}`);
                                resolve({
                                    status: 'has_reply',
                                    emails: emails,
                                    count: emails.length,
                                    latestEmail: emails[0]
                                });
                            } else {
                                console.log(`[IMAP] No specific reply for number ${phoneNumber}`);
                                resolve({ status: 'no_reply', message: 'Belum ada balasan khusus untuk nomor ini' });
                            }
                        }
                    });
                });
            });
        });
        
        imap.once('error', (err) => {
            console.error('[IMAP] Connection error:', err.message);
            clearTimeout(timeoutId);
            if (!isResolved) {
                isResolved = true;
                let errorMsg = err.message;
                if (errorMsg.includes('Authentication')) {
                    errorMsg = 'App Password salah atau tidak valid. Pastikan Verifikasi 2 Langkah aktif dan App Password benar.';
                } else if (errorMsg.includes('connect')) {
                    errorMsg = 'Gagal connect ke server IMAP. Cek koneksi internet.';
                }
                reject(new Error(errorMsg));
            }
        });
        
        imap.connect();
    });
}

// ═══════════════════════════════════════════════════════════════════════════
//  FORMAT PESAN BALASAN TERBARU - LENGKAP
// ═══════════════════════════════════════════════════════════════════════════

function formatLatestReplyMessage(phoneNumber, replyData, smtpUsed, countryInfo, username, userId, limitInfo, isPremium) {
    if (replyData && replyData.status === 'has_reply' && replyData.latestEmail) {
        const email = replyData.latestEmail;
        const emailDate = new Date(email.date);
        const now = new Date();
        const diffMinutes = Math.floor((now - emailDate) / 60000);
        
        let timeAgo = '';
        if (diffMinutes < 1) timeAgo = 'Baru saja';
        else if (diffMinutes < 60) timeAgo = `${diffMinutes} menit yang lalu`;
        else timeAgo = `${Math.floor(diffMinutes / 60)} jam yang lalu`;
        
        // ========== CLEANING EMAIL BODY ==========
        let rawBody = email.body || '';
        
        // 1. Decode Quoted-Printable
        rawBody = rawBody.replace(/=([0-9A-F]{2})/gi, (match, hex) => {
            return String.fromCharCode(parseInt(hex, 16));
        });
        
        // 2. Hapus karakter aneh
        rawBody = rawBody.replace(/[\u2018\u2019]/g, "'");
        rawBody = rawBody.replace(/[\u201C\u201D]/g, '"');
        rawBody = rawBody.replace(/[\u2013\u2014]/g, '-');
        rawBody = rawBody.replace(/â/g, "'");
        rawBody = rawBody.replace(/â/g, "-");
        rawBody = rawBody.replace(/â/g, "--");
        rawBody = rawBody.replace(/â/g, '"');
        rawBody = rawBody.replace(/â/g, '"');
        
        // 3. Hapus HTML tags
        rawBody = rawBody.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
        rawBody = rawBody.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
        rawBody = rawBody.replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '');
        rawBody = rawBody.replace(/<[^>]*>/g, ' ');
        
        // 4. Decode HTML entities
        rawBody = rawBody.replace(/&nbsp;/g, ' ');
        rawBody = rawBody.replace(/&amp;/g, '&');
        rawBody = rawBody.replace(/&lt;/g, '<');
        rawBody = rawBody.replace(/&gt;/g, '>');
        rawBody = rawBody.replace(/&quot;/g, '"');
        rawBody = rawBody.replace(/&#39;/g, "'");
        
        // 5. Hapus soft line breaks
        rawBody = rawBody.replace(/=\s*\n/g, ' ');
        rawBody = rawBody.replace(/\n\s*\n/g, '\n');
        
        // 6. Bersihkan whitespace
        rawBody = rawBody.replace(/\r\n/g, '\n');
        rawBody = rawBody.replace(/\r/g, '\n');
        rawBody = rawBody.replace(/[ \t]+/g, ' ');
        
        // 7. HAPUS QUOTE DARI USER (This is what you wrote ...)
        // Hapus semua teks setelah "This is what you wrote" sampai akhir
        const userQuoteIndex = rawBody.indexOf('This is what you wrote');
        if (userQuoteIndex > 0) {
            rawBody = rawBody.substring(0, userQuoteIndex).trim();
        }
        
        // 8. Hapus juga pola "This is what you wrote" dalam berbagai bentuk
        rawBody = rawBody.replace(/This is what you wrote[\s\S]*$/i, '');
        rawBody = rawBody.replace(/Here's what you wrote[\s\S]*$/i, '');
        rawBody = rawBody.replace(/Your message:[\s\S]*$/i, '');
        
        // 9. Ekstrak pesan utama dari WhatsApp
        let finalText = '';
        
        // Cari pola "Hi," atau "Hello"
        const hiMatch = rawBody.match(/Hi[,!]?\s*\n?([\s\S]*?)$/i);
        if (hiMatch) {
            finalText = hiMatch[1].trim();
        } else {
            const helloMatch = rawBody.match(/Hello[,!]?\s*\n?([\s\S]*?)$/i);
            if (helloMatch) {
                finalText = helloMatch[1].trim();
            } else {
                finalText = rawBody;
            }
        }
        
        // Hapus Ticket number
        finalText = finalText.replace(/Ticket number:\s*\d+/gi, '');
        finalText = finalText.replace(/---+/g, '');
        
        // Ganti link dengan teks [LINK]
        finalText = finalText.replace(/https?:\/\/[^\s]+/g, '[LINK]');
        
        // Bersihkan multiple spaces dan newlines
        finalText = finalText.replace(/\s+/g, ' ').trim();
        
        // Format ulang dengan struktur kalimat yang benar
        let formattedMessage = '';
        
        // Pisahkan berdasarkan tanda baca untuk membuat paragraf
        const parts = finalText.split(/(?<=[.!?])\s+/);
        for (const part of parts) {
            if (part.trim().length > 0) {
                formattedMessage += part.trim() + '\n\n';
            }
        }
        
        if (formattedMessage.length === 0 && finalText.length > 0) {
            formattedMessage = finalText;
        }
        
        // Deteksi jenis balasan
        let statusTitle = '';
        let statusEmoji = '';
        let statusMessage = '';
        let actionButtons = '';
        
        const lowerBody = rawBody.toLowerCase();
        
        if (lowerBody.includes("don't provide chat") || lowerBody.includes("no longer support")) {
            statusTitle = 'WHATSAPP TIDAK MEMBERIKAN DUKUNGAN EMAIL';
            statusEmoji = '⚠️';
            statusMessage = 'WhatsApp saat ini tidak menyediakan dukungan chat atau email untuk pertanyaan tentang pengiriman pesan.';
            actionButtons = `
📌 SOLUSI:
1️⃣ Coba gunakan nomor WhatsApp Business
2️⃣ Gunakan metode banding yang berbeda
3️⃣ Laporkan melalui aplikasi WhatsApp langsung
4️⃣ Tunggu beberapa jam dan coba /fix lagi`;
        } 
        else if (lowerBody.includes("verify") || lowerBody.includes("verification")) {
            statusTitle = 'LINK VERIFIKASI DITEMUKAN';
            statusEmoji = '✅';
            statusMessage = 'WhatsApp telah mengirimkan link verifikasi. Segera klik link tersebut!';
            actionButtons = `
📌 LANGKAH SELANJUTNYA:
1️⃣ Klik link verifikasi yang dikirim
2️⃣ Ikuti instruksi di halaman WhatsApp
3️⃣ Tunggu 5-10 menit untuk aktivasi`;
        }
        else {
            statusTitle = 'BALASAN DARI WHATSAPP SUPPORT';
            statusEmoji = '📬';
            statusMessage = 'WhatsApp telah membalas email Anda. Baca isi balasan di bawah.';
            actionButtons = `
📌 LANGKAH SELANJUTNYA:
1️⃣ Baca isi balasan dengan teliti
2️⃣ Ikuti instruksi yang diberikan
3️⃣ Coba login WhatsApp setelah mengikuti instruksi`;
        }
        
        const limitDisplay = isPremium ? 
            `${limitInfo.maxLimit - limitInfo.used}/${limitInfo.maxLimit}` : 
            `${limitInfo.limit}/${limitInfo.maxLimit}`;
        
        const fromDisplay = (email.from || 'Unknown').substring(0, 60);
        const subjectDisplay = (email.subject || 'No Subject').substring(0, 80);
        
        return `<b>${statusEmoji} ${statusTitle} ${statusEmoji}</b>

👤 <b>Request By</b> : @${esc(username)} (${userId})
📱 <b>Nomor</b>      : <code>${phoneNumber}</code>
🌍 <b>Negara</b>     : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}
📊 <b>Sisa Limit</b> : ${limitDisplay}
🎯 <b>Metode</b>      : 𝗠𝗘𝗧𝗢𝗗𝗘 𝗩𝟭

📦 <b>HASIL PENGIRIMAN:</b>
✅ Email berhasil dikirim ke android@support.whatsapp.com

📧 <b>SMTP Terakhir:</b> ${smtpUsed.type === 'user' ? 'SMTP Pribadi' : 'SMTP Sistem'} (${maskEmail(smtpUsed.email)})

📬 <b>STATUS BALASAN:</b>
${statusMessage}

📨 <b>Detail Email:</b>
├ <b>Dari</b>    : ${escapeHtml(fromDisplay)}
├ <b>Subjek</b>   : ${escapeHtml(subjectDisplay)}
└ <b>Waktu</b>   : ${timeAgo}

📝 <b>ISI BALASAN:</b>
<blockquote>${escapeHtml(formattedMessage)}</blockquote>

${actionButtons}

━━━━━━━━━━━━━━━━━━━━━
<i>💡 Gunakan /fix ${phoneNumber} untuk mengirim ulang permintaan
📖 Gunakan /cekreply ${phoneNumber} untuk cek balasan terbaru</i>`;
    }
    
    const limitDisplay = isPremium ? 
        `${limitInfo.maxLimit - limitInfo.used}/${limitInfo.maxLimit}` : 
        `${limitInfo.limit}/${limitInfo.maxLimit}`;
    
    return `<b>✅ SUKSES KIRIM EMAIL</b>

👤 <b>Request By</b> : @${esc(username)} (${userId})
📱 <b>Nomor</b>      : <code>${phoneNumber}</code>
🌍 <b>Negara</b>     : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}
📊 <b>Sisa Limit</b> : ${limitDisplay}
🎯 <b>Metode</b>      : 𝗠𝗘𝗧𝗢𝗗𝗘 𝗩𝟭

📦 <b>HASIL PENGIRIMAN:</b>
✅ Email berhasil dikirim ke android@support.whatsapp.com

📧 <b>SMTP Terakhir:</b> ${smtpUsed.type === 'user' ? 'SMTP Pribadi' : 'SMTP Sistem'} (${maskEmail(smtpUsed.email)})

📭 <b>BELUM ADA BALASAN</b>

Belum ada balasan dari WhatsApp Support untuk nomor ini.

💡 <b>Tips:</b>
• Tunggu 5-15 menit, WhatsApp sedang memproses
• Cek folder SPAM di Gmail Anda
• Balasan biasanya datang dalam 5-30 menit

━━━━━━━━━━━━━━━━━━━━━
<i>💡 Gunakan /cekreply ${phoneNumber} untuk cek balasan terbaru nanti</i>`;
}
// ═══════════════════════════════════════════════════════════════════════════
//  ESCAPE HTML FUNCTION
// ═══════════════════════════════════════════════════════════════════════════

function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// ═══════════════════════════════════════════════════════════════════════════
//  PROCESS FIX WITH METHOD - DENGAN SIMPAN DATA TERAKHIR
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  PROCESS FIX WITH METHOD - HANYA METHOD V1 + AUTO CEK BALASAN
// ═══════════════════════════════════════════════════════════════════════════



// ═══════════════════════════════════════════════════════════════════════════
//  AUTO CHECK REPLY WITH PROGRESS
// ═══════════════════════════════════════════════════════════════════════════

async function autoCheckReplyWithProgress(ctx, processMsg, smtpUsed, displayNumber, countryInfo, username, userId, limitInfo, isPremium) {
    const totalChecks = 2;
    const checkInterval = 60000;
    
    for (let attempt = 1; attempt <= totalChecks; attempt++) {
        await updateProgressMessage(ctx, processMsg.message_id,
            `<b>「 🔍 𝗠𝗘𝗡𝗚𝗘𝗖𝗘𝗞 𝗕𝗔𝗟𝗔𝗦𝗔𝗡 𝗧𝗘𝗥𝗕𝗔𝗥𝗨 (${attempt}/${totalChecks}) 」</b>\n\n<b>📱 Nomor</b> : <code>${displayNumber}</code>\n<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n<b>📧 SMTP</b> : ${maskEmail(smtpUsed.email)}\n\n<i>⏳ Mengecek email terbaru dari WhatsApp Support...</i>\n\n📡 Percobaan ke-${attempt} dari ${totalChecks}\n⏰ Interval: 1 menit antar percobaan\n\n<i>💡 Balasan akan otomatis muncul jika sudah ada</i>`
        );
        
        try {
            const replyData = await checkLatestEmailReply(smtpUsed.email, smtpUsed.pass, displayNumber);
            
            if (replyData.status === 'has_reply' && replyData.latestEmail) {
                const finalMessage = formatLatestReplyMessage(displayNumber, replyData, smtpUsed, countryInfo, username, userId, limitInfo, isPremium);
                await updateProgressMessage(ctx, processMsg.message_id, finalMessage);
                return true;
            }
            
            if (attempt < totalChecks) {
                await delay(checkInterval);
            }
        } catch (error) {
            console.log(`[Auto Check] Attempt ${attempt} error:`, error.message);
            if (attempt < totalChecks) {
                await delay(checkInterval);
            }
        }
    }
    
    const noReplyData = { status: 'no_reply', latestEmail: null };
    const finalMessage = formatLatestReplyMessage(displayNumber, noReplyData, smtpUsed, countryInfo, username, userId, limitInfo, isPremium);
    await updateProgressMessage(ctx, processMsg.message_id, finalMessage);
    return false;
}


// ═══════════════════════════════════════════════════════════════════════════
//  AUTO RETRY FOR VIP - Kirim ulang jika tidak ada balasan (KHUSUS VIP)
// ═══════════════════════════════════════════════════════════════════════════

async function autoRetryForVIP(ctx, processMsg, originalSmtpUsed, displayNumber, countryInfo, username, userId, limitInfo, isPremium, emailContent, subject) {
    // Hanya untuk VIP/OWNER
    if (!isOwner(userId) && !isPremium) {
        console.log('[AUTO RETRY] Skip - Bukan VIP/OWNER');
        return false;
    }
    
    const maxRetries = 3; // Maksimal 3 percobaan total (1 awal + 2 retry)
    let attempt = 1;
    let hasReply = false;
    let retryCount = 0;
    let lastSmtpUsed = originalSmtpUsed;
    const retryDelay = 120000; // 2 menit = 120000 ms
    
    // Target email tetap android@support.whatsapp.com
    const targetEmail = "android@support.whatsapp.com";
    const subjectEmail = subject;
    
    while (attempt <= maxRetries && !hasReply) {
        // Update progress message dengan status percobaan
        if (attempt === 1) {
            await updateProgressMessage(ctx, processMsg.message_id,
                `<b>「 ✅ 𝗘𝗠𝗔𝗜𝗟 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 𝗗𝗜𝗞𝗜𝗥𝗜𝗠 」</b>\n\n` +
                `<b>📱 Nomor</b> : <code>${displayNumber}</code>\n` +
                `<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n` +
                `<b>⭐ Status</b> : ${isPremium ? '💎 VIP USER' : '🔴 OWNER'}\n` +
                `<b>📧 SMTP</b> : ${maskEmail(originalSmtpUsed.email)} (${originalSmtpUsed.type === 'user' ? 'Pribadi' : 'Sistem'})\n\n` +
                `<i>⏳ Menunggu balasan dari WhatsApp Support (2 menit)...</i>\n\n` +
                `📡 VIP Benefit: Jika tidak ada balasan dalam 2 menit, akan dikirim ulang dengan SMTP berbeda.`
            );
        } else {
            // Kirim ulang email dengan SMTP random lain
            try {
                const retryResult = await sendEmailWithSMTP(targetEmail, subjectEmail, emailContent, userId);
                retryCount++;
                lastSmtpUsed = retryResult.smtpUsed;
                
                await updateProgressMessage(ctx, processMsg.message_id,
                    `<b>「 🔄 𝗔𝗨𝗧𝗢 𝗥𝗘𝗧𝗥𝗬 𝗩𝗜𝗣 (${attempt}/${maxRetries}) 」</b>\n\n` +
                    `<b>📱 Nomor</b> : <code>${displayNumber}</code>\n` +
                    `<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n` +
                    `<b>⭐ Status</b> : ${isPremium ? '💎 VIP USER' : '🔴 OWNER'}\n` +
                    `<b>📧 SMTP Baru</b> : ${maskEmail(retryResult.smtpUsed.email)} (${retryResult.smtpUsed.type === 'user' ? 'Pribadi' : 'Sistem'})\n\n` +
                    `<i>⏳ Email berhasil dikirim ulang! Menunggu balasan (2 menit)...</i>`
                );
                
                // Kirim notifikasi ke group
                await sendSuccessNotification(bot, username, userId, displayNumber, countryInfo, METHODS.russian.name, retryResult.smtpUsed, `Auto Retry ${attempt}/${maxRetries}`);
                
            } catch (error) {
                await updateProgressMessage(ctx, processMsg.message_id,
                    `<b>「 ❌ 𝗔𝗨𝗧𝗢 𝗥𝗘𝗧𝗥𝗬 𝗚𝗔𝗚𝗔𝗟 (${attempt}/${maxRetries}) 」</b>\n\n` +
                    `<b>📱 Nomor</b> : <code>${displayNumber}</code>\n` +
                    `<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n` +
                    `<b>❌ Error</b> : ${error.message}\n\n` +
                    `<i>⏳ Melanjutkan ke percobaan berikutnya...</i>`
                );
                attempt++;
                continue;
            }
        }
        
        // Tunggu 2 menit sebelum cek balasan (kecuali percobaan terakhir)
        if (attempt < maxRetries) {
            await delay(retryDelay);
        } else {
            // Untuk percobaan terakhir, tunggu 1 menit saja
            await delay(60000);
        }
        
        // Cek balasan menggunakan SMTP terakhir yang dipakai
        try {
            const replyData = await checkLatestEmailReply(lastSmtpUsed.email, lastSmtpUsed.pass, displayNumber);
            
            if (replyData.status === 'has_reply' && replyData.latestEmail) {
                hasReply = true;
                
                // Format pesan sukses dengan balasan
                const limitInfoNow = getUserLimit(userId);
                const finalMessage = formatLatestReplyMessage(displayNumber, replyData, lastSmtpUsed, countryInfo, username, userId, limitInfoNow, isPremium);
                await updateProgressMessage(ctx, processMsg.message_id, finalMessage);
                
                console.log(chalk.green(`[AUTO RETRY] ${username} - Balasan ditemukan pada percobaan ke-${attempt}!`));
                break;
            }
        } catch (error) {
            console.log(`[AUTO RETRY] Cek balasan error: ${error.message}`);
        }
        
        attempt++;
    }
    
    // Jika setelah semua percobaan tidak ada balasan
    if (!hasReply) {
        const noReplyMessage = `<b>「 ⚠️ 𝗔𝗨𝗧𝗢 𝗥𝗘𝗧𝗥𝗬 𝗦𝗘𝗟𝗘𝗦𝗔𝗜 」</b>\n\n` +
            `<b>📱 Nomor</b> : <code>${displayNumber}</code>\n` +
            `<b>🌍 Negara</b> : ${countryInfo.flag} ${countryInfo.countryName || countryInfo.country || 'Unknown'}\n` +
            `<b>⭐ Status</b> : ${isPremium ? '💎 VIP USER' : '🔴 OWNER'}\n` +
            `<b>📊 Total Percobaan</b> : ${maxRetries} kali\n` +
            `<b>✅ Berhasil Kirim</b> : ${retryCount + 1} email\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n` +
            `<b>📭 𝗕𝗘𝗟𝗨𝗠 𝗔𝗗𝗔 𝗕𝗔𝗟𝗔𝗦𝗔𝗡</b>\n\n` +
            `Setelah ${maxRetries} kali percobaan, belum ada balasan dari WhatsApp Support.\n\n` +
            `<b>💡 Tips:</b>\n` +
            `• Tunggu lebih lama (15-30 menit)\n` +
            `• Cek folder SPAM di Gmail Anda\n` +
            `• Gunakan /fix lagi nanti dengan nomor yang sama\n` +
            `• Coba gunakan nomor WhatsApp Business\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n` +
            `<i>💡 Gunakan /cekreply ${displayNumber} untuk cek balasan manual nanti</i>`;
        
        await updateProgressMessage(ctx, processMsg.message_id, noReplyMessage);
    }
    
    return hasReply;
}

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND /cekreply - CEK BALASAN MANUAL (DENGAN DETEKSI OTOMATIS)
// ═══════════════════════════════════════════════════════════════════════════

// Command /ceklimit - Cek sisa limit premium
bot.command("ceklimit", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const chatId = ctx.chat.id;
    
    const premiumDetail = getPremiumLimitDetail(userId);
    
    if (premiumDetail.hasPremium) {
        const remainingDays = Math.ceil((premiumDetail.expireAt - Date.now()) / (1000 * 60 * 60 * 24));
        
        const msg = await ctx.reply(
            `<b>「 💎 𝗜𝗡𝗙𝗢 𝗟𝗜𝗠𝗜𝗧 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>\n\n` +
            `<b>👤 User</b> : @${esc(username)}\n` +
            `<b>📦 Plan</b> : ${premiumDetail.plan}\n` +
            `<b>📊 Sisa Limit</b> : <code>${premiumDetail.remaining}/${premiumDetail.total}</code>\n` +
            `<b>✅ Terpakai</b> : ${premiumDetail.used}\n` +
            `<b>⏰ Expired</b> : ${remainingDays} hari lagi\n\n` +
            `<b>⚠️ PENTING:</b>\n` +
            `• Limit TIDAK AKAN RESET otomatis\n` +
            `• Jika limit habis, harus beli plan baru\n` +
            `• Gunakan <code>/buylimit</code> untuk tambah limit\n\n` +
            `<i>💡 Setiap 1x /fix menghabiskan 1 limit</i>`,
            { parse_mode: "HTML", ...resultKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
    } else {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗕𝗨𝗞𝗔𝗡 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>\n\n` +
            `<b>👤 User</b> : @${esc(username)}\n` +
            `<b>⭐ Status</b> : FREE USER\n\n` +
            `Anda belum memiliki limit premium.\n\n` +
            `<b>💎 Upgrade ke Premium:</b>\n` +
            `<code>/buylimit</code>\n\n` +
            `<b>Keuntungan Premium:</b>\n` +
            `• Limit sesuai plan yang dipilih (10-30 limit)\n` +
            `• Limit TIDAK AKAN RESET (beli lagi jika habis)\n` +
            `• Bisa menggunakan SMTP sistem\n` +
            `• Support prioritas`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
    }
});

bot.command("bc", async (ctx) => {
    // Hanya owner yang bisa menggunakan
    if (!isOwner(ctx.from.id)) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗧𝗢𝗟𝗔𝗞 」</b>\n\nCommand <code>/bc</code> hanya untuk <b>OWNER</b> bot.`,
            { parse_mode: "HTML" }
        );
        deleteMessage(ctx.chat.id, msg.message_id, 10000);
        return;
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    const message = args.join(" ");
    
    if (!message) {
        const msg = await ctx.reply(
            `<b>「 📢 𝗖𝗔𝗥𝗔 𝗣𝗔𝗞𝗔𝗜 /𝗯𝗰 」</b>\n\n` +
            `<code>/bc Pesan yang ingin disampaikan</code>\n\n` +
            `<b>Contoh:</b>\n` +
            `<code>/bc Bot sedang maintenance, akan kembali jam 10.00 WIB</code>\n\n` +
            `<b>⚠️ Catatan:</b>\n` +
            `• Pesan akan dikirim ke SEMUA user yang pernah /start ke bot\n` +
            `• Gunakan dengan bijak, jangan spam\n` +
            `• Broadcast akan otomatis menambahkan template informasi bot`,
            { parse_mode: "HTML" }
        );
        deleteMessage(ctx.chat.id, msg.message_id, 30000);
        return;
    }
    
    // Preview pesan
    const preview = formatBroadcastMessage(message, true);
    const totalUsers = loadUserList().length;
    
    const confirmMsg = await ctx.reply(
        `<b>「 ⚠️ 𝗞𝗢𝗡𝗙𝗜𝗥𝗠𝗔𝗦𝗜 𝗕𝗥𝗢𝗔𝗗𝗖𝗔𝗦𝗧 」</b>\n\n` +
        `<b>📊 Preview pesan yang akan dikirim:</b>\n\n${preview}\n\n` +
        `<b>📊 STATISTIK:</b>\n` +
        `├ Total user terdaftar: ${totalUsers}\n` +
        `└ Estimasi waktu: ${Math.ceil(totalUsers / 10)} detik\n\n` +
        `<b>⚠️ PERINGATAN:</b>\n` +
        `• Pesan akan dikirim ke SEMUA user\n` +
        `• Proses tidak bisa dibatalkan\n` +
        `• User yang memblokir bot akan otomatis di-skip\n\n` +
        `<b>✅ Klik tombol KIRIM untuk melanjutkan</b>\n` +
        `<b>❌ Klik tombol BATAL untuk membatalkan</b>`,
        { parse_mode: "HTML", disable_web_page_preview: true, 
          reply_markup: { inline_keyboard: [
              [{ text: "✅ KIRIM BROADCAST", callback_data: "confirm_broadcast" }],
              [{ text: "❌ BATAL", callback_data: "cancel_broadcast" }]
          ]}
        }
    );
    
    // Simpan data broadcast untuk sementara
    ctx.session = ctx.session || {};
    ctx.session.pendingBroadcast = { message, confirmMsgId: confirmMsg.message_id };
});

// Callback untuk konfirmasi broadcast
bot.action("confirm_broadcast", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        await ctx.answerCbQuery("❌ Hanya owner yang bisa menggunakan ini!", { show_alert: true });
        return;
    }
    
    const pending = ctx.session?.pendingBroadcast;
    if (!pending || !pending.message) {
        await ctx.answerCbQuery("❌ Tidak ada broadcast yang tertunda!", { show_alert: true });
        return;
    }
    
    await ctx.answerCbQuery("✅ Memulai broadcast...");
    
    // Hapus pesan konfirmasi
    try {
        await ctx.deleteMessage(pending.confirmMsgId);
    } catch(e) {}
    
    const statusMsg = await ctx.reply(
        `<b>「 📢 𝗠𝗘𝗠𝗨𝗟𝗔𝗜 𝗕𝗥𝗢𝗔𝗗𝗖𝗔𝗦𝗧 」</b>\n\n` +
        `<i>⏳ Mengirim pesan ke semua user...</i>\n\n` +
        `📊 Total user: ${loadUserList().length}\n` +
        `⏱️ Mohon tunggu...`,
        { parse_mode: "HTML" }
    );
    
    const result = await sendBroadcast(pending.message, ctx.from.id);
    
    const resultMsg = await ctx.reply(
        `<b>「 ✅ 𝗕𝗥𝗢𝗔𝗗𝗖𝗔𝗦𝗧 𝗦𝗘𝗟𝗘𝗦𝗔𝗜 」</b>\n\n` +
        `<b>📊 STATISTIK PENGIRIMAN:</b>\n` +
        `├ ✅ Berhasil: ${result.success}\n` +
        `├ ❌ Gagal: ${result.failed}\n` +
        `├ 🚫 Blocked: ${result.blocked}\n` +
        `└ 📊 Total user: ${result.total}\n\n` +
        `<b>📝 Pesan:</b>\n${escapeHtml(pending.message)}\n\n` +
        `<i>📅 ${getWIBTime()} WIB</i>`,
        { parse_mode: "HTML" }
    );
    
    try { await ctx.deleteMessage(statusMsg.message_id); } catch(e) {}
    
    // Hapus session
    delete ctx.session.pendingBroadcast;
    
    // Hapus pesan hasil setelah 15 detik
    setTimeout(async () => {
        try { await ctx.deleteMessage(resultMsg.message_id); } catch(e) {}
    }, 15000);
});

// Callback untuk batalkan broadcast
bot.action("cancel_broadcast", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        await ctx.answerCbQuery("❌ Hanya owner yang bisa menggunakan ini!", { show_alert: true });
        return;
    }
    
    await ctx.answerCbQuery("❌ Broadcast dibatalkan");
    
    const pending = ctx.session?.pendingBroadcast;
    if (pending) {
        try {
            await ctx.deleteMessage(pending.confirmMsgId);
        } catch(e) {}
    }
    
    await ctx.reply(
        `<b>「 ❌ 𝗕𝗥𝗢𝗔𝗗𝗖𝗔𝗦𝗧 𝗗𝗜𝗕𝗔𝗧𝗔𝗟𝗞𝗔𝗡 」</b>\n\nBroadcast dibatalkan oleh owner.`,
        { parse_mode: "HTML" }
    );
    
    delete ctx.session.pendingBroadcast;
});


bot.command("cekprem", async (ctx) => {
    // Hanya owner yang bisa menggunakan
    if (!isOwner(ctx.from.id)) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗧𝗢𝗟𝗔𝗞 」</b>\n\nCommand <code>/cekprem</code> hanya untuk <b>OWNER</b> bot.`,
            { parse_mode: "HTML" }
        );
        deleteMessage(ctx.chat.id, msg.message_id, 10000);
        return;
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    let page = 1;
    const perPage = 10;
    
    if (args[0] && !isNaN(parseInt(args[0]))) {
        page = parseInt(args[0]);
    }
    
    const allPremiumUsers = getAllPremiumUsersDetail();
    const totalPages = Math.max(1, Math.ceil(allPremiumUsers.length / perPage));
    
    if (page > totalPages) {
        page = totalPages;
    }
    
    const { message } = formatPremiumUserList(allPremiumUsers, page, perPage);
    
    await ctx.reply(message, {
        parse_mode: "HTML",
        ...premiumListKeyboard(page, totalPages)
    });
});

// Callback untuk navigasi halaman
bot.action(/prem_page_(\d+)/, async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.answerCbQuery("❌ Akses ditolak!", { show_alert: true });
    }
    
    const page = parseInt(ctx.match[1]);
    const perPage = 10;
    const allPremiumUsers = getAllPremiumUsersDetail();
    const totalPages = Math.max(1, Math.ceil(allPremiumUsers.length / perPage));
    
    if (page < 1 || page > totalPages) {
        return ctx.answerCbQuery("Halaman tidak tersedia!", { show_alert: true });
    }
    
    const { message } = formatPremiumUserList(allPremiumUsers, page, perPage);
    
    await ctx.editMessageText(message, {
        parse_mode: "HTML",
        ...premiumListKeyboard(page, totalPages)
    });
    
    await ctx.answerCbQuery();
});

// Callback untuk refresh
bot.action("prem_refresh", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.answerCbQuery("❌ Akses ditolak!", { show_alert: true });
    }
    
    await ctx.answerCbQuery("🔄 Memperbarui data...");
    
    const page = 1;
    const perPage = 10;
    const allPremiumUsers = getAllPremiumUsersDetail();
    const totalPages = Math.max(1, Math.ceil(allPremiumUsers.length / perPage));
    const { message } = formatPremiumUserList(allPremiumUsers, page, perPage);
    
    await ctx.editMessageText(message, {
        parse_mode: "HTML",
        ...premiumListKeyboard(page, totalPages)
    });
});

// Callback untuk info (tidak melakukan apa-apa)
bot.action("prem_info", async (ctx) => {
    await ctx.answerCbQuery("💎 Gunakan tombol ◀️ dan ▶️ untuk navigasi");
});

bot.command("cekreply", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    
    const isAllowedChat = chatType === "private" || (await canUseFixInGroup(ctx.telegram, userId, chatId));
    
    if (!isAllowedChat) {
        const msg = await ctx.reply(formatFixOnlyPrivateCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    let targetNumber = null;
    let smtpToUse = null;
    
    // CEK DATA TERAKHIR USER
    const lastFix = getUserLastFix(userId);
    
    // Jika user tidak memasukkan nomor, gunakan nomor terakhir yang di-fix
    if (!args[0]) {
        if (lastFix && lastFix.phoneNumber) {
            targetNumber = lastFix.phoneNumber;
            
            // Gunakan SMTP yang terakhir dipakai
            if (lastFix.smtpEmail && lastFix.smtpPass) {
                smtpToUse = {
                    email: lastFix.smtpEmail,
                    pass: lastFix.smtpPass,
                    type: lastFix.smtpType || 'system'
                };
            }
            
            const infoMsg = await ctx.reply(
                `<b>「 🔍 𝗗𝗘𝗧𝗘𝗞𝗦𝗜 𝗢𝗧𝗢𝗠𝗔𝗧𝗜𝗦 」</b>\n\n` +
                `<b>📱 Nomor terakhir yang Anda fix:</b> <code>${targetNumber}</code>\n` +
                `<b>📧 SMTP yang digunakan:</b> ${maskEmail(lastFix.smtpEmail)} (${lastFix.smtpType === 'user' ? 'Pribadi' : 'Sistem'})\n` +
                `<b>⏰ Waktu fix:</b> ${new Date(lastFix.timestamp).toLocaleString('id-ID')}\n\n` +
                `<i>🔍 Mengecek balasan untuk nomor tersebut...</i>`,
                { parse_mode: "HTML" }
            );
            deleteMessage(chatId, infoMsg.message_id, 5000);
        } else {
            const msg = await ctx.reply(
                `<b>「 📌 𝗖𝗔𝗥𝗔 𝗣𝗔𝗞𝗔𝗜 /𝗰𝗲𝗸𝗿𝗲𝗽𝗹𝘆 」</b>\n\n` +
                `<code>/cekreply +628123456789</code>\n\n` +
                `<b>📋 Fungsi:</b>\n` +
                `Mengecek apakah sudah ada balasan email dari WhatsApp Support untuk nomor tertentu.\n\n` +
                `<b>💡 Atau gunakan tanpa nomor:</b>\n` +
                `<code>/cekreply</code>\n` +
                `Otomatis mengecek nomor terakhir yang Anda fix!\n\n` +
                `<b>⚠️ Catatan:</b>\n` +
                `• Gunakan nomor dengan format internasional\n` +
                `• Bot akan mengecek email terbaru dari WhatsApp Support\n` +
                `• Akan menampilkan link verifikasi jika ada\n\n` +
                `<i>💡 Gunakan setelah mengirim /fix untuk melihat status balasan</i>`,
                { parse_mode: "HTML", ...backToMenuKeyboard() }
            );
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    } else {
        // User memasukkan nomor manual
        targetNumber = formatPhoneToInternational(args[0]);
        
        // Cari SMTP yang bisa digunakan
        const userSMTPs = getUserSMTPList(userId);
        const systemSMTPs = getSystemSMTPList();
        
        // Prioritas 1: SMTP terakhir yang dipakai
        if (lastFix && lastFix.smtpEmail && lastFix.smtpPass) {
            smtpToUse = {
                email: lastFix.smtpEmail,
                pass: lastFix.smtpPass,
                type: lastFix.smtpType || 'system'
            };
        }
        // Prioritas 2: SMTP user sendiri
        else if (userSMTPs.length > 0) {
            smtpToUse = {
                email: userSMTPs[0].email,
                pass: userSMTPs[0].pass,
                type: 'user'
            };
        }
        // Prioritas 3: SMTP sistem
        else if (systemSMTPs.length > 0) {
            const randomIndex = Math.floor(Math.random() * systemSMTPs.length);
            smtpToUse = {
                email: systemSMTPs[randomIndex].email,
                pass: systemSMTPs[randomIndex].pass,
                type: 'system'
            };
        }
    }
    
    // Validasi nomor
    let isValidNumber = false;
    let countryInfo = null;
    
    if (parsePhoneNumber) {
        try {
            const phone = parsePhoneNumber(targetNumber);
            if (phone && phone.isValid()) {
                isValidNumber = true;
                countryInfo = {
                    country: phone.country,
                    countryName: getCountryName(phone.country),
                    flag: getCountryFlag(phone.country),
                    isValid: true
                };
            }
        } catch (e) {
            isValidNumber = false;
        }
    } else {
        let digitsOnly = targetNumber.replace(/[^\d]/g, '');
        if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
            isValidNumber = true;
            countryInfo = { isValid: true, flag: '🌍', countryName: 'Unknown' };
        }
    }
    
    if (!isValidNumber) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗡𝗢𝗠𝗢𝗥 𝗧𝗜𝗗𝗔𝗞 𝗩𝗔𝗟𝗜𝗗 」</b>\n\nFormat nomor tidak valid.\n\n<b>Contoh:</b>\n<code>/cekreply +628123456789</code>\n\n<i>Atau gunakan /cekreply tanpa nomor untuk cek otomatis</i>`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    if (!smtpToUse) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗧𝗜𝗗𝗔𝗞 𝗔𝗗𝗔 𝗦𝗠𝗧𝗣 」</b>\n\nAnda perlu melakukan /fix terlebih dahulu agar bot bisa menyimpan SMTP yang digunakan.\n\n<b>📌 Cara:</b>\n<code>/fix +628123456789</code>\n\n<i>💡 Setelah itu, gunakan /cekreply tanpa parameter untuk cek otomatis</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const checkingMsg = await ctx.reply(
        `<b>「 🔍 𝗠𝗘𝗠𝗘𝗥𝗜𝗞𝗦𝗔 𝗕𝗔𝗟𝗔𝗦𝗔𝗡 𝗘𝗠𝗔𝗜𝗟 」</b>\n\n` +
        `<b>📱 Nomor:</b> <code>${targetNumber}</code>\n` +
        `<b>🌍 Negara:</b> ${countryInfo?.flag || '🌍'} ${countryInfo?.countryName || 'Unknown'}\n` +
        `<b>📧 Menggunakan:</b> ${maskEmail(smtpToUse.email)} (${smtpToUse.type === 'user' ? 'SMTP Pribadi' : 'SMTP Sistem'})\n\n` +
        `<i>⏳ Sedang memeriksa email terbaru... Mohon tunggu</i>`,
        { parse_mode: "HTML" }
    );
    
    try {
        const replyData = await checkLatestEmailReply(smtpToUse.email, smtpToUse.pass, targetNumber);
        const limitInfo = getUserLimit(userId);
        const isPremium = isPremiumUser(userId);
        
        let resultMessage;
        
        if (replyData.status === 'has_reply' && replyData.latestEmail) {
            resultMessage = formatLatestReplyMessage(targetNumber, replyData, smtpToUse, countryInfo, username, userId, limitInfo, isPremium);
        } else {
            resultMessage = `<b>「 📭 𝗧𝗜𝗗𝗔𝗞 𝗔𝗗𝗔 𝗕𝗔𝗟𝗔𝗦𝗔𝗡 」</b>\n\n` +
                `<b>📱 Nomor:</b> <code>${targetNumber}</code>\n` +
                `<b>🌍 Negara:</b> ${countryInfo?.flag || '🌍'} ${countryInfo?.countryName || 'Unknown'}\n` +
                `<b>📧 Email:</b> ${maskEmail(smtpToUse.email)}\n\n` +
                `Belum ada balasan dari WhatsApp Support untuk nomor ini.\n\n` +
                `<b>💡 Tips:</b>\n` +
                `• Tunggu 5-15 menit lagi\n` +
                `• Cek folder SPAM di Gmail Anda\n` +
                `• Balasan biasanya datang dalam 5-30 menit\n` +
                `• Coba gunakan /fix lagi jika perlu\n\n` +
                `<i>📅 ${getWIBTime()} WIB</i>`;
        }
        
        await updateProgressMessage(ctx, checkingMsg.message_id, resultMessage);
        
    } catch (error) {
        await updateProgressMessage(ctx, checkingMsg.message_id,
            `<b>「 ❌ 𝗚𝗔𝗚𝗔𝗟 𝗠𝗘𝗠𝗘𝗥𝗜𝗞𝗦𝗔 𝗘𝗠𝗔𝗜𝗟 」</b>\n\n` +
            `<b>Error:</b> ${error.message}\n\n` +
            `<b>📌 Solusi:</b>\n` +
            `• Pastikan SMTP Anda valid\n` +
            `• Coba gunakan /fix terlebih dahulu untuk menyimpan SMTP\n` +
            `• Periksa koneksi internet\n` +
            `• Verifikasi 2 Langkah Gmail harus AKTIF\n\n` +
            `<i>Gunakan /fix + nomor untuk mengirim email terlebih dahulu</i>`
        );
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  MODIFIED /fix COMMAND
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  MODIFIED /fix COMMAND - HANYA DI GROUP OFFICIAL, PRIVATE CHAT DITOLAK
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  MODIFIED /fix COMMAND - AUTO CLEAN PHONE NUMBER
// ═══════════════════════════════════════════════════════════════════════════

bot.command("fix", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    
    // Hanya izinkan di PRIVATE CHAT
    if (chatType !== "private") {
        console.log(`[FIX] Ditolak - ${username} mencoba /fix di ${chatType} (${chatId}) - DIAM TIDAK ADA RESPON`);
        return;
    }
    

    
    const args = ctx.message.text.split(" ").slice(1);
    if (!args[0]) {
        const msg = await ctx.replyWithPhoto(BANNER, { 
            caption: formatEmailInfoCaption(), 
            parse_mode: "HTML", 
            ...emailMenuKeyboard() 
        });
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    let rawInput = args[0];
    
    // ========== AUTO CLEAN PHONE NUMBER ==========
    // Hapus semua karakter selain angka dan tanda +
    let cleaned = rawInput.replace(/[^\d+]/g, '');
    
    // Hapus tanda + berlebih (hanya boleh 1 di awal)
    cleaned = cleaned.replace(/\+{2,}/g, '+');
    
    // Jika tidak ada + di awal dan nomor diawali 0, ganti dengan +62
    if (!cleaned.startsWith('+') && cleaned.startsWith('0')) {
        cleaned = '+62' + cleaned.substring(1);
    }
    
    // Jika tidak ada + di awal dan nomor tidak diawali 0, tambahkan +
    if (!cleaned.startsWith('+') && !cleaned.startsWith('0')) {
        cleaned = '+' + cleaned;
    }
    
    // Hapus semua non-digit setelah tanda + (biar bersih)
    let cleanedNumber = '';
    for (let i = 0; i < cleaned.length; i++) {
        if (i === 0 && cleaned[i] === '+') {
            cleanedNumber += '+';
        } else if (cleaned[i] >= '0' && cleaned[i] <= '9') {
            cleanedNumber += cleaned[i];
        }
    }
    
    console.log(chalk.cyan(`[FIX] Input: ${rawInput} -> Cleaned: ${cleanedNumber}`));
    
    let formattedNumber = cleanedNumber;
    
    // Validasi nomor menggunakan libphonenumber (jika ada)
    let isValidNumber = false;
    let validationMessage = '';
    
    if (parsePhoneNumber) {
        try {
            const phone = parsePhoneNumber(formattedNumber);
            if (phone && phone.isValid()) {
                isValidNumber = true;
                formattedNumber = phone.number; // Format standar internasional
            } else {
                isValidNumber = false;
                validationMessage = 'Nomor tidak valid menurut standar internasional';
            }
        } catch (e) {
            isValidNumber = false;
            validationMessage = e.message;
        }
    } else {
        // Validasi sederhana: angka 8-15 digit setelah kode negara
        let digitsOnly = formattedNumber.replace(/[^\d]/g, '');
        if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
            isValidNumber = true;
        } else {
            isValidNumber = false;
            validationMessage = 'Nomor harus memiliki 8-15 digit angka';
        }
    }
    
    if (!isValidNumber) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗡𝗢𝗠𝗢𝗥 𝗧𝗜𝗗𝗔𝗞 𝗩𝗔𝗟𝗜𝗗 」</b>\n\n` +
            `<b>📱 Input Anda:</b> <code>${rawInput}</code>\n` +
            `<b>🔧 Hasil bersih:</b> <code>${formattedNumber}</code>\n\n` +
            `<b>❌ Error:</b> ${validationMessage}\n\n` +
            `<b>📌 Contoh format yang benar:</b>\n` +
            `• <code>/fix +628123456789</code>\n` +
            `• <code>/fix 628123456789</code>\n` +
            `• <code>/fix 08123456789</code>\n` +
            `• <code>/fix +62-812-3456-789</code> (otomatis dibersihkan)\n\n` +
            `<i>💡 Bot otomatis membersihkan spasi, tanda -, dan tanda kurung</i>`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    // Kirim pesan konfirmasi nomor yang sudah dibersihkan
    const confirmMsg = await ctx.reply(
        `<b>「 🔄 𝗠𝗘𝗠𝗣𝗥𝗢𝗦𝗘𝗦 𝗡𝗢𝗠𝗢𝗥 」</b>\n\n` +
        `<b>📱 Input Anda:</b> <code>${rawInput}</code>\n` +
        `<b>✅ Nomor bersih:</b> <code>${formattedNumber}</code>\n\n` +
        `<i>⏳ Memproses permintaan Anda...</i>`,
        { parse_mode: "HTML" }
    );
    
    // Hapus pesan konfirmasi setelah 3 detik
    setTimeout(async () => {
        try {
            await ctx.deleteMessage(confirmMsg.message_id);
        } catch (e) {}
    }, 3000);
    
    await processFixWithMethod(ctx, 'russian', formattedNumber, false);
});


// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND — /buylimit
// ═══════════════════════════════════════════════════════════════════════════
bot.command("buylimit", async (ctx) => {
    const userId = ctx.from.id;
    const chatId = ctx.chat.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    
    if (ctx.chat.type !== "private") {
        return ctx.reply(
            `<b>「 ❌ 𝗣𝗘𝗥𝗜𝗡𝗧𝗔𝗛 𝗧𝗜𝗗𝗔𝗞 𝗩𝗔𝗟𝗜𝗗 」</b>\n\n` +
            `<i>Gunakan /buylimit di chat pribadi dengan bot.</i>\n\n` +
            `🔗 Klik: https://t.me/${bot.botInfo.username}`,
            { parse_mode: "HTML" }
        );
    }
    
    const warningMsg = await ctx.reply(
        `<b>「 ⚠️ 𝗞𝗢𝗡𝗙𝗜𝗥𝗠𝗔𝗦𝗜 𝗣𝗘𝗠𝗕𝗘𝗟𝗜𝗔𝗡 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>\n\n` +
        `<b>👤 User</b> : @${esc(username)}\n\n` +
        `<b>📢 𝗣𝗘𝗥𝗜𝗡𝗚𝗔𝗧𝗔𝗡 𝗣𝗘𝗡𝗧𝗜𝗡𝗚:</b>\n` +
        `• ❌ <b>Jangan membuat transaksi palsu!</b>\n` +
        `• ❌ <b>Jangan iseng/buat-buat transaksi tanpa bayar!</b>\n` +
        `• ⚠️ Jika melanggar, anda akan di<b>BANNED 5 JAM</b> dari bot!\n` +
        `• ⚠️ Setelah 5 jam, banned akan otomatis dibuka.\n\n` +
        `<b>Apakah anda yakin ingin membeli premium?</b>\n\n` +
        `<i>Wajib baca ketentuan di atas dengan teliti!</i>`,
        { parse_mode: "HTML", ...rawKeyboard([[ cbBtn("𝗬𝗮, 𝘀𝗮𝘆𝗮 𝘆𝗮𝗸𝗶𝗻 𝗶𝗻𝗴𝗶𝗻 𝗺𝗲𝗺𝗯𝗲𝗹𝗶", "confirm_buy_vip", "primary") ]]) }
    );
    
    setTimeout(async () => {
        try {
            await ctx.deleteMessage(warningMsg.message_id);
        } catch (e) {}
    }, 30000);
});

bot.action("confirm_buy_vip", async (ctx) => {
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    
    await ctx.answerCbQuery();
    
    try {
        await ctx.deleteMessage();
    } catch (e) {}
    
    const caption = `<b>「 💎 𝗣𝗜𝗟𝗜𝗛 𝗣𝗟𝗔𝗡 𝗣𝗥𝗘𝗠𝗜𝗨𝗠 」</b>\n\n` +
        `<b>👤 User</b> : @${esc(username)}\n\n` +
        `<b>💰 Harga & Plan:</b>\n` +
        `• 10 Limit  : Rp 3.500\n` +
        `• 15 Limit  : Rp 5.000\n` +
        `• 20 Limit  : Rp 7.500\n` +
        `• 25 Limit  : Rp 12.000\n` +
        `• 30 Limit  : Rp 15.000\n\n` +
        `<b>💎 Keuntungan Premium:</b>\n` +
        `• Limit request sesuai plan yang dipilih\n` +
        `• Bisa menggunakan SMTP sistem (jika tidak punya SMTP sendiri)\n` +
        `• Proses batch 3x pengiriman\n` +
        `• Support prioritas\n\n` +
        `<i>Pilih plan yang kamu inginkan 👇</i>`;
    
    await ctx.reply(caption, { parse_mode: "HTML", ...premiumPlanKeyboard() });
});

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND — /metode
// ═══════════════════════════════════════════════════════════════════════════
bot.command("metode", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    
    if (chatType !== "private") {
        const msg = await ctx.reply(formatSMTPOnlyPrivateCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    
    if (!args[0] || (args[0] !== 'on' && args[0] !== 'off')) {
        const currentPref = getUserMethodPreference(userId);
        const statusText = currentPref === 'on' ? '✅ ON (Menampilkan pilihan metode)' : '🎲 OFF (Auto-random metode)';
        
        const msg = await ctx.reply(
            `<b>「 ⚙️ 𝗦𝗘𝗧𝗧𝗜𝗡𝗚 𝗠𝗘𝗧𝗢𝗗𝗘 𝗕𝗔𝗡𝗗𝗜𝗡𝗚 」</b>

<b>📌 Status Saat Ini:</b>
${statusText}

<b>📝 Cara Penggunaan:</b>
• <code>/metode on</code>  - Aktifkan pilihan metode manual
• <code>/metode off</code> - Nonaktifkan (auto-random metode)

<b>ℹ️ Keterangan:</b>
• <b>ON</b> : Setiap /fix akan menampilkan button pilihan metode
• <b>OFF</b> : Sistem akan memilih metode secara acak

<i>💡 Default: ON (menampilkan pilihan metode)</i>`,
            { parse_mode: "HTML", ...resultKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const mode = args[0];
    const success = setUserMethodPreference(userId, mode);
    
    if (success) {
        const statusText = mode === 'on' ? '✅ ON - Menampilkan pilihan metode' : '🎲 OFF - Auto-random metode';
        const msg = await ctx.reply(
            `<b>「 ✅ 𝗦𝗘𝗧𝗧𝗜𝗡𝗚 𝗗𝗜𝗨𝗕𝗔𝗛 」</b>

<b>📌 Status Baru:</b>
${statusText}

${mode === 'on' ? 'Sekarang setiap /fix akan menampilkan button pilihan metode!' : 'Sekarang sistem akan memilih metode secara acak (random) saat /fix!'}

<i>💡 Gunakan /metode untuk cek status</i>`,
            { parse_mode: "HTML", ...resultKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
    } else {
        const msg = await ctx.reply(
            `❌ Gagal mengubah setting. Gunakan: <code>/metode on</code> atau <code>/metode off</code>`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  AUTO RESPONSE "MERAH"
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND — /addsmtp
// ═══════════════════════════════════════════════════════════════════════════
bot.command("addsmtp", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const chatType = ctx.chat.type;
    const chatId = ctx.chat.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    
    if (chatType !== "private") {
        const msg = await ctx.reply(formatSMTPOnlyPrivateCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    if (!args[0] || !args[0].includes('|')) {
        const msg = await ctx.reply(
            `<b>「 📧 𝗖𝗔𝗥𝗔 𝗣𝗔𝗞𝗔𝗜 /𝗮𝗱𝗱𝘀𝗺𝘁𝗽 」</b>

<b>Format:</b>
<code>/addsmtp email@gmail.com|apppassword</code>

<b>❗ CONTOH: (PLEASE LITERASI):</b>
<code>/addsmtp johndoe@gmail.com|abcdefghijklmnop</code>

<b>⚠️ Catatan:</b>
• Pisahkan email dan password dengan <b>|</b>
• Password dengan spasi otomatis dibersihkan
• <b>JANGAN ADA SPASI PADA APP PASSWORD</b>
• Maksimal 5 SMTP per user
• <b>WAJIB menggunakan GMAIL</b>
• <b>Verifikasi 2 Langkah harus AKTIF</b>

<i>📖 Ketuk Tutorial SMTP untuk panduan lengkap</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const [email, pass] = args[0].split('|');
    
    if (!email || !pass || !email.includes('@')) {
        const msg = await ctx.reply(
            `❌ <b>Format salah!</b>\n\nGunakan: <code>/addsmtp email@gmail.com|apppassword</code>`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = cleanAppPassword(pass.trim());
    
    if (!cleanEmail.endsWith('@gmail.com')) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗛𝗔𝗡𝗬𝗔 𝗚𝗠𝗔𝗜𝗟 」</b>

❌ <b>Hanya mendukung Email GMAIL!</b>

Gunakan alamat Gmail (@gmail.com) untuk membuat App Password.

<i>📖 Ketuk Tutorial SMTP untuk panduan membuat App Password Gmail</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    if (cleanPass.length !== 16) {
        const msg = await ctx.reply(
            `<b>「 ⚠️ 𝗔𝗣𝗣 𝗣𝗔𝗦𝗦𝗪𝗢𝗥𝗗 𝗧𝗜𝗗𝗔𝗞 𝗩𝗔𝗟𝗜𝗗 」</b>

⚠️ <b>App Password harus 16 karakter!</b>

Password Anda: ${cleanPass.length} karakter

<b>✅ Cara membuat App Password yang benar:</b>
1. Buka myaccount.google.com
2. Keamanan → Verifikasi 2 langkah (WAJIB AKTIF!)
3. Kata Sandi Aplikasi
4. Pilih "Mail" dan "Perangkat Lain"
5. Klik Buat/Generate
6. Copy password 16 digit yang muncul

<i>📖 Ketuk Tutorial SMTP untuk panduan lengkap</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const userSMTPs = getUserSMTPList(userId);
    if (userSMTPs.some(s => s.email === cleanEmail)) {
        const msg = await ctx.reply(
            `⚠️ <b>Email ${maskEmail(cleanEmail)} sudah terdaftar!</b>\n\nGunakan <code>/listsmtp</code> untuk melihat daftar SMTP Anda.`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const testMsg = await ctx.reply(
        `⏳ <b>Menguji SMTP...</b>\n\n<i>Email: ${maskEmail(cleanEmail)}</i>\n<i>Testing connection ke Gmail SMTP server...</i>`,
        { parse_mode: "HTML" }
    );
    
    try {
        const testTransporter = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 465,
            secure: true,
            auth: {
                user: cleanEmail,
                pass: cleanPass
            },
            tls: {
                rejectUnauthorized: false
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 10000
        });
        
        await testTransporter.verify();
        
        const result = addUserSMTP(userId, cleanEmail, cleanPass);
        
        if (result.success) {
            await ctx.telegram.editMessageText(
                chatId,
                testMsg.message_id,
                null,
                `<b>「 ✅ 𝗦𝗠𝗧𝗣 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 𝗗𝗜𝗧𝗔𝗠𝗕𝗔𝗛𝗞𝗔𝗡 」</b>

<b>📧 Email</b> : ${maskEmail(cleanEmail)}
<b>📊 Total SMTP</b> : ${result.total}/5

<b>✅ Keuntungan:</b>
• Limit menjadi lebih besar
• Email dari akun Anda sendiri
• Bot prioritaskan SMTP Anda

<i>📋 Gunakan /listsmtp untuk melihat daftar</i>`,
                { parse_mode: "HTML", ...backToMenuKeyboard() }
            );
        } else {
            await ctx.telegram.editMessageText(
                chatId,
                testMsg.message_id,
                null,
                `❌ ${result.message}\n\n<i>Maksimal 5 SMTP per user. Hapus salah satu dengan /delsmtp [id]</i>`,
                { parse_mode: "HTML" }
            );
        }
        
    } catch (error) {
        let errorMessage = '';
        
        if (error.message.includes('535') || error.message.includes('Username and Password')) {
            errorMessage = `❌ EMAIL ATAU APP PASSWORD SALAH!

<b>📌 Solusi:</b>
1. Pastikan <b>Verifikasi 2 Langkah</b> AKTIF
2. Buat <b>App Password BARU</b>
3. Coba lagi dengan password baru`;
        } 
        else if (error.message.includes('EAUTH') || error.message.includes('Invalid login')) {
            errorMessage = `❌ LOGIN GAGAL!

<b>Penyebab:</b>
• Email atau App Password salah
• Verifikasi 2 Langkah belum aktif
• App Password sudah kadaluarsa`;
        }
        else if (error.message.includes('ECONNREFUSED') || error.message.includes('ETIMEDOUT')) {
            errorMessage = `❌ KONEKSI GAGAL!

<b>Penyebab:</b>
• Masalah koneksi internet
• Server Gmail sedang sibuk`;
        }
        else {
            errorMessage = `❌ ${error.message}`;
        }
        
        await ctx.telegram.editMessageText(
            chatId,
            testMsg.message_id,
            null,
            `<b>「 ❌ 𝗦𝗠𝗧𝗣 𝗚𝗔𝗚𝗔𝗟 𝗗𝗜𝗩𝗘𝗥𝗜𝗙𝗜𝗞𝗔𝗦𝗜 」</b>

<b>📧 Email</b> : ${maskEmail(cleanEmail)}

<b>❌ Error Detail:</b>
<code>${esc(error.message.substring(0, 200))}</code>

${errorMessage}

<i>📖 Ketuk Tutorial SMTP untuk panduan lengkap</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND — /listsmtp
// ═══════════════════════════════════════════════════════════════════════════
bot.command("listsmtp", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const chatType = ctx.chat.type;
    const chatId = ctx.chat.id;
    
    if (chatType !== "private") {
        const msg = await ctx.reply(formatSMTPOnlyPrivateCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const userSMTPs = getUserSMTPList(userId);
    
    if (userSMTPs.length === 0) {
        const msg = await ctx.reply(
            `<b>「 📋 𝗗𝗔𝗙𝗧𝗔𝗥 𝗦𝗠𝗧𝗣 𝗔𝗡𝗗𝗔 」</b>

<i>Anda belum memiliki SMTP pribadi.</i>

💡 Gunakan:
<code>/addsmtp email@gmail.com|apppassword</code>

<i>📖 Ketuk Tutorial SMTP untuk panduan</i>`,
            { parse_mode: "HTML", ...backToMenuKeyboard() }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    let smtpList = "";
    for (let i = 0; i < userSMTPs.length; i++) {
        const smtp = userSMTPs[i];
        const status = smtp.status === 'active' ? '✅ Active' : '❌ Inactive';
        smtpList += `<b>${i + 1}.</b> 📧 ${maskEmail(smtp.email)}\n`;
        smtpList += `   └ Status: ${status}\n`;
        if (smtp.addedAt) {
            const addedDate = new Date(smtp.addedAt).toLocaleDateString('id-ID');
            smtpList += `   └ Ditambahkan: ${addedDate}\n`;
        }
        smtpList += `\n`;
    }
    
    const msg = await ctx.reply(
        `<b>「 📋 𝗗𝗔𝗙𝗧𝗔𝗥 𝗦𝗠𝗧𝗣 𝗔𝗡𝗗𝗔 」</b>

<b>Total SMTP:</b> ${userSMTPs.length}/5

${smtpList}
💡 <b>Cara hapus SMTP:</b>
<code>/delsmtp 1</code>

<i>📅 Terakhir diperbarui: ${getWIBTime()} WIB</i>`,
        { parse_mode: "HTML", ...backToMenuKeyboard() }
    );
    deleteMessage(chatId, msg.message_id, 300000);
});




bot.command("clearcache", async (ctx) => {
    // Hanya owner yang bisa menggunakan command ini
    if (!isOwner(ctx.from.id)) {
        const msg = await ctx.reply(
            `<b>「 ❌ 𝗔𝗞𝗦𝗘𝗦 𝗗𝗜𝗧𝗢𝗟𝗔𝗞 」</b>\n\n` +
            `Command <code>/clearcache</code> hanya untuk <b>OWNER</b> bot.\n\n` +
            `<i>Fitur ini digunakan untuk membersihkan memory bot dari timeout dan cache yang menggantung.</i>`,
            { parse_mode: "HTML" }
        );
        deleteMessage(ctx.chat.id, msg.message_id, 10000);
        return;
    }
    
    const chatId = ctx.chat.id;
    const startTime = Date.now();
    
    // Tampilkan memory sebelum clear
    const beforeMemory = getMemoryUsage();
    
    const msg = await ctx.reply(
        `<b>「 🧹 𝗖𝗟𝗘𝗔𝗥 𝗖𝗔𝗖𝗛𝗘 𝗣𝗥𝗢𝗖𝗘𝗦𝗦 」</b>\n\n` +
        `<b>📊 Memory BEFORE:</b>\n` +
        `├ Heap Used: ${beforeMemory.heapUsed}\n` +
        `├ Heap Total: ${beforeMemory.heapTotal}\n` +
        `└ RSS: ${beforeMemory.rss}\n\n` +
        `<i>⏳ Membersihkan cache dan timeout...</i>`,
        { parse_mode: "HTML" }
    );
    
    // 1. Bersihkan semua timeout
    const timeoutCleared = clearAllTimeouts();
    
    // 2. Bersihkan active messages
    const messagesCleared = clearAllActiveMessages();
    
    // 3. Bersihkan pending transactions (jika ada)
    const transactionsCleared = clearPendingTransactions();
    
    // 4. Bersihkan request stats memory
    const statsCleared = clearRequestStatsMemory();
    
    // 5. Force garbage collection (jika memungkinkan)
    const gcRan = forceGarbageCollection();
    
    // 6. Hitung memory setelah clear
    const afterMemory = getMemoryUsage();
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    // 7. Reset beberapa variabel global jika diperlukan
    if (MAINTENANCE_MODE === undefined) MAINTENANCE_MODE = false;
    
    const resultMessage = `<b>「 ✅ 𝗖𝗔𝗖𝗛𝗘 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 𝗗𝗜𝗕𝗘𝗥𝗦𝗜𝗛𝗞𝗔𝗡 」</b>\n\n` +
        `<b>📊 𝗦𝗧𝗔𝗧𝗜𝗦𝗧𝗜𝗞 𝗕𝗘𝗥𝗦𝗜𝗛𝗞𝗔𝗡:</b>\n` +
        `├ Timeout dibersihkan: <b>${timeoutCleared}</b>\n` +
        `├ Active messages: <b>${messagesCleared}</b>\n` +
        `├ Pending transactions: <b>${transactionsCleared}</b>\n` +
        `├ Request history dipangkas: <b>${statsCleared > 0 ? statsCleared + ' data dihapus' : 'tidak perlu'}</b>\n` +
        `└ Garbage Collection: <b>${gcRan ? '✅ Berhasil' : '❌ Tidak (jalankan dengan --expose-gc)'}</b>\n\n` +
        `<b>📊 𝗠𝗘𝗠𝗢𝗥𝗬 𝗕𝗘𝗙𝗢𝗥𝗘 → 𝗔𝗙𝗧𝗘𝗥:</b>\n` +
        `├ Heap Used: ${beforeMemory.heapUsed} → ${afterMemory.heapUsed}\n` +
        `├ Heap Total: ${beforeMemory.heapTotal} → ${afterMemory.heapTotal}\n` +
        `└ RSS: ${beforeMemory.rss} → ${afterMemory.rss}\n\n` +
        `<b>⏱️ Waktu proses:</b> ${duration} ms\n\n` +
        `<i>💡 Bot dalam kondisi bersih dan siap digunakan kembali!</i>`;
    
    await updateProgressMessage(ctx, msg.message_id, resultMessage);
    
    // Log ke console owner
    console.log(chalk.cyan(`[CLEAR CACHE] By ${ctx.from.username || ctx.from.id}`));
    console.log(chalk.gray(`  - Timeouts cleared: ${timeoutCleared}`));
    console.log(chalk.gray(`  - Messages cleared: ${messagesCleared}`));
    console.log(chalk.gray(`  - Transactions cleared: ${transactionsCleared}`));
    console.log(chalk.gray(`  - Duration: ${duration}ms`));
    
    // Hapus pesan setelah 10 detik
    setTimeout(async () => {
        try {
            await ctx.deleteMessage(msg.message_id);
        } catch (e) {}
    }, 15000);
});

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND /statusmemory - Cek memory usage tanpa membersihkan
// ═══════════════════════════════════════════════════════════════════════════

bot.command("statusmemory", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return;
    }
    
    const memory = getMemoryUsage();
    const timeoutCount = activeTimeouts.size;
    const messageCount = activeMessages.size;
    const transactionCount = pendingTransactions.size;
    
    const stats = loadRequestStats();
    const historyCount = stats.requestHistory ? stats.requestHistory.length : 0;
    
    const uptime = runtime();
    
    const msg = await ctx.reply(
        `<b>「 📊 𝗦𝗧𝗔𝗧𝗨𝗦 𝗠𝗘𝗠𝗢𝗥𝗬 & 𝗖𝗔𝗖𝗛𝗘 」</b>\n\n` +
        `<b>💾 𝗠𝗘𝗠𝗢𝗥𝗬 𝗨𝗦𝗔𝗚𝗘:</b>\n` +
        `├ Heap Used: ${memory.heapUsed}\n` +
        `├ Heap Total: ${memory.heapTotal}\n` +
        `└ RSS: ${memory.rss}\n\n` +
        `<b>🗂️ 𝗖𝗔𝗖𝗛𝗘 𝗦𝗧𝗔𝗧𝗨𝗦:</b>\n` +
        `├ Active Timeouts: <b>${timeoutCount}</b>\n` +
        `├ Active Messages: <b>${messageCount}</b>\n` +
        `├ Pending Transactions: <b>${transactionCount}</b>\n` +
        `└ Request History: <b>${historyCount}</b> records\n\n` +
        `<b>⏱️ Uptime:</b> ${uptime}\n\n` +
        `<i>💡 Gunakan /clearcache untuk membersihkan cache dan timeout yang menggantung</i>`,
        { parse_mode: "HTML" }
    );
    
    setTimeout(async () => {
        try {
            await ctx.deleteMessage(msg.message_id);
        } catch (e) {}
    }, 15000);
});

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND — /delsmtp
// ═══════════════════════════════════════════════════════════════════════════
bot.command("delsmtp", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const chatType = ctx.chat.type;
    const chatId = ctx.chat.id;
    
    if (chatType !== "private") {
        const msg = await ctx.reply(formatSMTPOnlyPrivateCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    if (!args[0] || isNaN(parseInt(args[0]))) {
        const msg = await ctx.reply(
            `<b>「 📌 𝗖𝗔𝗥𝗔 𝗣𝗔𝗞𝗔𝗜 /𝗱𝗲𝗹𝘀𝗺𝘁𝗽 」</b>

<code>/delsmtp 1</code>

<i>Gunakan /listsmtp untuk melihat ID SMTP Anda</i>`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const smtpId = parseInt(args[0]) - 1;
    const userSMTPs = getUserSMTPList(userId);
    
    if (smtpId < 0 || smtpId >= userSMTPs.length) {
        const msg = await ctx.reply(
            `❌ <b>ID SMTP tidak ditemukan!</b>\n\nGunakan <code>/listsmtp</code> untuk melihat daftar SMTP Anda.`,
            { parse_mode: "HTML" }
        );
        deleteMessage(chatId, msg.message_id, 300000);
        return;
    }
    
    const deletedSMTP = userSMTPs[smtpId];
    deleteUserSMTP(userId, smtpId);
    
    const msg = await ctx.reply(
        `<b>「 ✅ 𝗦𝗠𝗧𝗣 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 𝗗𝗜𝗛𝗔𝗣𝗨𝗦 」</b>

<b>📧 Email</b> : ${maskEmail(deletedSMTP.email)}

<i>SMTP telah dihapus dari database Anda</i>`,
        { parse_mode: "HTML", ...backToMenuKeyboard() }
    );
    deleteMessage(chatId, msg.message_id, 300000);
});

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND — /premiuminfo
// ═══════════════════════════════════════════════════════════════════════════
bot.command("premiuminfo", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    
    if (chatType !== "private") {
        const msg = await ctx.reply(formatSMTPOnlyPrivateCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const caption = formatPremiumInfoCaption(userId, username);
    const msg = await ctx.replyWithPhoto(BANNER, { caption, parse_mode: "HTML", ...resultKeyboard() });
    deleteMessage(chatId, msg.message_id, 300000);
});

// ═══════════════════════════════════════════════════════════════════════════
//  COMMAND — /status
// ═══════════════════════════════════════════════════════════════════════════
bot.command("status", async (ctx) => {
    if (!await checkMaintenanceMode(ctx)) return;
    
    const userId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || "unknown";
    const chatId = ctx.chat.id;
    const chatType = ctx.chat.type;
    
    if (chatType !== "private") {
        const msg = await ctx.reply(formatSMTPOnlyPrivateCaption(), { parse_mode: "HTML" });
        deleteMessage(chatId, msg.message_id, 30000);
        return;
    }
    
    if (!isOwner(userId)) {
        const isFullMember = await checkFullMembership(ctx.telegram, userId);
        if (!isFullMember) {
            const msg = await ctx.replyWithPhoto(BANNER, { 
                caption: formatStartAccessDeniedCaption(), 
                parse_mode: "HTML", 
                ...joinKeyboard() 
            });
            deleteMessage(chatId, msg.message_id, 300000);
            return;
        }
    }
    
    const msg = await ctx.replyWithPhoto(BANNER, { 
        caption: formatStatusCaption(userId, username), 
        parse_mode: "HTML", 
        ...resultKeyboard() 
    });
    deleteMessage(chatId, msg.message_id, 300000);
});

// ═══════════════════════════════════════════════════════════════════════════
//  OWNER COMMANDS
// ═══════════════════════════════════════════════════════════════════════════

bot.command("addlimit", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    if (args.length < 2) {
        return ctx.reply(
            `<b>「 📌 𝗖𝗔𝗥𝗔 𝗣𝗔𝗞𝗔𝗜 /𝗮𝗱𝗱𝗹𝗶𝗺𝗶𝘁 」</b>

<code>/addlimit 123456789 10</code>

<b>Keterangan:</b>
• ID User: ID Telegram target
• Limit: Jumlah limit per hari

Contoh: <code>/addlimit 387372882 20</code>
Memberikan limit 20x per hari

<i>Gunakan 0 untuk menghapus custom limit</i>`,
            { parse_mode: "HTML" }
        );
    }
    
    const targetId = args[0].replace(/[^\d]/g, "");
    const limit = parseInt(args[1]);
    
    if (!targetId || targetId.length < 5) {
        return ctx.reply("❌ <b>ID user tidak valid.</b>", { parse_mode: "HTML" });
    }
    
    if (isNaN(limit) || limit < 0) {
        return ctx.reply("❌ <b>Limit tidak valid.</b>\nGunakan angka 0-999", { parse_mode: "HTML" });
    }
    
    let userName = "User";
    try {
        const chatMember = await ctx.telegram.getChatMember(ctx.chat.id, targetId);
        userName = chatMember.user.username || chatMember.user.first_name || "User";
    } catch {}
    
    if (limit === 0) {
        removeUserCustomLimit(targetId);
        await ctx.reply(
            `<b>「 ✅ 𝗖𝗨𝗦𝗧𝗢𝗠 𝗟𝗜𝗠𝗜𝗧 𝗗𝗜𝗛𝗔𝗣𝗨𝗦 」</b>

<b>👤 User</b>    : @${esc(userName)}
<b>🆔 ID</b>      : <code>${targetId}</code>
<b>📊 Limit</b>   : Kembali ke default (2x/hari)

<i>Custom limit telah dihapus</i>`,
            { parse_mode: "HTML", ...resultKeyboard() }
        );
    } else {
        setUserCustomLimit(targetId, limit);
        await ctx.reply(
            `<b>「 ✅ 𝗖𝗨𝗦𝗧𝗢𝗠 𝗟𝗜𝗠𝗜𝗧 𝗗𝗜𝗧𝗔𝗠𝗕𝗔𝗛𝗞𝗔𝗡 」</b>

<b>👤 User</b>    : @${esc(userName)}
<b>🆔 ID</b>      : <code>${targetId}</code>
<b>📊 Limit</b>   : ${limit}x per hari

<i>User sekarang memiliki custom limit sendiri</i>`,
            { parse_mode: "HTML", ...resultKeyboard() }
        );
        
        try {
            await bot.telegram.sendMessage(
                targetId,
                `<b>「 🎉 𝗟𝗜𝗠𝗜𝗧 𝗗𝗜𝗧𝗔𝗠𝗕𝗔𝗛𝗞𝗔𝗡 」</b>

Selamat! Owner telah menambahkan custom limit untuk akun Anda.

<b>📊 Limit Baru</b> : ${limit}x per hari

<i>Gunakan /premiuminfo untuk cek status</i>`,
                { parse_mode: "HTML" }
            );
        } catch {}
    }
});

bot.command("addgmail", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    if (!args[0] || !args[0].includes('|')) {
        return ctx.reply(
            `📌 <b>CARA PAKAI /addgmail</b>\n\n<code>/addgmail email@gmail.com|apppassword</code>\n\n<i>Menambahkan SMTP ke database sistem.</i>`,
            { parse_mode: "HTML" }
        );
    }
    
    const [email, pass] = args[0].split('|');
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = cleanAppPassword(pass.trim());
    
    addSystemSMTP(cleanEmail, cleanPass);
    
    const smtps = getSystemSMTPList();
    const newId = smtps.length - 1;
    
    await ctx.reply(
        `✅ <b>SMTP SISTEM DITAMBAHKAN</b>\n\n📧 Email: ${maskEmail(cleanEmail)}\n🆔 ID: ${newId}\n📊 Total: ${smtps.length} SMTP sistem`,
        { parse_mode: "HTML", ...resultKeyboard() }
    );
});

bot.command("listgmail", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    const smtps = getSystemSMTPList();
    
    if (smtps.length === 0) {
        return ctx.reply(
            `📋 <b>DAFTAR SMTP SISTEM</b>\n\n<i>Belum ada SMTP sistem.</i>`,
            { parse_mode: "HTML" }
        );
    }
    
    let list = "";
    for (let i = 0; i < smtps.length; i++) {
        list += `<b>${i}.</b> ${maskEmail(smtps[i].email)}\n`;
    }
    
    await ctx.reply(
        `📋 <b>DAFTAR SMTP SISTEM</b>\n\n<b>Total:</b> ${smtps.length} SMTP\n\n${list}\n\n<i>Gunakan /delgmail [id] untuk menghapus.</i>`,
        { parse_mode: "HTML", ...resultKeyboard() }
    );
});

bot.command("delgmail", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    const args = ctx.message.text.split(" ").slice(1);
    if (!args[0] || isNaN(parseInt(args[0]))) {
        return ctx.reply(
            `📌 <b>CARA PAKAI /delgmail</b>\n\n<code>/delgmail 0</code>\n\n<i>Hapus SMTP sistem berdasarkan ID.\nGunakan /listgmail untuk melihat ID.</i>`,
            { parse_mode: "HTML" }
        );
    }
    
    const id = parseInt(args[0]);
    const success = deleteSystemSMTP(id);
    
    if (success) {
        await ctx.reply(
            `✅ <b>SMTP SISTEM DIHAPUS</b>\n\n🆔 ID: ${id}\n\n<i>SMTP telah dihapus dari database sistem.</i>`,
            { parse_mode: "HTML", ...resultKeyboard() }
        );
    } else {
        await ctx.reply(
            `❌ <b>ID tidak ditemukan!</b>\n\nGunakan <code>/listgmail</code> untuk melihat daftar SMTP sistem.`,
            { parse_mode: "HTML" }
        );
    }
});

bot.command("resetlimit", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    resetAllUserLimits();
    
    await ctx.reply(
        `✅ <b>ALL USER LIMITS RESET</b>\n\n<i>Semua limit user telah direset ke 0.\nLimit akan kembali normal besok jam 00:00 WIB.</i>`,
        { parse_mode: "HTML", ...resultKeyboard() }
    );
});

bot.command("smtpstats", async (ctx) => {
    if (!isOwner(ctx.from.id)) {
        return ctx.reply("❌ <b>Akses Ditolak</b>\n<i>Command ini hanya untuk Owner.</i>", { parse_mode: "HTML" });
    }
    
    const stats = getRequestStats();
    const premiumUsers = loadPremiumUsers();
    const premiumCount = Object.keys(premiumUsers).length;
    
    const caption = `<b>「 📈 𝗦𝗧𝗔𝗧𝗜𝗦𝗧𝗜𝗞 𝗚𝗟𝗢𝗕𝗔𝗟 𝗦𝗠𝗧𝗣 」</b>

<b>📊 Riwayat Penggunaan:</b>
├ Total Sukses   : ${stats.totalSuccess.toLocaleString()}
├ Total Gagal    : ${stats.totalFailed.toLocaleString()}
├ SMTP Database  : ${stats.totalSMTP}
│  ├ Sistem      : ${stats.systemSMTP}
│  └ User        : ${stats.userSMTP}

<b>👥 User Stats:</b>
├ Premium Users : ${premiumCount}
├ Free Users    : -

<i>📅 ${getWIBTime()} WIB</i>`;
    
    const chatId = ctx.chat.id;
    const msg = await ctx.replyWithPhoto(BANNER, { caption, parse_mode: "HTML", ...resultKeyboard() });
    deleteMessage(chatId, msg.message_id, 300000);
});

// ═══════════════════════════════════════════════════════════════════════════
//  ERROR HANDLER
// ═══════════════════════════════════════════════════════════════════════════
bot.catch((err, ctx) => { console.error(chalk.red("[BOT ERROR]"), err.message); });

// ═══════════════════════════════════════════════════════════════════════════
//  STARTUP
// ═══════════════════════════════════════════════════════════════════════════
async function initializeBot() {
    loadSystemSMTP();
    loadUserSMTP();
    loadRequestStats();
    loadUserLimitData();
    loadUserMethodData();
    loadCountryStats();
    loadPremiumUsers();
    loadUserLastFix();  // <-- TAMBAHKAN INI
    
    console.log(chalk.green("[SMTP] System SMTP loaded ✓"));
    
    // Auto cleanup setiap 1 jam (hanya jika bot jalan terus)
setInterval(() => {
    if (isOwner(OWNER_IDS[0])) {
        const timeoutCleared = clearAllTimeouts();
        const messagesCleared = clearAllActiveMessages();
        
        if (timeoutCleared > 0 || messagesCleared > 0) {
            console.log(chalk.yellow(`[AUTO CLEANUP] Cleared ${timeoutCleared} timeouts, ${messagesCleared} messages`));
        }
        
        // Force GC jika memungkinkan
        if (global.gc) {
            global.gc();
        }
    }
}, 3600000); // Setiap 1 jam
}

async function main() {
    console.log(chalk.cyan(`  Crated By: Anggazyy   `));
    
    await initializeBot();
    await bot.launch();
    console.log(chalk.green("[TELEGRAM] Bot aktif ✓"));;
    process.once("SIGINT", () => bot.stop("SIGINT"));
    process.once("SIGTERM", () => bot.stop("SIGTERM"));
}

main().catch((e) => { console.error(chalk.red("[FATAL]"), e); process.exit(1); });