import { subscribeOrderChanges } from "./orderEvents";
import api, { PRODUCT_UNIT_SCHEMA } from "../api/axios";
import { notificationVersion, notificationVersionIsRecent } from "./notificationEvents";
import { getTodayDate, getSessionIdentity } from "./helpers";

const pendingRequests = new Map();
const requestVersions = new Map();
let cacheGeneration = 0;
let notificationFetch = null;

const requestActionNames = {
    "/reports/receivables/me": "reports_receivables_me",
    "/reports/orders/unpicked/me": "reports_orders_unpicked_me",
    "/reports/maklun/out/me": "reports_maklun_out_me",
    "/reports/statistics/me": "reports_statistics_me",
    "/dataset/update": "check_update_dataset",
    "/users": "users",
    "/users/initials": "initials",
    "/machines": "machines",
    "/locations": "locations",
    "/failures": "failures",
    "/failures/me": "failures_me",
    "/categories": "categories",
    "/products/by-category": "products_by_category",
    "/global-stocks/grouped": "grouped_stock_global_stock",
    "/finishings/by-category": "finishing_by_category",
    "/products/finishing-prices": "product_finishing_prices",
    "/products/laser-conversions": "product_laser_conversions",
    "/products/bundles": "product_bundles",
    "/products/variants": "product_variants",
    "/products/search": "search_order_products",
    "/products/page": "pagination_products",
    "/finishings": "finishings",
    "/orders": "get_orders",
    "/notifications": "notifications",
};

const getRequestAction = (url, params) => {
    if (params?.action) return params.action;
    if (/^\/orders\/[^/]+$/.test(url)) return "order_detail";
    return requestActionNames[url] || url;
};

const cacheFallback = (error) => {
    if (error?.response?.data?.success === false) throw error;
    return null;
};

const readCacheSession = () => {
    try { return JSON.parse(localStorage.getItem("mgo_session") || "null"); }
    catch { return null; }
};

const getCacheOwner = (session = readCacheSession()) => JSON.stringify([
    api.defaults?.baseURL || "", getSessionIdentity(session)
]);

const getRequestScope = () => {
    const session = readCacheSession();
    return JSON.stringify([getCacheOwner(session), session?.token || ""]);
};

const getSharedResponse = (url, config = {}) => {
    const scope = getRequestScope();
    const generation = cacheGeneration;
    const action = getRequestAction(url, config.params);
    const version = requestVersions.get(action) || 0;
    const params = Object.entries(config.params || {}).sort(([first], [second]) => first.localeCompare(second));
    const key = JSON.stringify([generation, version, scope, url, params]);
    if (pendingRequests.has(key)) return pendingRequests.get(key);

    const request = api.get(url, config).then(response => {
        if (generation !== cacheGeneration || scope !== getRequestScope()) {
            const error = new Error("Sesi cache berubah.");
            error.name = "AbortError";
            throw error;
        }
        if (version !== (requestVersions.get(action) || 0)) return getSharedResponse(url, config);
        return response;
    }).finally(() => pendingRequests.delete(key));
    pendingRequests.set(key, request);
    return request;
};

const memoryFallback = new Map();
const localOrderListeners = new Set();
const localPaymentListeners = new Set();
const cacheEntryLimits = { finishingsByCategory: 100, paginatedProducts: 100, orderProductSearch: 50, orders: 50, transactionsDetail: 50 };
let storageScope = null;
let persistentStorageReady = false;

const clearStoredCache = () => {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith("mgo_cache_")) keys.push(key);
    }
    keys.forEach(key => localStorage.removeItem(key));
    return keys.length;
};

const syncStorageScope = () => {
    const scope = getRequestScope();
    if (scope === storageScope) return;
    storageScope = scope;
    resetRuntimeCache();
    persistentStorageReady = false;
    try {
        const owner = getCacheOwner();
        if (localStorage.getItem("mgo_cache_owner") !== owner) {
            clearStoredCache();
            localStorage.setItem("mgo_cache_owner", owner);
        }
        persistentStorageReady = true;
    } catch { /* Tanpa penanda pemilik, gunakan cache memori sesi ini saja. */ }
};

const getStorage = (key, defaultVal) => {
    syncStorageScope();
    try {
        const value = memoryFallback.get(key) ?? (persistentStorageReady ? localStorage.getItem(`mgo_cache_${key}`) : null);
        return value ? JSON.parse(value) : defaultVal;
    } catch {
        return defaultVal;
    }
};

const setStorage = (key, value) => {
    syncStorageScope();
    const limit = cacheEntryLimits[key];
    if (limit && value && typeof value === "object" && !Array.isArray(value)) {
        const entries = Object.entries(value).filter(([entryKey]) => !entryKey.startsWith("_"));
        if (entries.length > limit) {
            const metadata = Object.entries(value).filter(([entryKey]) => entryKey.startsWith("_"));
            const recent = entries.slice(-limit);
            value = Object.fromEntries([...metadata, ...recent]);
        }
    }
    const serialized = JSON.stringify(value);
    try {
        if (!persistentStorageReady) throw new Error("Penyimpanan cache sesi tidak tersedia.");
        localStorage.setItem(`mgo_cache_${key}`, serialized);
        memoryFallback.delete(key);
    } catch {
        memoryFallback.set(key, serialized);
        // Jangan biarkan timestamp baru dipasangkan dengan data lama setelah restart.
        try { localStorage.removeItem(`mgo_cache_${key}`); } catch { /* Penyimpanan dapat dinonaktifkan. */ }
    }
    if (["orders", "orderDetail", "transactionsDetail"].includes(key)) localOrderListeners.forEach(listener => listener());
    if (["paymentHistory", "transactionsDetail"].includes(key)) localPaymentListeners.forEach(listener => listener());
};

const removeStorage = key => {
    memoryFallback.delete(key);
    try { localStorage.removeItem(`mgo_cache_${key}`); } catch { /* Cache memori sudah dibersihkan. */ }
};

const resetRuntimeCache = () => {
    memoryFallback.clear();
    notificationFetch = null;
    cacheGeneration++;
    pendingRequests.clear();
    requestVersions.clear();
    datasetCache = null;
    datasetPromise = null;
    lastFetchTime = 0;
};

