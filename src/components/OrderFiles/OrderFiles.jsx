import { useEffect, useState, useRef } from "react";
import { saveAs } from "file-saver";
import api from "../../api/axios";
import Modal from "../Modal/Modal";
import Button from "../Button/Button";
import Icon from "../Icon/Icon";
import ImageUpload from "../ImageUpload/ImageUpload";
import { uploadChunks } from "./uploadChunks";
import "./OrderFiles.css";

const MAX_FILE_SIZE = 500 * 1024 * 1024;
const sizeFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
function formatSize(bytes) {
    const size = Number(bytes);
    if (size < 1024) return `${sizeFormatter.format(size)} B`;
    if (size < 1024 * 1024) return `${sizeFormatter.format(size / 1024)} KB`;
    return `${sizeFormatter.format(size / (1024 * 1024))} MB`;
}

export default function OrderFiles({orderId, initialCount, initialPendingCount = 0, canUploadHint, onFilesChanged, useImageUploadDropzone = false}) {
    const [open,setOpen]=useState(false),[files,setFiles]=useState([]),[canUpload,setCanUpload]=useState(false);
    const [operation, setOperation] = useState(null);
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState("");
    const [dragging, setDragging] = useState(false);
    const [deleteTarget,setDeleteTarget]=useState(null);
    const [selectedFile,setSelectedFile]=useState(null);
    const [loading,setLoading]=useState(false);
    const [fileCount,setFileCount]=useState(initialCount ?? null);
    const [pendingCount,setPendingCount]=useState(initialPendingCount);
    const busy = operation !== null;
    const uploading = operation === "upload";
    const activeOrder=useRef(orderId);
    activeOrder.current=orderId;
    const changeCallback=useRef(onFilesChanged);
    changeCallback.current=onFilesChanged;
    useEffect(()=>{setFileCount(initialCount ?? null);setPendingCount(initialPendingCount);if(canUploadHint!==undefined)setCanUpload(canUploadHint===true);},[orderId,initialCount,initialPendingCount,canUploadHint]);
    const request = async (action, body = {}, options = {}) => {
        const payload = { order_id: orderId, ...body };
        let response;
        if (action === "maklun_files") {
            response = await api.get("/maklun/files", {
                ...options,
                params: { ...options.params, order_id: orderId },
            });
        } else if (action === "maklun_file_start") {
            response = await api.post("/maklun/files", payload, options);
        } else if (action === "maklun_file_progress") {
            response = await api.put("/maklun/files/progress", payload, options);
        } else if (action === "maklun_file_complete") {
            response = await api.put("/maklun/files/complete", payload, options);
        } else if (action === "maklun_file_delete") {
            response = await api.delete(`/maklun/files/${body.id}`, { ...options, data: payload });
        } else {
            throw new Error("Tindakan file maklun tidak dikenal.");
        }
        if(!response.data?.success) throw new Error(response.data?.message || "Permintaan file gagal.");
        return response.data.data;
    };
    const load=async()=>{
        const data=await request("maklun_files");
        if(String(activeOrder.current)!==String(orderId))return;
        setFiles(data.files);setCanUpload(data.can_upload);
        const count=data.files.filter(row=>Number(row.ready)===1).length;
        const pending=data.files.filter(row=>Number(row.ready)!==1).length;
        setFileCount(count);setPendingCount(pending);
        changeCallback.current?.(orderId,count,pending,data.can_upload);
    };
    useEffect(()=>{
        if(!orderId || (!open && initialCount!==undefined))return;
        let active=true;
        setLoading(true);setError("");
        load().catch(e=>{if(active)setError(e.response?.data?.message||e.message);}).finally(()=>{if(active)setLoading(false);});
        return ()=>{active=false;};
    },[open,orderId]);
    const selectFile = file => {
        if (!file) return;
        if (file.size < 1 || file.size > MAX_FILE_SIZE) {
            setSelectedFile(null);
            setError("Ukuran file harus lebih dari 0 dan maksimal 500 MB.");
            return;
        }
        setSelectedFile(file);
        setError("");
    };

    const handleDrop = event => {
        event.preventDefault();
        setDragging(false);
        if (busy || loading) return;
        if (event.dataTransfer.files.length > 1) {
            setError("Pilih satu file per unggahan.");
            return;
        }
        selectFile(event.dataTransfer.files[0]);
    };

    const upload = async () => {
        const file=selectedFile;
        if(!file || busy)return;
        setOperation("upload");
        setProgress(null);
        setError("");
        try {
            const name = file.name.trim();
            const pending = files.find(row => (
                Number(row.ready) !== 1 && row.name === name && Number(row.size) === file.size
            ));
            const data = await request("maklun_file_start", {
                name,
                size: file.size,
                mime_type: file.type || "application/octet-stream",
                upload_id: pending?.id,
            }, { timeout: 120000 });
            const readOffset = async () => {
                const status = await request("maklun_file_progress", { id: data.id }, { timeout: 30000 });
                return status.offset;
            };
            const offset = pending ? await readOffset() : 0;
            setProgress(Math.min(99, Math.round(offset / file.size * 100)));
            await uploadChunks(data.upload_url, file, offset, readOffset, value => setProgress(Math.min(99, value)));
            setProgress(100);
            await request("maklun_file_complete", { id: data.id }, { timeout: 30000 });
            setSelectedFile(null);
            await load();
        } catch(e){setError(e.response?.data?.message||e.message);await load().catch(()=>{});}
        finally{setOperation(null);}
    };
    const download=async(row)=>{setOperation("download");setError("");try{
        const response=await api.get("/maklun/files/download",{params:{order_id:orderId,id:row.id},responseType:"blob",timeout:120000});
        if(response.data.type.includes("application/json")){const data=JSON.parse(await response.data.text());throw new Error(data.message);}
        saveAs(response.data,row.name);
    }catch(e){setError(e.message||"Unduhan gagal.");}finally{setOperation(null);}};
    const remove=async(row)=>{setDeleteTarget(null);setOperation("delete");setError("");try{await request("maklun_file_delete",{id:row.id});await load();}catch(e){setError(e.response?.data?.message||e.message);}finally{setOperation(null);}};
    return <>
        <div className="order-files-trigger">
            <Button size="sm" variant={fileCount > 0 ? "primary" : "secondary"} icon={<Icon name="folder" size={14} />}
                disabled={!orderId} onClick={() => setOpen(true)}>
                {fileCount === null ? "File Maklun" : `File Maklun (${fileCount})`}
                <small className="order-files-beta">Beta</small>
            </Button>
            {pendingCount > 0 && <small className="order-files-pending">{pendingCount} unggahan belum selesai</small>}
        </div>
        <Modal open={open} onClose={() => { if (!busy) setOpen(false); }} title={`File Maklun (Beta) - Order #${orderId}`} size="lg">
            <div className="order-files-panel">
                <p className="order-files-beta-notice"><span className="order-files-beta">Beta</span> Fitur ini masih dalam tahap percobaan publik.</p>
                {error && <p className="order-files-error" role="alert"><Icon name="warning" />{error}</p>}
                {canUpload && <div className="order-files-upload">
                    {useImageUploadDropzone ? (
                        <ImageUpload
                            label="File Maklun"
                            value={selectedFile}
                            onChange={selectFile}
                            accept="*/*"
                            imagesOnly={false}
                            maxFileSize={MAX_FILE_SIZE}
                            helperText="Maksimal 500 MB per file."
                            showPreview={false}
                            disabled={busy || loading}
                            buttonLabel={selectedFile ? "Ganti File" : "Pilih File"}
                        />
                    ) : (
                        <div
                            className="order-files-dropzone"
                            data-dragging={dragging}
                            onDragOver={event => {
                                if (!event.dataTransfer.types.includes("Files")) return;
                                event.preventDefault();
                                event.dataTransfer.dropEffect = busy || loading ? "none" : "copy";
                                setDragging(!busy && !loading);
                            }}
                            onDragLeave={event => {
                                if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
                            }}
                            onDrop={handleDrop}
                        >
                            <div className="order-files-file-info">
                                <span className="order-files-icon order-files-icon-upload" aria-hidden="true">
                                    <Icon name="cloud_upload" size={26} />
                                </span>
                                <div>
                                    <strong>Tarik file Maklun ke sini</strong>
                                    <small>Maksimal 500 MB per file</small>
                                </div>
                            </div>
                            <ImageUpload
                                label={null}
                                value={selectedFile}
                                onChange={selectFile}
                                accept="*/*"
                                imagesOnly={false}
                                maxFileSize={MAX_FILE_SIZE}
                                showPreview={false}
                                disabled={busy || loading}
                                buttonLabel={selectedFile ? "Ganti File" : "Pilih File"}
                                renderPicker={({ openPicker, disabled }) => (
                                    <Button
                                        size="lg"
                                        variant="secondary"
                                        icon={<Icon name="folder" size={16} />}
                                        disabled={disabled}
                                        onClick={openPicker}
                                    >
                                        {selectedFile ? "Ganti File" : "Pilih File"}
                                    </Button>
                                )}
                            />
                        </div>
                    )}
                    <div className="order-files-upload-actions">
                        {selectedFile && <div className="order-files-file-info" role="status">
                            <span className="order-files-icon" aria-hidden="true"><Icon name="file" /></span>
                            <div>
                                <strong>{selectedFile.name}</strong>
                                <small>{formatSize(selectedFile.size)}</small>
                            </div>
                        </div>}
                        <Button size="lg" icon={<Icon name="upload" size={16} />}
                            disabled={!selectedFile || busy || loading} onClick={upload}>
                            Upload File
                        </Button>
                    </div>
                    {uploading && <div className="order-files-progress">
                        <div className="order-files-progress-label">
                            <span role="status">{progress === null ? "Menyiapkan unggahan…" : progress < 100 ? "Mengunggah file…" : "Memverifikasi file…"}</span>
                            <strong>{progress ?? 0}%</strong>
                        </div>
                        <div className="order-files-progress-track" role="progressbar" aria-label="Progres upload file"
                            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? undefined}>
                            <div className="order-files-progress-fill" data-preparing={progress === null}
                                style={progress === null ? undefined : { width: `${progress}%` }} />
                        </div>
                    </div>}
                </div>}
                {loading && <p className="order-files-message" role="status">Memuat lampiran…</p>}
                {!loading && !canUpload && <p className="order-files-message"><Icon name="info" size={16} />Upload dan hapus file dilakukan oleh cabang asal.</p>}
                {operation === "download" && <p className="order-files-message" role="status">Mengunduh lampiran…</p>}
                {operation === "delete" && <p className="order-files-message" role="status">Menghapus lampiran…</p>}
                {!loading && !files.length && !error && <p className="order-files-empty"><Icon name="folder" />Belum ada lampiran.</p>}
                {files.length > 0 && <ul className="order-files-list" aria-label="Lampiran Maklun">
                    {files.map(row => {
                        const ready = Number(row.ready) === 1;
                        return <li key={row.id} className="order-files-row">
                            <div className="order-files-file-info">
                                <span className="order-files-icon" aria-hidden="true"><Icon name="file" /></span>
                                <div>
                                    <strong>{row.name}</strong>
                                    <small>{formatSize(row.size)} · {ready ? "Siap diunduh" : "Belum selesai · pilih file yang sama"}</small>
                                </div>
                            </div>
                            <div className="order-files-row-actions">
                                {ready && <Button size="md" variant="secondary" icon={<Icon name="download" size={15} />}
                                    disabled={busy} onClick={() => download(row)}>Unduh</Button>}
                                {canUpload && (deleteTarget === row.id ? <>
                                    <Button size="md" variant="danger" icon={<Icon name="check" size={15} />}
                                        disabled={busy} onClick={() => remove(row)}>Ya, hapus</Button>
                                    <Button size="md" variant="secondary" icon={<Icon name="close" size={15} />}
                                        disabled={busy} onClick={() => setDeleteTarget(null)}>Batal</Button>
                                </> : <Button size="md" variant="danger" icon={<Icon name="delete" size={15} />}
                                    disabled={busy} onClick={() => setDeleteTarget(row.id)}>Hapus</Button>)}
                            </div>
                        </li>;
                    })}
                </ul>}
            </div>
        </Modal>
    </>;
}
