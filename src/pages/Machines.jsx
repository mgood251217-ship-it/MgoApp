import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import Button from "../components/Button/Button";
import Form from "../components/Form/Form";
import Header from "../components/Header/Header";
import Icon from "../components/Icon/Icon";
import ImagePreview from "../components/ImagePreview/ImagePreview";
import ImageUpload from "../components/ImageUpload/ImageUpload";
import useConfirmDialog from "../components/ConfirmDialog/ConfirmDialog";
import Input from "../components/Input/Input";
import Modal from "../components/Modal/Modal";
import Select from "../components/Select/Select";
import Table from "../components/Table/Table";
import Textarea from "../components/Textarea/Textarea";
import usePageAlert from "../hooks/usePageAlert";
import { clearMachinesCache, getCachedMachines } from "../services/apiCache";
import { authStore } from "../services/session";

const createMachineForm = () => ({ machine_id: "", name: "", type: "" });
const createTroubleForm = () => ({
    trouble_id: "",
    machine_id: "",
    occurred_at: getLocalDateTime(),
    damage: "",
    repair: "",
    replaced_components: "",
    repair_date: "",
    notes: "",
});

function getLocalDateTime() {
    const date = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    return date.toISOString().slice(0, 16);
}

function formatDateTime(value) {
    if (!value) return "-";

    const date = new Date(String(value).replace(" ", "T"));
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString("id-ID");
}

function getErrorMessage(error, fallback) {
    return error.response?.data?.message || error.message || fallback;
}

