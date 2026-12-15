
"use strict";

const $ = id => document.getElementById(id);
const KEY = "MKB_ACCOUNTING_V2";
const uid = () => crypto.randomUUID();
const today = () => new Date().toLocaleDateString("en-CA");
const num = v => Number(v) || 0;
const round = v => Math.round(v * 100) / 100;
const money = v => Math.trunc(num(v)).toLocaleString("en-PK");
const esc = v => String(v ?? "").replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]
);
const dateText = d => d ? d.split("-").reverse().join("/").replace(/\/20(\d\d)$/, "/$1") : "";
const balance = v => `<span class="${v < 0 ? "negative" : v > 0 ? "positive" : "zero"}">${money(v)}</span>`;

const taxNames = {
  royalty: "ROYALTY",
  fbr: "FBR TAX",
  baloch: "BALOCH TAX",
  jamadari: "JAMADARI"
};

function initialData() {
  return {
    rates: {royalty:2422.5, fbr:1138, baloch:250, jamadari:4200},
    accounts: [
      {id:"cash",name:"CASH IN HAND",type:"Cash",opening:0},
      {id:"mcb",name:"MCB BANK",type:"Bank",opening:0},
      {id:"meezan",name:"MEEZAN BANK",type:"Bank",opening:0},
      ...Object.keys(taxNames).map(k => ({
        id:k,name:taxNames[k],type:"Payable",opening:0
      })),
      {id:"saafi",name:"SAAFI SALE",type:"Income",opening:0}
    ],
    sales: [],
    cash: [],
    history: []
  };
}

let db;
try {
  db = JSON.parse(localStorage.getItem(KEY)) || initialData();
} catch(e) {
  alert("Stored data could not be read. Do not enter new data until backup is restored.");
  throw e;
}

let currentPage = "home";

function saveData() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch(e) {
    alert("Data could not be saved. Storage may be full.");
    throw e;
  }
  refreshDashboard();
  $("app-status").textContent = "● Saved";
}

function account(id) {
  return db.accounts.find(a => a.id === id);
}

function accountName(id) {
  return account(id)?.name || "Unknown Account";
}

function findAccount(name) {
  return db.accounts.find(a =>
    a.name.toLowerCase() === String(name).trim().toLowerCase()
  );
}

function updateAccountList() {
  $("account-list").innerHTML = db.accounts
    .slice().sort((a,b)=>a.name.localeCompare(b.name))
    .map(a=>`<option value="${esc(a.name)}"></option>`).join("");
}

function accountInput(id, value="") {
  return `<input id="${id}" list="account-list"
    autocomplete="off" placeholder="Type account name"
    value="${esc(value)}" required>`;
}

function cashOptions(selected="cash") {
  return db.accounts.filter(a=>["Cash","Bank"].includes(a.type))
    .map(a=>`<option value="${esc(a.id)}"
    ${a.id===selected?"selected":""}>${esc(a.name)}</option>`).join("");
}

function saleCalc(s) {
  const gross = round(s.ton * s.rate);
  const taxes = {};
  Object.keys(taxNames).forEach(k => {
    taxes[k] = round(s.ton * num(s.rates[k]));
  });
  const saafi = round(gross - Object.values(taxes).reduce((a,b)=>a+b,0));
  return {gross,...taxes,saafi};
}

function postings() {
  const rows = [];

  db.sales.forEach(s => {
    const c = saleCalc(s);
    const details = s.vehicle;

    rows.push({
      date:s.date, id:s.id, account:s.customer,
      details, debit:c.gross, credit:0, ton:s.ton
    });

    Object.keys(taxNames).forEach(k => rows.push({
      date:s.date,id:s.id,account:k,
      details,debit:0,credit:c[k],ton:s.ton
    }));

    rows.push({
      date:s.date,id:s.id,account:"saafi",
      details,debit:0,credit:c.saafi,ton:s.ton
    });
  });

  db.cash.forEach(c => {
    rows.push({
      date:c.date,id:c.id,account:c.account,
      details:c.details,debit:c.out,credit:c.in,ton:0
    });
    rows.push({
      date:c.date,id:c.id,account:c.fund,
      details:accountName(c.account)+" - "+c.details,
      debit:c.in,credit:c.out,ton:0
    });
  });

  return rows.sort((a,b)=>a.date.localeCompare(b.date));
}

function accountBalance(id, until="9999-12-31") {
  return round(num(account(id)?.opening) +
    postings().filter(r=>r.account===id && r.date<=until)
      .reduce((v,r)=>v+r.debit-r.credit,0));
}

function refreshDashboard() {
  updateAccountList();

  const cash = accountBalance("cash");
  const receivable = db.accounts.filter(a=>a.type==="Customer")
    .reduce((v,a)=>v+Math.max(0,accountBalance(a.id)),0);
  const payable = db.accounts.filter(a=>["Customer","Payable"].includes(a.type))
    .reduce((v,a)=>v+Math.max(0,-accountBalance(a.id)),0);

  $("cash-balance").textContent = money(cash);
  $("receivable").textContent = money(receivable);
  $("payable").textContent = money(payable);
}

function field(label,html) {
  return `<div><label>${label}</label>${html}</div>`;
}

function input(id,type,value="",extra="") {
  return `<input id="${id}" type="${type}"
    value="${esc(value)}" ${extra}>`;
}

function btn(text,action,cls="") {
  return `<button type="button" class="btn ${cls}"
    onclick="${action}">${text}</button>`;
}

function table(headers,rows,footer="") {
  return `<div class="table-wrap"><table>
    <thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>
    ${footer ? `<tfoot><tr>${footer.map(c=>`<td>${c}</td>`).join("")}</tr></tfoot>` : ""}
    </table></div>`;
}

function content(title,html) {
  $("home").hidden = true;
  $("work-page").hidden = false;
  $("page-title").textContent = title;
  $("page-content").innerHTML = html;
}

