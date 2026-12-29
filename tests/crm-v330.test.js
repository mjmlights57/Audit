const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('path').join(__dirname,'..',f),'utf8');
test('Stages in both admin screens round trip through CSV',()=>{
 const {normalizeStage}=require('../netlify/functions/_crm-csv');
 for(const file of ['admin.html','admin/index.html']){
  const html=read(file);
  for(const field of ['crmStageFilter','customer_type','default_customer_type']){
   const opts=html.split('"'+field+'"')[1].split('</select>')[0];
   const stages=[...opts.matchAll(/<option value="([^"]+)">([^<]+)/g)].filter(x=>x[1]!=='all');
   assert.equal(stages.length,10);
   for(const [,id,name] of stages){assert.equal(normalizeStage(name),id);assert.equal(normalizeStage(id),id)}
  }
 }
});
test('Customer reload preserves all five tabs, scroll position and document actions',async()=>{
 const nodes={},tabs=['overview','documents','projects','activity','appointments'];
 const node=k=>nodes[k]??={dataset:{},classList:{contains:()=>false,remove(){},toggle(_,on){this.on=on}},querySelector:k=>node(k),addEventListener(){},insertAdjacentHTML(){}};
 const buttons=tabs.map(crmTab=>Object.assign(node(crmTab),{dataset:{crmTab}}));
 const document={querySelector:node,querySelectorAll:k=>k==='[data-crm-tab]'?buttons:[]};
 const window={},detail={customer:{id:'c',display_name:'Test'},proposals:[{id:'p1'},{id:'p2'}],invoices:[{id:'i',legacy_payload:{source:'crm_proposal'}}],reminders:[{id:'r',title:'Call',status:'open'}]};
 vm.runInNewContext(read('admin/business.js').split('  // Static navigation shortcuts')[0]+'window.open=openCustomer;})();',{window,document,sessionStorage:{getItem(){}},fetch:async()=>({ok:true,json:async()=>detail})});
 await window.open('c');
 const drawer=node('#crmDetailPanel');
 for(const tab of tabs){
  drawer.scrollTop=82;drawer.querySelector=()=>node(tab);
  await window.open('c',true);
  assert.equal(drawer.scrollTop,82);
  assert.deepEqual(buttons.filter(x=>x.classList.on).map(x=>x.dataset.crmTab),[tab]);
 }
 const html=node('#crmDetail').innerHTML;
 assert.equal(html.match(/data-doc-op="editP"/g).length,2);
 assert.match(html,/data-doc-op="editI"/);assert.match(html,/data-edit-task="r"/);
});
test('PDF generation for saved proposals and invoices, both brands',async()=>{
 const PDFLib=require('../assets/pdf-lib.min.js'),window={PDFLib},bytes=[];
 const document={addEventListener(){}};
 const source=read('admin/document-generator.js').replace(/  function downloadBytes[^\n]+/,'  function downloadBytes(b){bytes.push(b)}');
 new Function('window','document','bytes',source)(window,document,bytes);
 const docs=window.EWPROS_DOCUMENTS,customer={display_name:'Test Customer'};
 for(const brand of ['EWPros','MJMLight']){
  const items=[{description:'Installation',quantity:1,unit_price:50,line_total:50}];
  const proposal={brand,proposal_number:'P-1',project_title:'Test',line_items:items,total:50};
  await docs.buildProposalPdf(proposal,customer);
  await docs.buildInvoicePdf({proposal,items,total:50,balance_due:50,invoice_number:'I-1'},customer);
 }
 assert.equal(bytes.length,4);
 for(const b of bytes)assert.equal((await PDFLib.PDFDocument.load(b)).getPageCount(),1);
});
test('Task and document saves are scoped to customer and record IDs',async()=>{
 const calls=[];
 const db={from(table){
  const q={};for(const m of ['select','update','eq','insert','delete','neq'])q[m]=(...args)=>{calls.push([table,m,...args]);return q};
  q.single=async()=>({data:{id:'p',customer_brand:'EWPros',customer_id:'c',brand:'EWPros'}});return q;
 },rpc:async(name,args)=>{calls.push([name,args]);return {data:{id:'i'}}}};
 const api={};
 new Function('exports','require',read('netlify/functions/business-action.js'))(api,k=>k==='crypto'?require(k):{json:(status,data)=>({status,data}),requireAdmin:()=>({supabase:db}),parseBody:e=>e.body});
 const run=async body=>{calls.length=0;const r=await api.handler({httpMethod:'POST',body:{customer_id:'c',...body}});assert.equal(r.status,200)};
 await run({action:'update_reminder',id:'r',title:'New',due_at:null,assigned_worker_id:'w'});
 assert.deepEqual(calls.slice(0,3),[['reminders','update',{title:'New',due_at:null,assigned_worker_id:'w'}],['reminders','eq','id','r'],['reminders','eq','customer_id','c']]);
 const fields={proposal_number:'P',project_title:'Job',line_items:[{description:'Lamp',quantity:2,unit_price:40}]};
 await run({...fields,action:'save_proposal'});assert.ok(calls.some(c=>c[0]==='proposals'&&c[1]==='insert'));
 await run({...fields,action:'save_proposal',id:'p'});assert.ok(calls.some(c=>c[0]==='proposals'&&c[1]==='update'));
 await run({...fields,action:'save_invoice_from_proposal',invoice_number:'I',proposal_id:'p',business_line_id:'b'});
 const [name,args]=calls.at(-1);assert.equal(name,'ewpros_crm_invoice');assert.equal(args.p_header.total,80);assert.equal(args.p_id,null);
 await run({action:'delete_crm_invoice',id:'i'});assert.equal(calls[0][1].p_delete,true);
});
