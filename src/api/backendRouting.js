// Hanya action yang telah dimigrasikan; mode php tetap memakai API lama.
const expressActions = new Set([
    // Auth
    "login", "desktop_login", "session", "logout", "test_connection",
    // Notification
    "notifications", "read_notification", "notification_realtime",
    // User
    "users", "update_user", "get_initial",
    // Store
    "store_logo", "store", "machines", "create_machine", "update_machine", "delete_machine", "store_names",
    // Setting
    "theme", "app_version",
    // Product
    "search_order_products", "product_finishing_prices", "product_laser_conversions", "product_variants", "product_bundles", "products", "products_by_category", "create_product", "update_product", "delete_product", "update_stock_product", "pagination_products", "finishings", "finishing_by_category", "create_finishing", "update_finishing", "delete_finishing", "update_stock_finishing", "categories",
    // Order
    "update_item", "delete_order_discount", "update_maklun_process", "get_orders", "create_order", "update_order", "history_name_and_nomor", "trigger_order_update", "order_detail", "item_price", "create_order_item", "delete_order_item", "full_price_item", "update_maklun", "update_project", "update_customer_note", "update_detail_note",
    // Payment
    "create_payment", "order_payment",
    // Finance
    "finance", "expenditure_categories", "create_income", "create_expenditure", "create_tf", "delete_tf", "sync_finance",
    // Report
    "report", "transactions_detail", "all_detail_order", "piutang", "transactions_capture", "order_analysis", "omset_item", "product_used", "statistics", "order_archive", "maklun",
    // Meter
    "meter_pakaian", "meter_components", "meter_pelengkap", "meter_finishing_pakaian", "meter_outdoor", "meter_indoor", "meter_jersey", "meter_akrilik", "meter_laser", "meter_sublim", "meter_mercendise_akrilik", "meter_dtf", "meter_cetakan", "meter_bahan_sublim", "meter_finishing_jersey",
    // Failure
    "failure", "failure_reasons", "create_failure", "update_failure_info", "delete_failure",
    // GlobalStock
    "global_stock", "get_store_global_stock", "get_other_store_stock", "deliveries_global_stock", "categories_global_stock", "grouped_stock_global_stock", "global_stocks_by_store", "send_global_stock", "update_daily_global_stock",
    // Location
    "locations", "set_location",
    // Help
    "create_help", "helps",
    // Tutorial
    "tutorials",
    // Dataset
    "check_update_dataset",
]);

export function createApiRouting({serverUrl, expressApiUrl = '', apiBackend = 'php'}) {
    const legacyApiUrl = serverUrl.replace(/\/+$/, '') + '/api/';
    const expressUrl = expressApiUrl.trim().replace(/\/+$/, '') + '/';
    if (!['php', 'express'].includes(apiBackend)) throw new Error('VITE_API_BACKEND harus php atau express.');
    if (apiBackend === 'express' && !expressApiUrl.trim()) throw new Error('Isi VITE_EXPRESS_API_URL untuk menguji Express.');
    return {apiBackend, legacyApiUrl, expressApiUrl: expressUrl, apiUrl: apiBackend === 'express' ? expressUrl : legacyApiUrl};
}

export function resolveApiBase(request, routing) {
    const url = request.url || '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) return request.baseURL;
    const action = request.params?.get?.('action') || request.params?.action || new URL(url, 'http://mgo.invalid').searchParams.get('action');
    return routing.apiBackend === 'express' && expressActions.has(action) ? routing.expressApiUrl : routing.legacyApiUrl;
}
