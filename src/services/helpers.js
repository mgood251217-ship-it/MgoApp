export const getSessionIdentity = (session) => {
    if (!session?.user || !session?.store) return "";
    const store = session.store.store_id || session.user.store_id
        || JSON.stringify([session.store.name, session.store.address]);
    const user = session.user.user_id || session.user.username;
    return JSON.stringify([String(store), String(user || "")]);
};

export const usesTimeUnit = (product, category = product?.category) => {
    const unit = String(product?.unit_type || "").trim().toUpperCase();
    const name = String(product?.name || product?.display_name || "").trim().toUpperCase();
    return unit === "MENIT" || (["PCS", "~"].includes(unit)
        && String(category || "").trim().toUpperCase() === "JASA"
        && ["SETTING", "POTONG AKRILIK"].includes(name));
};

export const usesWeightUnit = (product, category = product?.category) => {
    const unit = String(product?.unit_type || "").trim().toUpperCase();
    const name = String(product?.name || product?.display_name || "").toUpperCase();
    return unit === "KG" || (unit === "PCS" && name.includes("BAHAN")
        && String(category || "").trim().toUpperCase() === "SUBLIM");
};

export const minutesFromSize = (size) => {
    const text = String(size || "").trim();
    const hours = text.match(/^(\d+(?:\.\d+)?)\s*Jam\s+(\d+(?:\.\d+)?)\s*Menit$/i);
    if (hours) return Number(hours[1]) * 60 + Number(hours[2]);
    const minutes = text.match(/^(\d+(?:\.\d+)?)\s*Menit$/i);
    return minutes ? Number(minutes[1]) : "";
};

export function delay(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

export const sanitize = (data) => {
    if (typeof data !== "string") return data;
    return data.trim();
};

export const getDaysInMonth = (month) => {
    if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month || "")) return 0;
    const [year, monthNumber] = month.split("-").map(Number);
    return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
};

export const getTodayDate = (timeZone) => {
    const today = new Date();
    if (timeZone) {
        const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(today);
        const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
        return `${values.year}-${values.month}-${values.day}`;
    }
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

export const formatKeInternasional = (nomor) => {
    if (!nomor) return "";
    let cleaned = nomor.toString().replace(/[^0-9]/g, "");

    if (cleaned.startsWith("0")) {
        cleaned = "62" + cleaned.substring(1);
    }
    return "+" + cleaned;
};

export const formatRupiah = (angka) => {
    const value = Number(angka);
    const validNumber = Number.isFinite(value) ? (Math.round((value + Number.EPSILON) * 100) / 100 || 0) : 0;
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: Number.isInteger(validNumber) ? 0 : 2,
        maximumFractionDigits: 2
    }).format(validNumber);
};

export const rapihkanAngka = (angka) => {
    return Number(angka.toFixed(10));
}

export const titleCase = (teks) => {
    if (!teks) return "";
    return teks
        .toLowerCase()
        .split(" ")
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
};

export const formatTanggalId = (tanggal) => {
    if (!tanggal) return "-";
    
    const dateObj = new Date(tanggal);
    if (isNaN(dateObj.getTime())) return "-";
    
    const bulan = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    
    const tgl = dateObj.getDate();
    const bln = bulan[dateObj.getMonth()];
    const thn = dateObj.getFullYear();
    
    return `${tgl} ${bln} ${thn}`;
};

export const limitText = (text, limit = 100) => {
    if (!text) return "";
    if (text.length > limit) {
        return text.substring(0, limit) + "...";
    }
    return text;
};

export const makeSlug = (string) => {
    if (!string) return "";
    return string
        .toString()
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-");
};

export const hitungDeadline = (deadlineStr) => {
    if (!deadlineStr) return "-";
    
    const sekarang = new Date();
    const deadline = new Date(deadlineStr);
    
    if (deadline < sekarang) {
        return "Sudah Terlewat";
    }
    
    // Normalisasi jam ke 00:00:00 untuk mencari selisih hari penuh
    const tglSekarang = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate());
    const tglDeadline = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
    
    const diffTime = Math.abs(tglDeadline - tglSekarang);
    const jumlahHari = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    const jam = deadline.getHours();
    let jam12 = jam % 12;
    if (jam12 === 0) jam12 = 12;
    
    let ketWaktu = "Malam";
    if (jam >= 0 && jam < 4) {
        ketWaktu = "Dini Hari";
    } else if (jam >= 4 && jam < 10) {
        ketWaktu = "Pagi";
    } else if (jam >= 10 && jam < 15) {
        ketWaktu = "Siang";
    } else if (jam >= 15 && jam < 18) {
        ketWaktu = "Sore";
    }
    
    const formatJam = `Jam ${jam12} ${ketWaktu}`;
    
    if (jumlahHari === 0) {
        return formatJam;
    } else if (jumlahHari === 1) {
        return `${formatJam} Besok`;
    } else {
        return `${jumlahHari} hari lagi`;
    }
};

export const folder = (basePath, storeName, date) => {
    const safeStoreName = (storeName || "Toko").replace(/[^a-zA-Z0-9_-]/g, "_");
    const dateObj = new Date(date);
    
    if (isNaN(dateObj.getTime())) return "";
    
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    
    return `/${basePath}/${safeStoreName}/${year}/${month}/${day}/`;
};

export const formatTime = (datetimeStr) => {
    if (!datetimeStr) return "-";
    
    const dateObj = new Date(datetimeStr);
    const bulanIndo = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"];
    
    const tanggal = dateObj.getDate().toString().padStart(2, '0');
    const bulan = bulanIndo[dateObj.getMonth()];
    const tahun = dateObj.getFullYear();
    
    const jam = dateObj.getHours().toString().padStart(2, '0');
    const menit = dateObj.getMinutes().toString().padStart(2, '0');
    
    return `${tanggal} ${bulan} ${tahun}, ${jam}:${menit}`;
};
const GLOBAL_STOCK_LEGACY_UNITS = { ROLL: "ROLL", PCS: "PCS", LEMBAR: "LEMBAR", RIM: "RIM", SET: "SET", PAK: "PAK", PACK: "PAK", BOX: "BOX", BOTOL: "BOTOL", KG: "KG", GRAM: "GRAM", LITER: "LITER", LITRE: "LITER", ML: "ML", METER: "M" };

export const getGlobalStockVariant = (stock = {}) => {
    const hasVariant = Object.prototype.hasOwnProperty.call(stock, "variant") || Object.prototype.hasOwnProperty.call(stock, "item_variant");
    const value = String(hasVariant ? (stock.variant ?? stock.item_variant ?? "") : (stock.size ?? stock.item_size ?? "")).trim();
    return value === "-" || (!hasVariant && GLOBAL_STOCK_LEGACY_UNITS[value.toUpperCase()]) ? "" : value;
};

export const getGlobalStockUnit = (stock = {}) => String(stock.unit_type || stock.item_unit_type || GLOBAL_STOCK_LEGACY_UNITS[String(stock.size || stock.item_size || "").trim().toUpperCase()] || "PCS").trim().toUpperCase() || "PCS";

export const getGlobalStockLabel = (stock = {}) => {
    const variant = getGlobalStockVariant(stock);
    return `${stock.name || stock.item_name || ""}${variant ? ` (${variant})` : ""} / ${getGlobalStockUnit(stock)}`;
};
