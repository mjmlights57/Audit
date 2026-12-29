(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');
  const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value)||0);
  const num = value => Number(value)||0;
  const fmtDate = value => {
    if (!value) return '—';
    const d = new Date(`${String(value).slice(0,10)}T12:00:00`);
    return Number.isNaN(d.getTime()) ? esc(value) : d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  };
  const state = { lookups:null, dashboard:null, customers:null, projects:null, banking:null, accounting:null, team:null, mileage:null, reports:null, appNotes:null, bankPreview:null, bankFile:null, crmImportPreview:null, crmFile:null, editingRuleId:null };

  async function api(path, options={}) {
    const password = sessionStorage.getItem('ewpros_admin_password') || '';
    const response = await fetch(path,{...options,headers:{'X-Admin-Password':password,'Cache-Control':'no-cache','Content-Type':'application/json',...(options.headers||{})}});
    let body={}; try{body=await response.json();}catch{}
    if(!response.ok){const error=new Error(body.error||`Request failed (${response.status}).`);error.status=response.status;error.setupRequired=body.setupRequired;error.setupFile=body.setupFile;throw error;}
    return body;
  }
  const get = view => api(`/.netlify/functions/business-data?view=${encodeURIComponent(view)}`);
  const action = payload => api('/.netlify/functions/business-action',{method:'POST',body:JSON.stringify(payload)});
  function toast(message){const el=$('#toast');if(!el)return;el.textContent=message;el.classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.add('hidden'),2600);}
  function setupError(error){
    const el=$('#businessSetupNotice'); if(!el)return;
    const setupFile=error.setupFile||'EWPROS-BUSINESS-SYSTEM-SCHEMA.sql';
    el.innerHTML=`<strong>Business database setup needed.</strong> ${esc(error.message)} <div style="margin-top:7px">Run <code>${esc(setupFile)}</code> in Supabase SQL Editor.</div>`;
    el.className='setup-card';
  }
  function clearSetup(){const el=$('#businessSetupNotice');if(el){el.className='alert hidden';el.textContent='';}}

  function formData(form){
    const out=Object.fromEntries(new FormData(form).entries());
    for(const box of form.querySelectorAll('input[type="checkbox"]')) out[box.name]=box.checked;
    return out;
  }
  const option = (value,label,selected='') => `<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`;
  function fillSelect(select, rows, labelFn, preserveBlank=true){
    if(!select)return;
    const current=select.value;
    const first = preserveBlank && select.querySelector('option[value=""]') ? select.querySelector('option[value=""]').outerHTML : '';
    select.innerHTML = first + rows.map(row=>option(row.id,labelFn(row),current)).join('');
  }
  const stages={"awaiting_assessment": "Awaiting Assessment", "awaiting_proposal_submission": "Awaiting Proposal Submission", "awaiting_customer_approval": "Awaiting Customer Approval", "awaiting_pre_approval_letter": "Awaiting Pre Approval Letter", "awaiting_materials": "Awaiting Materials", "awaiting_installation": "Awaiting Installation", "awaiting_final_inspection": "Awaiting Final Inspection", "awaiting_payment": "Awaiting Payment", "project_is_completed": "Project is Completed", "inactive": "Inactive"};
  function choices(rows,current){
    const codes=['bge','pepco','ewpros_electrical','strikecheck_referrals'];
    return rows.filter(r=>codes.includes(r.code)||r.id===current).sort((a,b)=>codes.indexOf(a.code)-codes.indexOf(b.code));
  }
  function isUtilityBusinessLine(id){
    const line=(state.lookups?.businessLines||[]).find(item=>String(item.id)===String(id));
    return ['bge','pepco'].includes(line?.code)||line?.code==='utility_programs'||String(line?.name||'').toLowerCase()==='utility programs';
  }
  function syncUtilityCustomerFields(form){
    if(!form)return;
    const lineId=form.elements?.primary_business_line_id?.value||'';
    const group=form.querySelector('[data-utility-customer-fields]');
    if(group)group.classList.toggle('hidden',!isUtilityBusinessLine(lineId));
  }
  function populateCrmAssignedFilter(){
    const select=$('#crmAssignedFilter'); if(!select||!state.lookups)return;
    const current=select.value;
    select.innerHTML='<option value="">Assigned To: All</option>'+(state.lookups.workers||[]).map(w=>option(w.id,`${w.first_name} ${w.last_name}`,current)).join('');
    if(current&&[...select.options].some(o=>o.value===current))select.value=current;
  }
  function populateLookups(){
    if(!state.lookups)return;
    $$('[data-business-options="business-lines"]').forEach(s=>fillSelect(s,choices(state.lookups.businessLines),r=>r.name,true));
    $$('[data-business-options="categories"]').forEach(s=>fillSelect(s,state.lookups.categories,r=>r.name,true));
    $$('[data-business-options="customers"]').forEach(s=>fillSelect(s,state.lookups.customers,r=>r.display_name,true));
    $$('[data-business-options="projects"]').forEach(s=>fillSelect(s,state.lookups.projects,r=>r.name,true));
    $$('[data-business-options="workers"]').forEach(s=>fillSelect(s,state.lookups.workers,r=>`${r.first_name} ${r.last_name}`,true));
    $$('[data-business-options="vendors"]').forEach(s=>fillSelect(s,state.lookups.vendors,r=>r.name,true));
    $$('[data-business-options="financial-accounts"]').forEach(s=>fillSelect(s,state.lookups.accounts,r=>`${r.name}${r.last4?` ••••${r.last4}`:''}`,true));
    fillSelect($('#bankImportAccount'),state.lookups.accounts,r=>`${r.name}${r.last4?` ••••${r.last4}`:''}`,false);
    fillSelect($('#bankImportBusinessLine'),choices(state.lookups.businessLines),r=>r.name,true);
    fillSelect($('#reportBusinessLine'),choices(state.lookups.businessLines),r=>r.name,true);
    fillSelect($('#crmLineFilter'),choices(state.lookups.businessLines),r=>r.name,true);
    populateCrmAssignedFilter();
    syncUtilityCustomerFields($('#customerForm'));
    fillSelect($('#timeWorker'),state.lookups.workers,r=>`${r.first_name} ${r.last_name}`,false);
    fillSelect($('#timeProject'),state.lookups.projects,r=>r.name,true);
    fillSelect($('#timeBusinessLine'),choices(state.lookups.businessLines),r=>r.name,false);
  }
  async function loadLookups(force=false){
    if(state.lookups&&!force)return state.lookups;
    const data=await get('lookups'); state.lookups=data; clearSetup(); populateLookups(); return data;
  }
  function metric(label,value){return `<div class="metric"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;}
  function status(value){const v=String(value||'').toLowerCase();return `<span class="tag ${esc(v)}">${esc(value||'—')}</span>`;}
  const crmStageLabel=value=>stages[value]||({prospect:'Prospects',customer:'Customers',follow_up:'Follow-up',inactive:'Inactive'}[value]||value||'—');
  function table(headers,rows,empty='No records yet.'){
    if(!rows.length)return `<div class="empty">${esc(empty)}</div>`;
    return `<table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  }
  function askConfirmation({title='Confirm action',message='',confirmLabel='Confirm',danger=true,requireText=''}={}){
    return new Promise(resolve=>{
      const previous=document.querySelector('.business-confirm-overlay'); if(previous) previous.remove();
      const overlay=document.createElement('div'); overlay.className='business-confirm-overlay';
      const typedField=requireText?`<label class="field" for="businessConfirmTyped">Type <strong>${esc(requireText)}</strong> to permanently delete this project<input id="businessConfirmTyped" type="text" autocomplete="off" spellcheck="false" aria-label="Type ${esc(requireText)} to confirm"></label>`:'';
      overlay.innerHTML=`<div class="business-confirm-card" role="dialog" aria-modal="true" aria-labelledby="businessConfirmTitle"><h3 id="businessConfirmTitle">${esc(title)}</h3><p>${esc(message)}</p>${typedField}<div class="business-confirm-actions"><button type="button" class="button secondary" data-confirm-cancel>Cancel</button><button type="button" class="button ${danger?'warn':'primary'}" data-confirm-accept ${requireText?'disabled':''}>${esc(confirmLabel)}</button></div></div>`;
      const finish=value=>{document.removeEventListener('keydown',onKey);overlay.remove();resolve(value);};
      const onKey=e=>{if(e.key==='Escape')finish(false);};
      const confirmButton=overlay.querySelector('[data-confirm-accept]');
      const input=overlay.querySelector('#businessConfirmTyped');
      if(input) input.addEventListener('input',()=>{confirmButton.disabled=input.value!==requireText;});
      overlay.querySelector('[data-confirm-cancel]').addEventListener('click',()=>finish(false));
      confirmButton.addEventListener('click',()=>{if(!confirmButton.disabled)finish(true);});
      overlay.addEventListener('click',e=>{if(e.target===overlay)finish(false);});
      document.addEventListener('keydown',onKey); document.body.appendChild(overlay);
      (input||confirmButton).focus();
    });
  }
  async function confirmedAction(message,payload,onDone,options={}){
    const ok=await askConfirmation({title:options.title||'Confirm deletion',message,confirmLabel:options.confirmLabel||'Delete',danger:options.danger!==false,requireText:options.requireText||''});
    if(!ok)return;
    try{const result=await action(payload);const mode=result?.data?.mode;toast(options.successMessage||(mode==='archived'?'Archived':mode==='restored'?'Restored':mode==='deactivated'?'Deactivated':mode==='voided'?'Voided':'Deleted'));if(onDone)await onDone(result);}catch(err){alert(err.message);}
  }

  async function loadDashboard(){
    const data=await get('dashboard'); state.dashboard=data;
    const m=data.metrics;
    $('#businessMetricCards').innerHTML=[metric('Income YTD',money(m.income)),metric('Expenses YTD',money(m.expenses)),metric('Net profit',money(m.netProfit)),metric('Accounts receivable',money(m.outstanding)),metric('Pending bank review',m.pendingBank),metric('Open reminders',m.openReminders)].join('');
    $('#businessLineSummary').innerHTML=table(['Business line','Income','Expenses','Net profit'],data.byLine.map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td>${money(r.income)}</td><td>${money(r.expenses)}</td><td class="${r.profit>=0?'money-positive':'money-negative'}">${money(r.profit)}</td></tr>`),'No business-line activity recorded yet.');
    $('#businessCashBalances').innerHTML=data.cashBalances.length?data.cashBalances.map(r=>`<div class="mini-list-item"><span>${esc(r.name)}</span><strong>${money(r.balance)}</strong></div>`).join(''):'<div class="empty">Add a bank account to begin.</div>';
    $('#businessRecentBank').innerHTML=table(['Date','Description','Amount','Status'],data.bankTransactions.map(r=>`<tr><td>${fmtDate(r.transaction_date)}</td><td>${esc(r.description)}</td><td class="${num(r.amount)>=0?'money-positive':'money-negative'}">${money(r.amount)}</td><td>${status(r.review_status)}</td></tr>`));
    const openInvoices=data.invoices.filter(i=>!['paid','void'].includes(i.status)&&num(i.balance_due));
    $('#businessOutstandingInvoices').innerHTML=table(['Invoice','Customer','Date','Balance'],openInvoices.map(i=>`<tr><td><strong>${esc(i.invoice_number)}</strong></td><td>${esc(i.customer||'')}</td><td>${fmtDate(i.invoice_date)}</td><td class="money-neutral">${money(i.balance_due)}</td></tr>`),'No outstanding invoices.');
    $('#businessProjectProfitability').innerHTML=table(['Project','Revenue','Cost','Profit'],data.profitability.map(p=>`<tr><td>${esc(p.project_name)}</td><td>${money(p.cash_revenue)}</td><td>${money(p.totalCost)}</td><td class="${p.profit>=0?'money-positive':'money-negative'}">${money(p.profit)}</td></tr>`),'No project-cost data yet.');
    $('#businessReminders').innerHTML=data.reminders.length?data.reminders.map(r=>`<div class="detail-item"><strong>${esc(r.title)}</strong><div class="muted-cell">${r.due_at?new Date(r.due_at).toLocaleString():'No due date'}</div></div>`).join(''):'<div class="empty">No open reminders.</div>';
    const max=Math.max(1,...data.trends.map(t=>num(t.revenue)));
    $('#businessRevenueTrend').innerHTML=data.trends.length?data.trends.map(t=>`<div class="trend-item"><div class="trend-column" style="height:${Math.max(3,(num(t.revenue)/max)*115)}px"></div><strong>${money(t.revenue)}</strong><span>${esc(t.month)}</span></div>`).join(''):'<div class="empty">Revenue trend will appear after transactions are posted.</div>';
  }

  function renderCustomerList(){
    const q=($('#crmSearch')?.value||'').toLowerCase().trim();
    const stage=$('#crmStageFilter')?.value||'all';
    const line=$('#crmLineFilter')?.value||'';
    const assigned=$('#crmAssignedFilter')?.value||'';
    const allRows=state.customers?.customers||[];
    const stageUniverse=stage==='inactive'?allRows.filter(c=>c.customer_type==='inactive'):stage==='all'?allRows.filter(c=>c.customer_type!=='inactive'):allRows.filter(c=>c.customer_type===stage);
    const rows=stageUniverse.filter(c=>{
      const search=!q||[c.display_name,c.company_name,c.contact_name,c.phone,c.email,c.latest_comment,c.notes,c.next_action,c.service_address,c.city,c.state_code,c.zipcode,c.utility,c.utility_account_number,c.business_type].join(' ').toLowerCase().includes(q);
      const assigneeMatch=!assigned||(c.open_assignee_ids||[]).includes(assigned);
      return search&&(!line||c.primary_business_line_id===line)&&assigneeMatch;
    }).sort((a,b)=>{
      const ad=a.due_date?new Date(a.due_date).getTime():Number.POSITIVE_INFINITY;
      const bd=b.due_date?new Date(b.due_date).getTime():Number.POSITIVE_INFINITY;
      return ad-bd||String(a.display_name||'').localeCompare(String(b.display_name||''));
    });
    const lineMap=mapBy(state.lookups?.businessLines||[]);
    const count=$('#crmListCount'); if(count)count.textContent=`${rows.length} of ${stageUniverse.length}`;
    $('#crmCustomerTable').innerHTML=table(['Customer','Stage','Next Action','Due Date','Business line','Title','Notes',''],rows.map(c=>{
      const initial=esc((c.display_name||'?').trim().slice(0,1).toUpperCase());
      const titlePrimary=c.contact_name||'—';
      const titleSecondary=c.phone||c.email||'';
      const notes=(c.latest_comment||c.notes||'').trim();
      const noteTitle=c.latest_comment_at?`${notes} · ${new Date(c.latest_comment_at).toLocaleString()}`:notes;
      const nextAction=c.next_action?`<div>${esc(c.next_action)}</div>${c.next_action_assigned_to?`<div class="muted-cell">Assigned to ${esc(c.next_action_assigned_to)}</div>`:''}`:'—';
      return `<tr class="customer-row" data-customer-id="${c.id}"><td><div class="crm-name-cell"><span class="crm-avatar">${initial}</span><span class="crm-name-text"><strong>${esc(c.display_name)}</strong>${c.company_name&&c.company_name!==c.display_name?`<span class="muted-cell">${esc(c.company_name)}</span>`:''}</span></div></td><td>${status(crmStageLabel(c.customer_type))}</td><td>${nextAction}</td><td>${c.due_date?fmtDate(c.due_date):'—'}</td><td>${esc(lineMap.get(c.primary_business_line_id)?.name||'—')}</td><td><div class="crm-contact-line">${esc(titlePrimary)}${titleSecondary?`<div class="muted-cell">${esc(titleSecondary)}</div>`:''}</div></td><td><div class="crm-notes-cell" title="${esc(noteTitle)}">${esc(notes||'—')}</div></td><td class="crm-chevron">›</td></tr>`;
    }),'No customers match this view.');
    $$('.customer-row').forEach(row=>row.addEventListener('click',()=>openCustomer(row.dataset.customerId)));
  }
  async function loadCustomers(){state.customers=await get('customers');renderCustomerList();}
  let requestNumber=0;
  async function openCustomer(id,refresh=false){
    const drawer=$('#crmDetailPanel');
    const stillHere=()=>drawer.dataset.customer===id&&!drawer.classList.contains('hidden');
    if(refresh&&!stillHere())return;
    const ticket=++requestNumber;
    const data=await api(`/.netlify/functions/business-data?view=customers&id=${encodeURIComponent(id)}`); const c=data.customer;
    if(ticket!==requestNumber||refresh&&!stillHere())return;
    const tab=refresh?drawer.querySelector('[data-crm-tab].active')?.dataset.crmTab:'overview';
    const scroll=refresh?drawer.scrollTop:0;
    drawer.dataset.customer=id;
    const transactions=data.transactions||[], invoices=data.invoices||[], notes=data.notes||[], reminders=data.reminders||[], appointments=data.appointments||[], proposals=data.proposals||[], documents=data.documents||[];
    const revenue=transactions.filter(t=>['income','customer_payment'].includes(t.transaction_type)&&!t.personal).reduce((a,t)=>a+num(t.amount),0);
    const cost=transactions.filter(t=>['expense','vendor_payment'].includes(t.transaction_type)&&!t.personal).reduce((a,t)=>a+num(t.amount),0);
    const outstanding=invoices.reduce((a,i)=>a+num(i.balance_due),0);
    const lines=state.lookups?.businessLines||[], workers=state.lookups?.workers||[];
    const customerProjects=(data.projects||[]).slice().sort((a,b)=>{
      const ad=a.end_date||'9999-12-31', bd=b.end_date||'9999-12-31';
      return ad.localeCompare(bd)||String(a.name||'').localeCompare(String(b.name||''));
    });
    const lineMap=mapBy(lines);
    const lineOptions=choices(lines,c.primary_business_line_id).map(l=>option(l.id,l.name,c.primary_business_line_id)).join('');
    const projectOptions=customerProjects.map(p=>option(p.id,p.name,'')).join('');
    const workerOptions=workers.map(w=>option(w.id,`${w.first_name} ${w.last_name}`,'')).join('');
    const today=new Date().toISOString().slice(0,10);
    const upcoming=appointments.filter(a=>a.appointment_status!=='cancelled'&&a.source_active&&String(a.scheduledDate||'')>=today).sort((a,b)=>String(a.scheduledDate||'').localeCompare(String(b.scheduledDate||'')))[0];
    const openReminders=reminders.filter(r=>r.status==='open');
    const appointmentRows=appointments.map(a=>`<tr><td>${fmtDate(a.scheduledDate)}</td><td><strong>${esc(a.appointment_type||a.source_payload?.appointment_type||'Appointment')}</strong><div class="muted-cell">${esc(a.scheduledTime||'Time not set')}${a.endTime?` – ${esc(a.endTime)}`:''}</div></td><td>${esc(a.assignedWorker||'Unassigned')}</td><td>${status(a.crmStatus||a.appointment_status)}</td><td><span class="crm-source-pill">${esc(a.source_system==='crm'?'CRM':'Legacy')}</span></td><td>${a.appointment_status!=='cancelled'&&a.source_active?`<button class="button micro warn" data-cancel-appointment="${a.id}">Cancel</button>`:'—'}</td></tr>`);
    const projectRows=customerProjects.map(p=>`<div class="crm-mini-item"><strong>${esc(p.name)}</strong><div class="muted-cell">${esc(p.businessLine||'')} · ${esc(p.status)}${p.end_date?` · due ${fmtDate(p.end_date)}`:''}${p.project_number?` · ${esc(p.project_number)}`:''}</div></div>`).join('');
    const docButton=(op,row,label)=>`<button type="button" class="button micro ${op.startsWith('delete')?'ghost-warn':'secondary'}" data-doc-op="${op}" data-row="${esc(row.id)}">${label}</button>`;
    const proposalRows=proposals.map(p=>`<div class="crm-mini-item"><strong>${esc(p.proposal_number)} · ${esc(p.project_title)}</strong><div class="muted-cell">${fmtDate(p.proposal_date)} · ${money(p.total)}</div><div class="doc-tools">${docButton('editP',p,'Edit')}${docButton('pdfP',p,'PDF')}${docButton('createI',p,'+ Invoice')}${docButton('deleteP',p,'Delete')}</div></div>`).join('');
    const invoiceRows=invoices.map(i=>{
      const meta=i.legacy_payload||{},locked=num(i.amount_paid)>0||['paid','partial','void'].includes(i.status);
      return `<div class="crm-mini-item"><strong>${esc(i.invoice_number)} · ${esc(meta.project_title)}</strong>
        <div class="muted-cell">${fmtDate(i.invoice_date)} · ${money(i.total)} · ${esc(i.status)} · balance ${money(i.balance_due)}</div>
        ${meta.source==='crm_proposal'?`<small>Proposal ${esc(meta.proposal_number)}</small><div class="doc-tools">${locked?'Payment recorded':docButton('editI',i,'Edit')}${docButton('pdfI',i,'PDF')}${locked?'':docButton('deleteI',i,'Delete')}</div>`:''}</div>`;
    }).join('');
    const orderedReminders=reminders.slice().sort((a,b)=>{
      if(a.status!==b.status)return a.status==='open'?-1:b.status==='open'?1:0;
      const ad=a.due_at?new Date(a.due_at).getTime():Number.POSITIVE_INFINITY, bd=b.due_at?new Date(b.due_at).getTime():Number.POSITIVE_INFINITY;
      return ad-bd;
    });
    const reminderRows=orderedReminders.map(r=>`<div class="crm-task-row ${r.status==='completed'?'task-done':''}"><label class="crm-task-check"><input type="checkbox" data-toggle-reminder="${r.id}" ${r.status==='completed'?'checked':''}><span></span></label><div class="crm-task-content"><strong>${esc(r.title)}</strong><div class="muted-cell">${r.due_at?new Date(r.due_at).toLocaleString():'No due date'}</div><div class="crm-task-assignee"><span>Assigned to</span><select data-task-assignee="${r.id}" aria-label="Assigned to">${option('','Unassigned',r.assigned_worker_id||'')}${workers.map(w=>option(w.id,`${w.first_name} ${w.last_name}`,r.assigned_worker_id||'')).join('')}</select></div><button type="button" class="button secondary micro" data-edit-task="${r.id}">Edit task</button></div><button class="button micro ghost-warn" type="button" data-delete-reminder="${r.id}">Delete</button></div>`).join('');
    const latestComment=notes[0]||null;
    const noteRows=notes.slice(0,8).map(n=>`<div class="crm-mini-item" data-note-item="${n.id}"><div data-note-display="${n.id}">${esc(n.note)}</div><div class="muted-cell">${new Date(n.created_at).toLocaleString()}</div><div class="inline-actions" style="margin-top:6px"><button class="button micro secondary" type="button" data-edit-note="${n.id}">Edit</button><button class="button micro warn" type="button" data-delete-note="${n.id}">Delete</button></div><form class="quick-entry hidden" data-note-edit-form="${n.id}" style="margin-top:8px"><input name="note" value="${esc(n.note)}" required><button class="button micro primary" type="submit">Save</button><button class="button micro secondary" type="button" data-cancel-note-edit="${n.id}">Cancel</button></form></div>`).join('');
    const documentRows=documents.map(d=>`<div class="crm-document-row"><div><strong>${esc(d.title)}</strong><div class="muted-cell">${esc(d.provider||'Other')}${d.notes?` · ${esc(d.notes)}`:''} · ${new Date(d.created_at).toLocaleDateString()}</div></div><div class="inline-actions"><a class="button micro secondary button-link" href="${esc(d.document_url)}" target="_blank" rel="noopener noreferrer">Open</a><button class="button micro warn" type="button" data-delete-document="${d.id}">Remove</button></div></div>`).join('');
    const transactionRows=transactions.slice(0,50).map(t=>`<tr><td>${fmtDate(t.transaction_date)}</td><td>${esc(t.transaction_type)}</td><td>${esc(t.description||'')}</td><td>${money(t.amount)}</td></tr>`);
    const panel=$('#crmDetailPanel'); panel.classList.remove('hidden');
    $('#crmDetail').innerHTML=`<div class="crm-drawer-inner">
      <div class="crm-drawer-head">
        <div class="crm-drawer-topline"><div class="crm-drawer-title"><span class="crm-avatar">${esc((c.display_name||'?').trim().slice(0,1).toUpperCase())}</span><div><h2>${esc(c.display_name)}</h2><div class="muted-cell">${esc(lineMap.get(c.primary_business_line_id)?.name||'No business line')} · ${esc(crmStageLabel(c.customer_type))}</div></div></div><button id="crmCloseDetail" class="crm-icon-button" type="button" aria-label="Close customer">×</button></div>
        <div class="crm-drawer-actions"><button class="button primary" type="button" data-crm-open="appointment">Schedule</button><button class="button secondary" type="button" data-crm-open="project">New project</button><button class="button secondary" type="button" data-create-proposal>Proposal</button><button class="button secondary" type="button" data-create-invoice>Invoice</button><button class="button secondary" type="button" data-crm-open="edit">Edit</button></div>
      </div>
      <div class="crm-contact-strip">
        <div class="crm-contact-item"><span class="crm-contact-label">Title</span><div class="crm-contact-value">${esc(c.contact_name||'—')}</div></div>
        <div class="crm-contact-item"><span class="crm-contact-label">Phone / Email</span><div class="crm-contact-value">${esc(c.phone||c.email||'—')}</div></div>
        <div class="crm-contact-item"><span class="crm-contact-label">Service address</span><div class="crm-contact-value">${esc(c.service_address||'—')}</div></div>
        <div class="crm-contact-item crm-requirements-item"><span class="crm-contact-label">Customer Notes &amp; Requirements</span><div class="crm-contact-value crm-contact-notes" title="${esc(c.notes||'')}">${esc(c.notes||'—')}</div></div>
      </div>
      <div class="crm-summary-strip"><div class="crm-summary-item"><strong>${money(revenue)}</strong><span>Revenue</span></div><div class="crm-summary-item"><strong>${money(outstanding)}</strong><span>Open invoices</span></div><div class="crm-summary-item"><strong class="${revenue-cost>=0?'money-positive':'money-negative'}">${money(revenue-cost)}</strong><span>Recorded profit</span></div></div>
      <nav class="crm-detail-tabs" aria-label="Customer detail sections"><button class="crm-detail-tab active" type="button" data-crm-tab="overview">Overview</button><button class="crm-detail-tab" type="button" data-crm-tab="appointments">Appointments</button><button class="crm-detail-tab" type="button" data-crm-tab="documents">Documents</button><button class="crm-detail-tab" type="button" data-crm-tab="projects">Projects</button><button class="crm-detail-tab" type="button" data-crm-tab="activity">Activity</button></nav>

      <div class="crm-tab-panel" data-crm-panel="overview">
        <div id="crmEditComposer" class="crm-composer hidden"><div class="crm-composer-title"><h3>Edit customer</h3><button class="crm-icon-button" type="button" data-crm-hide-composer="crmEditComposer">×</button></div><form id="customerEditQuick" class="business-form form-grid">
          <label>Name / company<input name="display_name" value="${esc(c.display_name||'')}" required></label><label>EWP/MJM Customer<select name="customer_brand" required>${option('EWPros','EWPros',c.customer_brand)}${option('MJMLight','MJMLight',c.customer_brand)}</select></label><label>Stage<select name="customer_type">${stages[c.customer_type]?'':option(c.customer_type,crmStageLabel(c.customer_type)+' (previous stage)',c.customer_type)}${Object.entries(stages).map(([k,v])=>option(k,v,c.customer_type)).join('')}</select></label><label>Primary business line<select name="primary_business_line_id">${lineOptions}</select></label>
          <label>Company name<input name="company_name" value="${esc(c.company_name||'')}"></label><label>Title<input name="contact_name" value="${esc(c.contact_name||'')}"></label><label>Phone<input name="phone" value="${esc(c.phone||'')}"></label><label>Email<input name="email" type="email" value="${esc(c.email||'')}"></label>
          <div class="utility-customer-fields span-all hidden" data-utility-customer-fields><label>Utility<input name="utility" value="${esc(c.utility||'')}" placeholder="PEPCO, BGE, etc."></label><label>Account #<input name="utility_account_number" value="${esc(c.utility_account_number||'')}"></label><label>Business Type<input name="business_type" value="${esc(c.business_type||'')}" placeholder="Office, retail, warehouse…"></label></div>
          <label class="span-2">Service address<input name="service_address" value="${esc(c.service_address||'')}"></label><label>City<input name="city" value="${esc(c.city||'')}"></label><label>State<input name="state_code" maxlength="2" value="${esc(c.state_code||'')}"></label><label>ZIP<input name="zipcode" value="${esc(c.zipcode||'')}"></label>
          <label class="span-all">Customer Notes &amp; Requirements<textarea name="notes" rows="4">${esc(c.notes||'')}</textarea></label>
          <div class="form-actions span-all"><button class="button primary" type="submit">Save changes</button><button class="button warn crm-destructive" type="button" data-delete-customer="${c.id}">Delete / Archive</button></div></form></div>
        <div class="crm-overview-grid">
          <div class="crm-info-card"><h4>Customer</h4><div class="crm-info-row"><span>Stage</span><strong>${esc(crmStageLabel(c.customer_type))}</strong></div><div class="crm-info-row"><span>EWP/MJM Customer</span><strong>${esc(c.customer_brand||'—')}</strong></div><div class="crm-info-row"><span>Business line</span><strong>${esc(lineMap.get(c.primary_business_line_id)?.name||'—')}</strong></div><div class="crm-info-row"><span>Source</span><strong>${esc(c.source||'manual')}</strong></div></div>
          <div class="crm-info-card"><h4>Next appointment</h4>${upcoming?`<strong>${fmtDate(upcoming.scheduledDate)}</strong><div class="muted-cell">${esc(upcoming.appointment_type||'Appointment')} · ${esc(upcoming.assignedWorker||'Unassigned')}</div>`:'<div class="crm-empty-small">No upcoming appointment.</div>'}</div>
          <div class="crm-info-card"><h4>Open follow-ups</h4>${openReminders.length?`<strong>${openReminders.length}</strong><div class="muted-cell">${esc(openReminders[0].title)}${openReminders[0].due_at?` · ${new Date(openReminders[0].due_at).toLocaleDateString()}`:''}</div>`:'<div class="crm-empty-small">No open reminders.</div>'}</div>
          <div class="crm-info-card"><h4>Projects & invoices</h4><div class="crm-info-row"><span>Projects</span><strong>${customerProjects.length}</strong></div><div class="crm-info-row"><span>Invoices</span><strong>${invoices.length}</strong></div><div class="crm-info-row"><span>Balance due</span><strong>${money(outstanding)}</strong></div></div>
        </div>
        <div class="crm-section crm-latest-only" style="margin-top:12px"><div class="crm-section-head"><h3>Latest Comment</h3></div><div class="crm-section-body">${latestComment?`<div class="crm-latest-comment clean"><div>${esc(latestComment.note)}</div><div class="muted-cell">${new Date(latestComment.created_at).toLocaleString()}</div></div>`:'<div class="crm-empty-small">No customer comments yet.</div>'}</div></div>
      </div>

      <div class="crm-tab-panel hidden" data-crm-panel="appointments">
        <div id="crmAppointmentComposer" class="crm-composer hidden"><div class="crm-composer-title"><h3>Schedule appointment</h3><button class="crm-icon-button" type="button" data-crm-hide-composer="crmAppointmentComposer">×</button></div><form id="customerAppointmentQuick" class="business-form form-grid">
          <label>Appointment type<select name="appointment_type"><option>Energy Audit</option><option>Site Inspection</option><option>Follow-up Visit</option><option>Installation</option><option>Post-Inspection</option><option>Other</option></select></label><label>Project<select name="project_id"><option value="">No project yet</option>${projectOptions}</select></label><label>Business line<select name="business_line_id" required>${lineOptions}</select></label>
          <label>Date<input name="scheduled_date" type="date" required></label><label>Start time<input name="scheduled_time" type="time"></label><label>End time<input name="end_time" type="time"></label><label>Utility<select name="utility"><option value="">Not applicable</option><option value="PEPCO">PEPCO</option><option value="BGE">BGE</option></select></label><label>Utility account #<input name="account_number"></label><label>Assign worker / auditor<select name="assigned_worker_id"><option value="">Unassigned</option>${workerOptions}</select></label>
          <label class="span-2">Service address<input name="service_address" value="${esc(c.service_address||'')}"></label><label class="checkline"><input name="auditor_visible" type="checkbox" checked> Show in Auditor Wizard</label><label class="span-all">Appointment notes<textarea name="appointment_notes" rows="2"></textarea></label><div class="form-actions span-all"><button class="button primary" type="submit">Schedule appointment</button></div>
        </form></div>
        <div class="crm-section"><div class="crm-section-head"><h3>Appointments</h3><button class="button secondary micro" type="button" data-crm-open="appointment">+ Schedule</button></div><div class="crm-section-body crm-drawer-table">${table(['Date','Appointment','Assigned','Status','Source',''],appointmentRows,'No appointments yet.')}</div></div>
      </div>

      <div class="crm-tab-panel hidden" data-crm-panel="documents">
        <section class="crm-section"><div class="crm-section-head"><h3>Proposals</h3><button class="button secondary micro" type="button" data-new-proposal>+ Proposal</button></div>
        <div class="crm-section-body crm-mini-list">${proposalRows||'No proposals yet.'}</div></section>
        <section class="crm-section"><div class="crm-section-head"><h3>Invoices</h3></div><div class="crm-section-body crm-mini-list">${invoiceRows||'Choose + Invoice on a saved proposal.'}</div></section>
        <div class="crm-section crm-documents-section"><div class="crm-section-head"><div><h3>Documents</h3><span class="crm-section-subtitle">Link files stored in Google Drive, Dropbox, OneDrive, or another online storage service.</span></div></div><div class="crm-section-body"><form id="customerDocumentQuick" class="crm-document-add"><input name="title" placeholder="Document name" required><select name="provider"><option>Google Drive</option><option>Dropbox</option><option>OneDrive</option><option>Other</option></select><input name="document_url" type="url" placeholder="https://…" required><input name="notes" placeholder="Optional note"><button class="button primary" type="submit">Add link</button></form><div class="crm-document-list">${documentRows||'<div class="crm-empty-small">No document links yet.</div>'}</div></div></div>
      </div>

      <div class="crm-tab-panel hidden" data-crm-panel="projects">
        <div id="crmProjectComposer" class="crm-composer hidden"><div class="crm-composer-title"><h3>New project</h3><button class="crm-icon-button" type="button" data-crm-hide-composer="crmProjectComposer">×</button></div><form id="customerProjectQuick" class="business-form compact-form"><input name="name" placeholder="Project name" required><select name="business_line_id" required>${lineOptions}</select><select name="status"><option value="lead">Lead</option><option value="scheduled">Scheduled</option><option value="active">Active</option></select><input name="project_type" placeholder="Inspection, electrical, renovation…"><input name="start_date" type="date" aria-label="Start date"><input name="end_date" type="date" aria-label="Due date"><button class="button primary" type="submit">Create project</button></form></div>
        <div class="crm-section"><div class="crm-section-head"><h3>Projects</h3><button class="button secondary micro" type="button" data-crm-open="project">+ New project</button></div><div class="crm-section-body crm-mini-list">${projectRows||'<div class="crm-empty-small">No projects yet.</div>'}</div></div>
        <div class="crm-section"><div class="crm-section-head"><h3>Invoices</h3></div><div class="crm-section-body crm-mini-list">${invoiceRows||'<div class="crm-empty-small">No invoices yet.</div>'}</div></div>
      </div>

      <div class="crm-tab-panel hidden" data-crm-panel="activity">
        <div class="crm-activity-grid">
          <div class="crm-section crm-activity-card"><div class="crm-section-head"><div><h3>Next Action Task</h3><span class="crm-section-subtitle">Assign work to a Team member. The earliest unchecked due task appears on the CRM list.</span></div></div><div class="crm-section-body"><form id="customerReminderQuick" class="crm-task-add"><input name="title" placeholder="What needs to happen next?" required><input name="due_at" type="datetime-local" aria-label="Due date"><select name="assigned_worker_id" aria-label="Assigned to"><option value="">Unassigned</option>${workers.map(w=>option(w.id,`${w.first_name} ${w.last_name}`, '')).join('')}</select><button class="button primary" type="submit">Add task</button></form><div class="crm-task-list">${reminderRows||'<div class="crm-empty-small">No tasks yet.</div>'}</div></div></div>
          <div class="crm-section crm-activity-card"><div class="crm-section-head"><div><h3>Comments</h3><span class="crm-section-subtitle">A chronological history of conversations, updates and decisions.</span></div></div><div class="crm-section-body"><form id="customerNoteQuick" class="crm-comment-add"><textarea name="note" rows="2" placeholder="Add a comment…" required></textarea><button class="button primary" type="submit">Add comment</button></form><div class="crm-mini-list crm-comments-list">${noteRows||'<div class="crm-empty-small">No comments yet.</div>'}</div></div></div>
        </div>
        <div class="crm-section"><div class="crm-section-head"><h3>Transaction history</h3></div><div class="crm-section-body crm-drawer-table">${table(['Date','Type','Description','Amount'],transactionRows,'No transactions.')}</div></div>
      </div>
    </div>`;

    const showTab=name=>{
      $$('[data-crm-tab]').forEach(b=>b.classList.toggle('active',b.dataset.crmTab===name));
      $$('[data-crm-panel]').forEach(p=>p.classList.toggle('hidden',p.dataset.crmPanel!==name));
    };
    showTab(tab||'overview');
    drawer.scrollTop=scroll;
    const reload=()=>openCustomer(id,true);
    const showComposer=(kind)=>{
      const map={appointment:['appointments','#crmAppointmentComposer'],project:['projects','#crmProjectComposer'],edit:['overview','#crmEditComposer']};
      const target=map[kind]; if(!target)return; showTab(target[0]); $(target[1])?.classList.remove('hidden');
    };
    $('#crmCloseDetail')?.addEventListener('click',()=>{requestNumber++;panel.classList.add('hidden')});
    $$('[data-crm-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.crmTab)));
    $$('[data-crm-open]').forEach(b=>b.addEventListener('click',()=>showComposer(b.dataset.crmOpen)));
    $$('[data-crm-hide-composer]').forEach(b=>b.addEventListener('click',()=>document.getElementById(b.dataset.crmHideComposer)?.classList.add('hidden')));
    syncUtilityCustomerFields($('#customerEditQuick'));
    $('#customerEditQuick [name="primary_business_line_id"]')?.addEventListener('change',e=>syncUtilityCustomerFields(e.currentTarget.form));
    $('#customerEditQuick')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;await action({action:'update_customer',id,patch:formData(form)});toast('Customer updated');await loadLookups(true);await loadCustomers();reload();});
    $('#customerAppointmentQuick')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;await action({action:'create_appointment',customer_id:id,...formData(form)});toast('Appointment scheduled');await loadLookups(true);await loadCustomers();await window.EWPROS_ADMIN_REFRESH?.();reload();});
    $('#customerProjectQuick')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;await action({action:'create_project',customer_id:id,service_address:c.service_address||null,...formData(form)});toast('Project created');await loadLookups(true);reload();});
    $('#customerDocumentQuick')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const d=formData(form);await action({action:'add_customer_document',customer_id:id,...d});toast('Document link added');reload();});
    $('#customerNoteQuick')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const d=formData(form);await action({action:'add_customer_note',customer_id:id,note:d.note});toast('Comment added');await loadCustomers();reload();});
    const task=$('#customerReminderQuick');
    $$('[data-edit-task]').forEach(btn=>btn.onclick=()=>{
      const r=reminders.find(x=>x.id===btn.dataset.editTask);
      task.dataset.edit=r.id;
      task.elements.title.value=r.title;
      const d=r.due_at?new Date(r.due_at):null;
      task.elements.due_at.value=d?new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16):'';
      task.elements.assigned_worker_id.value=r.assigned_worker_id||'';
      task.querySelector('[type=submit]').textContent='Save task';
      task.querySelector('[data-cancel-task]').hidden=false;
      task.elements.title.focus();
    });
    task.insertAdjacentHTML('beforeend','<button type="button" class="button secondary" hidden data-cancel-task>Cancel</button>');
    task.querySelector('[data-cancel-task]').onclick=e=>{
      task.reset();delete task.dataset.edit;e.target.hidden=true;
      task.querySelector('[type=submit]').textContent='Add task';
    };
    task.onsubmit=async e=>{
      e.preventDefault();const d=formData(task),edit=task.dataset.edit;
      const button=task.querySelector('[type=submit]');button.disabled=true;
      try{
        await action({...d,action:edit?'update_reminder':'add_reminder',id:edit,customer_id:id,due_at:d.due_at?new Date(d.due_at).toISOString():null});
        toast(edit?'Task updated':'Next action task added');await loadCustomers();await reload();
      }catch(err){alert(err.message)}finally{button.disabled=false}
    };
    $$('[data-cancel-appointment]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Cancel this appointment? It will remain in customer history but will no longer be an active Auditor Wizard visit.',{action:'cancel_appointment',id:b.dataset.cancelAppointment},async()=>{await window.EWPROS_ADMIN_REFRESH?.();await reload();},{title:'Cancel appointment',confirmLabel:'Cancel appointment'})));
    $$('[data-toggle-reminder]').forEach(box=>box.addEventListener('change',async()=>{await action({action:'toggle_reminder',id:box.dataset.toggleReminder,completed:box.checked});toast(box.checked?'Task completed':'Task reopened');await loadCustomers();reload();}));
    $$('[data-task-assignee]').forEach(select=>select.addEventListener('change',async()=>{await action({action:'assign_reminder',id:select.dataset.taskAssignee,assigned_worker_id:select.value||null});toast('Task assignment updated');await loadCustomers();reload();}));
    $$('[data-edit-note]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.editNote;document.querySelector(`[data-note-display="${id}"]`)?.classList.add('hidden');document.querySelector(`[data-note-edit-form="${id}"]`)?.classList.remove('hidden');}));
    $$('[data-cancel-note-edit]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.cancelNoteEdit;document.querySelector(`[data-note-display="${id}"]`)?.classList.remove('hidden');document.querySelector(`[data-note-edit-form="${id}"]`)?.classList.add('hidden');}));
    $$('[data-note-edit-form]').forEach(form=>form.addEventListener('submit',async e=>{e.preventDefault();const d=formData(form);await action({action:'update_customer_note',id:form.dataset.noteEditForm,note:d.note});toast('Comment updated');await loadCustomers();reload();}));
    $$('[data-delete-note]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this customer comment?',{action:'delete_customer_note',id:b.dataset.deleteNote},async()=>{await loadCustomers();await reload();})));
    $$('[data-delete-reminder]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this reminder?',{action:'delete_reminder',id:b.dataset.deleteReminder},async()=>{await loadCustomers();await reload();})));
    $$('[data-delete-document]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Remove this document link from the customer record? The file itself will remain in its online storage service.',{action:'delete_customer_document',id:b.dataset.deleteDocument},async()=>{await reload();},{title:'Remove document link',confirmLabel:'Remove link'})));
    const docs=window.EWPROS_DOCUMENTS;
    const onSaved=async()=>{toast('Saved in Documents');await reload()};
    const proposalEditor=existing=>docs.openProposal({customer:c,projects:customerProjects,existing,onSaved});
    $$('[data-create-proposal],[data-new-proposal]').forEach(btn=>btn.onclick=()=>proposalEditor(null));
    const invoiceEditor=proposal=>docs.openInvoice({customer:c,proposal,onSaved});
    $('[data-create-invoice]').onclick=()=>{
      if(proposals.length===1)return invoiceEditor(proposals[0]);
      showTab('documents');drawer.scrollTop=0;
      toast(proposals.length?'Choose + Invoice beside the proposal you want.':'Save a proposal first.');
    };
    $$('[data-doc-op]').forEach(btn=>btn.onclick=async()=>{
      const {docOp:op,row}=btn.dataset;
      const p=proposals.find(x=>x.id===row),i=invoices.find(x=>x.id===row);
      try{
        if(op==='editP')return proposalEditor(p);
        if(op==='createI')return invoiceEditor(p);
        if(op==='pdfP')return await docs.buildProposalPdf(p,c);
        if(op==='deleteP'||op==='deleteI'){
          const isP=op==='deleteP';
          return confirmedAction(isP?'Delete proposal '+p.proposal_number+' permanently? Existing invoices will remain.':'Delete invoice '+i.invoice_number+' and its items permanently?',{action:isP?'delete_proposal':'delete_crm_invoice',id:row,customer_id:id},reload);
        }
        const items=[...(i.items||[])].sort((a,b)=>a.sort_order-b.sort_order);
        const proposal={...i.legacy_payload,id:i.proposal_id,line_items:items};
        if(op==='editI')docs.openInvoice({customer:c,proposal,existing:i,onSaved});
        if(op==='pdfI')await docs.buildInvoicePdf({...i,proposal,items},c,{...proposal,notes:i.notes});
      }catch(err){alert(err.message)}
    });
    $('[data-delete-customer]')?.addEventListener('click',()=>confirmedAction('Delete this customer if unused? If it has appointments or business history, EWPros will archive it instead.',{action:'delete_customer',id},async()=>{panel.classList.add('hidden');await loadLookups(true);await loadCustomers();}));
  }


  function csvCell(value){
    const text=String(value??''); return /[",\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;
  }
  function downloadCsv(filename,headers,rows){
    const text='\ufeff'+[headers.join(','),...rows.map(row=>headers.map(h=>csvCell(row[h]??'')).join(','))].join('\r\n');
    const blob=new Blob([text],{type:'text/csv;charset=utf-8'}); const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),500);
  }
  function crmImportSummary(result){
    const s=result.summary||{};
    const changes=result.changes||[];
    $('#crmImportPreview').innerHTML=`<div class="import-summary-grid" style="margin-top:14px">${metric('Rows',s.totalRows||0)}${metric('New',s.newRows||0)}${metric('Duplicates',s.duplicateRows||0)}${metric('Updates',s.updateRows||0)}${metric('Errors',s.errorRows||0)}</div>${changes.length?table(['Row','Action','Customer','Match / Error'],changes.map(c=>`<tr><td>${esc(c.row)}</td><td>${status(c.action)}</td><td>${esc(c.customer||'')}</td><td>${esc(c.error||c.matchedBy||'')}</td></tr>`),''):''}`;
  }
  async function readCrmCustomerFile(){
    const form=$('#crmImportForm'), file=$('#crmCustomerFile')?.files?.[0];
    if(!form||!file)throw new Error('Choose a customer CSV file first.');
    const d=formData(form); if(!d.default_business_line_id)throw new Error('Choose the default business line.'); if(!d.default_customer_brand)throw new Error('Choose the default EWP/MJM Customer.');
    const csvText=await file.text(); if(!csvText.trim())throw new Error('The selected customer file is empty.');
    state.crmFile={csvText,filename:file.name,...d}; return state.crmFile;
  }
  async function previewCrmImport(){
    const file=await readCrmCustomerFile();
    const result=await api('/.netlify/functions/crm-import',{method:'POST',body:JSON.stringify({...file,previewOnly:true})});
    state.crmImportPreview=result; crmImportSummary(result); $('#crmConfirmImport').disabled=false; toast('Customer import preview ready');
  }
  async function confirmCrmImport(){
    const file=state.crmFile||await readCrmCustomerFile();
    const result=await api('/.netlify/functions/crm-import',{method:'POST',body:JSON.stringify({...file,previewOnly:false})});
    crmImportSummary(result); state.crmImportPreview=null; $('#crmConfirmImport').disabled=true; toast(`${result.summary?.newRows||0} new customer(s) imported`); await loadLookups(true); await loadCustomers();
  }
  async function exportCustomers(){
    const data=await get('customer-export');
    const headers=['display_name','company_name','contact_name','phone','email','service_address','city','state_code','zipcode','utility','utility_account_number','business_type','business_line','customer_type','customer_brand','source','notes','active'];
    downloadCsv(`EWPros_Customers_${new Date().toISOString().slice(0,10)}.csv`,headers,data.customers||[]); toast('Customer CSV exported');
  }

  async function loadProjects(){
    state.projects=await get('projects');
    const q=($('#projectSearch')?.value||'').toLowerCase().trim();
    const view=$('#projectViewFilter')?.value||'active';
    let rows=view==='archived'?(state.projects.archivedProjects||[]):view==='all'?[...(state.projects.projects||[]),...(state.projects.archivedProjects||[])]:state.projects.projects||[];
    rows=rows.filter(p=>!q||[p.name,p.project_number,p.customer,p.businessLine,p.status,p.end_date].join(' ').toLowerCase().includes(q));
    rows.sort((a,b)=>{
      if(view==='archived') return String(b.end_date||b.updated_at||'').localeCompare(String(a.end_date||a.updated_at||''));
      const ad=a.end_date||'9999-12-31', bd=b.end_date||'9999-12-31';
      return ad.localeCompare(bd)||String(a.name||'').localeCompare(String(b.name||''));
    });
    const projectRows=rows.map(p=>{
      const isArchived=p.status==='archived';
      let actions='';
      if(isArchived){
        actions=`<div class="inline-actions"><button class="button micro success" data-restore-project="${p.id}">Restore</button><button class="button micro warn" data-purge-project="${p.id}">Permanently delete</button></div>`;
      }else{
        const complete=p.status!=='completed'&&p.status!=='cancelled'?`<button class="button micro secondary" data-complete-project="${p.id}">Complete</button>`:'';
        const archive=p.status==='completed'?`<button class="button micro secondary" data-archive-project="${p.id}">Archive</button>`:'';
        actions=`<div class="inline-actions">${complete}${archive}<button class="button micro warn" data-delete-project="${p.id}">Delete</button></div>`;
      }
      return `<tr><td><strong>${esc(p.name)}</strong><div class="muted-cell">${esc(p.project_number||'')}</div></td><td>${esc(p.customer||'—')}</td><td>${esc(p.businessLine)}</td><td>${status(p.status)}</td><td>${p.end_date?fmtDate(p.end_date):'—'}</td><td>${money(p.revenue)}</td><td>${money(p.directExpense)}</td><td>${money(p.laborCost)}</td><td class="${p.profit>=0?'money-positive':'money-negative'}">${money(p.profit)}</td><td>${actions}</td></tr>`;
    });
    $('#projectTable').innerHTML=table(['Project','Customer','Business line','Status','Due date','Revenue','Direct cost','Labor','Profit','Actions'],projectRows,view==='archived'?'No archived projects.':'No projects match this view.');
    $$('[data-complete-project]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Mark this project completed?',{action:'update_project',id:b.dataset.completeProject,patch:{status:'completed'}},async()=>{await loadLookups(true);await loadProjects();},{title:'Complete project',confirmLabel:'Mark completed',danger:false,successMessage:'Project completed'})));
    $$('[data-archive-project]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Archive this completed project? You can restore it later from Archived projects.',{action:'archive_project',id:b.dataset.archiveProject},async()=>{await loadLookups(true);await loadProjects();},{title:'Archive project',confirmLabel:'Archive',successMessage:'Project archived'})));
    $$('[data-restore-project]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Restore this archived project to the completed-project list?',{action:'restore_project',id:b.dataset.restoreProject},async()=>{await loadLookups(true);await loadProjects();},{title:'Restore project',confirmLabel:'Restore',danger:false,successMessage:'Project restored'})));
    $$('[data-delete-project]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this project if unused? Projects with financial or operational history will be archived instead.',{action:'delete_project',id:b.dataset.deleteProject},async()=>{await loadLookups(true);await loadProjects();})));
    $$('[data-purge-project]').forEach(b=>b.addEventListener('click',()=>{
      const project=rows.find(p=>p.id===b.dataset.purgeProject);
      confirmedAction(`Permanently delete “${project?.name||'this project'}” and all its project-specific appointments, reminders, invoices, payments, financial entries, worker payments, time, and mileage? THIS CANNOT BE UNDONE and may change financial reports. Original imported bank statement rows will be kept and affected posted rows returned to review. Back up your data first.`,{action:'purge_archived_project',id:b.dataset.purgeProject,confirm:'DELETE'},async()=>{await loadLookups(true);await loadProjects();state.dashboard=null;state.accounting=null;state.banking=null;state.reports=null;state.crm=null;},{title:'Permanently delete archived project',confirmLabel:'Permanently delete',requireText:'DELETE',successMessage:'Archived project and related entries permanently deleted'});
    }));

  }

  function mapBy(rows,key='id'){return new Map((rows||[]).map(r=>[r[key],r]));}
  function renderBanking(){
    const d=state.banking;if(!d)return;
    const cat=mapBy(d.allCategories||d.categories), lines=mapBy(d.businessLines), accounts=mapBy(d.accounts);
    $('#bankAccountList').innerHTML=d.accounts.length?d.accounts.map(a=>`<div class="mini-list-item"><span><strong>${esc(a.name)}</strong><small>${esc(a.institution||'')} ${a.last4?`••••${esc(a.last4)}`:''}</small></span><span class="inline-actions"><span>${esc(a.account_type)}</span><button class="button micro warn" data-delete-account="${a.id}">Delete</button></span></div>`).join(''):'<div class="empty">No accounts yet.</div>';
    $$('[data-delete-account]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this account if unused? Accounts with imports, transactions, or payments will be deactivated instead.',{action:'delete_account',id:b.dataset.deleteAccount},async()=>{await loadLookups(true);await loadBanking();})));
    const filter=$('#bankReviewFilter')?.value||'pending'; const txs=d.transactions.filter(t=>filter==='all'||t.review_status===filter);
    $('#bankTransactionTable').innerHTML=table(['Date','Description','Amount','Category','Business line','Customer','Project','Counter account','Rule','Actions'],txs.map(t=>`<tr class="bank-review-row ${esc(t.review_status)}" data-bank-row="${t.id}"><td>${fmtDate(t.transaction_date)}</td><td><strong>${esc(t.description)}</strong><div class="muted-cell">${esc(accounts.get(t.financial_account_id)?.name||'')}</div></td><td class="${num(t.amount)>=0?'money-positive':'money-negative'}">${money(t.amount)}</td><td><select class="inline-select" data-bank-field="category_id"><option value="">Choose…</option>${d.categories.map(r=>option(r.id,r.name,t.category_id)).join('')}</select></td><td><select class="inline-select" data-bank-field="business_line_id"><option value="">Choose…</option>${choices(d.businessLines,t.business_line_id).map(r=>option(r.id,r.name,t.business_line_id)).join('')}</select></td><td><select class="inline-select" data-bank-field="customer_id"><option value="">—</option>${d.customers.map(r=>option(r.id,r.display_name,t.customer_id)).join('')}</select></td><td><select class="inline-select" data-bank-field="project_id"><option value="">—</option>${d.projects.map(r=>option(r.id,r.name,t.project_id)).join('')}</select></td><td><select class="inline-select" data-bank-field="counter_financial_account_id"><option value="">—</option>${d.accounts.filter(a=>a.id!==t.financial_account_id).map(r=>option(r.id,r.name,'')).join('')}</select></td><td>${t.matched_rule_id?'<span class="tag update">Matched</span>':'—'}</td><td><div class="inline-actions">${t.review_status==='pending'?`<button class="button micro success" data-bank-post="${t.id}">Post</button><button class="button micro warn" data-bank-ignore="${t.id}">Ignore</button>`:`<span class="audit-trail">${esc(t.review_status)}</span>`}<button class="button micro warn" data-delete-bank="${t.id}" data-bank-status="${esc(t.review_status)}">${t.review_status==='posted'?'Void':'Delete'}</button></div></td></tr>`),'No transactions in this filter.');
    $$('[data-bank-post]').forEach(b=>b.addEventListener('click',()=>postBankRow(b.dataset.bankPost,'posted'))); $$('[data-bank-ignore]').forEach(b=>b.addEventListener('click',()=>postBankRow(b.dataset.bankIgnore,'ignored')));
    $$('[data-delete-bank]').forEach(b=>b.addEventListener('click',()=>confirmedAction(b.dataset.bankStatus==='posted'?'Void this posted bank transaction? Its accounting journal will be voided too.':'Delete this imported bank transaction?',{action:'delete_bank_transaction',id:b.dataset.deleteBank},async()=>{await loadBanking();state.dashboard=null;})));
    $('#ruleTable').innerHTML=table(['Priority','Rule','Keywords','Category','Business line','Status','Actions'],d.rules.map(r=>`<tr class="${r.active?'':'rule-disabled'}"><td>${r.priority}</td><td><strong>${esc(r.name)}</strong></td><td>${esc((r.keywords||[]).join(', '))}</td><td>${esc(cat.get(r.category_id)?.name||'—')}</td><td>${esc(lines.get(r.business_line_id)?.name||'—')}</td><td>${r.active?'Enabled':'Disabled'}</td><td><div class="inline-actions"><button class="button micro secondary" data-edit-rule="${r.id}">Edit</button><button class="button micro ${r.active?'warn':'success'}" data-toggle-rule="${r.id}" data-rule-active="${r.active?'0':'1'}">${r.active?'Disable':'Enable'}</button><button class="button micro warn" data-delete-rule="${r.id}">Delete</button></div></td></tr>`));
    $$('[data-toggle-rule]').forEach(b=>b.addEventListener('click',async()=>{await action({action:'toggle_rule',id:b.dataset.toggleRule,active:b.dataset.ruleActive==='1'});toast('Rule updated');await loadBanking();}));
    $$('[data-edit-rule]').forEach(b=>b.addEventListener('click',()=>editRule(b.dataset.editRule)));
    $$('[data-delete-rule]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this transaction rule?',{action:'delete_rule',id:b.dataset.deleteRule},loadBanking)));
    $('#bankBatchTable').innerHTML=table(['Imported','File','Rows','Imported','Duplicates','Status','Actions'],d.batches.map(b=>`<tr><td>${new Date(b.created_at).toLocaleString()}</td><td><strong>${esc(b.filename)}</strong><div class="muted-cell">${esc(b.file_type)}</div></td><td>${b.total_rows}</td><td>${b.imported_rows}</td><td>${b.duplicate_rows}</td><td>${status(b.status)}${b.undone_rows?`<div class="muted-cell">${b.undone_rows} rows undone</div>`:''}</td><td>${b.status==='completed'?`<button class="button micro warn" data-undo-import="${b.id}">Undo import</button>`:'—'}</td></tr>`),'No statement imports yet.');
    $$('[data-undo-import]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Undo this entire statement import? Posted rows will be voided and all rows from this batch will be removed from the review queue.',{action:'undo_bank_import',id:b.dataset.undoImport},async()=>{await loadBanking();state.dashboard=null;})));
  }

  async function loadBanking(){state.banking=await get('banking');renderBanking();}
  function bankRowPayload(id,statusValue){
    const row=$(`[data-bank-row="${id}"]`); const p={action:'review_bank_transaction',id,status:statusValue};
    row?.querySelectorAll('[data-bank-field]').forEach(el=>p[el.dataset.bankField]=el.value||null); return p;
  }
  async function postBankRow(id,statusValue){try{await action(bankRowPayload(id,statusValue));toast(statusValue==='posted'?'Transaction posted':'Transaction ignored');await loadBanking();state.dashboard=null;}catch(e){alert(e.message);}}
  function editRule(id){
    const r=state.banking.rules.find(x=>x.id===id); if(!r)return; const f=$('#ruleForm');state.editingRuleId=id;
    for(const [k,v] of Object.entries({name:r.name,keywords:(r.keywords||[]).join(', '),match_mode:r.match_mode,category_id:r.category_id||'',business_line_id:r.business_line_id||'',priority:r.priority}))if(f.elements[k])f.elements[k].value=v;
    f.querySelector('button[type="submit"]').textContent='Save rule'; f.scrollIntoView({behavior:'smooth',block:'center'});
  }

  async function loadAccounting(){
    state.accounting=await get('accounting'); state.lookups={businessLines:state.accounting.businessLines,categories:state.accounting.categories,accounts:state.accounting.accounts,customers:state.accounting.customers,projects:state.accounting.projects,workers:state.accounting.workers,vendors:state.accounting.vendors};populateLookups();
    const cats=mapBy(state.accounting.allCategories||state.accounting.categories), lines=mapBy(state.accounting.businessLines), accts=mapBy(state.accounting.accounts);
    const openInvoices=(state.accounting.invoices||[]).filter(i=>!['paid','void'].includes(i.status)&&num(i.balance_due)>0);
    fillSelect($('#paymentInvoice'),openInvoices,i=>`${i.invoice_number} — ${money(i.balance_due)} due`,false);
    fillSelect($('#paymentAccount'),state.accounting.accounts,a=>`${a.name}${a.last4?` ••••${a.last4}`:''}`,false);
    $('#accountingTransactions').innerHTML=table(['Date','Type','Description','Category','Business line','Account','Amount','Actions'],state.accounting.transactions.map(t=>`<tr><td>${fmtDate(t.transaction_date)}</td><td>${esc(t.transaction_type)}</td><td>${esc(t.description||'')}</td><td>${esc(cats.get(t.category_id)?.name||'')}</td><td>${esc(lines.get(t.business_line_id)?.name||'—')}</td><td>${esc(accts.get(t.financial_account_id)?.name||'')}</td><td>${money(t.amount)}${t.personal?' <span class="tag archive">personal/equity</span>':''}</td><td><button class="button micro warn" data-void-transaction="${t.id}">Void</button></td></tr>`));
    $$('[data-void-transaction]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Void this posted transaction? It will be removed from current financial reports while retaining a void record.',{action:'void_transaction',id:b.dataset.voidTransaction},async()=>{await loadAccounting();state.dashboard=null;})));
    $('#accountingInvoices').innerHTML=table(['Invoice','Date','Status','Total','Paid','Balance','Actions'],(state.accounting.invoices||[]).map(i=>`<tr><td><strong>${esc(i.invoice_number)}</strong></td><td>${fmtDate(i.invoice_date)}</td><td>${status(i.status)}</td><td>${money(i.total)}</td><td>${money(i.amount_paid)}</td><td>${money(i.balance_due)}</td><td><button class="button micro warn" data-void-invoice="${i.id}">Void</button></td></tr>`),'No synchronized invoices yet.');
    $$('[data-void-invoice]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Void this invoice? Invoices with recorded payments must have those payments corrected first.',{action:'void_invoice',id:b.dataset.voidInvoice},loadAccounting)));
    $('#categoryTable').innerHTML=table(['Category','Type','Status','Actions'],(state.accounting.allCategories||[]).filter(c=>c.active).map(c=>`<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.behavior.replaceAll('_',' '))}</td><td>Enabled</td><td><button class="button micro warn" data-delete-category="${c.id}">Delete / Disable</button></td></tr>`),'No categories.');
    $$('[data-delete-category]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this category if unused? Categories already used in transactions or rules will be disabled to preserve history.',{action:'delete_category',id:b.dataset.deleteCategory},async()=>{await loadLookups(true);await loadAccounting();})));
    $('#vendorTable').innerHTML=table(['Vendor','Phone','Email','Actions'],(state.accounting.vendors||[]).map(v=>`<tr><td><strong>${esc(v.name)}</strong></td><td>${esc(v.phone||'—')}</td><td>${esc(v.email||'—')}</td><td><button class="button micro warn" data-delete-vendor="${v.id}">Delete</button></td></tr>`),'No vendors yet.');
    $$('[data-delete-vendor]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this vendor if unused? Vendors linked to financial history will be deactivated instead.',{action:'delete_vendor',id:b.dataset.deleteVendor},async()=>{await loadLookups(true);await loadAccounting();})));
  }

  async function loadTeam(){
    state.team=await get('team'); fillSelect($('#timeWorker'),state.team.workers,r=>`${r.first_name} ${r.last_name}`,false);fillSelect($('#timeProject'),state.team.projects,r=>r.name,true);fillSelect($('#timeBusinessLine'),choices(state.team.businessLines),r=>r.name,false);
    fillSelect($('#workerPaymentWorker'),state.team.workers,r=>`${r.first_name} ${r.last_name}`,false);fillSelect($('#workerPaymentProject'),state.team.projects,r=>r.name,true);fillSelect($('#workerPaymentLine'),choices(state.team.businessLines),r=>r.name,true);fillSelect($('#workerPaymentAccount'),state.team.accounts||[],r=>r.name,true);
    const workers=mapBy(state.team.workers), projects=mapBy(state.team.projects), lines=mapBy(state.team.businessLines), accounts=mapBy(state.team.accounts||[]);
    $('#workerTable').innerHTML=table(['Worker','Class','Pay type','Rate','Contact','Actions'],state.team.workers.map(w=>`<tr><td><strong>${esc(w.first_name)} ${esc(w.last_name)}</strong></td><td>${esc(w.worker_type)}</td><td>${esc(w.pay_type)}</td><td>${money(w.pay_rate)}</td><td>${esc(w.email||w.phone||'—')}</td><td><button class="button micro warn" data-delete-worker="${w.id}" data-worker-name="${esc(`${w.first_name} ${w.last_name}`)}">Remove</button></td></tr>`));
    $$('[data-delete-worker]').forEach(b=>b.addEventListener('click',()=>confirmedAction(`Remove ${b.dataset.workerName||'this worker'} from the Team? If this worker has time, mileage, payment, or project history, EWPros will deactivate the profile instead of deleting that history.`,{action:'delete_worker',id:b.dataset.deleteWorker},async()=>{await loadLookups(true);await loadTeam();},{title:'Remove worker',confirmLabel:'Remove worker'})));
    $('#timeEntryTable').innerHTML=table(['Date','Worker','Project','Business line','Regular','OT','Labor cost','Status','Actions'],state.team.timeEntries.map(t=>{const w=workers.get(t.worker_id)||{};const cost=num(t.regular_hours)*num(w.pay_rate)+num(t.overtime_hours)*num(w.overtime_rate||num(w.pay_rate)*1.5);return `<tr><td>${fmtDate(t.work_date)}</td><td>${esc(`${w.first_name||''} ${w.last_name||''}`.trim())}</td><td>${esc(projects.get(t.project_id)?.name||'—')}</td><td>${esc(lines.get(t.business_line_id)?.name||'')}</td><td>${t.regular_hours}</td><td>${t.overtime_hours}</td><td>${money(cost)}</td><td>${status(t.approval_status)}</td><td><div class="inline-actions">${t.approval_status==='submitted'?`<button class="button micro success" data-approve-time="${t.id}">Approve</button>`:''}${t.approval_status!=='paid'?`<button class="button micro warn" data-delete-time="${t.id}">Delete</button>`:'—'}</div></td></tr>`;}));
    $$('[data-approve-time]').forEach(b=>b.addEventListener('click',async()=>{await action({action:'update_time_status',id:b.dataset.approveTime,status:'approved'});toast('Timesheet approved');loadTeam();}));
    $$('[data-delete-time]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this timesheet entry?',{action:'delete_time_entry',id:b.dataset.deleteTime},loadTeam)));
    $('#workerPaymentTable').innerHTML=table(['Date','Worker','Project','Business line','Account','Type','Amount','Reference','Actions'],(state.team.workerPayments||[]).map(p=>{const w=workers.get(p.worker_id)||{};return `<tr><td>${fmtDate(p.payment_date)}</td><td>${esc(`${w.first_name||''} ${w.last_name||''}`.trim())}</td><td>${esc(projects.get(p.project_id)?.name||'—')}</td><td>${esc(lines.get(p.business_line_id)?.name||'—')}</td><td>${esc(accounts.get(p.financial_account_id)?.name||'—')}</td><td>${esc(p.payment_type)}</td><td>${money(p.amount)}</td><td>${esc(p.reference||'')}</td><td><button class="button micro warn" data-delete-worker-payment="${p.id}">Delete</button></td></tr>`;}),'No worker payments recorded yet.');
    $$('[data-delete-worker-payment]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this worker payment record?',{action:'delete_worker_payment',id:b.dataset.deleteWorkerPayment},loadTeam)));
  }

  async function loadMileage(){
    state.mileage=await get('mileage'); const workers=mapBy(state.mileage.workers), projects=mapBy(state.mileage.projects), lines=mapBy(state.mileage.businessLines);
    const total=state.mileage.trips.reduce((a,t)=>a+num(t.miles),0); const reimbursement=state.mileage.trips.reduce((a,t)=>a+num(t.miles)*num(t.reimbursement_rate),0);
    $('#mileageSummary').innerHTML=[metric('Trips',state.mileage.trips.length),metric('Total miles',total.toFixed(1)),metric('Reimbursement value',money(reimbursement))].join('');
    $('#mileageTable').innerHTML=table(['Date','Worker','Route','Project','Business line','Miles','Purpose','Reimbursement','Actions'],state.mileage.trips.map(t=>`<tr><td>${fmtDate(t.trip_date)}</td><td>${esc(workers.get(t.worker_id)?`${workers.get(t.worker_id).first_name} ${workers.get(t.worker_id).last_name}`:'Owner / unassigned')}</td><td><strong>${esc(t.origin)}</strong> → ${esc(t.destination)}</td><td>${esc(projects.get(t.project_id)?.name||'—')}</td><td>${esc(lines.get(t.business_line_id)?.name||'')}</td><td>${num(t.miles).toFixed(1)}</td><td>${esc(t.purpose||'')}</td><td>${t.reimbursable?money(num(t.miles)*num(t.reimbursement_rate)):'—'}</td><td><button class="button micro warn" data-delete-mileage="${t.id}">Delete</button></td></tr>`));
    $$('[data-delete-mileage]').forEach(b=>b.addEventListener('click',()=>confirmedAction('Delete this mileage trip?',{action:'delete_mileage',id:b.dataset.deleteMileage},loadMileage)));
  }

  function reportAccountTable(rows,type){
    const filtered=rows.filter(r=>r.accountType===type); return filtered.map(r=>`<tr><td>${esc(r.code)} · ${esc(r.name)}</td><td style="text-align:right">${money(r.amount)}</td></tr>`).join('');
  }
  async function loadReports(params={}){
    const start=params.start||$('#reportStart')?.value; const end=params.end||$('#reportEnd')?.value; const line=params.business_line_id??$('#reportBusinessLine')?.value??'';
    const qs=new URLSearchParams({view:'reports'});if(start)qs.set('start',start);if(end)qs.set('end',end);if(line)qs.set('business_line_id',line);
    const d=await api(`/.netlify/functions/business-data?${qs}`);state.reports=d;
    $('#reportMetrics').innerHTML=[metric('Income',money(d.summary.income)),metric('Expenses',money(d.summary.expenses)),metric('Net profit',money(d.summary.netProfit)),metric('Cash change',money(d.cashFlow.netChange))].join('');
    $('#pnlPeriod').textContent=`${fmtDate(d.start)} through ${fmtDate(d.end)}`;
    const incomeRows=reportAccountTable(d.pnl,'income'),expenseRows=reportAccountTable(d.pnl,'expense');
    $('#pnlTable').innerHTML=`<table><tbody><tr class="report-subtotal"><td colspan="2">Income</td></tr>${incomeRows||'<tr><td>No income posted</td><td></td></tr>'}<tr class="report-total"><td>Total income</td><td style="text-align:right">${money(d.summary.income)}</td></tr><tr class="report-subtotal"><td colspan="2">Expenses</td></tr>${expenseRows||'<tr><td>No expenses posted</td><td></td></tr>'}<tr class="report-total"><td>Total expenses</td><td style="text-align:right">${money(d.summary.expenses)}</td></tr><tr class="report-total"><td>Net profit</td><td style="text-align:right">${money(d.summary.netProfit)}</td></tr></tbody></table>`;
    $('#cashFlowTable').innerHTML=`<div class="cash-flow-cards"><div class="cash-flow-row"><span>Operating activities</span><strong>${money(d.cashFlow.operating)}</strong></div><div class="cash-flow-row"><span>Investing activities</span><strong>${money(d.cashFlow.investing)}</strong></div><div class="cash-flow-row"><span>Financing activities</span><strong>${money(d.cashFlow.financing)}</strong></div><div class="cash-flow-row total"><span>Net change in cash</span><strong>${money(d.cashFlow.netChange)}</strong></div></div>`;
    $('#balanceSheetTable').innerHTML=table(['Account','Type','Balance'],d.balanceSheet.map(r=>`<tr><td>${esc(r.code)} · <strong>${esc(r.name)}</strong></td><td>${esc(r.accountType)}</td><td>${money(r.amount)}</td></tr>`),'No balance-sheet activity yet.');
    $('#reportBusinessLines').innerHTML=table(['Business line','Revenue','Expense','Profit'],d.byLine.map(r=>`<tr><td>${esc(r.name)}</td><td>${money(r.revenue)}</td><td>${money(r.expense)}</td><td class="${r.profit>=0?'money-positive':'money-negative'}">${money(r.profit)}</td></tr>`));
    $('#reportProjectProfitability').innerHTML=table(['Project','Revenue','Direct expense','Labor','Profit'],(d.projectProfitability||[]).map(p=>{const profit=num(p.cash_revenue)-num(p.direct_expense)-num(p.labor_cost);return `<tr><td>${esc(p.project_name)}</td><td>${money(p.cash_revenue)}</td><td>${money(p.direct_expense)}</td><td>${money(p.labor_cost)}</td><td>${money(profit)}</td></tr>`;}));
    $('#reportCustomerRevenue').innerHTML=table(['Customer','Revenue','Direct expense','Labor','Profit'],(d.customerProfitability||[]).map(r=>`<tr><td>${esc(r.name)}</td><td>${money(r.revenue)}</td><td>${money(r.directExpense)}</td><td>${money(r.laborCost)}</td><td class="${r.profit>=0?'money-positive':'money-negative'}">${money(r.profit)}</td></tr>`),'No customer profitability activity in this period.');
    $('#reportVendorSpending').innerHTML=table(['Vendor','Spending'],(d.vendorSpending||[]).map(r=>`<tr><td>${esc(r.name)}</td><td>${money(r.amount)}</td></tr>`),'No vendor spending in this period.');
    $('#reportExpenseCategories').innerHTML=table(['Expense category','Amount'],(d.expenseByCategory||[]).map(r=>`<tr><td>${esc(r.name)}</td><td>${money(r.amount)}</td></tr>`),'No categorized expenses in this period.');
    $('#reportIncomeStreams').innerHTML=table(['Income stream','Amount'],(d.revenueByIncomeStream||[]).map(r=>`<tr><td>${esc(r.name)}</td><td>${money(r.amount)}</td></tr>`),'No categorized revenue in this period.');
    $('#reportMonthly').innerHTML=table(['Month','Revenue','Expense','Net'],(d.monthly||[]).map(r=>`<tr><td>${esc(r.month)}</td><td>${money(r.revenue)}</td><td>${money(r.expense)}</td><td>${money(r.profit)}</td></tr>`),'No monthly activity in this period.');
    $('#reportYearly').innerHTML=table(['Year','Revenue','Expense','Net'],(d.yearly||[]).map(r=>`<tr><td>${esc(r.month)}</td><td>${money(r.revenue)}</td><td>${money(r.expense)}</td><td>${money(r.profit)}</td></tr>`),'No yearly activity in this period.');
  }

  async function loadAppNotes(){
    const data=await get('app-notes'); state.appNotes=data.note||{};
    const editor=$('#appNotesEditor'); if(editor)editor.value=state.appNotes.content||'';
    const statusEl=$('#appNotesStatus'); if(statusEl)statusEl.textContent=state.appNotes.updated_at?`Last saved ${new Date(state.appNotes.updated_at).toLocaleString()}`:'Not saved yet';
  }

  async function activate(view){
    if(view!=='crm'){ $('#crmDetailPanel')?.classList.add('hidden'); $('#crmCustomerModal')?.classList.add('hidden'); $('#crmImportModal')?.classList.add('hidden'); }
    if(!['business-dashboard','crm','projects','banking','accounting','team','mileage','reports','notes'].includes(view))return;
    try{
      await loadLookups();
      if(view==='business-dashboard')await loadDashboard();
      else if(view==='crm')await loadCustomers();
      else if(view==='projects')await loadProjects();
      else if(view==='banking')await loadBanking();
      else if(view==='accounting')await loadAccounting();
      else if(view==='team')await loadTeam();
      else if(view==='mileage')await loadMileage();
      else if(view==='reports')await loadReports();
      else if(view==='notes')await loadAppNotes();
    }catch(error){console.error(error);setupError(error);}
  }

  // Static navigation shortcuts on business dashboard.
  $$('[data-open-business-view]').forEach(b=>b.addEventListener('click',()=>document.querySelector(`.nav-item[data-view="${b.dataset.openBusinessView}"]`)?.click()));
  const openCrmModal=id=>document.getElementById(id)?.classList.remove('hidden');
  const closeCrmModal=id=>document.getElementById(id)?.classList.add('hidden');
  $('#crmNewCustomerOpen')?.addEventListener('click',()=>{openCrmModal('crmCustomerModal');syncUtilityCustomerFields($('#customerForm'));});
  $('#crmImportOpen')?.addEventListener('click',()=>openCrmModal('crmImportModal'));
  $$('[data-crm-close]').forEach(b=>b.addEventListener('click',()=>closeCrmModal(b.dataset.crmClose)));
  $$('.crm-modal-overlay').forEach(overlay=>overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.classList.add('hidden');}));
  $('#crmSearch')?.addEventListener('input',renderCustomerList); $('#crmStageFilter')?.addEventListener('change',renderCustomerList); $('#crmLineFilter')?.addEventListener('change',renderCustomerList); $('#crmAssignedFilter')?.addEventListener('change',renderCustomerList); $('#projectSearch')?.addEventListener('input',()=>loadProjects()); $('#projectViewFilter')?.addEventListener('change',()=>loadProjects()); $('#bankReviewFilter')?.addEventListener('change',renderBanking);

  $('#crmCustomerFile')?.addEventListener('change',e=>{state.crmFile=null;state.crmImportPreview=null;const f=e.target.files?.[0];$('#crmImportFileStatus').textContent=f?`Selected: ${f.name}`:'No customer file selected.';$('#crmConfirmImport').disabled=true;$('#crmImportPreview').innerHTML='';});
  $('#crmImportForm')?.addEventListener('submit',async e=>{e.preventDefault();try{await previewCrmImport();}catch(err){alert(err.message);}});
  $('#crmConfirmImport')?.addEventListener('click',async()=>{try{if(!state.crmImportPreview)await previewCrmImport();const ok=await askConfirmation({title:'Import customers',message:'Import the previewed customer file into the CRM master list?',confirmLabel:'Import customers',danger:false});if(ok)await confirmCrmImport();}catch(err){alert(err.message);}});
  $('#crmExportCustomers')?.addEventListener('click',()=>exportCustomers().catch(err=>alert(err.message)));
  $('#customerForm [name="primary_business_line_id"]')?.addEventListener('change',e=>syncUtilityCustomerFields(e.currentTarget.form));
  $('#customerForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'create_customer',...formData(form)});form.reset();syncUtilityCustomerFields(form);closeCrmModal('crmCustomerModal');toast('Customer saved');await loadLookups(true);await loadCustomers();}catch(err){alert(err.message);}});
  $('#saveAppNotes')?.addEventListener('click',async()=>{try{const content=$('#appNotesEditor')?.value||'';const result=await action({action:'save_app_notes',content});state.appNotes=result.data;toast('Notes saved');await loadAppNotes();}catch(err){alert(err.message);}});
  $('#projectForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'create_project',...formData(form)});form.reset();toast('Project created');await loadLookups(true);await loadProjects();}catch(err){alert(err.message);}});
  $('#bankAccountForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'create_account',...formData(form)});form.reset();toast('Account added');await loadLookups(true);await loadBanking();}catch(err){alert(err.message);}});
  $('#ruleForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{const d=formData(form);if(state.editingRuleId){await action({action:'update_rule',id:state.editingRuleId,patch:d});state.editingRuleId=null;form.querySelector('button[type="submit"]').textContent='Add rule';toast('Rule saved');}else{await action({action:'create_rule',...d});toast('Rule added');}form.reset();await loadBanking();}catch(err){alert(err.message);}});
  $('#transactionForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'record_transaction',...formData(form)});form.reset();form.elements.transaction_date.value=new Date().toISOString().slice(0,10);toast('Transaction posted');await loadAccounting();}catch(err){alert(err.message);}});
  $('#categoryForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'create_category',...formData(form)});form.reset();toast('Category added');await loadLookups(true);await loadAccounting();}catch(err){alert(err.message);}});
  $('#vendorForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'create_vendor',...formData(form)});form.reset();toast('Vendor added');await loadLookups(true);await loadAccounting();}catch(err){alert(err.message);}});
  $('#invoicePaymentForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'record_invoice_payment',...formData(form)});form.reset();form.elements.payment_date.value=new Date().toISOString().slice(0,10);toast('Invoice payment recorded');await loadAccounting();}catch(err){alert(err.message);}});
  $('#workerForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'create_worker',...formData(form)});form.reset();toast('Worker added');await loadLookups(true);await loadTeam();}catch(err){alert(err.message);}});
  $('#timeEntryForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'add_time_entry',...formData(form)});form.reset();form.elements.work_date.value=new Date().toISOString().slice(0,10);toast('Timesheet submitted');await loadTeam();}catch(err){alert(err.message);}});
  $('#workerPaymentForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'add_worker_payment',...formData(form)});form.reset();form.elements.payment_date.value=new Date().toISOString().slice(0,10);toast('Worker payment recorded');await loadTeam();}catch(err){alert(err.message);}});
  $('#mileageForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;try{await action({action:'add_mileage',...formData(form)});form.reset();form.elements.trip_date.value=new Date().toISOString().slice(0,10);toast('Mileage saved');await loadMileage();}catch(err){alert(err.message);}});
  $('#reportFilterForm')?.addEventListener('submit',e=>{e.preventDefault();loadReports(formData(e.currentTarget)).catch(err=>alert(err.message));});

  function syncBankImportUi(){
    const file=$('#bankStatementFile')?.files?.[0]||null;
    const button=$('#confirmBankImport');
    const statusEl=$('#bankImportFileStatus');
    if(button){
      // Deliberately keep this control clickable. Validation happens on click so
      // browser/cache/event quirks cannot leave a selected statement locked out.
      button.disabled=false;
      button.title=file?`Ready to import ${file.name}`:'Choose a statement file, then click Import transactions.';
      button.classList.toggle('ready',Boolean(file));
    }
    if(statusEl){
      statusEl.textContent=file?`Selected: ${file.name}`:'No statement selected.';
      statusEl.classList.toggle('ready',Boolean(file));
    }
  }
  async function readSelectedBankFile(){
    const form=$('#bankImportForm'); const f=$('#bankStatementFile')?.files?.[0];
    if(!form||!f)throw new Error('Choose a CSV, OFX, or QFX statement file first.');
    const d=formData(form); if(!d.financial_account_id)throw new Error('Choose the bank or credit-card account first.');
    const text=await f.text();
    if(!text.trim())throw new Error('The selected statement file is empty.');
    state.bankFile={file_text:text,filename:f.name,format:f.name.split('.').pop(),financial_account_id:d.financial_account_id,default_business_line_id:d.default_business_line_id||null};
    return state.bankFile;
  }
  async function previewSelectedBankFile(){
    const button=$('#confirmBankImport');
    try{
      const bankFile=await readSelectedBankFile();
      const result=await api('/.netlify/functions/bank-import',{method:'POST',body:JSON.stringify({mode:'preview',...bankFile})});
      state.bankPreview=result;
      $('#bankImportPreview').innerHTML=`<div class="bank-preview-summary"><span class="preview-pill">${result.summary.total} rows</span><span class="preview-pill">${result.summary.newRows} new</span><span class="preview-pill">${result.summary.duplicates} duplicates ignored</span><span class="preview-pill">${result.summary.rulesMatched} rule matches</span></div>${table(['Date','Description','Amount','Rule','Duplicate'],result.rows.slice(0,25).map(r=>`<tr><td>${fmtDate(r.transaction_date)}</td><td>${esc(r.description)}</td><td>${money(r.amount)}</td><td>${esc(r.matched_rule_name||'—')}</td><td>${r.duplicate?'Yes':'No'}</td></tr>`))}${result.rows.length>25?'<div class="muted-cell">Showing first 25 rows.</div>':''}`;
      if(button){button.disabled=false;button.title=result.summary.newRows===0?'No new rows were found; you may still click Import transactions to confirm the statement status.':`${result.summary.newRows} new transaction(s) ready to import.`;}
      toast(result.summary.newRows?`${result.summary.newRows} new transaction(s) ready to import`:'No new transactions found in this statement');
      return result;
    }catch(err){state.bankPreview=null;if(button)button.disabled=false;throw err;}
  }
  function bankFileChanged(){
    state.bankFile=null;state.bankPreview=null;
    const preview=$('#bankImportPreview'); if(preview)preview.innerHTML='';
    syncBankImportUi();
  }
  $('#bankStatementFile')?.addEventListener('change',bankFileChanged);
  $('#bankStatementFile')?.addEventListener('input',bankFileChanged);
  $('#bankImportAccount')?.addEventListener('change',()=>{state.bankFile=null;state.bankPreview=null;const preview=$('#bankImportPreview');if(preview)preview.innerHTML='';syncBankImportUi();});
  $('#bankImportForm')?.addEventListener('submit',async e=>{e.preventDefault();try{await previewSelectedBankFile();}catch(err){alert(err.message);}finally{syncBankImportUi();}});
  $('#confirmBankImport')?.addEventListener('click',async()=>{
    const button=$('#confirmBankImport');
    try{
      const bankFile=await readSelectedBankFile();
      button.disabled=true;button.textContent='Importing…';
      const result=await api('/.netlify/functions/bank-import',{method:'POST',body:JSON.stringify({mode:'confirm',...bankFile})});
      toast(result.alreadyImported?'This statement was already imported':`${result.summary.imported} transaction(s) imported`);
      state.bankFile=null;state.bankPreview=null;$('#bankImportPreview').innerHTML='';$('#bankImportForm').reset();await loadBanking();
    }catch(err){alert(err.message);}finally{button.textContent='Import transactions';syncBankImportUi();}
  });
  // Initial state is intentionally clickable; this also repairs pages restored
  // from browser back/forward cache where change events may not fire again.
  syncBankImportUi();

  $('#exportMileageCsv')?.addEventListener('click',()=>{if(!state.mileage)return;const headers=['Date','Worker','Business Line','Customer','Project','Origin','Destination','Miles','Purpose','Reimbursable','Rate'];const workers=mapBy(state.mileage.workers),lines=mapBy(state.mileage.businessLines),customers=mapBy(state.mileage.customers),projects=mapBy(state.mileage.projects);const q=v=>`"${String(v??'').replaceAll('"','""')}"`;const csv=[headers.join(','),...state.mileage.trips.map(t=>[t.trip_date,workers.get(t.worker_id)?`${workers.get(t.worker_id).first_name} ${workers.get(t.worker_id).last_name}`:'',lines.get(t.business_line_id)?.name||'',customers.get(t.customer_id)?.display_name||'',projects.get(t.project_id)?.name||'',t.origin,t.destination,t.miles,t.purpose,t.reimbursable,t.reimbursement_rate].map(q).join(','))].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='EWPros_Mileage_Report.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});

  // Smart defaults.
  const today=new Date().toISOString().slice(0,10);if($('#transactionForm')?.elements.transaction_date)$('#transactionForm').elements.transaction_date.value=today;if($('#invoicePaymentForm')?.elements.payment_date)$('#invoicePaymentForm').elements.payment_date.value=today;if($('#timeEntryForm')?.elements.work_date)$('#timeEntryForm').elements.work_date.value=today;if($('#workerPaymentForm')?.elements.payment_date)$('#workerPaymentForm').elements.payment_date.value=today;if($('#mileageForm')?.elements.trip_date)$('#mileageForm').elements.trip_date.value=today;
  const yearStart=`${today.slice(0,4)}-01-01`;if($('#reportStart'))$('#reportStart').value=yearStart;if($('#reportEnd'))$('#reportEnd').value=today;

  window.EWPROS_BUSINESS={activate,refresh:()=>loadLookups(true).then(()=>activate(document.querySelector('.nav-item.active')?.dataset.view||'business-dashboard'))};
  if(!$('#dashboard')?.classList.contains('hidden')) setTimeout(()=>activate('business-dashboard'),0);
})();
