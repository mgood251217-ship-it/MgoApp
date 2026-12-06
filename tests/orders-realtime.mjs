import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const values = new Map();
globalThis.localStorage = {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key),key:i=>[...values.keys()][i],get length(){return values.size;}};
globalThis.window = new EventTarget();
globalThis.document = new EventTarget();
document.hidden = false;
globalThis.testScope = 'store8';
localStorage.setItem('mgo_session',JSON.stringify({user:{user_id:1,store_id:8},store:{store_id:8},token:'test'}));
const scopeImport = /import \{ notificationScope \} from ['"]\.\/notificationEvents['"];?/;
const moduleFrom = source => import('data:text/javascript,'+encodeURIComponent(source));
const eventSource = (await fs.readFile('src/services/orderEvents.js','utf8')).replace(scopeImport,'const notificationScope = () => globalThis.testScope;');
const events = globalThis.testEvents = await moduleFrom(eventSource);
let total=100, ordersRequests=0;
globalThis.testApi = {defaults:{baseURL:'http://express.test/api/'},get:async(_url,{params})=>{
    if(params.action==='check_update_dataset')return {data:{data:{orders_updated_at:100}}};
    assert.equal(params.action,'get_orders');ordersRequests++;
    assert.equal(params.search,'MILANO');
    return {data:{data:{online:[],offline:[{order_id:10,total}]}}};
}};
let source = await fs.readFile('src/services/apiCache.js','utf8');
source=source.replace(/import \{ subscribeOrderChanges \} from .*?;/,'const { subscribeOrderChanges } = globalThis.testEvents;')
    .replace(/import api, \{ PRODUCT_UNIT_SCHEMA \} from .*?;/,'const api=globalThis.testApi; const PRODUCT_UNIT_SCHEMA=4;')
    .replace(/import \{ notificationVersion, notificationVersionIsRecent \} from .*?;/,'const notificationVersion=()=>0, notificationVersionIsRecent=()=>false;')
    .replace(/import \{ getTodayDate, getSessionIdentity \} from .*?;/,"const getTodayDate=()=> '2026-12-06', getSessionIdentity=s=>JSON.stringify([s?.store?.store_id,s?.user?.user_id]);");
const cache = await moduleFrom(source);
const readOrders=()=>cache.getCachedOrders('2026-12-06','2026-12-06','MILANO',undefined,{waitForFresh:true});
assert.equal((await readOrders()).offline[0].total,100);
await readOrders();assert.equal(ordersRequests,1);
total=200;
events.observeOrderResponse({config:{method:'post',params:{action:'create_payment'},_mgoNotificationScope:'store8'},data:{success:true}});
assert.equal((await readOrders()).offline[0].total,200);assert.equal(ordersRequests,2,'Mutasi harus melewati TTL dataset 3 detik');
events.observeOrderResponse({config:{method:'post',params:{action:'update_project'},_mgoNotificationScope:'store8'},data:{success:false}});
await readOrders();assert.equal(ordersRequests,2,'Mutasi gagal tidak memicu fetch');
assert(values.get('mgo_cache_orders').includes('200'),'Cache order untuk offline/backup tetap tersedia');
let visible=false, refreshes=0;
const stop=events.watchOrderRefresh({scope:'store8',isVisible:()=>visible,refresh:async()=>{refreshes++;}});
events.notifyOrderChanges('store8',8);await sleep(280);assert.equal(refreshes,0);
visible=true;document.dispatchEvent(new Event('visibilitychange'));await sleep(280);assert.equal(refreshes,1);
for(let i=0;i<5;i++)events.notifyOrderChanges('store8',8);
await sleep(280);assert.equal(refreshes,2,'Burst harus digabung');
events.notifyOrderChanges('store8',14);await sleep(280);assert.equal(refreshes,2,'Cabang lain diabaikan');
stop();events.notifyOrderChanges('store8',8);await sleep(280);assert.equal(refreshes,2);
let connections=0,closed=0,notificationChanges=0,orderChanges=0;
const handlers=new Map(), connectionHandlers=new Map();
globalThis.testSdk={createClient:()=>{connections++;return {connection:{on:(name,callback)=>connectionHandlers.set(name,callback)},channels:{get:()=>({on:()=>{},subscribe:(name,callback)=>{handlers.set(name,callback);return Promise.resolve();}})},connect:()=>{},close:()=>{closed++;}};}};
globalThis.testApi.get=async()=>({data:{success:true,data:{enabled:true,channel:'mgo:notifications:8',clientId:'mgo:user:1',token:'test'}}});
source=await fs.readFile('src/services/notificationRealtime.js','utf8');
source=source.replace(/import api from .*?;/,'const api=globalThis.testApi;').replace(scopeImport,'const notificationScope=()=>globalThis.testScope;')
    .replace(/import \{ notifyOrderChanges \} from .*?;/,'const {notifyOrderChanges}=globalThis.testEvents;')
    .replace("await import('@ably/pubsub-device')",'globalThis.testSdk').replace('import.meta.env?.DEV','false');
const realtime=await moduleFrom(source);
const unsubscribe=events.subscribeOrderChanges(()=>orderChanges++);
const close=realtime.startNotificationRealtime({scope:'store8',storeId:8,onChange:()=>notificationChanges++});
await sleep(10);assert.equal(connections,1);assert.equal(handlers.size,2);
const message={id:'a',data:{store_id:8,version:1}};
handlers.get('orders_changed')(message);handlers.get('orders_changed')(message);assert.equal(orderChanges,1);
handlers.get('changed')({...message,id:'b'});assert.equal(notificationChanges,1);assert.equal(orderChanges,1);
handlers.get('orders_changed')({id:'c',data:{store_id:14,version:2}});assert.equal(orderChanges,1);
connectionHandlers.get('connected')();assert.equal(orderChanges,2,'Reconnect harus mengambil perubahan yang terlewat');
globalThis.testScope='store14';handlers.get('orders_changed')({id:'d',data:{store_id:8,version:3}});assert.equal(orderChanges,2);
close();unsubscribe();assert.equal(closed,1);
console.log('PASS: mutasi/payment melewati cache lama, cache offline dipertahankan, hidden tab, debounce, cleanup, satu koneksi Ably, isolasi cabang, deduplikasi dan reconnect.');
