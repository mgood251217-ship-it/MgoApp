import { useEffect, useState, useMemo } from "react";
import Header from "../../components/Header/Header";
import ReportNav from "../../components/ReportNav/ReportNav";
import DateFilter from "../../components/DateFilter/DateFilter";
import Table from "../../components/Table/Table";
import { formatRupiah } from "../../services/helpers";
import { exportTransaksiBulananExcel } from "../../services/excelService";
import usePageAlert from "../../hooks/usePageAlert";
import { getCachedTransactionsCapture } from "../../services/apiCache";
import { isMobile } from "../../services/platform";

export default function TransaksiBulanan() {
    const { showAlert, alertElement } = usePageAlert();
    const todayObj = new Date();
    const y = todayObj.getFullYear();
    const m = String(todayObj.getMonth() + 1).padStart(2, "0");
    const d = String(todayObj.getDate()).padStart(2, "0");
    
    const firstDayOfMonth = `${y}-${m}-01`;
    const todayStr = `${y}-${m}-${d}`;

    const [startDate, setStartDate] = useState(firstDayOfMonth);
    const [endDate, setEndDate] = useState(todayStr);
    const [loading, setLoading] = useState(false);
    
    const [bulananData, setBulananData] = useState([]);
    const [summary, setSummary] = useState({ 
        total_tf: 0, 
        total_cash: 0, 
        grand_total: 0, 
        total_transaksi: 0 
    });

    const applyBulananData = (res) => {
        const rawData = res?.rekap?.data_per_tanggal || [];
        setBulananData(rawData);
        setSummary({
            total_tf: res?.rekap?.total_bulan_tf || 0,
            total_cash: res?.rekap?.total_bulan_cash || 0,
            grand_total: res?.rekap?.total_bulan || 0,
            total_transaksi: res?.rekap?.total_transaksi_all || 0
        });
    };

    const fetchBulanan = async () => {
        setLoading(true);
        try {
            const res = await getCachedTransactionsCapture(startDate, endDate, (fresh) => {
                applyBulananData(fresh);
            });
            applyBulananData(res);
        } catch (error) {
            console.error(error);
            showAlert(error.response?.data?.message || error.message || "Gagal memuat transaksi bulanan.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchBulanan();
    }, []);

    const handleExportExcel = async () => {
        if (bulananData.length === 0) {
            showAlert("Tidak ada data untuk diexport.");
            return;
        }
        try {
            await exportTransaksiBulananExcel({
                bulananData,
                summary,
                startDate,
                endDate
            });
        } catch (error) {
            console.error("Gagal export excel:", error);
            showAlert("Terjadi kesalahan saat melakukan export.");
        }
    };

    const columns = useMemo(() => [
        { 
            key: "tanggal", 
            title: "Tanggal",
            render: (row) => <span style={{ fontWeight: "600", color: "var(--text)" }}>{row.tanggal}</span>
        },
        { 
            key: "jumlah_order", 
            title: "Jml Order",
            render: (row) => (
                <span style={{ color: "var(--text)" }}>{row.jumlah_order}</span>
            )
        },
        { 
            key: "jumlah_transaksi", 
            title: "Jml Transaksi",
            render: (row) => (
                <span style={{ color: "var(--text)" }}>{row.jumlah_transaksi}</span>
            )
        },
        { 
            key: "CASH", 
            title: "CASH", 
            render: (row) => (
                <span style={{ fontWeight: "500", color: "var(--success)" }}>
                    {formatRupiah(row.CASH)}
                </span>
            )
        },
        { 
            key: "TF", 
            title: "TRANSFER",
            render: (row) => (
                <span style={{ fontWeight: "500", color: "var(--primary)" }}>
                    {formatRupiah(row.TF)}
                </span>
            )
        },
        { 
            key: "total_nominal", 
            title: "Total Nominal",
            render: (row) => (
                <span style={{ fontWeight: "bold", color: "var(--text)" }}>
                    {formatRupiah(row.total_nominal)}
                </span>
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
            <Header title="Transaksi Bulanan" subtitle="Rekapitulasi total transaksi per tanggal." />
            <ReportNav />
            
            <DateFilter 
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onFilter={fetchBulanan}
                onExport={handleExportExcel}
                loading={loading}
            />

            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                    <Table 
                        id="table-bulanan"
                        columns={columns}
                        rows={bulananData}
                        rowKey="tanggal"
                        size="sm"
                        showNumber={true}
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
                            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "4px" }}>Grand Total (Periode)</div>
                            <div style={{ fontWeight: "bold", fontSize: "20px", color: "var(--primary)" }}>{formatRupiah(summary.grand_total)}</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
