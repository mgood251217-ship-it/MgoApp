import { testConnection } from "../api/testApi";

export async function checkServer() {
	try {
		const result = await testConnection();
		return result.success === true;
	} catch (error) {
		if (["HOSTING_CHALLENGE", "SERVER_RESPONSE_INVALID"].includes(error.code)) throw error;
		const endpoint = error.config?.baseURL || "server MGO";
		const status = error.response?.status;
		const message = import.meta.env.DEV
			? status
				? `Pemeriksaan server gagal (HTTP ${status}). ${error.response?.data?.message || "Coba lagi nanti."}`
				: `Tidak dapat menghubungi API di ${endpoint}. Periksa koneksi dan pastikan server Express berjalan, lalu klik Coba Lagi.`
			: "Server belum dapat dihubungi. Periksa koneksi internet, lalu klik Coba Lagi.";
		const failure = new Error(message, { cause: error });
		failure.code = "SERVER_CONNECTION_FAILED";
		throw failure;
	}
}
