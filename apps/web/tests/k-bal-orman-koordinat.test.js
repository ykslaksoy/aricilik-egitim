/* Bal ormanları: göç rotası önerisi koordinatla eşleştirir (ilçe adı yalnız koordinattan çözülmüş ilçe için kullanılır). */
const assert=require('assert'),vm=require('vm'),fs=require('fs'),path=require('path');const W=path.join(__dirname,'..');
const store={};const ls={getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]},key:i=>Object.keys(store)[i],get length(){return Object.keys(store).length}};
const w={localStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){},CustomEvent:function(){},Event:function(){},console,setTimeout(){}};w.window=w;w.self=w;vm.createContext(w);
['demo-data.js','plan-planlayici.js','cicek-veri.js','cicek.js','rota-motoru.js'].forEach(f=>vm.runInContext(fs.readFileSync(path.join(W,f),'utf8'),w));
const E=w.SuperAriRota.balOrmaniEsle;
assert.strictEqual(typeof E,'function');
// gerçek koordinatlar (bal_ormanlari, Adana)
const BO=[
 {id:'1-10145',ad:'ORUÇLU MAHALLESİ',il:'ADANA',ilce:'Feke',koy:null,lat:37.926442,lon:35.70236,kovan_kapasitesi:1200},
 {id:'1-11251',ad:'ZAMBIL',il:'ADANA',ilce:'Aladağ',koy:'Mansurlu mahallesi',lat:37.559626,lon:35.39455,kovan_kapasitesi:350},
 {id:'1-2891',ad:'AŞÇIBEKİRLİ',il:'ADANA',ilce:'Pozantı',koy:null,lat:37.619622,lon:34.957038,kovan_kapasitesi:600},
 {id:'x-1',ad:'BAŞKA İL',il:'MERSİN',ilce:'Feke',koy:null,lat:37.93,lon:35.70,kovan_kapasitesi:100}
];
// 1) ilçe adı eşleşmesi artık koordinatlı kayıtlarda ilçe (koordinattan çözülmüş) üzerinden; başka il karışmaz
let r=E({il:'Adana',ilce:'Feke'},BO);assert.strictEqual(r.id,'1-10145');assert.ok(r._mesafeKm!=null);
// 2) eski veri: ilçe boşsa koordinatlı kayıt ilçe adıyla eşleşmez (uydurma yok)
const eski=BO.map(z=>Object.assign({},z,{ilce:null}));assert.strictEqual(E({il:'Adana',ilce:'Feke'},eski),null);
// 3) aday koordinatı verilirse il genelinde en yakın orman (Haversine)
r=E({il:'Adana',ilce:'Feke',lat:37.56,lon:35.40},BO);assert.strictEqual(r.id,'1-11251');assert.ok(r._mesafeKm<2);
// 4) aday koordinatı uzaktaysa (yarıçap dışı) eşleşme yok
assert.strictEqual(E({il:'Adana',ilce:'Feke',lat:39.5,lon:32.8},BO),null);
// 5) «Merkez» ↔ «<İl> Merkez»
r=E({il:'Artvin',ilce:'Merkez'},[{id:'a',ad:'M',il:'ARTVİN',ilce:'Artvin Merkez',lat:41.18,lon:41.82}]);assert.strictEqual(r.id,'a');
// 6) koordinatsız eski kayıt için il/ilçe adı yedeği
r=E({il:'Adana',ilce:'Feke'},[{id:'k',ad:'K',il:'ADANA',ilce:'Feke',lat:null,lon:null}]);assert.strictEqual(r.id,'k');
// 7) aynı ilçede birden çok orman: merkeze en yakın seçilir
const cok=[{id:'u1',ad:'U1',il:'MUĞLA',ilce:'Milas',lat:37.30,lon:27.78,kovan_kapasitesi:10},{id:'u2',ad:'U2',il:'MUĞLA',ilce:'Milas',lat:37.32,lon:27.80,kovan_kapasitesi:10},{id:'u3',ad:'U3',il:'MUĞLA',ilce:'Milas',lat:37.60,lon:27.95,kovan_kapasitesi:10}];
r=E({il:'Muğla',ilce:'Milas'},cok);assert.ok(['u1','u2'].includes(r.id));
console.log('bal orman koordinat eşleştirme ok');
