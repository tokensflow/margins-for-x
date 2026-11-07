const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname, '../art.js'),'utf8');
function harness(seed={}){
 const elements=[], images=[], timers=new Map(),idle=new Map(),frames=new Map(),observers=[],resizes=[];let now=0,id=0;
 const storage=new Map(Object.entries(seed));
 class El{
  constructor(tag){this.tag=tag;this.children=[];this.events={};this.style={setProperty(){}};this.dataset={};this.isConnected=true;elements.push(this);}
  append(...xs){this.children.push(...xs)} prepend(x){this.children.unshift(x)} setAttribute(){} add(x){this.children.push(x)}
  addEventListener(k,f){(this.events[k]??=[]).push(f)} emit(k){for(const f of this.events[k]??[])f()}
  getBoundingClientRect(){return {left:500,right:1200}}}
 const body=new El('body'),column=new El('column');column.parentElement=new El('parent');
 const doc={body,documentElement:{clientWidth:1700},hidden:false,events:{},createElement:t=>new El(t),createTextNode:t=>t,getElementById:()=>body,querySelector:()=>column,addEventListener:El.prototype.addEventListener,emit:El.prototype.emit};
 const ctx={document:doc,window:{addEventListener(){},navigation:{addEventListener(){}}},location:{pathname:'/home'},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},performance:{now:()=>now},getComputedStyle:()=>({backgroundColor:'white'}),chrome:{runtime:{getURL:p=>'chrome-extension://test/'+p}},Option:function(text,value){this.text=text;this.value=value},Image:class{constructor(){images.push(this)} decode(){return new Promise((resolve,reject)=>{this.resolve=resolve;this.reject=reject})}},ResizeObserver:class{constructor(fn){this.fn=fn;resizes.push(this)}observe(){}disconnect(){}},MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this)}observe(){}},requestAnimationFrame:fn=>{frames.set(++id,fn);return id},requestIdleCallback:fn=>{idle.set(++id,fn);return id},cancelIdleCallback:i=>idle.delete(i),setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimeout:i=>timers.delete(i),WeakMap,Math};
 vm.runInNewContext(source,ctx);
 const drain=map=>{for(const [k,v] of [...map]){map.delete(k);v()}};
 return {elements,images,timers,idle,frames,observers,resizes,doc,column,storage,setNow:n=>now=n,flushFrames:()=>drain(frames),flushIdle:()=>drain(idle),fireTimer:()=>{const [k,t]=[...timers][0];timers.delete(k);t.fn()},select:elements.find(e=>e.tag==='select'),random:elements.find(e=>e.tag==='button'),auto:elements.find(e=>e.tag==='input')};
}
async function resolveLast(h){h.images.at(-1).resolve();await Promise.resolve();await Promise.resolve();h.flushFrames()}
(async()=>{
 const h=harness();assert.equal(h.images.length,0,'startup waits for idle');h.flushIdle();assert.equal(h.images.length,1,'only selected art loaded');await resolveLast(h);
 assert.equal(h.select.children.length,13);assert.equal(h.timers.size,0,'automatic mode defaults off');
 const before=h.select.value;h.random.emit('click');await resolveLast(h);assert.notEqual(h.select.value,before,'random avoids current art');
 const paneImages=h.elements.filter(e=>e.tag==='img');assert.equal(paneImages[0].src,paneImages[1].src,'both sides commit same image');
 const count=h.images.length;h.doc.emit('pointerdown');h.doc.emit('keydown');h.observers.at(-1).fn();h.flushFrames();assert.equal(h.images.length,count,'ordinary interaction/post mutations load no art');
 const ro=h.resizes[0];ro.fn([{target:h.column,contentRect:{width:700,height:1000}}]);h.flushFrames();ro.fn([{target:h.column,contentRect:{width:700,height:9000}}]);assert.equal(h.frames.size,0,'timeline height change performs no layout work');
 h.auto.checked=true;h.auto.emit('change');assert.equal([...h.timers.values()][0].ms,300000);
 h.setNow(300000);h.doc.emit('pointerdown');h.fireTimer();assert.equal(h.idle.size,0,'auto yields to recent input');assert.equal([...h.timers.values()][0].ms,30000);
 h.setNow(330000);h.doc.hidden=true;h.fireTimer();assert.equal(h.idle.size,0,'hidden tab does not decode');
 h.doc.hidden=false;h.setNow(360000);h.fireTimer();h.flushIdle();assert.equal(h.images.length,count+1);
 const old=paneImages[0].src;h.doc.emit('pointerdown');await resolveLast(h);assert.equal(paneImages[0].src,old,'input during decode cancels automatic commit');
 h.select.value='12';h.select.emit('change');h.flushFrames();assert.equal(h.auto.checked,false);assert.equal(h.timers.size,0);assert.equal(h.storage.get('x-home-refresh:artwork:v2'),'off');
 const legacy=harness({'x-home-refresh:artwork:v1':'4'});legacy.flushIdle();legacy.flushFrames();assert.equal(legacy.images.length,0,'old off preference remains off');assert.equal(legacy.select.value,'12');
 const race=harness();race.flushIdle();const initial=race.images[0];race.select.value='8';race.select.emit('change');await resolveLast(race);initial.resolve();await Promise.resolve();assert.equal(race.select.value,'8','old load cannot overwrite new selection');
 console.log('PASS: 12 artworks; lazy loading; synchronized sides; no immediate repeat; idle/hidden/input guards; no work on timeline-height updates; off preference migration; stale-image race.');
})().catch(e=>{console.error(e);process.exit(1)});
