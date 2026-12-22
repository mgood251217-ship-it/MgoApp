import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../../components/Header/Header";
import ReportNav from "../../components/ReportNav/ReportNav";
import DateFilter from "../../components/DateFilter/DateFilter";
import Table from "../../components/Table/Table";
import { formatTime, formatRupiah, getTodayDate } from "../../services/helpers";
import { exportTransaksiHarianExcel } from "../../services/excelService";
import usePageAlert from "../../hooks/usePageAlert";
import Button from "../../components/Button/Button";
import Tag from "../../components/Tag/Tag";
import Icon from "../../components/Icon/Icon";
import { getCachedTransactionsCapture } from "../../services/apiCache";
import { isMobile } from "../../services/platform";
import { useTabs } from "../../context/TabsContext";

export default function TransaksiHarian() {
    const { showAlert, alertElement } = usePageAlert();
    const navigate = useNavigate();
    const [startDate, setStartDate] = useState(getTodayDate());
    const [endDate, setEndDate] = useState(getTodayDate());
    const [loading, setLoading] = useState(false);
    const { openTab } = useTabs();
    
    const [harianData, setHarianData] = useState([]);
    const [summary, setSummary] = useState({ 
        total_tf: 0, 
        total_cash: 0, 
        grand_total: 0, 
        total_transaksi: 0 
    });

    const applyHarianData = (res) => {
        setHarianData(res?.harian?.data || []);
        setSummary({
            total_tf: res?.harian?.total_tf || 0,
            total_cash: res?.harian?.total_cash || 0,
            grand_total: res?.harian?.grand_total || 0,
            total_transaksi: res?.rekap?.total_transaksi_all || 0
        });
    };

    const fetchHarian = async () => {
        setLoading(true);
        try {
            const res = await getCachedTransactionsCapture(startDate, endDate, (fresh) => {
                applyHarianData(fresh);
            });
            applyHarianData(res);
        } catch (error) {
            console.error(error);
            showAlert(error.response?.data?.message || error.message || "Gagal memuat transaksi harian.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchHarian();
    }, []);

    const handleExportExcel = async () => {
        if (harianData.length === 0) {
            showAlert("Tidak ada data untuk diexport.");
            return;
        }
        try {
            await exportTransaksiHarianExcel({
                harianData,
                summary,
                startDate,
                endDate
            });
        } catch (error) {
            console.error("Gagal export:", error);
            showAlert("Terjadi kesalahan saat export.");
        }
    };

    const handleNavClick = (e, path, title) => {
        const isMiddleClick = e.type === "auxclick" && e.button === 1;
        const isCtrlOrCmdClick = e.type === "click" && (e.ctrlKey || e.metaKey);

        if (isMiddleClick || isCtrlOrCmdClick) {
            e.preventDefault();
            openTab(path, title);
            return;
        }

        if (e.type === "click") {
            navigate(path);
        }
    };

    const columns = useMemo(() => [
        { 
            key: "nomorator", 
            title: "Nomorator",
            render: (row) => <span style={{ fontWeight: "bold" }}>#{row.nomorator}</span>
        },
        { 
            key: "customer_name", 
            title: "Nama Konsumen",
            render: (row) => (
                <div>
                    <div style={{ fontWeight: "600", color: "var(--text)" }}>{row.customer_name}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>{row.system}</div>
                </div>
            )
        },
        { 
            key: "nominal", 
            title: "Nominal", 
            render: (row) => (
                <span style={{ fontWeight: "600", color: "var(--text)" }}>
                    {formatRupiah(row.nominal)}
                </span>
            )
        },
        { 
            key: "payment_method", 
            title: "Metode",
            render: (row) => (
                <Tag variant={row.payment_method === "TF" ? "primary" : "success"}>
                    {row.payment_method}
                </Tag>
            )
        },
        { 
            key: "status_label", 
            title: "Status",
            render: (row) => (
                <Tag variant={row.status_label === "LUNAS" || row.status_label === "PELUNASAN" ? "success" : "warning"}>
                    {row.status_label}
                </Tag>
            )
        },
        { 
            key: "payment_date", 
            title: "Tanggal",
            render: (row) => (
                formatTime(row.payment_date)
            )
        }
    ], []);

    return (
        <div style={{ 
            display: "flex", 
            flexDirection: "column", 
            width: "100%", 
            maxWidth: "100vw", 
            boxSizing: "border-box",
            paddingBottom: "40px"
        }}>
            {alertElement}
            <Header title="Transaksi Harian" subtitle="Ringkasan transaksi harian toko." />
            <ReportNav />
            
            <DateFilter 
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onFilter={fetchHarian}
                onExport={handleExportExcel}
                loading={loading}
            />

            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                    <Table 
                        id="table-harian"
                        columns={columns}
                        rows={harianData}
                        rowKey="order_id"
                        size="sm"
                        showNumber={true}
                        actions={(row) => (
                            <Button 
                                icon={<Icon name="next" />}
                                size="sm"
                                onClick={(e) => {
                                    const params = new URLSearchParams({
                                        search: row.nomorator,
                                        start_date: row.order_date,
                                        end_date: row.order_date 
                                    }).toString();

                                    handleNavClick(e, `/reports/transaksi-detail?${params}`, 'Report');
                                }}
                            >
                                Lihat
                            </Button>
                        )}
                    />

                <div style={{
                    padding: "20px",
                    background: "var(--background)",
                    borderRadius: "var(--radius)",
                    border: "1px dashed var(--border)",
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "24px",
                    justifyContent: "space-between",
                    alignItems: isMobile ? "flex-start" : "center",
                    flexDirection: isMobile ? "column" : "row"
                }}>
                    <div style={{ display: "flex", gap: "16px" }}>
                        <div style={{ padding: "12px 16px", background: "rgba(33, 150, 243, 0.05)", borderRadius: "var(--radius)", border: "1px solid rgba(33, 150, 243, 0.1)" }}>
                            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "4px" }}>Jml Transaksi</div>
                            <div style={{ fontWeight: "bold", fontSize: "18px", color: "var(--primary)" }}>
                                {summary.total_transaksi} <span style={{ fontSize: "12px", fontWeight: "normal" }}>Trx</span>
                            </div>
                        </div>
                    </div>

                    <div style={{
                        display: "flex",
                        gap: isMobile ? "16px" : "24px",
                        alignItems: "center",
                        flexWrap: "wrap",
                        width: isMobile ? "100%" : "auto",
                        justifyContent: isMobile ? "space-between" : "flex-start"
                    }}>
                        <div style={{ textAlign: isMobile ? "left" : "right" }}>
                            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "4px" }}>Total CASH</div>
                            <div style={{ fontWeight: "600", fontSize: "16px", color: "var(--text)" }}>{formatRupiah(summary.total_cash)}</div>
                        </div>
                        <div style={{ textAlign: isMobile ? "left" : "right" }}>
                            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "4px" }}>Total TRANSFER</div>
                            <div style={{ fontWeight: "600", fontSize: "16px", color: "var(--text)" }}>{formatRupiah(summary.total_tf)}</div>
                        </div>
                        <div style={{
                            textAlign: isMobile ? "left" : "right",
                            borderLeft: isMobile ? "none" : "2px solid var(--border)",
                            borderTop: isMobile ? "2px solid var(--border)" : "none",
                            paddingLeft: isMobile ? "0" : "24px",
                            paddingTop: isMobile ? "12px" : "0",
                            width: isMobile ? "100%" : "auto"
                        }}>
                            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "4px" }}>Grand Total (Harian)</div>
                            <div style={{ fontWeight: "bold", fontSize: "20px", color: "var(--primary)" }}>{formatRupiah(summary.grand_total)}</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