function openPage(page) {
  currentPage = page;

  document.querySelectorAll(".mobile-nav button").forEach(b=>{
    b.classList.toggle("active",b.dataset.page===page);
  });

  if(page==="home") {
    $("home").hidden=false;
    $("work-page").hidden=true;
    refreshDashboard();
    return;
  }

  const pages = {
    "new-account":()=>accountForm(),
    "accounts":()=>accountsPage(),
    "customers":()=>accountsPage(true),
    "sale":()=>saleForm(),
    "cashbook":()=>cashForm(),
    "sale-records":()=>recordsPage("sales"),
    "cash-records":()=>recordsPage("cash"),
    "settings":()=>settingsPage(),
    "reports":()=>reportsMenu(),
    "backup":()=>backupPage(),
    "restore":()=>restorePage(),
    "ledger":()=>reportPage("ledger"),
    "cash-report":()=>reportPage("cash-report"),
    "customer-balance":()=>reportPage("customer-balance"),
    "sale-report":()=>reportPage("sale-report"),
    "royalty":()=>reportPage("royalty"),
    "fbr":()=>reportPage("fbr"),
    "baloch":()=>reportPage("baloch"),
    "jamadari":()=>reportPage("jamadari"),
    "saafi":()=>reportPage("saafi"),
    "tax-summary":()=>reportPage("tax-summary")
  };

  if(pages[page]) pages[page]();
}

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-page]");
  if(b) {
    openPage(b.dataset.page);
    b.blur();
    document.activeElement?.blur();
  }
});

/* MASTER ACCOUNTS */

function accountForm(id="") {
  const a=account(id);
  const types=["Customer","Payable","Expense","Income","Cash","Bank","Asset","Capital","Other"];

  content(a?"Edit Account":"New Account",`
    <div class="panel">
    <form id="account-form">
    <div class="form-grid">
      ${field("Account Name",input("a-name","text",a?.name||"","required"))}
      ${field("Account Type",`<select id="a-type">
        ${types.map(t=>`<option ${a?.type===t?"selected":""}>${t}</option>`).join("")}
      </select>`)}
      ${field("Opening Balance",input("a-opening","number",Math.abs(a?.opening||0),"min='0' step='0.01'"))}
      ${field("Opening Side",`<select id="a-side">
        <option value="1">Banam / Debit</option>
        <option value="-1" ${a?.opening<0?"selected":""}>Jama / Credit</option>
      </select>`)}
    </div>
    <div class="actions">
      <button class="btn btn-save">${a?"Update":"Save Account"}</button>
      ${btn("All Accounts","openPage('accounts')")}
    </div>
    </form></div>`);

  $("account-form").onsubmit=e=>{
    e.preventDefault();
    const name=$("a-name").value.trim().toUpperCase();
    if(!name) return alert("Enter account name.");
    if(db.accounts.some(x=>x.name.toUpperCase()===name && x.id!==id))
      return alert("Account already exists.");

    const item={
      id:id||uid(),name,
     type:$("a-type").value,
      opening:num($("a-opening").value)*num($("a-side").value)
    };

    if(a) {
      db.history.push({kind:"accounts",action:"edit",old:{...a},time:new Date().toISOString()});
      db.accounts[db.accounts.findIndex(x=>x.id===id)]=item;
    } else db.accounts.push(item);

    saveData();
    alert("Account saved.");
    accountsPage();
  };
}

function accountsPage(customers=false) {
  const rows=db.accounts.filter(a=>!customers||a.type==="Customer");
  content(customers?"Customer Accounts":"All Accounts",`
    <div class="actions">${btn("+ New Account","accountForm()","btn-save")}</div>
    <div class="panel">
    <input id="account-search" placeholder="Search account name">
    <br><br><div id="accounts-table"></div></div>`);

  function draw() {
    const q=$("account-search").value.toLowerCase();
    $("accounts-table").innerHTML=table(
      ["Account Name","Type","Opening","Balance","Action"],
      rows.filter(a=>a.name.toLowerCase().includes(q)).map(a=>[
        esc(a.name),esc(a.type),balance(a.opening),balance(accountBalance(a.id)),
        btn("Edit",`accountForm('${a.id}')`,"btn-edit")
      ])
    );
  }

  $("account-search").oninput=draw;
  draw();
}

/* COAL SALE ENTRY */

function saleForm(id="") {
  const old=db.sales.find(s=>s.id===id);
  const rates=old?.rates||db.rates;

  content(old?"Correct Sale Entry":"New Sale Entry",`
    <div class="panel"><form id="sale-form">
    <div class="form-grid">
      ${field("Date",input("s-date","date",old?.date||today(),"required"))}
      ${field("Customer",accountInput("s-customer",old?accountName(old.customer):""))}
      ${field("Vehicle No",input("s-vehicle","text",old?.vehicle||"","required"))}
      ${field("Mine No",`<select id="s-mine">${["1","2","1+2"].map(m=>
        `<option ${old?.mine===m?"selected":""}>${m}</option>`).join("")}</select>`)}
      ${field("Weight (Ton)",input("s-ton","number",old?.ton||"","min='0.001' step='0.001' required"))}
      ${field("Sale Rate / Ton",input("s-rate","number",old?.rate||"","min='0.01' step='0.01' required"))}
      ${Object.keys(taxNames).map(k=>field(taxNames[k]+" / Ton",
        input("rate-"+k,"number",rates[k],"min='0' step='0.01' required"))).join("")}
    </div>
    <br><div id="sale-calculation"></div>
    <div class="actions">
      <button class="btn ${old?"btn-update":"btn-save"}">${old?"Update Entry":"Save Sale"}</button>
      ${btn("Refresh","saleForm()","btn-refresh")}
      ${btn("Sale Records","recordsPage('sales')")}
    </div></form></div>`);

  function read() {
    return {
      id:id||uid(),
      date:$("s-date").value,
      customer:findAccount($("s-customer").value)?.id,
      vehicle:$("s-vehicle").value.trim().toUpperCase(),
      mine:$("s-mine").value,
      ton:num($("s-ton").value),
      rate:num($("s-rate").value),
      rates:Object.fromEntries(Object.keys(taxNames).map(k=>[
        k,num($("rate-"+k).value)
      ]))
    };
  }

  function calculate() {
    const c=saleCalc(read());
    $("sale-calculation").innerHTML=table(
      ["Particulars","Amount (Rs.)"],
      [
        ["Grand Total",money(c.gross)],
        ...Object.keys(taxNames).map(k=>[taxNames[k],money(c[k])])
      ],
      ["SAAFI SALE",balance(c.saafi)]
    );
  }

  $("sale-form").oninput=calculate;
  calculate();

  $("sale-form").onsubmit=e=>{
    e.preventDefault();
    const s=read();
    if(!s.customer||account(s.customer).type!=="Customer")
      return alert("Select a valid customer account.");
    if(!s.date||!s.vehicle||s.ton<=0||s.rate<=0)
      return alert("Complete all sale details.");

    if(old) {
      db.history.push({kind:"sales",action:"edit",old:{...old},time:new Date().toISOString()});
      db.sales[db.sales.findIndex(x=>x.id===id)]=s;
    } else db.sales.push(s);

    saveData();
    alert(old?"Sale updated.":"Sale saved.");
    old?recordsPage("sales"):saleForm();
  };
}

