import React, { useEffect, useState } from "react";
import { formatRupiah, formatTime, titleCase } from "../../services/helpers";
import config from "../../services/config";
import { DEFAULT_RECEIPT_PREFERENCES, getReceiptFontStack, getReceiptPreferences } from "../../services/receiptPreferences";
import "../PrintPdf/PrintPdf.css";

const usesOutdoorMinimum = (item) => {
    const productName = (item.judul || item.product_name || "").trim().toUpperCase();
    return productName !== "ONEWAY"
        && (item.category || "").toUpperCase() === "OUTDOOR"
        && item.product_id && !Number(item.product_finishing_price_id)
        && !item.variant && !Number(item.product_variant_id) && !item.tier_pricing && !item.promotion;
};

const receiptSize = (item) => {
    const size = String(item.size_value ?? item.size ?? "").trim();
    const unit = String(item.unit_type || "").trim().toLowerCase();
    const dimensions = size.match(/^([\d.]+)\s*[x×X]\s*([\d.]+)$/);
    if (dimensions && ["m", "m2", "cm", "cm2"].includes(unit)) {
        const label = unit.startsWith("cm") ? "cm" : "m";
        return `${dimensions[1]}x${dimensions[2]} ${label}`;
    }
    const scalar = size.match(/^([\d.]+)(?:\s*(kg|menit|m|cm))?$/i);
    if (scalar && ["kg", "menit", "m", "cm"].includes(unit))
        return `${scalar[1]} ${unit}`;
    return size;
};

