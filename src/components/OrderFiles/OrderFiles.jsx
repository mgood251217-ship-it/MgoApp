import { useEffect, useState, useRef } from "react";
import { saveAs } from "file-saver";
import api from "../../api/axios";
import Modal from "../Modal/Modal";
import Button from "../Button/Button";

async function uploadChunks(url, file, progress, offset) {
    while (offset < file.size) {
        const end = Math.min(offset + 8*1024*1024, file.size);
        let response;
        try {
            response = await fetch(url, {method:"PUT",headers:{"Content-Range":`bytes ${offset}-${end-1}/${file.size}`},body:file.slice(offset,end)});
        } catch { throw new Error("Koneksi terputus. Pilih file yang sama untuk melanjutkan unggahan."); }
        if (!response.ok && response.status !== 308) throw new Error("Upload Drive gagal. Pilih file yang sama untuk melanjutkan.");
        offset = response.ok ? file.size : end;
        progress(Math.round(offset/file.size*100));
    }
}

export default function OrderFiles({orderId, initialCount, initialPendingCount = 0, canUploadHint, onFilesChanged}) {
    const [open,setOpen]=useState(false),[files,setFiles]=useState([]),[canUpload,setCanUpload]=useState(false);
    const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState("");
    const [deleteTarget,setDeleteTarget]=useState(null);
    const [selectedFile,setSelectedFile]=useState(null);
    const [loading,setLoading]=useState(false);
    const [fileCount,setFileCount]=useState(initialCount ?? null);
    const [pendingCount,setPendingCount]=useState(initialPendingCount);
    const fileInput=useRef(null);
    const activeOrder=useRef(orderId);
    activeOrder.current=orderId;
    const changeCallback=useRef(onFilesChanged);
    changeCallback.current=onFilesChanged;
    useEffect(()=>{setFileCount(initialCount ?? null);setPendingCount(initialPendingCount);if(canUploadHint!==undefined)setCanUpload(canUploadHint===true);},[orderId,initialCount,initialPendingCount,canUploadHint]);
    const request = async (action, body) => {
        const response=body ? await api.post("", {order_id:orderId,...body}, {params:{action}}) : await api.get("",{params:{action,order_id:orderId}});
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
    const upload=async()=>{
        const file=selectedFile;
        if(!file || busy)return;
        if(file.size<1 || file.size>500*1024*1024){setError("Ukuran file harus lebih dari 0 dan maksimal 500 MB.");return;}
        setBusy(true);setProgress(0);setError("");
        try {
            const pending=files.find(row=>!row.ready && row.name===file.name && Number(row.size)===file.size);
            const data=await request("maklun_file_start",{name:file.name,size:file.size,mime_type:file.type||"application/octet-stream",upload_id:pending?.id});
            const status=await request("maklun_file_progress",{id:data.id});
            await uploadChunks(data.upload_url,file,setProgress,status.offset);
            await request("maklun_file_complete",{id:data.id});setSelectedFile(null);if(fileInput.current)fileInput.current.value="";await load();
        } catch(e){setError(e.response?.data?.message||e.message);await load().catch(()=>{});}
        finally{setBusy(false);}
    };
    const download=async(row)=>{setBusy(true);setError("");try{
        const response=await api.get("",{params:{action:"maklun_file_download",order_id:orderId,id:row.id},responseType:"blob",timeout:120000});
        if(response.data.type.includes("application/json")){const data=JSON.parse(await response.data.text());throw new Error(data.message);}
        saveAs(response.data,row.name);
    }catch(e){setError(e.message||"Unduhan gagal.");}finally{setBusy(false);}};
    const remove=async(row)=>{setDeleteTarget(null);setBusy(true);setError("");try{await request("maklun_file_delete",{id:row.id});await load();}catch(e){setError(e.response?.data?.message||e.message);}finally{setBusy(false);}};
    return <>
        <div style={{display:"inline-flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
            <Button size="sm" variant={fileCount>0 ? "primary" : "secondary"} disabled={!orderId} onClick={()=>setOpen(true)}>{fileCount===null ? "File Maklun" : `File Maklun (${fileCount})`}</Button>
            {fileCount===0 && <small style={{color:"var(--text-muted)"}}>Belum ada file</small>}
            {pendingCount>0 && <small style={{color:"var(--warning)"}}>{pendingCount} unggahan belum selesai</small>}
        </div>
        <Modal open={open} onClose={()=>{if(!busy)setOpen(false);}} title={`File Maklun - Order #${orderId}`} size="lg">
            {error && <p role="alert" style={{color:"var(--danger)"}}>{error}</p>}
            {loading && <p>Memuat lampiran...</p>}
            {canUpload && <div style={{marginBottom:16,padding:12,border:"1px solid var(--border)",borderRadius:8}}>
                <label style={{display:"block",marginBottom:8}}>Pilih file (maks. 500 MB)
                    <input ref={fileInput} type="file" disabled={busy || loading} onChange={event=>{setSelectedFile(event.target.files?.[0] || null);setError("");}} style={{display:"block",marginTop:8,maxWidth:"100%"}} />
                </label>
                <Button size="sm" variant="primary" loading={busy} disabled={!selectedFile || loading} onClick={upload}>Upload File</Button>
                <small style={{display:"block",marginTop:8,color:"var(--text-muted)"}}>File baru dikirim setelah tombol Upload File ditekan.</small>
            </div>}
            {!loading && !canUpload && <p style={{color:"var(--text-muted)",fontSize:12}}>Upload dan hapus file dilakukan oleh cabang asal.</p>}
            {busy && <p>Memproses... {progress>0 ? `${progress}%` : ""}</p>}
            {!loading && !files.length && !error && <p>Belum ada file.</p>}
            {files.map(row=><div key={row.id} style={{display:"flex",alignItems:"center",gap:8,padding:"10px 0",borderBottom:"1px solid var(--border)",flexWrap:"wrap"}}>
                <span style={{flex:1,overflowWrap:"anywhere"}}>{row.name}<small style={{display:"block",color:"var(--text-muted)"}}>{(Number(row.size)/1024/1024).toFixed(1)} MB | {row.ready ? "Siap diunduh" : "Belum selesai - pilih file yang sama untuk melanjutkan"}</small></span>
                {!!row.ready && <Button size="sm" disabled={busy} onClick={()=>download(row)}>Unduh</Button>}
                {canUpload && (deleteTarget===row.id ? <><Button size="sm" variant="danger" disabled={busy} onClick={()=>remove(row)}>Ya, hapus</Button><Button size="sm" variant="secondary" disabled={busy} onClick={()=>setDeleteTarget(null)}>Batal</Button></> : <Button size="sm" variant="danger" disabled={busy} onClick={()=>setDeleteTarget(row.id)}>Hapus</Button>)}
            </div>)}
        </Modal>
    </>;
}