/* DAILY CASH BOOK */

function cashForm(id="") {
  const old=db.cash.find(c=>c.id===id);

  content(old?"Correct Cash Entry":"Daily Cash Book",`
    <div class="panel"><form id="cash-form">
    <div class="form-grid">
      ${field("Date",input("c-date","date",old?.date||today(),"required"))}
      ${field("Cash / Bank",`<select id="c-fund">${cashOptions(old?.fund)}</select>`)}
      ${field("Previous Balance",`<input id="c-prev" readonly>`)}
      ${field("Closing Balance",`<input id="c-close" readonly>`)}
    </div><br>
    <div class="table-wrap"><table>
    <thead><tr><th>Account Name</th><th>Details</th>
    <th>Banam (Out)</th><th>Jama (In)</th><th>Action</th></tr></thead>
    <tbody id="cash-rows"></tbody></table></div>
    <div class="actions">
      ${old?"":btn("+ Add Row","addCashRow()")}
      <button class="btn ${old?"btn-update":"btn-save"}">${old?"Update Entry":"Save Entries"}</button>
      ${btn("Refresh","cashForm()","btn-refresh")}
      ${btn("Edit Entries","recordsPage('cash')")}
    </div></form></div>`);

  addCashRow(old);

  function calc() {
    const fund=$("c-fund").value;
    const date=$("c-date").value;
    let prev=accountBalance(fund,date);
    if(old && old.fund===fund && old.date<=date)
      prev-=old.in-old.out;

    let closing=prev;
    document.querySelectorAll("#cash-rows tr").forEach(tr=>{
      closing+=num(tr.querySelector(".cin").value)
        -num(tr.querySelector(".cout").value);
    });

    $("c-prev").value=money(prev);
    $("c-close").value=money(closing);
    $("c-close").style.color=closing<0?"#dc2626":closing>0?"#15803d":"#111";
  }

  $("cash-form").oninput=calc;
  calc();

  $("cash-form").onsubmit=e=>{
    e.preventDefault();

    const entries=[];
    const fund=$("c-fund").value;
    const date=$("c-date").value;

    for(const tr of document.querySelectorAll("#cash-rows tr")) {
      const name=tr.querySelector(".caccount").value.trim();
      const details=tr.querySelector(".cdetails").value.trim();
      const out=num(tr.querySelector(".cout").value);
      const incoming=num(tr.querySelector(".cin").value);

      if(!name&&!details&&!out&&!incoming) continue;
      const a=findAccount(name);

      if(!a||a.id===fund)
        return alert("Select a valid account different from cash/bank.");
      if(out<0||incoming<0||(!out&&!incoming)||(out&&incoming))
        return alert("Enter amount in Banam OR Jama.");

      entries.push({
        id:old?id:uid(),date,fund,account:a.id,
        details,out,in:incoming
      });
    }

    if(!entries.length) return alert("Enter at least one transaction.");

    if(old) {
      db.history.push({kind:"cash",action:"edit",old:{...old},time:new Date().toISOString()});
      db.cash[db.cash.findIndex(c=>c.id===id)]=entries[0];
    } else db.cash.push(...entries);

    saveData();
    alert(old?"Entry updated.":"Cash entries saved.");
    old?recordsPage("cash"):cashForm();
  };
}

function addCashRow(c=null) {
  const tbody=$("cash-rows");
  if(!tbody)return;
  const tr=document.createElement("tr");

  tr.innerHTML=`
    <td><input class="caccount" list="account-list"
      autocomplete="off" value="${esc(c?accountName(c.account):"")}"
      placeholder="Account"></td>
    <td><input class="cdetails" value="${esc(c?.details||"")}" placeholder="Details"></td>
    <td><input class="cout" type="number" min="0" step="0.01" value="${c?.out||""}"></td>
    <td><input class="cin" type="number" min="0" step="0.01" value="${c?.in||""}"></td>
    <td>${c?"":`<button type="button" class="btn btn-delete">×</button>`}</td>`;

  tbody.appendChild(tr);

  const del=tr.querySelector("button");
  if(del) del.onclick=()=>{
    tr.remove();
    if(!tbody.children.length)addCashRow();
    $("cash-form").dispatchEvent(new Event("input"));
  };

  tr.querySelectorAll("input").forEach((el,i,arr)=>{
    el.addEventListener("keydown",e=>{
      if(e.key!=="Enter")return;
      e.preventDefault();

      if(i<arr.length-1) arr[i+1].focus();
      else if(tr.nextElementSibling)
        tr.nextElementSibling.querySelector("input").focus();
      else if(!c) {
        addCashRow();
        tbody.lastElementChild.querySelector("input").focus();
      }
    });
  });
}

/* ENTRY CORRECTION */

function recordsPage(kind) {
  const sales=kind==="sales";

  content(sales?"Sale Records / Correction":"Cash Records / Correction",`
    <div class="panel">
    <div class="filters">
      ${field("From Date",input("r-from","date"))}
      ${field("To Date",input("r-to","date",today()))}
      ${field("Search",input("r-search","text","","placeholder='Account / Details'"))}
    </div>
    <div class="actions">
      ${btn("+ New Entry",sales?"saleForm()":"cashForm()","btn-save")}
      ${btn("Deleted Entries / History","historyPage()")}
    </div><div id="record-table"></div></div>`);

  function draw() {
    const from=$("r-from").value||"0000-01-01";
    const to=$("r-to").value||"9999-12-31";
    const q=$("r-search").value.toLowerCase();

    const items=db[kind].filter(r=>{
      const name=accountName(sales?r.customer:r.account);
      return r.date>=from&&r.date<=to&&
        (name+" "+(r.vehicle||r.details||"")).toLowerCase().includes(q);
    }).sort((a,b)=>b.date.localeCompare(a.date));

    $("record-table").innerHTML=table(
      sales?["Date","Customer","Vehicle","Ton","Total","Action"]:
      ["Date","Account","Details","Banam","Jama","Action"],
      items.map(r=>[
        dateText(r.date),esc(accountName(sales?r.customer:r.account)),
        esc(sales?r.vehicle:r.details),
        sales?money(r.ton):money(r.out),
        sales?money(saleCalc(r).gross):money(r.in),
        btn("Edit",`${sales?"saleForm":"cashForm"}('${r.id}')`,"btn-edit")
        +" "+btn("Delete",`deleteEntry('${kind}','${r.id}')`,"btn-delete")
      ])
    );
  }

  ["r-from","r-to","r-search"].forEach(id=>$(id).oninput=draw);
  draw();
}