const invalidateRequests = actions => {
    for (const action of new Set([...actions, "check_update_dataset"])) {
        requestVersions.set(action, (requestVersions.get(action) || 0) + 1);
    }
    datasetCache = null;
    datasetPromise = null;
    lastFetchTime = 0;
};

// Cache lama memakai milidetik ketika penanda server belum tersedia.
// Ambil ulang sekali saat server sudah memiliki penanda dalam detik.
const isCacheOutdated = (cachedTime, serverTime) => {
    const cached = Number(cachedTime) || 0;
    const server = Number(serverTime) || 0;
    return cached < server || (server > 0 && server < 1e12 && cached > 1e12);
};

// Detail order memakai nama dari master, jadi perubahan master juga membatalkan cache.
const getOrderCacheVersion = dataset => Math.max(
    dataset.orders_updated_at || 0,
    dataset.products_updated_at || 0,
    dataset.categories_updated_at || 0,
    dataset.finishings_updated_at || 0,
    dataset.product_variants_updated_at || 0,
    dataset.production_components_updated_at || 0,
);

const getCleanedDailyMap = (key) => {
    const map = getStorage(key, {}) || {};
    const today = new Date().toDateString();

    if (map._lastCleared !== today) {
        return { _lastCleared: today };
    }
    return map;
};

let datasetCache = null;
let datasetPromise = null;
let lastFetchTime = 0;

const getServerDataset = async () => {
    const now = Date.now();

    syncStorageScope();
    if (lastFetchTime > 0 && now - lastFetchTime < 3000) {
        return datasetCache || {};
    }

    if (datasetPromise) {
        return datasetPromise;
    }

    const request = getSharedResponse("/dataset/update")
        .then(res => {
            if (datasetPromise !== request) return datasetCache || {};
            datasetCache = res.data?.data || {};
            lastFetchTime = Date.now();
            return datasetCache;
        })
        .catch(() => {
            if (datasetPromise === request) lastFetchTime = Date.now();
            return datasetCache || {};
        })
        .finally(() => {
            if (datasetPromise === request) datasetPromise = null;
        });
    datasetPromise = request;

    return datasetPromise;
};

// Setiap pembacaan, penulisan, dan callback tetap terikat pada sesi pemanggil.
const withCacheScope = (load) => async (...args) => {
    syncStorageScope();
    const scope = getRequestScope();
    const generation = cacheGeneration;
    const isActive = () => scope === getRequestScope() && generation === cacheGeneration;
    const assertActive = () => {
        if (isActive()) return;
        const error = new Error("Sesi cache berubah.");
        error.name = "AbortError";
        throw error;
    };
    const guard = operation => (...values) => {
        assertActive();
        return operation(...values);
    };
    const guardAsync = operation => async (...values) => {
        assertActive();
        const value = await operation(...values);
        assertActive();
        return value;
    };
    const cache = {
        getStorage: guard(getStorage),
        setStorage: guard(setStorage),
        getCleanedDailyMap: guard(getCleanedDailyMap),
        getSharedResponse: guardAsync(getSharedResponse),
        getServerDataset: guardAsync(getServerDataset)
    };
    const scopedArgs = args.map(value => typeof value === "function"
        ? (...values) => { if (isActive()) value(...values); } : value);
    try {
        const result = await load(cache, ...scopedArgs);
        assertActive();
        return result;
    } catch (error) {
        if (error.name === "AbortError") return null;
        throw error;
    }
};

