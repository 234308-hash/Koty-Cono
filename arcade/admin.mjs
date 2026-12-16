const $=id=>document.getElementById(id);
const form=$('config');
let key='';
const number=name=>Number(form.elements[name].value);
const date=name=>form.elements[name].value ? new Date(form.elements[name].value).valueOf() : null;
const timestamp=value=>value===null?'':new Date(value-new Date(value).getTimezoneOffset()*60_000).toISOString().slice(0,16);
const columns=[
  ['Visits','visits'],['Starts','starts'],['Completed','completed'],['Wins','wins'],['Losses','losses'],
  ['Avg score',row=>row.completed?(row.score/row.completed).toFixed(1):'0'],
  ['Avg duration',row=>row.completed?(row.duration/row.completed/1000).toFixed(1)+'s':'0s'],
  ['Issued','issued'],['Redeemed','redeemed'],['Shop clicks','shop'],['Demo orders','demoOrders'],
  ['Demo discount',row=>egp(row.demoDiscountCost)],['Paid orders','paidOrders'],['Paid revenue',row=>egp(row.paidRevenue)],
  ['Conversion',row=>row.visits?(100*row.paidOrders/row.visits).toFixed(1)+'%':'0%'],
  ['Discount cost',row=>egp(row.discountCost)]
];
const egp=n=>'EGP '+((n??0)/100).toFixed(2);
function element(tag,text) {const node=document.createElement(tag);node.textContent=String(text);return node;}
function value(row,get) {return typeof get==='function'?get(row):row[get]??0;}
async function call(action,body) {
  const response=await fetch('/api/scoop-quest?action='+action,{
    method:body?'POST':'GET',headers:{ 'Authorization':'Bearer '+key,...(body?{'Content-Type':'application/json'}:{}) },
    body:body&&JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(10000)
  });
  const result=await response.json();
  if(!response.ok)throw new Error(result.error??'Dashboard unavailable');
  return result;
}
function analytics(data) {
  const total={};
  const channels=Object.entries(data.analytics);
  for(const [,row] of channels) for(const [k,n] of Object.entries(row)) if(typeof n==='number')total[k]=(total[k]??0)+n;
  $('metrics').replaceChildren(...columns.map(([label,get])=>{
    const item=element('div','');
    item.append(element('strong',value(total,get)),element('small',label));
    return item;
  }));
  $('columns').replaceChildren(...['Source / campaign',...columns.map(c=>c[0])].map(label=>element('th',label)));
  $('channels').replaceChildren(...channels.map(([source,row])=>{
    const tr=element('tr','');
    tr.append(element('th',source),...columns.map(([,get])=>element('td',value(row,get))));
    return tr;
  }));
}
async function refresh(readSettings=false) {
  try {
    const data=await call('admin');
    $('access').hidden=true;$('dashboard').hidden=false;
    if(readSettings) {
      const r=data.rules;
      const values={ at1:r.tiers[0].at,p1:r.tiers[0].percent,at2:r.tiers[1].at,p2:r.tiers[1].percent,
        expiryHours:r.expiryHours,cap:r.cap,minimum:r.minimum/100,maximum:r.maximum/100,budget:r.budget/100,
        opens:timestamp(r.opens),closes:timestamp(r.closes) };
      for(const [k,v] of Object.entries(values))form.elements[k].value=v;
      form.elements.disabled.checked=r.disabled;
    }
    analytics(data);
    $('notice').textContent=data.sandbox?'Sandbox dashboard · test discounts only.':'Production dashboard · coupon issuance and redemption disabled.';
  } catch(error) { $('notice').textContent=error.message; }
}
$('access').addEventListener('submit',event=>{event.preventDefault();key=event.target.elements.key.value;event.target.reset();void refresh(true);});
$('refresh').addEventListener('click',()=>refresh());
$('lock').addEventListener('click',()=>{key='';$('access').hidden=false;$('dashboard').hidden=true;$('notice').textContent='Dashboard locked.';});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  try {
    await call('settings',{ rules:{
      tiers:[{at:number('at1'),percent:number('p1')},{at:number('at2'),percent:number('p2')}],
      expiryHours:number('expiryHours'),cap:number('cap'),minimum:Math.round(number('minimum')*100),
      maximum:Math.round(number('maximum')*100),budget:Math.round(number('budget')*100),
      opens:date('opens'),closes:date('closes'),disabled:form.elements.disabled.checked
    } });
    $('notice').textContent='Campaign settings saved.';
  } catch(error) { $('notice').textContent=error.message; }
});