function deleteEntry(kind,id) {
  if(!confirm("Delete this entry? All related balances will update."))return;
  const old=db[kind].find(r=>r.id===id);
  if(!old)return;

  db.history.push({kind,action:"delete",old:{...old},time:new Date().toISOString()});
  db[kind]=db[kind].filter(r=>r.id!==id);
  saveData();
  recordsPage(kind);
}

function historyPage() {
  content("Entry History",table(
    ["Time","Type","Action","Details","Restore"],
    db.history.map((h,i)=>[
      esc(new Date(h.time).toLocaleString()),
      esc(h.kind),esc(h.action),
      esc(h.old.name||h.old.details||h.old.vehicle||""),
      h.action==="delete"&&!h.restored
        ?btn("Restore",`undoDelete(${i})`,"btn-update"):"—"
    ]).reverse()
  ));
}

function undoDelete(i) {
  const h=db.history[i];
  if(!h||h.restored||h.action!=="delete")return;
  if(db[h.kind].some(r=>r.id===h.old.id))return alert("Entry already exists.");
  if(!confirm("Restore deleted entry?"))return;

  db[h.kind].push(h.old);
  h.restored=true;
  saveData();
  historyPage();
}

/* TAX SETTINGS */

function settingsPage() {
  content("Tax Rates / Settings",`
    <div class="panel"><form id="settings-form">
    <div class="form-grid">
    ${Object.keys(taxNames).map(k=>field(taxNames[k]+" / Ton",
      input("setting-"+k,"number",db.rates[k],"min='0' step='0.01' required"))).join("")}
    </div><div class="actions">
      <button class="btn btn-save">Save Settings</button>
    </div></form>
    <p>New rates apply to new sales only. Previous sales keep their saved rates.</p></div>`);

  $("settings-form").onsubmit=e=>{
    e.preventDefault();
    Object.keys(taxNames).forEach(k=>db.rates[k]=num($("setting-"+k).value));
    saveData();
    alert("Tax rates saved.");
  };
}

/* REPORTS */

const reportNames={
  "cash-report":"Daily Cash Book",
  "ledger":"Account Ledger",
  "customer-balance":"Customer Balance",
  "sale-report":"Coal Sale Report",
  "royalty":"Royalty Report",
  "fbr":"FBR Tax Report",
  "baloch":"Baloch Tax Report",
  "jamadari":"Jamadari Report",
  "saafi":"Saafi Sale Report",
  "tax-summary":"Tax Summary"
};

function reportsMenu() {
  content("Reports",`<div class="panel actions">
    ${Object.keys(reportNames).map(k=>
      btn(reportNames[k],`reportPage('${k}')`)
    ).join("")}</div>`);
}

function reportPage(kind) {
  const start=today().slice(0,7)+"-01";

  content(reportNames[kind],`
    <div class="panel">
    <div class="filters">
      ${field("From Date",input("p-from","date",start))}
      ${field("To Date",input("p-to","date",today()))}
      ${kind==="ledger"?field("Account",accountInput("p-account")):""}
      ${kind==="cash-report"?field("Cash / Bank",`<select id="p-fund">${cashOptions()}</select>`):""}
      ${kind==="sale-report"?field("Customer",accountInput("p-customer")):""}
      ${kind==="sale-report"?field("Mine",`<select id="p-mine"><option value="">All Mines</option><option>1</option><option>2</option><option>1+2</option></select>`):""}
    </div>
    <div class="actions">
      ${btn("View Report",`generateReport('${kind}')`,"btn-save")}
      ${btn("Print / Save PDF",`printReport('${kind}')`,"btn-blue")}
    </div></div>
    <div id="report-result"></div>`);
  if(kind!=="ledger")generateReport(kind);
}

function beforeBalance(id,from) {
  return round(num(account(id)?.opening)+postings()
    .filter(r=>r.account===id&&r.date<from)
    .reduce((v,r)=>v+r.debit-r.credit,0));
}