export default function ReceiptContent({ data, store, paymentData, id = "pdf-content" }) {
    const [receiptPreferences, setReceiptPreferences] = useState(DEFAULT_RECEIPT_PREFERENCES);

    useEffect(() => {
        let active = true;
        const loadPreferences = async () => {
            try {
                if (!window.electron?.getSettings) return;
                const settings = await window.electron.getSettings();
                if (active) setReceiptPreferences(getReceiptPreferences(settings));
            } catch (error) {
                console.error("Gagal memuat pengaturan kuintansi:", error);
            }
        };
        loadPreferences();
        return () => { active = false; };
    }, []);

    if (!data || !store || !paymentData) return null;

    const storeId = store.store_id || "";
    const storeName = titleCase(store.name || store.branch || "MGO Store");
    const storeAddress = store.address || "";
    const storePhone = store.nomor || "";

    const preferredLogo = store.logo_print || store.logo;
    const logoImg = preferredLogo
        ? (preferredLogo.startsWith("http")
            ? preferredLogo
            : `${config.uploadUrl}/image/store/${encodeURIComponent(preferredLogo)}`)
        : "";

    const orderData = data.order || {};
    const items = data.items || [];
    const note = data.note || "";

    const payments = paymentData.payments || [];
    const totalNotaCents = Math.round((Number(orderData.total) || 0) * 100);
    const totalBayarCents = Math.round((Number(paymentData.paid) || 0) * 100);
    const totalNota = totalNotaCents / 100;
    const totalBayar = totalBayarCents / 100;
    const adaPembayaran = totalBayarCents > 0;
    const adaLunas = totalNotaCents > 0 && adaPembayaran && totalBayarCents >= totalNotaCents;
    const totalDpCents = payments.reduce((total, pay) =>
        (pay.status || "").toUpperCase() === "DP"
            ? total + Math.max(Math.round((Number(pay.nominal) || 0) * 100), 0)
            : total, 0
    );
    const totalDp = totalDpCents / 100;
    const totalPelunasan = Math.max(totalBayarCents - totalDpCents, 0) / 100;
    const sisaBayar = Math.max(totalNotaCents - totalBayarCents, 0) / 100;
    const paymentMethods = (isDp) => [...new Set(payments
        .filter((pay) => Number(pay.nominal) > 0 &&
            ((pay.status || "").toUpperCase() === "DP") === isDp)
        .map((pay) => (pay.payment_method || "").trim().toUpperCase())
        .filter(Boolean)
    )].join(" / ");
    const metodeDp = paymentMethods(true);
    const metodePelunasan = paymentMethods(false);

    const outdoor = {};
    const luasKurangDariSatu = {};
    items.forEach((item) => {
        if (usesOutdoorMinimum(item)) {
            const pid = `${item.product_id}:${item.variant?.id || 0}`;
            const rawSize = String(item.size_value ?? item.size ?? "");
            const match = rawSize.match(/^([\d.]+)[xX]([\d.]+)(?:\s*(?:m|cm))?$/i);
            const luas = match ? (parseFloat(match[1]) * parseFloat(match[2])) : 0;
            const pad = Math.max((item.variant?.price ?? item.price ?? 0) - (item.diskon || 0), 0);
            if (!outdoor[pid]) outdoor[pid] = { luas: 0, min_pad: pad };
            outdoor[pid].luas += (luas * item.quantity);
            outdoor[pid].min_pad = Math.min(outdoor[pid].min_pad, pad);
        }
    });
    Object.keys(outdoor).forEach((pid) => {
        if (outdoor[pid].luas < 1) luasKurangDariSatu[pid] = outdoor[pid].min_pad;
    });

    const printedPriceFor = [];

    const receiptStyle = {
        "--receipt-width": `${receiptPreferences.receipt_width_mm}mm`,
        "--receipt-margin-top-bottom": `${receiptPreferences.receipt_margin_top_bottom_mm}mm`,
        "--receipt-margin-left": `${receiptPreferences.receipt_margin_left_mm}mm`,
        "--receipt-margin-right": `${receiptPreferences.receipt_margin_right_mm}mm`,
        "--receipt-font-family": getReceiptFontStack(receiptPreferences.receipt_font_family),
        "--receipt-font-size": `${receiptPreferences.receipt_font_size}px`,
        "--receipt-line-height": receiptPreferences.receipt_line_height,
        "--receipt-logo-height": `${receiptPreferences.receipt_logo_height_px}px`,
        "--receipt-store-name-font": getReceiptFontStack(receiptPreferences.receipt_store_name_font),
        "--receipt-store-name-font-size": `${receiptPreferences.receipt_store_name_font_size}px`,
        "--receipt-store-info-font-size": `${receiptPreferences.receipt_store_info_font_size}px`,
        "--receipt-store-phone-font-size": `${receiptPreferences.receipt_store_phone_font_size}px`,
        "--receipt-details-font-size": `${receiptPreferences.receipt_details_font_size}px`,
        "--receipt-status-font-size": `${receiptPreferences.receipt_status_font_size}px`,
        "--receipt-item-font-size": `${receiptPreferences.receipt_item_font_size}px`,
        "--receipt-payment-font-size": `${receiptPreferences.receipt_payment_font_size}px`,
        "--receipt-footer-font-size": `${receiptPreferences.receipt_footer_font_size}px`,
        "--receipt-signature-font-size": `${receiptPreferences.receipt_signature_font_size}px`
    };

    return (
        <div id={id} className="receipt" style={receiptStyle}>
            <div className="center" style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", margin: "0 auto" }}>
                {logoImg && (
                    <img
                        src={logoImg}
                        crossOrigin="anonymous"
                        style={{ maxHeight: "var(--receipt-logo-height)", marginBottom: "2px", maxWidth: "70px" }}
                        alt="Logo"
                    />
                )}
                <div style={{ fontFamily: "var(--receipt-store-name-font, 'Brush Script MT', cursive)", fontSize: "var(--receipt-store-name-font-size, 16px)" }}>{storeName}</div>
            </div>

            <table className="center" style={{ fontSize: "var(--receipt-store-info-font-size, 10px)", width: "100%", margin: "0 auto" }}>
                <tbody>
                    <tr><td>{storeId == 8 || storeId == 25 ? "Print Sublim | Jersey | DTF | Spanduk | Stiker" : "Spanduk | Banner Kain | Baligho | Stiker One Way | Stiker Outdoor | Backlite | X-Banner | Roll Banner | ID Card | dll"}</td></tr>
                    <tr><td>{storeAddress}</td></tr>
                    <tr><td style={{ fontSize: "var(--receipt-store-phone-font-size, 12px)" }}>Telp: {storePhone}</td></tr>
                </tbody>
            </table>

            <div className="line"></div>

            <table style={{ width: "100%", tableLayout: "fixed" }}>
                <tbody>
                    <tr>
                        <td style={{ width: "80%", verticalAlign: "top" }}>
                            <table style={{ width: "90%", margin: "0 auto", fontSize: "var(--receipt-details-font-size, 13px)" }}>
                                <tbody>
                                    <tr><td width="35%">Tanggal</td><td>: {formatTime(orderData.date)}</td></tr>
                                    <tr><td>Kepada Yth</td><td>: {orderData.customer_name}</td></tr>
                                    <tr><td>Nota No.</td><td>: {orderData.nomorator}</td></tr>
                                    <tr><td>Deadline</td><td>: {formatTime(orderData.deadline)}</td></tr>
                                    <tr><td>Operator</td><td>: {orderData.operator_initial || "-"}</td></tr>
                                </tbody>
                            </table>
                        </td>
                        <td style={{ width: "20%", textAlign: "center", verticalAlign: "middle", padding: 0 }}>
                            <div style={{ transform: "rotate(270deg)", fontWeight: "bold", lineHeight: "90%", fontSize: "var(--receipt-status-font-size, 15px)" }}>
                                <span>
                                    {adaLunas ? "LUNAS" : <>BELUM<br />{adaPembayaran ? "LUNAS" : "DP"}</>}
                                </span>
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>

            <div className="line"></div>

            <table style={{ fontSize: "var(--receipt-item-font-size)", marginTop: "10px", width: "100%", margin: "10px auto 0" }}>
                <tbody>
                    {items.map((item, idx) => {
                        const pid = `${item.product_id}:${item.variant?.id || 0}`;
                        let hidePrice = false;
                        let customPrice = null;
                        if (usesOutdoorMinimum(item) && luasKurangDariSatu[pid]) {
                            if (printedPriceFor.includes(pid)) hidePrice = true;
                            else { customPrice = luasKurangDariSatu[pid]; printedPriceFor.push(pid); }
                        }
                        const harga = customPrice !== null ? customPrice : item.amount;
                        const hargaSatuan = customPrice !== null
                            ? harga / (Number(item.quantity) || 1)
                            : (item.unit ?? (harga / (Number(item.quantity) || 1)));
                        return (
                            <React.Fragment key={idx}>
                                <tr style={{ borderTop: "0.5px solid #000" }}>
                                    <td width="45%">{item.judul || item.product_name || "-"}{item.variant && <div>Varian: {item.variant.label}</div>}{item.laser_material_name && <div>Bahan: {item.laser_material_name}</div>}</td>
                                    <td width="20%">{receiptSize(item)}</td>
                                    <td width="35%" className="text-end">{hidePrice ? "" : formatRupiah(harga)}</td>
                                </tr>
                                <tr style={{ borderBottom: "0.5px solid #000" }}>
                                    <td colSpan="3">
                                        {item.finishing_names && item.finishing_names.trim() !== "" ? `${item.finishing_names} | ` : ""}
                                        {item.promotion ? <>
                                            {item.promotion.paid_quantity} x {formatRupiah(item.unit)} + gratis {item.promotion.bonus_quantity} pcs (total {item.quantity} pcs)
                                        </> : <>{item.quantity} x {hidePrice ? "" : formatRupiah(hargaSatuan)}</>}
                                    </td>
                                </tr>
                            </React.Fragment>
                        );
                    })}
                </tbody>
            </table>

            {note && <div style={{ display: "flex", fontStyle: "italic", width: "100%", margin: "5px auto 0" }}>Catatan: {note}</div>}

            <div className="line"></div>

            <table className="receipt-payment-summary">
                <tbody>
                    <tr className="receipt-total">
                        <td>TOTAL: {formatRupiah(totalNota)}</td>
                    </tr>
                    {adaPembayaran ? (
                        <>
                            {totalDp > 0 ? (
                                <>
                                    <tr>
                                        <td>Uang Muka: {formatRupiah(totalDp)}{metodeDp && <span> {metodeDp}</span>}</td>
                                    </tr>
                                    {totalPelunasan > 0 && (
                                        <tr>
                                            <td>Pelunasan: {formatRupiah(totalPelunasan)}{metodePelunasan && <span> {metodePelunasan}</span>}</td>
                                        </tr>
                                    )}
                                </>
                            ) : (
                                <tr>
                                    <td>{adaLunas ? "Lunas" : "Total Bayar"}: {formatRupiah(totalBayar)}{metodePelunasan && <span> {metodePelunasan}</span>}</td>
                                </tr>
                            )}
                        </>
                    ) : (
                        <tr>
                            <td>Uang Muka: {formatRupiah(0)}</td>
                        </tr>
                    )}
                    <tr className="receipt-balance">
                        <td>Sisa: {formatRupiah(sisaBayar)}</td>
                    </tr>
                </tbody>
            </table>

            <div className="line"></div>

            <div style={{ fontSize: "var(--receipt-footer-font-size)", margin: "10px auto 0", width: "100%", lineHeight: "1.4" }}>
                - Periksalah kembali barang pesanan anda saat pengambilan, kami tidak menerima komplen setelah barang diambil<br />
                - Apabila pesanan di atas tidak diambil setelah satu bulan, kami tidak bertanggung jawab atas kehilangan/kerusakan barang tersebut
            </div>

            <table style={{ textAlign: "center", fontSize: "var(--receipt-signature-font-size, 11px)", marginTop: "10px", width: "100%", margin: "10px auto 0" }}>
                <tbody>
                    <tr><td>Hormat Kami</td><td>TTD Pemesan</td></tr>
                    <tr>
                        <td style={{ height: "60px" }}><div style={{ borderTop: "1px solid #000", width: "70%", margin: "30px auto 0" }}></div></td>
                        <td style={{ height: "60px" }}><div style={{ borderTop: "1px solid #000", width: "70%", margin: "30px auto 0" }}></div></td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
}
