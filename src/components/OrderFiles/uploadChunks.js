const CHUNK_SIZE = 8 * 1024 * 1024;
const MAX_STALLED_ATTEMPTS = 3;

function checkedOffset(offset, size) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > size) {
        throw new Error("Posisi unggahan Drive tidak valid.");
    }
    return offset;
}

export async function uploadChunks(url, file, startOffset, readOffset, onProgress) {
    let offset = checkedOffset(startOffset, file.size);
    let stalledAttempts = 0;

    while (offset < file.size) {
        const end = Math.min(offset + CHUNK_SIZE, file.size);
        const response = await fetch(url, {
            method: "PUT",
            headers: { "Content-Range": `bytes ${offset}-${end - 1}/${file.size}` },
            body: file.slice(offset, end),
        }).catch(() => null);

        if (response?.ok) break;

        const status = response?.status;
        if (response && status !== 308 && status !== 408 && status !== 429 && status < 500) {
            throw new Error(`Upload Drive gagal (${status}). Gunakan Upload File untuk melanjutkan.`);
        }

        const range = status === 308 && /^bytes=0-(\d+)$/i.exec(response.headers.get("range") ?? "");
        const nextOffset = checkedOffset(range ? Number(range[1]) + 1 : await readOffset(), file.size);
        if (nextOffset <= offset) {
            stalledAttempts++;
            if (stalledAttempts >= MAX_STALLED_ATTEMPTS) {
                throw new Error("Upload terputus. Klik Upload File untuk melanjutkan.");
            }
            await new Promise(resolve => setTimeout(resolve, 500 * stalledAttempts));
        } else {
            stalledAttempts = 0;
        }
        offset = nextOffset;
        onProgress(Math.round(offset / file.size * 100));
    }
    onProgress(100);
}