function generateReport(kind) {
  const from=$("p-from").value||"0000-01-01";
  const to=$("p-to").value||"9999-12-31";
  if(from>to)return alert("Invalid date range.");

  let body="";
  let sub="";
  const within=r=>r.date>=from&&r.date<=to;
  const sum=(arr,k)=>arr.reduce((v,r)=>v+num(r[k]),0);

  if(kind==="sale-report") {
    const name=$("p-customer").value.trim();
    const customer=findAccount(name);
    if(name&&!customer)return alert("Invalid customer.");
    const mine=$("p-mine").value;

    const rows=db.sales.filter(s=>within(s)&&
      (!customer||s.customer===customer.id)&&(!mine||s.mine===mine))
      .sort((a,b)=>a.date.localeCompare(b.date))
      .map(s=>({...s,...saleCalc(s)}));

    body=table(
      ["Date","Customer","V.No","Mine","Ton","Rate","Grand Total","Royalty","FBR","Baloch","Jamadari","Saafi"],
      rows.map(s=>[
        dateText(s.date),esc(accountName(s.customer)),esc(s.vehicle),esc(s.mine),
        money(s.ton),money(s.rate),money(s.gross),money(s.royalty),
        money(s.fbr),money(s.baloch),money(s.jamadari),balance(s.saafi)
      ]),
      ["TOTAL","","","",money(sum(rows,"ton")),"",
        ...["gross","royalty","fbr","baloch","jamadari","saafi"].map(k=>money(sum(rows,k)))]
    );
  }

  else if(kind==="customer-balance") {
    const rows=db.accounts.filter(a=>a.type==="Customer").map(a=>({
      name:a.name,opening:beforeBalance(a.id,from),
      closing:accountBalance(a.id,to)
    }));
    body=table(["Customer","Opening Balance","Closing Balance"],
      rows.map(a=>[esc(a.name),balance(a.opening),balance(a.closing)]),
      ["TOTAL",balance(sum(rows,"opening")),balance(sum(rows,"closing"))]);
  }

  else if(kind==="tax-summary") {
    const rows=Object.keys(taxNames).map(k=>{
      const r=postings().filter(p=>p.account===k&&within(p));
      return {
        name:taxNames[k],opening:beforeBalance(k,from),
        accrued:sum(r,"credit"),paid:sum(r,"debit"),
        closing:accountBalance(k,to)
      };
    });
    body=table(["Tax Account","Opening","Accrued","Paid","Balance"],
      rows.map(r=>[r.name,balance(r.opening),money(r.accrued),money(r.paid),balance(r.closing)]),
      ["TOTAL",balance(sum(rows,"opening")),money(sum(rows,"accrued")),
        money(sum(rows,"paid")),balance(sum(rows,"closing"))]);
  }

  else if(kind==="cash-report") {
    const id=$("p-fund").value;
    sub=accountName(id);
    let running=beforeBalance(id,from);
    const opening=running;

    const rows=db.cash.filter(r=>r.fund===id&&within(r))
      .sort((a,b)=>a.date.localeCompare(b.date));

    body=table(["Date","Account Name","Details","Banam","Jama","Balance"],
      [
        ["","Previous Balance","","","",balance(opening)],
        ...rows.map(r=>{
          running=round(running+r.in-r.out);
          return [dateText(r.date),esc(accountName(r.account)),esc(r.details),
            money(r.out),money(r.in),balance(running)];
        })
      ],
      ["TOTAL","","",money(sum(rows,"out")),money(sum(rows,"in")),balance(running)]);
  }

  else {
    let id=kind;
    if(kind==="ledger") {
      const a=findAccount($("p-account").value);
      if(!a)return alert("Select account.");
      id=a.id;
    }

    sub=accountName(id);
    let running=beforeBalance(id,from);
    const opening=running;
    const rows=postings().filter(r=>r.account===id&&within(r));
    const tax=Object.keys(taxNames).includes(kind);
    const saafi=kind==="saafi";

    if(tax) {
      body=table(["Date","Details","Ton","Amount","Paid","Balance"],
        [
          ["","Opening Balance","","","",balance(opening)],
          ...rows.map(r=>{
            running=round(running+r.debit-r.credit);
            return [dateText(r.date),esc(r.details),money(r.ton),
              money(r.credit),money(r.debit),balance(running)];
          })
        ],
        ["TOTAL","",money(sum(rows,"ton")),money(sum(rows,"credit")),
          money(sum(rows,"debit")),balance(running)]);
    }

    else if(saafi) {
      running=-opening;
      body=table(["Date","Details","Ton","Saafi","Running Total"],
        rows.map(r=>{
          running=round(running+r.credit-r.debit);
          return [dateText(r.date),esc(r.details),money(r.ton),
            money(r.credit-r.debit),balance(running)];
        }),
        ["TOTAL","",money(sum(rows,"ton")),
          money(sum(rows,"credit")-sum(rows,"debit")),balance(running)]);
    }

    else {
      body=table(["Date","Details","Banam","Jama","Balance"],
        [
          ["","Opening Balance","","",balance(opening)],
          ...rows.map(r=>{
            running=round(running+r.debit-r.credit);
            return [dateText(r.date),esc(r.details),money(r.debit),
              money(r.credit),balance(running)];
          })
        ],
        ["TOTAL","",money(sum(rows,"debit")),money(sum(rows,"credit")),balance(running)]);
    }
  }

  const html=`
    <div class="report-header">
      <img src="logo.png" alt="MKB">
      <h1>MANZOOR KHAN AND BROTHER'S</h1>
      <strong>COAL MINE - LAKHRA</strong>
      <h2>${esc(reportNames[kind].toUpperCase())}</h2>
      ${sub?`<p><strong>${esc(sub)}</strong></p>`:""}
      <p>From: ${dateText(from)} &nbsp; To: ${dateText(to)}</p>
    </div>${body}`;

  $("report-result").innerHTML=html;
  $("print-area").innerHTML=html;
  return true;
}

function printReport(kind) {
  if(!generateReport(kind))return;

  let style=$("dynamic-print");
  if(!style) {
    style=document.createElement("style");
    style.id="dynamic-print";
    document.head.appendChild(style);
  }

  style.textContent=kind==="sale-report"
    ?"@page {size:A4 landscape;margin:8mm;} @media print{#print-area td,#print-area th{font-size:8px;padding:3px;}}"
    :"@page {size:A4 portrait;margin:10mm;}";

  window.print();
}

/* BACKUP AND RESTORE */

function backupPage() {
  content("Backup Data",`
    <div class="panel">
      <h3>Complete Accounting Backup</h3>
      <p>Accounts: ${db.accounts.length}</p>
      <p>Sale Entries: ${db.sales.length}</p>
      <p>Cash Entries: ${db.cash.length}</p>
      ${btn("Download Backup","downloadBackup()","btn-save")}
    </div>`);
}