export default function Machines() {
    const { showAlert, alertElement } = usePageAlert();
    const { confirm, confirmDialog } = useConfirmDialog();
    const [machines, setMachines] = useState([]);
    const [troubles, setTroubles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [machineModalOpen, setMachineModalOpen] = useState(false);
    const [machineForm, setMachineForm] = useState(createMachineForm);
    const [troubleModalOpen, setTroubleModalOpen] = useState(false);
    const [troubleForm, setTroubleForm] = useState(createTroubleForm);
    const [photos, setPhotos] = useState([]);
    const [uploadProgress, setUploadProgress] = useState(null);
    const [selectedPhoto, setSelectedPhoto] = useState("");
    const [hoveredPhotoId, setHoveredPhotoId] = useState(null);
    const [deletingPhotoId, setDeletingPhotoId] = useState(null);
    const storeName = authStore.getUser()?.store?.name || "Toko";

    const loadData = useCallback(async () => {
        setLoading(true);

        try {
            const [machineRows, troubleResponse] = await Promise.all([
                getCachedMachines(),
                api.get("/machine-troubles"),
            ]);

            if (!troubleResponse.data?.success) {
                throw new Error(troubleResponse.data?.message || "Gagal mengambil riwayat trouble.");
            }

            setMachines(Array.isArray(machineRows) ? machineRows : []);
            setTroubles(Array.isArray(troubleResponse.data.data) ? troubleResponse.data.data : []);
        } catch (error) {
            showAlert(getErrorMessage(error, "Gagal memuat data mesin."), "error");
        } finally {
            setLoading(false);
        }
    }, [showAlert]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const machineOptions = useMemo(
        () => machines.map((machine) => ({
            value: String(machine.machine_id),
            label: `${machine.name} · ${machine.type}`,
        })),
        [machines],
    );

    const troubleCounts = useMemo(() => {
        const counts = new Map();
        troubles.forEach((trouble) => {
            const machineId = Number(trouble.machine_id);
            counts.set(machineId, (counts.get(machineId) || 0) + 1);
        });
        return counts;
    }, [troubles]);

    const updateMachineField = ({ target: { name, value } }) => {
        setMachineForm((current) => ({ ...current, [name]: value }));
    };

    const updateTroubleField = ({ target: { name, value } }) => {
        setTroubleForm((current) => ({ ...current, [name]: value }));
    };

    const openMachineForm = (machine = null) => {
        setMachineForm(machine
            ? { machine_id: machine.machine_id, name: machine.name, type: machine.type }
            : createMachineForm());
        setMachineModalOpen(true);
    };

    const saveMachine = async (event) => {
        event.preventDefault();
        setSaving(true);

        const isEditing = Boolean(machineForm.machine_id);
        const body = new FormData();
        if (isEditing) body.append("machine_id", machineForm.machine_id);
        body.append("name", machineForm.name.trim());
        body.append("type", machineForm.type.trim());

        try {
            const response = isEditing
                ? await api.put(`/machines/${machineForm.machine_id}`, body)
                : await api.post("/machines", body);
            if (!response.data?.success) {
                throw new Error(response.data?.message || "Gagal menyimpan mesin.");
            }

            setMachineModalOpen(false);
            await clearMachinesCache();
            await loadData();
            showAlert(response.data.message || "Data mesin berhasil disimpan.", "success");
        } catch (error) {
            showAlert(getErrorMessage(error, "Gagal menyimpan mesin."), "error");
        } finally {
            setSaving(false);
        }
    };

    const deleteMachine = async (machine) => {
        const accepted = await confirm({ message: `Hapus mesin ${machine.name}?`, confirmText: "Hapus" });
        if (!accepted) return;

        try {
            const response = await api.delete(`/machines/${machine.machine_id}`);
            if (!response.data?.success) {
                throw new Error(response.data?.message || "Gagal menghapus mesin.");
            }

            await clearMachinesCache();
            await loadData();
            showAlert(response.data.message || "Mesin berhasil dihapus.", "success");
        } catch (error) {
            showAlert(getErrorMessage(error, "Gagal menghapus mesin."), "error");
        }
    };

    const openTroubleForm = (machine = null, trouble = null) => {
        setTroubleForm(trouble
            ? {
                  trouble_id: trouble.trouble_id,
                  machine_id: String(trouble.machine_id),
                  occurred_at: String(trouble.occurred_at || "").replace(" ", "T").slice(0, 16),
                  damage: trouble.damage || "",
                  repair: trouble.repair || "",
                  replaced_components: trouble.replaced_components || "",
                  repair_date: trouble.repair_date ? String(trouble.repair_date).slice(0, 10) : "",
                  notes: trouble.notes || "",
              }
            : { ...createTroubleForm(), machine_id: String(machine?.machine_id || "") });
        setPhotos([]);
        setUploadProgress(null);
        setTroubleModalOpen(true);
    };

    const saveTrouble = async (event) => {
        event.preventDefault();
        setSaving(true);
        setUploadProgress({ percent: 0, label: photos.length ? "Menyiapkan foto..." : "Menyimpan data trouble..." });

        const isEditing = Boolean(troubleForm.trouble_id);
        const body = new FormData();
        Object.entries(troubleForm).forEach(([key, value]) => {
            if (value !== "" && value != null) body.append(key, value);
        });
        photos.forEach((photo) => body.append("photos", photo));

        try {
            const response = isEditing
                ? await api.put(`/machine-troubles/${troubleForm.trouble_id}`, body, {
                    timeout: 120000,
                    onUploadProgress: ({ loaded, total }) => {
                        if (!total) return;
                        const percent = Math.min(100, Math.floor((loaded / total) * 100));
                        setUploadProgress({
                            percent,
                            label: percent === 100
                                ? "Upload selesai. Menunggu server menyimpan data..."
                                : photos.length
                                  ? `Mengupload foto: ${percent}%`
                                  : `Mengirim data trouble: ${percent}%`,
                        });
                    },
                })
                : await api.post("/machine-troubles", body, {
                timeout: 120000,
                onUploadProgress: ({ loaded, total }) => {
                    if (!total) return;
                    const percent = Math.min(100, Math.floor((loaded / total) * 100));
                    setUploadProgress({
                        percent,
                        label: percent === 100
                            ? "Upload selesai. Menunggu server menyimpan data..."
                            : photos.length
                              ? `Mengupload foto: ${percent}%`
                              : `Mengirim data trouble: ${percent}%`,
                    });
                },
            });
            if (!response.data?.success) {
                throw new Error(response.data?.message || "Gagal menyimpan riwayat trouble.");
            }

            setTroubleModalOpen(false);
            setPhotos([]);
            setUploadProgress(null);
            await loadData();
            showAlert(response.data.message || "Riwayat trouble berhasil disimpan.", "success");
        } catch (error) {
            setUploadProgress((current) => ({
                percent: current?.percent || 0,
                label: "Upload gagal. Periksa riwayat sebelum mencoba lagi.",
                failed: true,
            }));
            showAlert(getErrorMessage(error, "Gagal menyimpan riwayat trouble."), "error");
        } finally {
            setSaving(false);
        }
    };

    const deleteTrouble = async (trouble) => {
        const accepted = await confirm({
            message: "Hapus riwayat trouble ini beserta semua fotonya?",
            confirmText: "Hapus",
        });
        if (!accepted) return;

        const body = new FormData();
        body.append("trouble_id", trouble.trouble_id);

        try {
            const response = await api.delete(`/machine-troubles/${trouble.trouble_id}`);
            if (!response.data?.success) {
                throw new Error(response.data?.message || "Gagal menghapus riwayat trouble.");
            }

            await loadData();
            showAlert(response.data.message || "Riwayat trouble berhasil dihapus.", "success");
        } catch (error) {
            showAlert(getErrorMessage(error, "Gagal menghapus riwayat trouble."), "error");
        }
    };

    const deleteTroublePhoto = async (troubleId, photo) => {
        const accepted = await confirm({ message: "Hapus foto trouble ini?", confirmText: "Hapus" });
        if (!accepted) return;

        setDeletingPhotoId(photo.photo_id);

        try {
            const response = await api.delete(`/machine-troubles/${troubleId}/photos/${photo.photo_id}`);
            if (!response.data?.success) {
                throw new Error(response.data?.message || "Gagal menghapus foto trouble.");
            }

            if (selectedPhoto === photo.url) setSelectedPhoto("");
            await loadData();
            showAlert(response.data.message || "Foto trouble berhasil dihapus.", "success");
        } catch (error) {
            showAlert(getErrorMessage(error, "Gagal menghapus foto trouble."), "error");
        } finally {
            setDeletingPhotoId(null);
        }
    };

    const renderPhotoThumbnail = (photo, index, size = 48, troubleId = photo.trouble_id) => (
        <div
            key={photo.photo_id}
            style={{ position: "relative", width: size, height: size, flex: "0 0 auto" }}
            onMouseEnter={() => setHoveredPhotoId(photo.photo_id)}
            onMouseLeave={() => setHoveredPhotoId(null)}
        >
            <button
                type="button"
                onClick={() => setSelectedPhoto(photo.url)}
                aria-label={`Buka foto trouble ${index + 1}`}
                style={{ width: "100%", height: "100%", padding: 0, border: 0, background: "none", cursor: "pointer" }}
            >
                <img
                    src={photo.url}
                    alt={`Foto trouble ${index + 1}`}
                    style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 6 }}
                />
            </button>
            {hoveredPhotoId === photo.photo_id && (
                <button
                    type="button"
                    title="Hapus foto"
                    aria-label={`Hapus foto trouble ${index + 1}`}
                    disabled={deletingPhotoId === photo.photo_id}
                    onClick={(event) => {
                        event.stopPropagation();
                        deleteTroublePhoto(troubleId, photo);
                    }}
                    style={{
                        position: "absolute",
                        top: -6,
                        right: -6,
                        width: 22,
                        height: 22,
                        padding: 0,
                        border: "2px solid var(--background)",
                        borderRadius: "50%",
                        background: "var(--danger)",
                        color: "white",
                        cursor: "pointer",
                        lineHeight: 1,
                    }}
                >
                    ×
                </button>
            )}
        </div>
    );

    const machineColumns = useMemo(() => [
        { key: "name", title: "Nama Mesin" },
        { key: "type", title: "Tipe" },
        {
            key: "trouble_count",
            title: "Riwayat Trouble",
            render: (machine) => troubleCounts.get(Number(machine.machine_id)) || 0,
        },
    ], [troubleCounts]);

    const troubleColumns = useMemo(() => [
        { key: "machine_name", title: "Mesin" },
        { key: "occurred_at", title: "Waktu Kejadian", render: (row) => formatDateTime(row.occurred_at) },
        { key: "damage", title: "Kerusakan" },
        { key: "repair", title: "Perbaikan", render: (row) => row.repair || "-" },
        {
            key: "replaced_components",
            title: "Komponen Diganti",
            render: (row) => row.replaced_components || "-",
        },
        {
            key: "repair_date",
            title: "Tanggal Perbaikan",
            render: (row) => row.repair_date ? String(row.repair_date).slice(0, 10) : "-",
        },
        { key: "notes", title: "Keterangan", render: (row) => row.notes || "-" },
        {
            key: "photos",
            title: "Foto",
            render: (row) => (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {(row.photos || []).map((photo, index) => renderPhotoThumbnail(photo, index, 48, row.trouble_id))}
                </div>
            ),
        },
    ], [renderPhotoThumbnail]);

    const activeTrouble = troubles.find(
        (trouble) => String(trouble.trouble_id) === String(troubleForm.trouble_id),
    );

    return (
        <div style={{ paddingBottom: 32 }}>
            {alertElement}
            <Header
                title="Machines"
                subtitle={`Mesin dan riwayat trouble · ${storeName}`}
                actions={(
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        <Button variant="success" icon={<Icon name="add" />} onClick={() => openMachineForm()}>
                            Tambah Mesin
                        </Button>
                        <Button
                            variant="primary"
                            icon={<Icon name="add" />}
                            onClick={() => openTroubleForm()}
                            disabled={!machines.length}
                        >
                            Catat Trouble
                        </Button>
                    </div>
                )}
            />

            <section>
                <h2>Data Mesin</h2>
                <Table
                    id="tableMachines"
                    columns={machineColumns}
                    rows={machines}
                    size="sm"
                    rowKey="machine_id"
                    rowDataKey="machine_id"
                    actions={(machine) => (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            <Button
                                size="sm"
                                variant="warning"
                                icon={<Icon name="edit" />}
                                onClick={() => openMachineForm(machine)}
                            />
                            <Button
                                size="sm"
                                variant="danger"
                                icon={<Icon name="delete" />}
                                onClick={() => deleteMachine(machine)}
                            />
                        </div>
                    )}
                />
            </section>

            <section>
                <h2>Riwayat Trouble Mesin</h2>
                <Table
                    id="tableMachineTroubles"
                    columns={troubleColumns}
                    rows={troubles}
                    size="sm"
                    rowKey="trouble_id"
                    rowDataKey="trouble_id"
                    actions={(trouble) => (
                        <div style={{ display: "flex", gap: 6 }}>
                            <Button
                                size="sm"
                                variant="warning"
                                icon={<Icon name="edit" />}
                                onClick={() => openTroubleForm(null, trouble)}
                            />
                            <Button
                                size="sm"
                                variant="danger"
                                icon={<Icon name="delete" />}
                                onClick={() => deleteTrouble(trouble)}
                            />
                        </div>
                    )}
                />
                {loading && <p>Memuat data mesin...</p>}
            </section>

            <Modal
                size="sm"
                open={machineModalOpen}
                title={machineForm.machine_id ? "Edit Mesin" : "Tambah Mesin"}
                onClose={() => !saving && setMachineModalOpen(false)}
            >
                <Form onSubmit={saveMachine}>
                    <Input
                        label="Nama Mesin"
                        name="name"
                        value={machineForm.name}
                        onChange={updateMachineField}
                        required
                        disabled={saving}
                    />
                    <Input
                        label="Tipe Mesin"
                        name="type"
                        value={machineForm.type}
                        onChange={updateMachineField}
                        required
                        disabled={saving}
                    />
                    <Button type="submit" variant="primary" size="full-lg" loading={saving} icon={<Icon name="save" />}>
                        Simpan Mesin
                    </Button>
                </Form>
            </Modal>

            <Modal
                size="md"
                open={troubleModalOpen}
                title={troubleForm.trouble_id ? "Edit Trouble Mesin" : "Catat Trouble Mesin"}
                onClose={() => !saving && setTroubleModalOpen(false)}
            >
                <Form onSubmit={saveTrouble}>
                    <Select
                        label="Mesin"
                        name="machine_id"
                        value={troubleForm.machine_id}
                        onChange={updateTroubleField}
                        options={machineOptions}
                        placeholder="Pilih mesin"
                        required
                        disabled={saving}
                    />
                    <Input
                        label="Waktu Kejadian"
                        type="datetime-local"
                        name="occurred_at"
                        value={troubleForm.occurred_at}
                        onChange={updateTroubleField}
                        required
                        disabled={saving}
                    />
                    <Textarea
                        label="Kerusakan"
                        name="damage"
                        value={troubleForm.damage}
                        onChange={updateTroubleField}
                        placeholder="Jelaskan kerusakan mesin"
                        rows={3}
                        required
                        disabled={saving}
                    />
                    <Textarea
                        label="Perbaikan"
                        name="repair"
                        value={troubleForm.repair}
                        onChange={updateTroubleField}
                        placeholder="Jelaskan perbaikan yang dilakukan"
                        rows={3}
                        disabled={saving}
                    />
                    <Textarea
                        label="Komponen Diganti (Opsional)"
                        name="replaced_components"
                        value={troubleForm.replaced_components}
                        onChange={updateTroubleField}
                        placeholder="Contoh: motor roller, sensor, board utama"
                        rows={2}
                        disabled={saving}
                    />
                    <Input
                        label="Tanggal Perbaikan"
                        type="date"
                        name="repair_date"
                        value={troubleForm.repair_date}
                        onChange={(event) => {
                            updateTroubleField(event);
                            event.currentTarget.blur();
                        }}
                        disabled={saving}
                    />
                    <Textarea
                        label="Keterangan"
                        name="notes"
                        value={troubleForm.notes}
                        onChange={updateTroubleField}
                        placeholder="Keterangan tambahan"
                        rows={2}
                        disabled={saving}
                    />

                    {activeTrouble?.photos?.length > 0 && (
                        <div>
                            <strong>Foto tersimpan</strong>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                                {activeTrouble.photos.map((photo, index) =>
                                    renderPhotoThumbnail(photo, index, 64, activeTrouble.trouble_id),
                                )}
                            </div>
                        </div>
                    )}

                    <ImageUpload
                        label="Foto trouble"
                        value={photos}
                        onChange={setPhotos}
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        maxFiles={10}
                        maxFileSize={5 * 1024 * 1024}
                        helperText="Maksimal 10 gambar, 5 MB per gambar."
                        disabled={saving}
                        progress={uploadProgress}
                    />

                    <div
                        style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            paddingTop: 16,
                            marginTop: 4,
                            borderTop: "1px solid var(--border)",
                        }}
                    >
                        <Button type="submit" variant="primary" size="lg" loading={saving} icon={<Icon name="save" />}>
                            Simpan Riwayat Trouble
                        </Button>
                    </div>
                </Form>
            </Modal>

            <ImagePreview
                open={Boolean(selectedPhoto)}
                title="Foto Trouble Mesin"
                src={selectedPhoto}
                alt="Foto trouble mesin"
                onClose={() => setSelectedPhoto("")}
            />
            {confirmDialog}
        </div>
    );
}