export const getCachedStoreData = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("storeData", null);
    const cachedTime = getStorage("storeData_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.store_data_updated_at || 0;

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/store");
                const result = res.data?.data || [];
                setStorage("storeData", result);
                setStorage("storeData_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});

export const getCachedUsers = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("users", null);
    const cachedTime = getStorage("users_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.users_updated_at || 0;

        if (!Array.isArray(cachedData) || !cachedData.every(user => Object.hasOwn(user, "production_sections") && (!Array.isArray(user.production_sections) || user.production_sections.length <= 1)) || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/users");
                const result = res.data?.data || [];
                setStorage("users", result);
                setStorage("users_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});
export const getCachedInitials = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("initials", null);
    const cachedTime = getStorage("initials_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.initials_updated_at || dataset.users_updated_at || 0;

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/users/initials");
                const result = res.data?.data || [];
                setStorage("initials", result);
                setStorage("initials_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});
export const getCachedMachines = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("machines", null);
    const cachedTime = getStorage("machines_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.machines_updated_at || 0;

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/machines");
                const result = res.data?.data || [];
                setStorage("machines", result);
                setStorage("machines_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});
export const getCachedLocations = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("locations", null);
    const cachedTime = getStorage("locations_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.locations_updated_at || 0;

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/locations");
                const result = res.data?.data || [];
                setStorage("locations", result);
                setStorage("locations_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});
export const getCachedStoreNames = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("storeNames", null);
    const cachedTime = getStorage("storeNames_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.store_names_updated_at || dataset.storeNames_updated_at || 0;

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/stores/names");
                const result = res.data?.data || [];
                setStorage("storeNames", result);
                setStorage("storeNames_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});
export const getCachedFailures = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const failuresMap = getCleanedDailyMap("failures");
    const cachedItem = failuresMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.failures_updated_at || 0;

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/failures", { params: { start_date: startDate, end_date: endDate } });
                const result = res.data?.data || [];
                const currentMap = getCleanedDailyMap("failures");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("failures", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || [];
});

export const getCachedMyFailures = withCacheScope(async (cache, onUpdate, userId) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cacheKey = `profile_failures_${userId}`;
    const cacheTimeKey = `${cacheKey}_time`;
    const cachedData = getStorage(cacheKey, null);
    const cachedTime = getStorage(cacheTimeKey, 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.failures_updated_at || 0;
        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/failures/me");
                const result = res.data?.data || [];
                setStorage(cacheKey, result);
                setStorage(cacheTimeKey, serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }
    return (await fetchLatest()) || [];
});
export const getCachedCategories = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("categories", null);
    const cachedTime = getStorage("categories_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.categories_updated_at || 0;

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/categories");
                const result = res.data?.data || [];
                setStorage("categories", result);
                setStorage("categories_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});
export const getCachedProductsByCategory = withCacheScope(async (cache, categoryId, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    if (!categoryId) return [];

    const productsMap = getStorage("productsByCategory", {});
    const cachedItem = productsMap[categoryId];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = Math.max(dataset.products_updated_at || 0, dataset.categories_updated_at || 0);

        if (!cachedItem || cachedItem.unitSchema !== PRODUCT_UNIT_SCHEMA || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/products/by-category", { params: { category_id: categoryId } });
                const result = res.data?.data || [];
                const currentMap = getStorage("productsByCategory", {});
                currentMap[categoryId] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now(), unitSchema: PRODUCT_UNIT_SCHEMA };
                setStorage("productsByCategory", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || [];
});
const GLOBAL_STOCK_MOVEMENT_SCHEMA = 6;

export const getCachedGlobalStocks = withCacheScope(async (cache, month, onUpdate, onCategories) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    if (!month) return {};

    const stocksMap = getStorage("globalStocksByMonth", {});
    const cachedItem = stocksMap[month];
    if (onCategories && cachedItem?.categories) onCategories(cachedItem.categories);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.global_stocks_updated_at || 0;

        if (!cachedItem || cachedItem.movementSchema !== GLOBAL_STOCK_MOVEMENT_SCHEMA || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/global-stocks/grouped", { params: { month: month } });
                if (!res.data?.success) throw new Error(res.data?.message || "Gagal memuat data stok.");
                const result = res.data.data?.grouped_stocks || {};
                const categories = Array.isArray(res.data.data?.categories) ? res.data.data.categories : [];
                const currentMap = getStorage("globalStocksByMonth", {});
                currentMap[month] = { data: result, categories, updatedAt: serverTime > 0 ? serverTime : Date.now(), movementSchema: GLOBAL_STOCK_MOVEMENT_SCHEMA };
                setStorage("globalStocksByMonth", currentMap);
                if (onUpdate) onUpdate(result);
                if (onCategories) onCategories(categories);
                return result;
            } catch (err) {
                if (!cachedItem) throw err;
                return null;
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const getCachedFinishingsByCategory = withCacheScope(async (cache, categoryId, onUpdate, productId = 0, orderItemId = 0) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    if (!categoryId) return [];

    const cacheKey = productId ? `product_${productId}_${orderItemId}` : categoryId;
    const finishingsMap = getStorage("finishingsByCategory", {});
    const cachedItem = finishingsMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = Math.max(dataset.products_updated_at || 0, dataset.product_finishings_updated_at || 0, dataset.finishings_updated_at || 0, dataset.categories_updated_at || 0, dataset.product_finishing_prices_updated_at || 0);

        if (!cachedItem || cachedItem.unitSchema !== PRODUCT_UNIT_SCHEMA || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/finishings/by-category", { params: { category_id: categoryId, product_id: productId, order_item_id: orderItemId } });
                const result = res.data?.data || [];
                const currentMap = getStorage("finishingsByCategory", {});
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now(), unitSchema: PRODUCT_UNIT_SCHEMA };
                setStorage("finishingsByCategory", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || [];
});
export const getCachedProductFinishingPrices = withCacheScope(async (cache, categoryId, onUpdate, { throwOnError = false } = {}) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    if (!categoryId) return [];
    const cacheKey = "productFinishingPricesByCategory";
    const stored = getStorage(cacheKey, {})[categoryId];
    const cached = stored?.version === 2 ? stored : null;
    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = Math.max(dataset.product_finishing_prices_updated_at || 0, dataset.products_updated_at || 0,
            dataset.categories_updated_at || 0, dataset.finishings_updated_at || 0);
        if (cached && !isCacheOutdated(cached.updatedAt, serverTime)) return cached.data;
        const res = await getSharedResponse("/products/finishing-prices", { params: { category_id: categoryId } });
        if (!res.data?.success || !Array.isArray(res.data.data)) throw new Error("Gagal memuat harga paket.");
        const rows = res.data.data;
        const map = getStorage(cacheKey, {});
        map[categoryId] = { data: rows, updatedAt: serverTime, version: 2 };
        setStorage(cacheKey, map);
        onUpdate?.(rows);
        return rows;
    };
    if (cached) {
        fetchLatest().catch(() => {});
        return cached.data;
    }
    // Server lama belum memiliki endpoint ini; form biasa tetap dapat digunakan.
    return fetchLatest().catch(error => {
        if (throwOnError) throw error;
        return [];
    });
});
export const getCachedProductLaserConversions = withCacheScope(async (cache, categoryId, onUpdate, { throwOnError = false } = {}) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    if (!categoryId) return [];
    const key = "productLaserConversionsByCategory";
    const cached = getStorage(key, {})[categoryId];
    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = Math.max(dataset.product_laser_conversion_updated_at || 0, dataset.products_updated_at || 0, dataset.categories_updated_at || 0, dataset.finishings_updated_at || 0);
        if (cached && !isCacheOutdated(cached.updatedAt, serverTime)) return cached.data;
        const res = await getSharedResponse("/products/laser-conversions", { params: { category_id: categoryId } });
        if (!res.data?.success || !Array.isArray(res.data.data)) throw new Error("Gagal memuat varian print laser.");
        const map = getStorage(key, {});
        map[categoryId] = { data: res.data.data, updatedAt: serverTime };
        setStorage(key, map);
        onUpdate?.(res.data.data);
        return res.data.data;
    };
    if (cached) {
        fetchLatest().catch(() => {});
        return cached.data;
    }
    return fetchLatest().catch(error => {
        if (throwOnError) throw error;
        return [];
    });
});
export const getCachedProductBundles = withCacheScope(async (cache, onUpdate, { throwOnError = false } = {}) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const key = 'productBundles';
    const cached = getStorage(key, null);
    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = Math.max(dataset.product_bundles_updated_at || 0, dataset.products_updated_at || 0,
            dataset.product_variants_updated_at || 0, dataset.product_laser_conversion_updated_at || 0,
            dataset.categories_updated_at || 0, dataset.finishings_updated_at || 0, dataset.production_components_updated_at || 0);
        if (cached && !isCacheOutdated(cached.updatedAt, serverTime)) return cached.data;
        const res = await getSharedResponse("/products/bundles");
        if (!res.data?.success || !Array.isArray(res.data.data)) throw new Error('Gagal memuat paket gabungan.');
        setStorage(key, { data: res.data.data, updatedAt: serverTime });
        onUpdate?.(res.data.data); return res.data.data;
    };
    if (cached) { fetchLatest().catch(() => {}); return cached.data; }
    return fetchLatest().catch(error => {
        if (throwOnError) throw error;
        return [];
    });
});
export const getCachedProductVariants = withCacheScope(async (cache, productId, onUpdate, { throwOnError = false } = {}) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    if (!productId) return [];
    const key = 'productVariantsByProduct';
    const cached = getStorage(key, {})[productId];
    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = Math.max(dataset.product_variants_updated_at || 0, dataset.products_updated_at || 0, dataset.categories_updated_at || 0, dataset.product_price_tiers_updated_at || 0, dataset.production_components_updated_at || 0);
        const hasPriceTiers = cached?.data?.every(variant => Array.isArray(variant.price_tiers));
        if (cached && hasPriceTiers && !isCacheOutdated(cached.updatedAt, serverTime)) return cached.data;
        const res = await getSharedResponse("/products/variants", { params: { product_id: productId } });
        if (!res.data?.success || !Array.isArray(res.data.data)) throw new Error('Gagal memuat varian produk.');
        const map = getStorage(key, {});
        map[productId] = { data: res.data.data, updatedAt: serverTime };
        setStorage(key, map); onUpdate?.(res.data.data);
        return res.data.data;
    };
    if (cached) { fetchLatest().catch(() => {}); return cached.data; }
    return fetchLatest().catch(error => {
        if (throwOnError) throw error;
        return [];
    });
});
export const searchOrderProducts = withCacheScope(async (cache, search) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const query = search.trim().replace(/\s+/g, ' ').toLowerCase();
    if (query.length < 2) return [];
    const cached = getStorage('orderProductSearch', {})[query];
    try {
        const dataset = await getServerDataset();
        const updatedAt = Math.max(dataset.products_updated_at || 0, dataset.product_variants_updated_at || 0, dataset.categories_updated_at || 0);
        if (cached && cached.unitSchema === PRODUCT_UNIT_SCHEMA && !isCacheOutdated(cached.updatedAt, updatedAt) && Date.now() - cached.savedAt < 60000) return cached.data;
        const response = await getSharedResponse("/products/search", { params: { search: query } });
        if (!response.data?.success || !Array.isArray(response.data.data)) throw new Error('Pencarian produk gagal.');
        const map = getStorage('orderProductSearch', {});
        map[query] = { data: response.data.data, updatedAt, savedAt: Date.now(), unitSchema: PRODUCT_UNIT_SCHEMA };
        setStorage('orderProductSearch', map);
        return response.data.data;
    } catch (error) {
        if (cached) return cached.data;
        throw error;
    }
});
export const getCachedPaginatedProducts = withCacheScope(async (cache, page, limit, search, onUpdate, categoryId = 0) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const category = Number(categoryId) || 0;
    const cacheKey = `${category}_${page}_${limit}_${search}`;
    const paginatedMap = getStorage("paginatedProducts", {});
    const cachedItem = paginatedMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = Math.max(dataset.products_updated_at || 0, dataset.product_variants_updated_at || 0, dataset.categories_updated_at || 0, dataset.product_price_tiers_updated_at || 0, dataset.product_promotions_updated_at || 0);
        const hasProductDetails = cachedItem?.result?.data?.every(product => Object.hasOwn(product, "variant_count") && Array.isArray(product.price_tiers) && Object.hasOwn(product, "promotion") && Object.hasOwn(product, "package_count") && Object.hasOwn(product, "laser_conversion_count") && Object.hasOwn(product, "has_bundle"));

        if (!cachedItem || cachedItem.unitSchema !== PRODUCT_UNIT_SCHEMA || !hasProductDetails || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/products/page", { params: { page, limit, search, category_id: category } });
                const result = {
                    data: res.data?.data?.data ?? [],
                    total_pages: res.data?.data?.total_pages ?? 1
                };
                const currentMap = getStorage("paginatedProducts", {});
                currentMap[cacheKey] = { result, updatedAt: serverTime > 0 ? serverTime : Date.now(), unitSchema: PRODUCT_UNIT_SCHEMA };
                setStorage("paginatedProducts", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedItem?.result;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.result;
    }

    return (await fetchLatest()) || { data: [], total_pages: 1 };
});
export const getCachedFinishings = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("finishings", null);
    const cachedTime = getStorage("finishings_time", 0);
    const unitSchema = getStorage("finishings_unit_schema", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.finishings_updated_at || 0;

        if (!cachedData || unitSchema !== PRODUCT_UNIT_SCHEMA || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/finishings");
                const result = res.data?.data || [];
                setStorage("finishings", result);
                setStorage("finishings_time", serverTime > 0 ? serverTime : Date.now());
                setStorage("finishings_unit_schema", PRODUCT_UNIT_SCHEMA);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || [];
});
export const getCachedOrdersAnalysis = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("ordersAnalysis", null);
    const cachedTime = getStorage("ordersAnalysis_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/orders/analysis");
                const result = res.data?.data || { chart_30: {}, chart_365: {}, summary: {} };
                setStorage("ordersAnalysis", result);
                setStorage("ordersAnalysis_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || { chart_30: {}, chart_365: {}, summary: {} };
});

export const subscribeLocalOrdersCache = listener => {
    localOrderListeners.add(listener);
    return () => localOrderListeners.delete(listener);
};

export const getLocalOrdersForBackup = (date = getTodayDate()) => {
    const entries = [];
    for (const source of ["orders", "transactionsDetail", "orderDetail"]) {
        for (const entry of Object.values(getCleanedDailyMap(source))) {
            if (!entry?.data || typeof entry.data !== "object") continue;
            const time = Number(entry.updatedAt) || 0;
            entries.push({ source, data: entry.data, updatedAt: time > 0 && time < 1e12 ? time * 1000 : time });
        }
    }
    entries.sort((a, b) => a.updatedAt - b.updatedAt);

    const latest = new Map();
    const addOrder = (order, items, paid) => {
        if (!order?.order_id || typeof order.date !== "string" || order.date.slice(0, 10) !== date) return;
        const key = String(order.order_id);
        const values = {
            order_id: order.order_id,
            nomorator: order.nomorator,
            date: order.date,
            customer_name: order.customer_name,
            operator: order.operator || order.op_initial || order.operator_initial,
            total: order.total,
            total_paid: order.total_paid ?? paid
        };
        const snapshot = { ...latest.get(key), ...Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) };
        if (Array.isArray(items)) {
            snapshot.items = items.filter(item => item && typeof item === "object").map(item => ({
                judul: item.judul || item.product_name || "-",
                variant_label: item.variant?.label || item.variant_label,
                laser_material_name: item.laser_material_name,
                finishing_names: item.finishing_names,
                size: item.size,
                quantity: item.quantity,
                unit: item.unit,
                amount: item.amount
            }));
        }
        latest.set(key, snapshot);
    };

    for (const { source, data } of entries) {
        if (source === "orders") {
            for (const orders of [data.offline, data.online]) {
                if (Array.isArray(orders)) orders.forEach(order => addOrder(order));
            }
        } else if (source === "transactionsDetail") {
            if (!Array.isArray(data.orders)) continue;
            for (const order of data.orders) {
                if (!order) continue;
                const payments = data.paymentsByOrder?.[order.order_id];
                const paid = Array.isArray(payments)
                    ? payments.reduce((sum, payment) => sum + (Number(payment.nominal) || 0), 0) : undefined;
                const items = data.itemsByOrder ? data.itemsByOrder[order.order_id] || [] : undefined;
                addOrder(order, items, paid);
            }
        } else {
            addOrder(data.order, data.items);
        }
    }
    return [...latest.values()].sort((a, b) => Number(a.order_id) - Number(b.order_id));
};
export const subscribeLocalPaymentsCache = listener => {
    localPaymentListeners.add(listener);
    return () => localPaymentListeners.delete(listener);
};

export const cacheOrderPayments = (orderId, payments, order = {}, replace = true) => {
    if (!orderId || !Array.isArray(payments)) return;
    const today = getTodayDate();
    const map = getCleanedDailyMap("paymentHistory");
    const previous = map[String(orderId)]?.data;
    const validPayments = payments.filter(payment => payment?.payment_id && String(payment.order_id) === String(orderId)
        && typeof payment.date === "string" && payment.date.slice(0, 10) === today);
    if (!replace && !validPayments.length) return;
    const rows = new Map();
    if (!replace) {
        for (const payment of previous?.payments || []) rows.set(String(payment.payment_id), payment);
    }
    for (const payment of validPayments) {
        rows.set(String(payment.payment_id), {
            payment_id: payment.payment_id,
            order_id: payment.order_id,
            nominal: payment.nominal,
            payment_method: payment.payment_method,
            status: payment.status,
            date: payment.date
        });
    }
    map[String(orderId)] = {
        updatedAt: Date.now(),
        data: {
            order: { order_id: orderId, nomorator: order.nomorator ?? previous?.order?.nomorator, customer_name: order.customer_name ?? previous?.order?.customer_name },
            payments: [...rows.values()],
            complete: replace || previous?.complete === true
        }
    };
    setStorage("paymentHistory", map);
};

export const getLocalPaymentsForBackup = (date = getTodayDate()) => {
    const entries = [];
    for (const source of ["transactionsDetail", "paymentHistory"]) {
        for (const entry of Object.values(getCleanedDailyMap(source))) {
            if (!entry?.data || typeof entry.data !== "object") continue;
            const time = Number(entry.updatedAt) || 0;
            entries.push({ source, data: entry.data, updatedAt: time > 0 && time < 1e12 ? time * 1000 : time });
        }
    }
    entries.sort((a, b) => a.updatedAt - b.updatedAt);
    const byOrder = new Map();
    const addPayments = (orderId, payments, order = {}, replace = true) => {
        const key = String(orderId);
        const previous = byOrder.get(key);
        const metadata = {
            nomorator: order.nomorator ?? previous?.metadata.nomorator,
            customer_name: order.customer_name ?? previous?.metadata.customer_name
        };
        const rows = replace ? new Map() : previous?.payments || new Map();
        for (const payment of payments) {
            if (!payment?.payment_id || String(payment.order_id) !== key || typeof payment.date !== "string" || payment.date.slice(0, 10) !== date) continue;
            rows.set(String(payment.payment_id), {
                payment_id: payment.payment_id,
                order_id: payment.order_id,
                date: payment.date,
                nominal: payment.nominal,
                payment_method: payment.payment_method,
                status: payment.status
            });
        }
        byOrder.set(key, { metadata, payments: rows });
    };
    for (const { source, data } of entries) {
        if (source === "paymentHistory") {
            if (data.order?.order_id && Array.isArray(data.payments)) addPayments(data.order.order_id, data.payments, data.order, data.complete === true);
        } else {
            const orders = new Map((Array.isArray(data.orders) ? data.orders : []).filter(Boolean).map(order => [String(order.order_id), order]));
            const orderIds = new Set([...orders.keys(), ...Object.keys(data.paymentsByOrder || {})]);
            for (const orderId of orderIds) {
                const payments = data.paymentsByOrder?.[orderId] || [];
                if (Array.isArray(payments)) addPayments(orderId, payments, orders.get(orderId));
            }
        }
    }
    const payments = [...byOrder.values()].flatMap(group => [...group.payments.values()].map(payment => ({ ...payment, ...group.metadata })));
    return payments.sort((a, b) => a.date.localeCompare(b.date) || Number(a.payment_id) - Number(b.payment_id));
};

export const getCachedOrders = withCacheScope(async (cache, startDate, endDate, search, onUpdate, options = {}) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const session = readCacheSession();
    const productionSection = session?.user?.role === 'PRODUKSI'
        ? session.user.production_sections?.[0] || 'OUTDOOR' : '';
    const cacheKey = `${startDate}_${endDate}_${search}${productionSection ? `_production_${productionSection}_v1` : ''}`;
    const ordersMap = getCleanedDailyMap("orders");
    const cachedItem = ordersMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime, productionSection ? dataset.users_updated_at || 0 : 0);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/orders", { params: { search: search, start_date: startDate, end_date: endDate }
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("orders");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("orders", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem && !options.waitForFresh) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    const latest = await fetchLatest();
    return latest ?? cachedItem?.data ?? (options.waitForFresh ? null : {});
});
export const getCachedOrderDetail = withCacheScope(async (cache, orderId, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = String(orderId);
    const orderMap = getCleanedDailyMap("orderDetail");
    const cachedItem = orderMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const globalOrderUpdate = getOrderCacheVersion(dataset);
        let specificOrderUpdate = 0;

        if (dataset.order_trigger && dataset.order_trigger[cacheKey]) {
            specificOrderUpdate = dataset.order_trigger[cacheKey];
        }

        const serverTime = Math.max(globalOrderUpdate, specificOrderUpdate);

        if (!cachedItem || !Array.isArray(cachedItem.data?.discounts) || cachedItem.data?.items?.some(item => (item.item_type === 'finishing' && !Object.prototype.hasOwnProperty.call(item, 'finishing_measure')) || !Object.prototype.hasOwnProperty.call(item, 'laser_product_id') || !Object.prototype.hasOwnProperty.call(item, 'tier_pricing') || !Object.prototype.hasOwnProperty.call(item, 'promotion') || !Object.prototype.hasOwnProperty.call(item, 'variant')) || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse(`/orders/${orderId}`);
                const result = res.data?.data || null;

                if (result) {
                    const currentMap = getCleanedDailyMap("orderDetail");
                    currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                    setStorage("orderDetail", currentMap);
                    if (onUpdate) onUpdate(result);
                }
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedItem ? cachedItem.data : [];
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || [];
});
export const getCachedTransactionsDaily = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const transactionsMap = getCleanedDailyMap("transactionsDaily");
    const cachedItem = transactionsMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/transactions/daily", {
                    params: { start_date: startDate, end_date: endDate },
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("transactionsDaily");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("transactionsDaily", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const getCachedTransactionsMonthly = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const transactionsMap = getCleanedDailyMap("transactionsMonthly");
    const cachedItem = transactionsMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/transactions/monthly", {
                    params: { start_date: startDate, end_date: endDate },
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("transactionsMonthly");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("transactionsMonthly", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const getCachedTransactionsSettlement = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const transactionsMap = getCleanedDailyMap("transactionsSettlement");
    const cachedItem = transactionsMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/transactions/settlement", {
                    params: { start_date: startDate, end_date: endDate },
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("transactionsSettlement");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("transactionsSettlement", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const getCachedTransactionsDetail = withCacheScope(async (cache, startDate, endDate, search, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}_${search}`;
    const transactionsDetailMap = getCleanedDailyMap("transactionsDetail");
    const cachedItem = transactionsDetailMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/transactions", { params: { start_date: startDate, end_date: endDate, search: search }
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("transactionsDetail");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("transactionsDetail", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const getCachedAllOrderDetail = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const allOrderDetailMap = getCleanedDailyMap("allOrderDetail");
    const cachedItem = allOrderDetailMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/orders/detail", { params: { start_date: startDate, end_date: endDate }
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("allOrderDetail");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("allOrderDetail", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const getCachedPiutang = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("piutang", null);
    const cachedTime = getStorage("piutang_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/receivables");
                const result = res.data?.data || { data: [], total: 0 };
                setStorage("piutang", result);
                setStorage("piutang_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || { data: [], total: 0 };
});

export const getCachedMyPiutang = withCacheScope(async (cache, onUpdate, userId, forceRefresh = false) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cacheKey = `profile_receivables_${userId}`;
    const cacheTimeKey = `${cacheKey}_time`;
    const cachedData = getStorage(cacheKey, null);
    const cachedTime = getStorage(cacheTimeKey, 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (forceRefresh || !cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/receivables/me");
                const result = res.data?.data || { data: [], total: 0 };
                setStorage(cacheKey, result);
                setStorage(cacheTimeKey, serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData && !forceRefresh) {
        fetchLatest().catch(() => null);
        return cachedData;
    }
    return (await fetchLatest()) || { data: [], total: 0 };
});

export const getCachedMyUnpickedOrders = withCacheScope(async (cache, onUpdate, userId, page = 1, forceRefresh = false) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cacheKey = `profile_unpicked_orders_${userId}_${page}`;
    const cacheTimeKey = `${cacheKey}_time`;
    const cachedData = getStorage(cacheKey, null);
    const cachedTime = getStorage(cacheTimeKey, 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (forceRefresh || !cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/orders/unpicked/me", { params: { page } });
                const result = res.data?.data || { data: [], total: 0 };
                setStorage(cacheKey, result);
                setStorage(cacheTimeKey, serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData && !forceRefresh) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || { data: [], total: 0 };
});

export const getCachedMyMaklunOut = withCacheScope(async (cache, onUpdate, userId, forceRefresh = false) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cacheKey = `profile_maklun_out_${userId}`;
    const cacheTimeKey = `${cacheKey}_time`;
    const cachedData = getStorage(cacheKey, null);
    const cachedTime = getStorage(cacheTimeKey, 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.orders_updated_at || 0;
        if (forceRefresh || !cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/maklun/out/me");
                const result = res.data?.data?.data || [];
                setStorage(cacheKey, result);
                setStorage(cacheTimeKey, serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData && !forceRefresh) {
        fetchLatest().catch(() => null);
        return cachedData;
    }
    return (await fetchLatest()) || [];
});

export const getCachedMyStatistics = withCacheScope(async (cache, onUpdate, userId, forceRefresh = false) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cacheKey = `profile_statistics_${userId}`;
    const cacheTimeKey = `${cacheKey}_time`;
    const cachedData = getStorage(cacheKey, null);
    const cachedTime = getStorage(cacheTimeKey, 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.orders_updated_at || 0;
        if (forceRefresh || !cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/statistics/me");
                const result = res.data?.data?.data || res.data?.data || {};
                setStorage(cacheKey, result);
                setStorage(cacheTimeKey, serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData && !forceRefresh) {
        fetchLatest().catch(() => null);
        return cachedData;
    }
    return (await fetchLatest()) || {};
});

const clearMyUnpickedOrderCaches = () => {
    invalidateRequests(["reports_orders_unpicked_me"]);
    const cachePrefix = "mgo_cache_profile_unpicked_orders_";
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(cachePrefix)) keys.push(key);
    }
    keys.forEach(key => localStorage.removeItem(key));
    for (const key of memoryFallback.keys()) {
        if (key.startsWith("profile_unpicked_orders_")) memoryFallback.delete(key);
    }
};

const clearMyMaklunOutCaches = () => {
    invalidateRequests(["reports_maklun_out_me"]);
    const cachePrefix = "mgo_cache_profile_maklun_out_";
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(cachePrefix)) keys.push(key);
    }
    keys.forEach(key => localStorage.removeItem(key));
    for (const key of memoryFallback.keys()) {
        if (key.startsWith("profile_maklun_out_")) memoryFallback.delete(key);
    }
};

const clearMyPiutangCaches = () => {
    invalidateRequests(["reports_receivables_me"]);
    const cachePrefix = "mgo_cache_profile_receivables_";
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(cachePrefix)) keys.push(key);
    }
    keys.forEach(key => localStorage.removeItem(key));
    for (const key of memoryFallback.keys()) {
        if (key.startsWith("profile_receivables_")) memoryFallback.delete(key);
    }
};
export const getCachedReport = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedData = getStorage("report", null);
    const cachedTime = getStorage("report_time", 0);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedData || isCacheOutdated(cachedTime, serverTime)) {
            try {
                const res = await getSharedResponse("/reports");
                const result = res.data?.data || { data: [], total: 0 };
                setStorage("report", result);
                setStorage("report_time", serverTime > 0 ? serverTime : Date.now());
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedData;
    };

    if (cachedData) {
        fetchLatest().catch(() => null);
        return cachedData;
    }

    return (await fetchLatest()) || { data: [], total: 0 };
});
export const getCachedProductUsed = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const productUsedMap = getCleanedDailyMap("productUsed");
    const cachedItem = productUsedMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = getOrderCacheVersion(dataset);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/products/used", { params: { start_date: startDate, end_date: endDate }
                });
                const result = res.data?.data || [];
                const currentMap = getCleanedDailyMap("productUsed");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("productUsed", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || [];
});
export const getCachedOmsetItem = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const omsetItemMap = getCleanedDailyMap("omsetItem");
    const cachedItem = omsetItemMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = getOrderCacheVersion(dataset);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/orders/revenue", { params: { start_date: startDate, end_date: endDate }
                });
                const result = res.data?.data || [];
                const currentMap = getCleanedDailyMap("omsetItem");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("omsetItem", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || [];
});
export const getCachedStatistics = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const statisticMap = getCleanedDailyMap("statistic");
    const cachedItem = statisticMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, paymentTime);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/reports/statistics", { params: { start_date: startDate, end_date: endDate }
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("statistic");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("statistic", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return cacheFallback(err);
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const getCachedExpenditureCategories = withCacheScope(async (cache, onUpdate) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cachedItem = getStorage("expenditureCategories", null);
    const hasCache = Array.isArray(cachedItem?.data);

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const serverTime = dataset.finance_updated_at || 0;
        const expired = Date.now() - (cachedItem?.fetchedAt || 0) >= 5 * 60 * 1000;

        if (!hasCache || isCacheOutdated(cachedItem.updatedAt, serverTime) || expired) {
            try {
                const res = await getSharedResponse("/finance/expenditure-categories");
                const payload = res.data?.data ?? res.data;
                const result = Array.isArray(payload) ? payload : payload?.expenditure_categories;
                if (res.data?.success === false || !Array.isArray(result)) {
                    throw new Error("Daftar kategori tidak tersedia.");
                }
                setStorage("expenditureCategories", { data: result, updatedAt: serverTime, fetchedAt: Date.now() });
                if (onUpdate) onUpdate(result);
                return result;
            } catch {
                return null;
            }
        }
        return cachedItem.data;
    };

    if (hasCache) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }
    return fetchLatest();
});
export const getCachedFinance = withCacheScope(async (cache, startDate, endDate, onUpdate) => {
    const { setStorage, getSharedResponse, getServerDataset, getCleanedDailyMap } = cache;
    const cacheKey = `${startDate}_${endDate}`;
    const financeMap = getCleanedDailyMap("finance");
    const cachedItem = financeMap[cacheKey];

    const fetchLatest = async () => {
        const dataset = await getServerDataset();
        const orderTime = getOrderCacheVersion(dataset);
        const financeTime = dataset.finance_updated_at || 0;
        const paymentTime = dataset.payments_updated_at || 0;
        const serverTime = Math.max(orderTime, financeTime, paymentTime);

        if (!cachedItem || isCacheOutdated(cachedItem.updatedAt, serverTime)) {
            try {
                const res = await getSharedResponse("/finance", { params: { start_date: startDate, end_date: endDate }
                });
                const result = res.data?.data || {};
                const currentMap = getCleanedDailyMap("finance");
                currentMap[cacheKey] = { data: result, updatedAt: serverTime > 0 ? serverTime : Date.now() };
                setStorage("finance", currentMap);
                if (onUpdate) onUpdate(result);
                return result;
            } catch (err) {
                return null;
            }
        }
        return cachedItem?.data;
    };

    if (cachedItem) {
        fetchLatest().catch(() => null);
        return cachedItem.data;
    }

    return (await fetchLatest()) || {};
});
export const clearAllOrderCaches = () => {
    invalidateRequests(["order_detail"]);
    setStorage("orderDetail", {});
};

export const clearGlobalStocksCache = () => {
    invalidateRequests(['grouped_stock_global_stock']);
    removeStorage('globalStocksByMonth');
};

export const clearUsersCache = () => {
    invalidateRequests(["users", "initials"]);
    removeStorage("users");
    removeStorage("users_time");
    removeStorage("initials");
    removeStorage("initials_time");
};

export const clearMachinesCache = () => {
    invalidateRequests(["machines"]);
    removeStorage("machines");
    removeStorage("machines_time");
};

export const clearLocationsCache = () => {
    invalidateRequests(["locations"]);
    removeStorage("locations");
    removeStorage("locations_time");
};

export const clearFailuresCache = () => {
    invalidateRequests(["failures"]);
    setStorage("failures", {});
};

export const clearProductCache = () => {
    invalidateRequests(["pagination_products", "products_by_category", "product_variants", "product_finishing_prices", "product_laser_conversions", "product_bundles", "search_order_products"]);
    setStorage("paginatedProducts", {});
    setStorage("productsByCategory", {});
    for (const key of ["productVariantsByProduct", "productBundles", "productFinishingPricesByCategory", "productLaserConversionsByCategory", "orderProductSearch"]) removeStorage(key);
};

export const clearFinishingCache = () => {
    invalidateRequests(["finishings", "finishing_by_category", "product_finishing_prices", "product_laser_conversions", "product_bundles"]);
    removeStorage("finishings");
    removeStorage("finishings_time");
    removeStorage("finishings_unit_schema");
    setStorage("finishingsByCategory", {});
    setStorage("productFinishingPricesByCategory", {});
    removeStorage("productLaserConversionsByCategory");
    removeStorage("productBundles");
};

export const clearCategoryCache = () => {
    invalidateRequests(["categories"]);
    removeStorage("categories");
    removeStorage("categories_time");
    clearProductCache();
    clearFinishingCache();
};

export const clearCacheOrderDetail = (orderId) => {
    invalidateRequests(["order_detail"]);
    const orderMap = getStorage("orderDetail", {});
    orderMap[orderId] = null;
    setStorage("orderDetail", orderMap);
};

export const clearOrdersCache = () => {
    invalidateRequests(["get_orders"]);
    removeStorage("orders");
};

export const clearCache = () => {
    clearCategoryCache();
};

export const clearAllCache = () => {
    try {
        return { success: true, cleared: clearStoredCache() };
    } catch {
        return { success: false, cleared: 0 };
    } finally {
        storageScope = null;
        persistentStorageReady = false;
        resetRuntimeCache();
    }
};

// Hanya berjalan saat ada aktivitas; respons API membawa versi tanpa permintaan terpisah.
export const getCachedNotifications = withCacheScope(async (cache, force = false, probe = false) => {
    const { getStorage, setStorage, getSharedResponse, getServerDataset } = cache;
    const cached = getStorage("notifications", null);
    if (!navigator.onLine) {
        if (cached) return cached;
        throw new Error("Tidak ada koneksi untuk memuat notifikasi.");
    }
    let version = notificationVersion();
    if (probe && !force && !notificationVersionIsRecent()) {
        const dataset = await getServerDataset();
        version = Math.max(Number(dataset.notifications_updated_at) || 0, notificationVersion() || 0);
    }
    const expired = Date.now() - getStorage("notifications_fetched", 0) > 300000;
    if (!force && cached && !expired && !isCacheOutdated(getStorage("notifications_time", 0), version || 0)) return cached;
    const requestVersion = requestVersions.get("notifications") || 0;
    const key = JSON.stringify([getRequestScope(), cacheGeneration, requestVersion]);
    if (notificationFetch?.key === key) return notificationFetch.promise;
    // Banyak respons/tab beruntun tidak boleh menumpuk permintaan notifikasi.
    const attemptedAt = getStorage("notifications_attempted", 0);
    if (!force && attemptedAt > 0 && Date.now() - attemptedAt < 5000) return cached;
    setStorage("notifications_attempted", Date.now());
    const promise = (async () => {
        try {
            const session = readCacheSession();
            const expectedStore = session?.store?.store_id || session?.user?.store_id;
            const response = await getSharedResponse("/notifications", { params: { expected_store_id: expectedStore } });
            if (!response.data?.success) throw new Error(response.data?.message || "Gagal memuat notifikasi.");
            if (requestVersion !== (requestVersions.get("notifications") || 0)) {
                const error = new Error("Cache notifikasi berubah."); error.name = "AbortError"; throw error;
            }
            const rawVersion = response.headers?.get?.("X-MGO-Notifications-Version") ?? response.headers?.["x-mgo-notifications-version"];
            const responseVersion = rawVersion != null && Number.isSafeInteger(Number(rawVersion)) ? Number(rawVersion) : (version || 0);
            const result = { ...response.data.data, _fetchedAt: Date.now(), _version: responseVersion };
            setStorage("notifications", result);
            setStorage("notifications_time", responseVersion);
            setStorage("notifications_fetched", result._fetchedAt);
            return result;
        } catch (error) {
            if (error.name === "AbortError") throw error;
            if (cached && !force) return cached;
            throw error;
        }
    })();
    notificationFetch = { key, promise };
    try { return await promise; }
    finally { if (notificationFetch?.promise === promise) notificationFetch = null; }
});

export const clearNotificationsCache = () => {
    invalidateRequests(["notifications"]);
    removeStorage("notifications");
    removeStorage("notifications_time");
    removeStorage("notifications_fetched");
    removeStorage("notifications_attempted");
};

export const updateNotificationReadCache = (summary, id, throughId) => {
    const cached = getStorage("notifications", null);
    requestVersions.set("notifications", (requestVersions.get("notifications") || 0) + 1);
    notificationFetch = null;
    if (!cached) return null;
    // Perubahan lain selama penyimpanan dibaca ulang pada aktivitas berikutnya.
    const expectedUnread = id ? Math.max(0, cached.unread_count - 1) : 0;
    const onlyThisRead = summary.latest_id === cached.latest_id && summary.unread_count === expectedUnread
        && (id || summary.latest_id <= throughId);
    const version = onlyThisRead ? (notificationVersion() ?? getStorage("notifications_time", 0)) : getStorage("notifications_time", 0);
    const result = {
        ...cached, ...summary, _fetchedAt: Date.now(), _version: version,
        items: cached.items.map(row => (id ? row.id === id : row.id <= throughId)
            ? { ...row, read_at: row.read_at || new Date().toISOString() } : row)
    };
    setStorage("notifications", result);
    setStorage("notifications_time", version);
    setStorage("notifications_fetched", result._fetchedAt);
    return result;
};

// Berjalan juga ketika tab Orders tersembunyi, agar pembukaan berikutnya tidak
// memakai daftar/detail sebelum transaksi lokal atau sinyal realtime terakhir.
subscribeOrderChanges(() => {
    invalidateRequests(['get_orders', 'order_detail']);
    clearMyPiutangCaches();
    clearMyUnpickedOrderCaches();
    clearMyMaklunOutCaches();
    for (const key of ['orders', 'orderDetail']) {
        const map = getStorage(key, {});
        let changed = false;
        for (const [id, entry] of Object.entries(map)) {
            if (!entry?.data || typeof entry !== 'object') continue;
            map[id] = { ...entry, updatedAt: -1 };
            changed = true;
        }
        if (changed) setStorage(key, map);
    }
});

export const refreshOrdersDataset = () => invalidateRequests([]);