function downloadBackup() {
  const blob=new Blob([JSON.stringify(db,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download="MKB-Backup-"+today()+".json";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function restorePage() {
  content("Restore Data",`
    <div class="panel">
      <h3>Restore Accounting Backup</h3>
      <p>Restoring replaces current data. Download a backup first.</p>
      <div class="actions">
        ${btn("Backup Current Data","downloadBackup()")}
        ${btn("Select Backup File","chooseBackup()","btn-update")}
      </div>
    </div>`);
}

function chooseBackup() {
  $("restore-file").value="";
  $("restore-file").click();
}

$("restore-file").onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;

  try {
    const restored=JSON.parse(await file.text());
    const validId=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]+$/.test(id);
    const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d);

    if(!Array.isArray(restored.accounts)||
       !Array.isArray(restored.sales)||
       !Array.isArray(restored.cash)||
       !restored.rates)throw new Error("Invalid backup");

    if(!restored.accounts.every(a=>validId(a.id)&&typeof a.name==="string"&&Number.isFinite(a.opening)))
      throw new Error("Invalid accounts");

    const ids=new Set(restored.accounts.map(a=>a.id));

    if(ids.size!==restored.accounts.length||
       !["cash","saafi",...Object.keys(taxNames)].every(k=>ids.has(k)))
      throw new Error("Invalid account IDs");

    if(!restored.sales.every(s=>validId(s.id)&&validDate(s.date)&&ids.has(s.customer)&&
      Number.isFinite(s.ton)&&s.ton>0&&Number.isFinite(s.rate)&&s.rate>0&&
      s.rates&&Object.keys(taxNames).every(k=>Number.isFinite(s.rates[k])&&s.rates[k]>=0)))
      throw new Error("Invalid sales");

    if(!restored.cash.every(c=>validId(c.id)&&validDate(c.date)&&ids.has(c.account)&&ids.has(c.fund)&&
      Number.isFinite(c.out)&&Number.isFinite(c.in)&&c.out>=0&&c.in>=0&&
      c.account!==c.fund&&((c.out>0)!==(c.in>0))))
      throw new Error("Invalid cash entries");

    if(!Object.keys(taxNames).every(k=>Number.isFinite(restored.rates[k])&&restored.rates[k]>=0))
      throw new Error("Invalid rates");

    if(!confirm("Replace current data with selected backup?"))return;

    restored.history=[];
    db=restored;
    saveData();
    alert("Backup restored successfully.");
    openPage("home");
  } catch(err) {
    alert("Invalid backup or restore failed.");
  }
};

/* START APPLICATION */

refreshDashboard();
openPage("home");
/* UPDATED PDF AND MOBILE FORMATTING */

const improvedStyle = document.createElement("style");

improvedStyle.textContent = `
@media screen {
    body {
        font-size: 16px !important;
    }

    input, select, textarea, button {
        font-size: 16px !important;
    }

    #report-result th,
    #report-result td {
        font-size: 16px !important;
        padding: 12px 10px !important;
    }

    .table-wrap {
        overflow-x: auto;
    }
}

@media screen and (max-width: 768px) {
    label {
        font-size: 16px !important;
    }

    input, select, button {
        min-height: 44px;
    }

    table th, table td {
        font-size: 15px !important;
    }

    #report-result table {
        min-width: 650px;
    }
}
`;

document.head.appendChild(improvedStyle);

printReport = function(kind) {
    if (!generateReport(kind)) return;

    let style = document.getElementById("dynamic-print");

    if (!style) {
        style = document.createElement("style");
        style.id = "dynamic-print";
        document.head.appendChild(style);
    }

    const sale = kind === "sale-report";

    style.textContent = `
        @page {
            size: A4 ${sale ? "landscape" : "portrait"};
            margin: 8mm;
        }

        @media print {
            #print-area {
                width: 100% !important;
                font-size: 12pt !important;
            }

            #print-area .table-wrap {
                overflow: visible !important;
                width: 100% !important;
            }

            #print-area table {
                display: table !important;
                width: 100% !important;
                min-width: 0 !important;
                border-collapse: collapse !important;
                table-layout: auto !important;
            }

            #print-area table th,
            #print-area table td {
                font-size: ${sale ? "11pt" : "12pt"} !important;
                padding: 8px 4px !important;
                line-height: 1.4 !important;
                white-space: normal !important;
                border: 1px solid #8795a1 !important;
            }

            #print-area th {
                background: #173c50 !important;
                color: white !important;
                font-weight: bold !important;
            }

            #print-area td {
                text-align: right;
            }

            #print-area td:first-child,
            #print-area td:nth-child(2) {
                text-align: left;
            }

            #print-area tfoot td {
                background: #e2e8f0 !important;
                font-weight: bold !important;
            }

            #print-area h1 {
                font-size: 22pt !important;
            }

            #print-area h2 {
                font-size: 18pt !important;
            }

            #print-area p {
                font-size: 12pt !important;
            }

            #print-area thead {
                display: table-header-group;
            }

            #print-area tr {
                break-inside: avoid;
            }

            * {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
        }
    `;

    window.print();
};

/* MKB MOBILE DESIGN UPDATE */

const mkbMobileStyle = document.createElement("style");

mkbMobileStyle.textContent = `
@media screen and (max-width: 768px) {

#cash-form, #sale-form {
  width: 100% !important;
  font-family: Arial, sans-serif;
}

#cash-form .form-grid,
#sale-form .form-grid {
  display: grid !important;
  grid-template-columns: repeat(2,minmax(0,1fr)) !important;
  gap: 10px !important;
}

#cash-form input,
#cash-form select,
#sale-form input,
#sale-form select {
  width: 100% !important;
  box-sizing: border-box !important;
  border: 1px solid #cbd5e1 !important;
  border-radius: 7px !important;
  background: white;
  font-size: 16px !important;
  min-height: 42px !important;
  padding: 8px !important;
}

#cash-form .table-wrap {
  width: 100% !important;
  overflow-x: auto !important;
  min-height: 300px;
  background: white;
  border: 1px solid #94a3b8;
  border-radius: 6px;
}

#cash-form table {
  display: table !important;
  width: 100% !important;
  min-width: 510px !important;
  border-collapse: collapse !important;
}

#cash-form thead {
  display: table-header-group !important;
}

#cash-form tbody {
  display: table-row-group !important;
}

#cash-form tr {
  display: table-row !important;
}

#cash-form th,
#cash-form td {
  display: table-cell !important;
  border: 1px solid #cbd5e1 !important;
  padding: 3px !important;
  font-size: 13px !important;
}

#cash-form td::before,
#cash-form td::after {
  display: none !important;
  content: none !important;
}

#cash-form th {
  background: #173c50 !important;
  color: white !important;
  padding: 10px 4px !important;
  white-space: nowrap;
}

#cash-rows .caccount {
  min-width: 140px !important;
}

#cash-rows .cdetails {
  min-width: 110px !important;
}

#cash-rows .cout,
#cash-rows .cin {
  min-width: 90px !important;
  text-align: right;
}

#cash-rows .cout {
  color: #b91c1c !important;
  background: #fff1f2 !important;
}

#cash-rows .cin {
  color: #15803d !important;
  background: #ecfdf5 !important;
}

#cash-form .actions,
#sale-form .actions {
  display: grid !important;
  grid-template-columns: repeat(2,minmax(0,1fr)) !important;
  gap: 8px !important;
}

#cash-form .btn,
#sale-form .btn {
  min-height: 45px !important;
  border-radius: 7px !important;
  font-weight: bold !important;
}

#cash-form .btn-save,
#sale-form .btn-save {
  background: #15803d !important;
  color: white !important;
}

#c-prev, #c-close {
  font-size: 20px !important;
  font-weight: bold !important;
  background: #e2e8f0 !important;
}

#sale-calculation table {
  width: 100% !important;
  min-width: 0 !important;
}

#sale-calculation th {
  background: #173c50 !important;
  color: white !important;
}

#sale-calculation td {
  padding: 12px 8px !important;
  font-size: 16px !important;
}

#sale-calculation tfoot td {
  background: #dcfce7 !important;
  color: #15803d !important;
  font-size: 21px !important;
  font-weight: bold !important;
}

.mkb-mobile-totals {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin: 12px 0;
}

.mkb-total-box {
  padding: 12px;
  background: white;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 13px;
}

.mkb-total-box strong {
  display: block;
  font-size: 22px;
  margin-top: 5px;
}

}
`;

document.head.appendChild(mkbMobileStyle);

const mkbOriginalCashForm = cashForm;

cashForm = function(id = "") {

  mkbOriginalCashForm(id);

  if (!window.matchMedia("(max-width: 768px)").matches)
    return;

  const form = document.getElementById("cash-form");
  if (!form) return;

  const totals = document.createElement("div");
  totals.className = "mkb-mobile-totals";

  totals.innerHTML = `
    <div class="mkb-total-box">
      Total Banam
      <strong id="mkb-out" style="color:#dc2626">0</strong>
    </div>
    <div class="mkb-total-box">
      Total Jama
      <strong id="mkb-in" style="color:#15803d">0</strong>
    </div>
  `;

  form.querySelector(".actions").before(totals);

  function updateMobileTotals() {

    let out = 0;
    let incoming = 0;

    form.querySelectorAll(".cout").forEach(el => {
      out += Number(el.value) || 0;
    });

    form.querySelectorAll(".cin").forEach(el => {
      incoming += Number(el.value) || 0;
    });

    document.getElementById("mkb-out").textContent =
      Math.trunc(out).toLocaleString("en-PK");

    document.getElementById("mkb-in").textContent =
      Math.trunc(incoming).toLocaleString("en-PK");
  }

  form.addEventListener("input", updateMobileTotals);
  updateMobileTotals();
};


/* MKB FIREBASE CONNECTION */

(async function () {

  const cloudButton = document.createElement("button");

  cloudButton.textContent = "Cloud Login";

  cloudButton.style.cssText = `
    position:fixed;
    top:8px;
    right:8px;
    z-index:9999;
    background:#173c50;
    color:white;
    border:0;
    border-radius:7px;
    padding:10px 15px;
    font-weight:bold;
    cursor:pointer;
  `;

  document.body.appendChild(cloudButton);

  try {

    const base = "https://www.gstatic.com/firebasejs/13.5.1/";

    const { initializeApp } =
      await import(base + "firebase-app.js");

    const {
      getAuth,
      signInWithEmailAndPassword,
      onAuthStateChanged
    } = await import(base + "firebase-auth.js");

    const {
      getFirestore,
      doc,
      getDocFromServer
    } = await import(base + "firebase-firestore.js");

    const firebaseConfig = {
      apiKey: "AIzaSyCq75OxUNwUhwR5v4FO3sG9hgANcln2LAw",
      authDomain: "mkb-accounting.firebaseapp.com",
      projectId: "mkb-accounting",
      storageBucket: "mkb-accounting.firebasestorage.app",
      messagingSenderId: "812989024424",
      appId: "1:812989024424:web:7b85e2ded05a97700dda9d"
    };

    const firebaseApp = initializeApp(firebaseConfig);
    const auth = getAuth(firebaseApp);
    const cloudDB = getFirestore(firebaseApp);

    const cloudRef = doc(
      cloudDB,
      "accounting",
      "connection"
    );

    cloudButton.onclick = function () {

      const dialog = document.createElement("dialog");

      dialog.style.cssText = `
        width:90%;
        max-width:360px;
        border:1px solid #cbd5e1;
        border-radius:12px;
        padding:24px;
      `;

      dialog.innerHTML = `
        <form>
          <h2 style="color:#173c50">
            MKB Accounting Login
          </h2>

          <label>Email</label>
          <input type="email" required
            autocomplete="username"
            style="width:100%;margin:10px 0">

          <label>Password</label>
          <input type="password" required
            autocomplete="current-password"
            style="width:100%;margin:10px 0">

          <button class="btn btn-save">
            Login
          </button>

          <button type="button" class="btn">
            Cancel
          </button>

          <p id="cloud-login-message"></p>
        </form>
      `;

      document.body.appendChild(dialog);
      dialog.showModal();

      const form = dialog.querySelector("form");

      form.querySelector('[type="button"]').onclick =
        () => dialog.close();

      dialog.onclose = () => dialog.remove();

      form.onsubmit = async function (e) {

        e.preventDefault();

        const email = form.querySelector(
          '[type="email"]'
        ).value;

        const password = form.querySelector(
          '[type="password"]'
        ).value;

        const message = dialog.querySelector("p");

        message.textContent = "Connecting...";

        try {

          await signInWithEmailAndPassword(
            auth, email, password
          );

          dialog.close();

        } catch (error) {

          message.textContent = error.code;

        }

      };

    };

    onAuthStateChanged(auth, async user => {

      if (!user) {

        cloudButton.textContent = "Cloud Login";
        return;

      }

      try {

        await getDocFromServer(cloudRef);

        cloudButton.textContent = "Cloud Connected";
        cloudButton.style.background = "#15803d";

      } catch (error) {

        cloudButton.textContent = "Cloud Error";
        cloudButton.style.background = "#dc2626";

        console.error(error);

      }

    });

  } catch (error) {

    cloudButton.textContent = "Cloud Offline";
    console.error(error);

  }

})();

/* MKB AUTOMATIC CLOUD SYNC */

(async function () {

  const BASE =
    "https://www.gstatic.com/firebasejs/13.5.1/";

  const SYNC_KEY = "MKB_SYNC_STATE_V1";

  let ready = false;
  let busy = false;
  let cloudUser = null;
  let cloudRef = null;
  let api = null;

  const originalSave = saveData;

  const clone = value =>
    JSON.parse(JSON.stringify(value));

  let state = JSON.parse(
    localStorage.getItem(SYNC_KEY) || "null"
  );

  const status = document.createElement("button");

  status.textContent = "Sync Loading";

  status.style.cssText = `
    position:fixed;
    bottom:35px;
    right:12px;
    z-index:9999;
    border:0;
    border-radius:6px;
    padding:8px 12px;
    color:white;
    background:#64748b;
    font-size:13px;
    cursor:pointer;
  `;

  document.body.appendChild(status);

  function show(text, color) {
    status.textContent = text;
    status.style.background = color;
  }

  function persist() {
    localStorage.setItem(
      SYNC_KEY,
      JSON.stringify(state)
    );
  }

  function records(data) {

    const result = {};

    for (const kind of [
      "accounts", "sales", "cash"
    ]) {

      for (const item of data[kind]) {
        result[kind + "_" + item.id] = {
          kind,
          item
        };
      }

    }

    result.settings_rates = {
      kind: "rates",
      item: data.rates
    };

    result.settings_history = {
      kind: "history",
      item: data.history
    };

    return result;

  }

  function equal(a, b) {
    return JSON.stringify(a ?? null) ===
           JSON.stringify(b ?? null);
  }

  function applyRecords(items) {

    const next = initialData();

    next.accounts = [];
    next.sales = [];
    next.cash = [];

    for (const value of Object.values(items)) {

      if (!value || value.deleted) continue;

      const record = value.record;

      if (!record) continue;

      if (record.kind === "rates") {
        next.rates = record.item;
      } else if (record.kind === "history") {
        next.history = record.item;
      } else {
        next[record.kind].push(record.item);
      }

    }

    return next;

  }

  function renderLocal() {

    const items = clone(state.remote);

    for (const [id, change] of
         Object.entries(state.pending)) {

      items[id] = change.next;

    }

    db = applyRecords(items);

    localStorage.setItem(
      KEY, JSON.stringify(db)
    );

    refreshDashboard();

  }

  saveData = function () {

    originalSave();

    if (!ready || !state) return;

    const before = state.local;
    const after = records(db);

    const ids = new Set([
      ...Object.keys(before),
      ...Object.keys(after)
    ]);

    for (const id of ids) {

      if (equal(before[id], after[id])) continue;

      const previous = state.pending[id];

      state.pending[id] = {
        base: previous
          ? previous.base
          : state.remote[id] || null,

        next: after[id]
          ? {record: clone(after[id])}
          : {deleted: true}
      };

    }

    state.local = clone(after);
    persist();

    show("● Pending", "#b45309");

    syncNow();

  };

  async function syncNow() {

    if (!ready || !cloudUser || busy) return;

    if (!navigator.onLine) {
      show("● Offline", "#dc2626");
      return;
    }

    busy = true;

    try {

      for (const id of Object.keys(state.pending)) {

        const change = clone(state.pending[id]);

        const ref = api.doc(cloudRef, id);

        await api.runTransaction(
          cloudRef.firestore,
          async transaction => {

            const snap =
              await transaction.get(ref);

            const remote = snap.exists()
              ? snap.data()
              : null;

            if (equal(remote, change.next)) {
              return;
            }

            if (!equal(remote, change.base)) {
              throw new Error(
                "SYNC_CONFLICT: " + id
              );
            }

            transaction.set(ref, change.next);

          }
        );

        state.remote[id] = change.next;

        if (equal(state.pending[id], change)) {
          delete state.pending[id];
        } else if (state.pending[id]) {
          state.pending[id].base = change.next;
        }

        persist();

      }

      const snapshot =
        await api.getDocsFromServer(cloudRef);

      const remote = {};

      snapshot.forEach(item => {
        remote[item.id] = item.data();
      });

      state.remote = remote;

      /*
        Do not replace an open entry form.
        Apply downloaded changes on Home.
      */

      if (
        !$("account-form") &&
        !$("sale-form") &&
        !$("cash-form") &&
        !$("settings-form")
      ) {

        renderLocal();
        state.local = records(db);

      }

      persist();

      if (Object.keys(state.pending).length) {
        show("● Pending", "#b45309");
      } else {
        show("● Synced", "#15803d");
      }

    } catch (error) {

      console.error(error);

      if (
        String(error.message)
          .includes("SYNC_CONFLICT")
      ) {

        show("● Sync Conflict", "#dc2626");

      } else {

        show("● Pending / Offline", "#b45309");

      }

    } finally {

      busy = false;

    }

  }

  status.onclick = syncNow;

  try {

    const {getApp} =
      await import(BASE + "firebase-app.js");

    const {
      getAuth,
      onAuthStateChanged
    } = await import(BASE + "firebase-auth.js");

    api = await import(
      BASE + "firebase-firestore.js"
    );

    
let app = null;

for (let attempt = 0; attempt < 60; attempt++) {
  try {
    app = getApp();
    break;
  } catch (error) {
    await new Promise(resolve =>
      setTimeout(resolve, 500)
    );
  }
}

if (!app) {
  throw new Error("Firebase initialization timeout");
}

    const auth = getAuth(app);
    const firestore = api.getFirestore(app);

    onAuthStateChanged(auth, async user => {

      cloudUser = user;

      if (!user) {

        ready = false;
        show("● Login Required", "#64748b");
        return;

      }

      cloudRef = api.collection(
        firestore,
        "mkb_records_v1"
      );

      try {

        if (!state) {

          show("● First Setup", "#b45309");

          const snapshot =
            await api.getDocsFromServer(cloudRef);

          if (!confirm(
            "Start fresh cloud accounting? " +
            "Old sample entries will be replaced. " +
            "Make sure backup is saved."
          )) {

            show("● Setup Pending", "#b45309");
            return;

          }

          localStorage.setItem(
            "MKB_BEFORE_CLOUD_BACKUP",
            JSON.stringify(db)
          );

          const remote = {};

          snapshot.forEach(item => {
            remote[item.id] = item.data();
          });

          if (!snapshot.size) {

            const defaults =
              records(initialData());

            const batch =
              api.writeBatch(firestore);

            for (const [id, record] of
                 Object.entries(defaults)) {

              const value = {record};

              batch.set(
                api.doc(cloudRef, id),
                value
              );

              remote[id] = value;

            }

            await batch.commit();

          }

          state = {
            remote,
            pending: {},
            local: {}
          };

          renderLocal();

          state.local = records(db);

          persist();

          openPage("home");

        }

        ready = true;

        await syncNow();

      } catch (error) {

        console.error(error);

        show("● Setup Error", "#dc2626");

      }

    });

    window.addEventListener(
      "online", syncNow
    );

    window.addEventListener(
      "offline", () => {
        show("● Offline", "#dc2626");
      }
    );

    setInterval(() => {

      if (document.visibilityState === "visible") {
        syncNow();
      }

    }, 30000);

    const originalOpenPage = openPage;

    openPage = function (page) {

      originalOpenPage(page);

      if (page === "home") {
        syncNow();
      }

    };

  } catch (error) {

    console.error(error);

    show("● Cloud Unavailable", "#dc2626");

  }

})();
