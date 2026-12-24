'use client';
import {useCallback,useEffect,useState} from 'react';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '@/components/reui/table';
import {Search,ArrowLeft,ArrowRight,Download} from 'lucide-react';
import StationMap from './StationMap';
import CabinetTaskButton from './CabinetTaskButton';
import StationAdminTools from './StationAdminTools';
import BatteryAdminTools from './BatteryAdminTools';
import MaintenanceAdminTools from './MaintenanceAdminTools';
import RiderAdminTools from './RiderAdminTools';
import BatteryRecord from './BatteryRecord';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';

type PageData={data:Record<string,any>[];page:number;size:number;total:number;summary?:Record<string,any>;ledger?:Record<string,any>[];swaps?:Record<string,any>[]};
function useData(endpoint:string,params=''){
 const [result,setResult]=useState<PageData|null>(null),[page,setPage]=useState(1),[query,setQuery]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const load=useCallback(async()=>{setLoading(true);try{const search=new URLSearchParams({page:String(page),size:'20',...(query?{search:query}:{})});const response=await fetch(`/api/fleet/${endpoint}?${search}${params?`&${params}`:''}`,{cache:'no-store'});const value=await response.json();if(!response.ok)throw Error(value.error||'Could not load module');setResult(value);setError('')}catch(cause){setError(cause instanceof Error?cause.message:'Could not load module')}finally{setLoading(false)}},[endpoint,page,query,params]);
 useEffect(()=>{const params=new URLSearchParams(window.location.search);const pageValue=Number(params.get('page'));if(Number.isInteger(pageValue)&&pageValue>0)setPage(pageValue);if(params.get('search'))setQuery(params.get('search')||'')},[]);useEffect(()=>{const url=new URL(window.location.href);if(page>1)url.searchParams.set('page',String(page));else url.searchParams.delete('page');if(query)url.searchParams.set('search',query);else url.searchParams.delete('search');window.history.replaceState({},'',url)},[page,query]);useEffect(()=>{void load()},[load]);return {result,page,setPage,query,setQuery,error,loading,reload:load};
}
function Empty({text}:{text:string}){return <div className="emptyState"><Search size={26}/><strong>{text}</strong></div>}
function Pager({page,total,onChange}:{page:number;total:number;onChange:(value:number)=>void}){return <div className="tablePagination"><span>{total} records</span><div><button className="iconButton" disabled={page<=1} onClick={()=>onChange(page-1)} aria-label="Previous page"><ArrowLeft size={14}/></button><span>Page {page} / {Math.max(1,Math.ceil(total/20))}</span><button className="iconButton" disabled={page*20>=total} onClick={()=>onChange(page+1)} aria-label="Next page"><ArrowRight size={14}/></button></div></div>}
function SearchBar({query,onChange}:{query:string;onChange:(value:string)=>void}){return <label className="moduleSearch"><Search size={15}/><input value={query} onChange={event=>onChange(event.target.value)} placeholder="Search records"/></label>}
function DataState({error,loading,empty}:{error:string;loading:boolean;empty:boolean}){if(error)return <p className="opsError" role="alert">{error}</p>;if(loading)return <p className="opsStatus">Loading records…</p>;if(empty)return <Empty text="No matching records"/>;return null}
function RecordInspector({title,fields,links,onClose}:{title:string;fields:{label:string;value:string}[];links:{label:string;href:string}[];onClose:()=>void}){return <section className="recordInspector" aria-label={title+' details'}><div className="recordInspectorHead"><div><span>RECORD DETAILS</span><h3>{title}</h3></div><button className="uiButton secondary" onClick={onClose}>Close</button></div><dl>{fields.map(field=><div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl><div className="recordInspectorLinks">{links.map(link=><a key={link.label} href={link.href}>{link.label} →</a>)}</div></section>}
function Export({rows,name}:{rows:Record<string,any>[];name:string}){return <button className="uiButton secondary" onClick={()=>{const keys=[...new Set(rows.flatMap(row=>Object.keys(row)))];const text=[keys.join(','),...rows.map(row=>keys.map(key=>JSON.stringify(row[key]??'')).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([text],{type:'text/csv'}));const link=document.createElement('a');link.href=url;link.download=name;link.click();URL.revokeObjectURL(url)}}><Download size={14}/>Export page</button>}

function RiderAccessControl({id,status,onChanged}:{id:string;status:string;onChanged:()=>void}){const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');async function change(action:'suspend'|'restore'){setBusy(true);setMessage('');try{const response=await fetch(`/api/fleet/riders/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({action,reason})});const result=await response.json();if(!response.ok)throw Error(result.error||'Access update failed');setReason('');setMessage(action==='suspend'?'Access suspended. Future unlocks and ride starts are denied.':'Rider access restored to its previous account status.');onChanged()}catch(cause){setMessage(cause instanceof Error?cause.message:'Access update failed')}finally{setBusy(false)}}return <div className="riderAccessControl"><strong>Rider app access: {status}</strong><p>Suspending denies future bike unlock and ride start requests. Riders may still lock an assigned bike; remote device controls and wallet records stay separate.</p><label>Reason<input value={reason} onChange={event=>setReason(event.target.value)} minLength={5} maxLength={500} placeholder="Required for the audit record"/></label><button className="uiButton secondary" disabled={busy||reason.trim().length<5} onClick={()=>void change(status==='suspended'?'restore':'suspend')}>{busy?'Saving…':status==='suspended'?'Restore previous access':'Suspend rider access'}</button>{message&&<p role="status">{message}</p>}</div>}
function RiderAssignmentControl({id,vehicles,assignments,onChanged}:{id:string;vehicles:Record<string,any>[];assignments:Record<string,any>[];onChanged:()=>void}){const current=assignments.find(item=>!item.endedAt),[assetId,setAssetId]=useState(current?.assetId||''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');useEffect(()=>setAssetId(current?.assetId||''),[current?.assetId]);async function save(){setBusy(true);setMessage('');try{const action=assetId?'assign_bike':'unassign_bike',response=await fetch(`/api/fleet/riders/${encodeURIComponent(id)}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({action,assetId:assetId||current?.assetId,reason})}),result=await response.json();if(!response.ok)throw Error(result.error||'Bike assignment failed');setReason('');setMessage(assetId?'Bike assignment updated.':'Bike unassigned.');onChanged()}catch(cause){setMessage(cause instanceof Error?cause.message:'Bike assignment failed')}finally{setBusy(false)}}return <div className="riderAssignment"><strong>Assigned bike</strong><select aria-label="Assigned bike" value={assetId} onChange={event=>setAssetId(event.target.value)}><option value="">No bike assigned</option>{vehicles.map(vehicle=><option key={vehicle.id} value={vehicle.id}>{vehicle.serialNumber} · {vehicle.bike.name}</option>)}</select><input value={reason} onChange={event=>setReason(event.target.value)} minLength={5} maxLength={500} placeholder="Reason required for audit"/><button className="uiButton secondary" disabled={busy||reason.trim().length<5||assetId===current?.assetId&&!!assetId||!assetId&&!current} onClick={()=>void save()}>{busy?'Saving…':assetId?'Assign selected bike':'Unassign bike'}</button>{message&&<small role="status">{message}</small>}<p>Only active, connected bikes can be assigned. Reassignment ends the previous assignment; device access follows the current assignment.</p></div>}
function RiderDetails({id,onClose}:{id:string;onClose:()=>void}){const [data,setData]=useState<any>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);useEffect(()=>{let active=true;fetch(`/api/fleet/riders/${encodeURIComponent(id)}`,{cache:'no-store'}).then(async response=>{const value=await response.json();if(!response.ok)throw Error(value.error||'Rider details unavailable');return value.data}).then(value=>{if(active)setData(value)}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Rider details unavailable')});return()=>{active=false}},[id,refresh]);return <div className="riderDetails"><div className="riderDetailsHeader"><strong>{data?`${data.user.firstName} ${data.user.lastName}`:'Rider record'}</strong><button className="uiButton secondary" onClick={onClose}>Close</button></div>{error&&<p className="opsError" role="alert">{error}</p>}{!data&&!error&&<p className="opsStatus">Loading rider records…</p>}{data&&<><div className="riderFacts"><span>{data.user.phone||'No phone'} · {data.user.customerStatus}</span><span>Joined {new Date(data.user.createdAt).toLocaleDateString()}</span></div><RiderAssignmentControl id={id} vehicles={data.vehicles} assignments={data.assignments} onChanged={()=>setRefresh(value=>value+1)}/><RiderAccessControl id={id} status={data.user.customerStatus} onChanged={()=>setRefresh(value=>value+1)}/><h4>Bike assignment history</h4>{data.assignments.length?data.assignments.map((item:any)=><p key={item.id}>{item.serialNumber} · {item.bike} · {new Date(item.startedAt).toLocaleDateString()} – {item.endedAt?new Date(item.endedAt).toLocaleDateString():'Current'}</p>):<p>No assignment history</p>}<h4>Trips</h4>{data.trips.length?data.trips.map((item:any)=><p key={item.id}>{new Date(item.startedAt).toLocaleString()} · {item.endedAt?(String(item.source).startsWith('rider_reported')?'Rider reported · needs OMNI verification':'Completed'):'Active'} · {item.distanceKm==null?'Distance unavailable':`${item.distanceKm} km`}</p>):<p>No trip records</p>}<h4>Battery swaps</h4>{data.swaps.length?data.swaps.map((item:any)=><p key={item.id}>{item.cabinet} · {item.batterySn} · {item.paymentStatus} / {item.status} · ₦{(item.amountKobo/100).toLocaleString()}</p>):<p>No battery swap records</p>}<h4>Support and service history</h4>{data.tasks.length?data.tasks.map((item:any)=><p key={item.id}>{item.title} · {item.status} · {item.priority}</p>):<p>No support tasks</p>}{data.finance&&<><h4>Wallet (finance access)</h4><p>{data.finance.wallet?`Available balance ₦${data.finance.wallet.mainBalance.toLocaleString()} · locked savings ₦${data.finance.wallet.lockedSaving.toLocaleString()}`:'Wallet not created'}</p>{data.finance.transactions.map((item:any)=><p key={item.id}>{item.provider} · {item.status} · {item.currency} {item.amount.toLocaleString()} · {item.providerRef||'No provider reference'}</p>)}</>}</>}</div>}
export function RiderDirectory(){
 const [statusFilter,setStatusFilter]=useState<'all'|'assigned'|'unassigned'|'suspended'>('all');
 const state=useData('riders',statusFilter==='all'?'':`status=${statusFilter}`);
 const rows=state.result?.data||[];
 const summary=state.result?.summary as {total?:number;assigned?:number;unassigned?:number;suspended?:number;buckets?:{label:string;count:number}[]}|undefined;
 const [selected,setSelected]=useState('');
 const bucketColors=['#15836b','#4273c3','#bd3e4c'];
 return <>
  <div className="reportMetrics" style={{padding:0,marginBottom:18}}>
   <div><span>Total riders</span><strong>{summary?.total??state.result?.total??rows.length}</strong></div>
   <div><span>Assigned bike</span><strong>{summary?.assigned??0}</strong></div>
   <div><span>Unassigned</span><strong>{summary?.unassigned??0}</strong></div>
   <div><span>Suspended</span><strong>{summary?.suspended??0}</strong></div>
  </div>
  <RiderAdminTools onSaved={()=>void state.reload()}/>
  {Array.isArray(summary?.buckets)&&summary.buckets.some(b=>b.count>0)&&(
   <div className="fleetReportCharts" style={{gridTemplateColumns:'1fr'}}>
    <section>
     <h3>Rider fleet allocation &amp; access status</h3>
     <p>Breakdown of riders with assigned bikes, unassigned accounts, and suspended access</p>
     <div className="fleetChartCanvas" style={{height:210}}>
      <ResponsiveContainer width="100%" height="100%">
       <BarChart data={summary.buckets}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2"/>
        <XAxis dataKey="label"/>
        <YAxis allowDecimals={false}/>
        <Tooltip/>
        <Bar dataKey="count" name="Riders" radius={[6,6,0,0]}>
         {summary.buckets.map((_,idx)=><Cell key={idx} fill={bucketColors[idx%bucketColors.length]}/>)}
        </Bar>
       </BarChart>
      </ResponsiveContainer>
     </div>
    </section>
   </div>
  )}
  <div className="filterTabs" style={{marginBottom:12}}>
   {([['all','All riders'],['assigned','With bike'],['unassigned','Unassigned'],['suspended','Suspended']] as const).map(([key,label])=>(
    <button key={key} aria-pressed={statusFilter===key} onClick={()=>{setStatusFilter(key);state.setPage(1)}}>{label}</button>
   ))}
  </div>
  <SearchBar query={state.query} onChange={value=>{state.setQuery(value);state.setPage(1)}}/>
  <DataState error={state.error} loading={state.loading} empty={!rows.length}/>
  <Table>
   <TableHeader><TableRow>{['Rider','Phone / Email','Account','Active bike','Since','Details'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader>
   <TableBody>
    {rows.map(row=>(
     <TableRow key={row.id}>
      <TableCell><strong>{row.name}</strong></TableCell>
      <TableCell>{row.phone||'—'}<small className="tableSub">{row.email||''}</small></TableCell>
      <TableCell><span className={`statusBadge ${row.customerStatus==='suspended'?'warning':row.customerStatus==='active_bnpl'?'positive':'neutral'}`}>{row.customerStatus}</span></TableCell>
      <TableCell>{row.activeAsset||'Unassigned'}</TableCell>
      <TableCell>{row.assignedAt?new Date(row.assignedAt).toLocaleDateString():'—'}</TableCell>
      <TableCell><button className="uiButton secondary" onClick={()=>setSelected(row.id)}>Open record</button></TableCell>
     </TableRow>
    ))}
   </TableBody>
  </Table>
  <Pager page={state.page} total={state.result?.total||0} onChange={state.setPage}/>
  {selected&&<RiderDetails id={selected} onClose={()=>{setSelected('');void state.reload()}}/>}
 </>;
}
export function TripsDirectory(){const state=useData('trips');const rows=state.result?.data||[];return <><SearchBar query={state.query} onChange={value=>{state.setQuery(value);state.setPage(1)}}/><DataState error={state.error} loading={state.loading} empty={!rows.length}/><Table><TableHeader><TableRow>{['Bike','Rider','Start','End','Distance','Source / status'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map(row=><TableRow key={row.id}><TableCell>{row.serialNumber}</TableCell><TableCell>{row.riderName||'Not linked'}</TableCell><TableCell>{new Date(row.startedAt).toLocaleString()}</TableCell><TableCell>{row.endedAt?new Date(row.endedAt).toLocaleString():'In progress'}</TableCell><TableCell>{row.distanceKm==null?'—':`${row.distanceKm.toFixed(1)} km`}</TableCell><TableCell>{String(row.source||'unknown').startsWith('rider_reported')?'Needs OMNI verification':row.endedAt?'OMNI confirmed':'Active'}</TableCell></TableRow>)}</TableBody></Table><Pager page={state.page} total={state.result?.total||0} onChange={state.setPage}/></>}
export function SwapDirectory(){const state=useData('swaps'),rows=state.result?.data||[],[selected,setSelected]=useState('');const current=rows.find(row=>row.id===selected);return <><SearchBar query={state.query} onChange={value=>{state.setQuery(value);state.setPage(1)}}/><DataState error={state.error} loading={state.loading} empty={!rows.length}/><Table><TableHeader><TableRow>{['Swap','Rider','Station','Battery','Payment','Cabinet outcome','Amount','Updated','Details'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map(row=><TableRow key={row.id}><TableCell>{row.id.slice(0,10)}</TableCell><TableCell>{row.riderName}</TableCell><TableCell>{row.station}</TableCell><TableCell>{row.batterySn}</TableCell><TableCell>{row.paymentStatus}</TableCell><TableCell>{row.status}</TableCell><TableCell>₦{(row.amountKobo/100).toLocaleString()}</TableCell><TableCell>{new Date(row.updatedAt).toLocaleString()}</TableCell><TableCell><button className="uiButton secondary" onClick={()=>setSelected(row.id)}>Inspect</button></TableCell></TableRow>)}</TableBody></Table><Pager page={state.page} total={state.result?.total||0} onChange={state.setPage}/>{current&&<><RecordInspector title={'Swap '+current.id.slice(0,10)} onClose={()=>setSelected('')} fields={[{label:'Rider',value:current.riderName},{label:'Station',value:current.station},{label:'Battery serial',value:current.batterySn},{label:'Payment',value:current.paymentStatus},{label:'Cabinet fulfilment',value:current.status},{label:'Accepted charge',value:`₦${(current.amountKobo/100).toLocaleString()}`},{label:'Last updated',value:new Date(current.updatedAt).toLocaleString()},{label:'Next action',value:current.status==='unknown'?'Reconcile cabinet outcome before any repeat dispense or refund.':current.paymentStatus!=='paid'?'Verify payment before cabinet fulfilment.':current.status==='completed'?'No action required.':'Inspect cabinet outcome and escalate if it remains pending.'}]} links={[{label:'Find station',href:`/fleet/stations?search=${encodeURIComponent(current.station)}`},{label:'Review finance',href:`/fleet/finance?search=${encodeURIComponent(current.id)}`}]}/>{!['completed','failed'].includes(current.status)&&<div className="swapTaskAction"><CabinetTaskButton cabinetId={current.cabinetId} name={current.station}/></div>}</>}</>}
export function StationsDirectory({apiKey}:{apiKey:string}){
 const state=useData('stations');
 const rows=state.result?.data||[];
 const [busyId,setBusyId]=useState('');
 async function toggleStation(row:Record<string,any>,patch:Record<string,unknown>){
  setBusyId(row.id);
  try{
   const res=await fetch(`/api/fleet/stations/${encodeURIComponent(row.id)}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify(patch)});
   if(res.ok)await state.reload();
  }finally{setBusyId('');}
 }
 const onlineCount=rows.filter(r=>r.onlineStatus===1).length;
 const publishedCount=rows.filter(r=>r.enabled).length;
 const totalBatteries=rows.reduce((sum,r)=>sum+Number(r.available||0),0);
 return <>
  <div className="reportMetrics" style={{padding:0,marginBottom:18}}>
   <div><span>Total stations</span><strong>{state.result?.total??rows.length}</strong></div>
   <div><span>Online cabinets</span><strong>{onlineCount}</strong></div>
   <div><span>Published to riders</span><strong>{publishedCount}</strong></div>
   <div><span>Batteries available</span><strong>{totalBatteries}</strong></div>
  </div>
  <StationAdminTools stations={rows.map(row=>({id:row.id,name:row.name}))} onSaved={()=>void state.reload()}/>
  {rows.length>0&&(
   <div className="fleetReportCharts" style={{gridTemplateColumns:'1fr'}}>
    <section>
     <h3>Batteries available by station</h3>
     <p>Live cabinet battery availability across registered swap stations</p>
     <div className="fleetChartCanvas" style={{height:220}}>
      <ResponsiveContainer width="100%" height="100%">
       <BarChart data={rows.map(r=>({name:String(r.name).slice(0,18),available:Number(r.available||0)}))}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2"/>
        <XAxis dataKey="name"/>
        <YAxis allowDecimals={false}/>
        <Tooltip/>
        <Bar dataKey="available" name="Batteries ready" fill="#15836b" radius={[6,6,0,0]}/>
       </BarChart>
      </ResponsiveContainer>
     </div>
    </section>
   </div>
  )}
  <SearchBar query={state.query} onChange={value=>{state.setQuery(value);state.setPage(1)}}/>
  <DataState error={state.error} loading={state.loading} empty={!rows.length}/>
  {rows.length>0&&<StationMap stations={rows as {id:string;name:string;latitude:number|null;longitude:number|null;onlineStatus:number;available:number}[]} apiKey={apiKey}/>}
  <Table>
   <TableHeader><TableRow>{['Station','Address','Batteries','Connectivity','Published','Last sync','Actions'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader>
   <TableBody>
    {rows.map(row=>(
     <TableRow key={row.id}>
      <TableCell><strong>{row.name}</strong></TableCell>
      <TableCell>{row.address}</TableCell>
      <TableCell>{row.available}</TableCell>
      <TableCell><span className={`statusBadge ${row.onlineStatus===1?'positive':'neutral'}`}>{row.onlineStatus===1?'Online':'Offline'}</span></TableCell>
      <TableCell><span className={`statusBadge ${row.enabled?'positive':'warning'}`}>{row.enabled?'Published':'Hidden'}</span></TableCell>
      <TableCell>{row.syncedAt?new Date(row.syncedAt).toLocaleString():'Never'}</TableCell>
      <TableCell>
       <button className="uiButton secondary" disabled={busyId===row.id} onClick={()=>void toggleStation(row,{enabled:!row.enabled})}>
        {row.enabled?'Hide':'Publish'}
       </button>
      </TableCell>
     </TableRow>
    ))}
   </TableBody>
  </Table>
  <Pager page={state.page} total={state.result?.total||0} onChange={state.setPage}/>
 </>;
}
export function BatteriesDirectory(){
 const state=useData('batteries');
 const rows=state.result?.data||[];
 const summary=state.result?.summary as {total?:number;inStation?:number;charging?:number;maintenance?:number;avgSoc?:number|null;socBuckets?:{bucket:string;count:number}[]}|undefined;
 const [selected,setSelected]=useState('');
 const [busyId,setBusyId]=useState('');
 async function updateBattery(id:string,patch:Record<string,unknown>){
  setBusyId(id);
  try{
   const res=await fetch('/api/fleet/batteries',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({id,...patch})});
   if(res.ok)await state.reload();
  }finally{setBusyId('');}
 }
 const bucketColors=['#15836b','#4273c3','#c47b11','#bd3e4c'];
 return <>
  <div className="reportMetrics" style={{padding:0,marginBottom:18}}>
   <div><span>Total battery packs</span><strong>{summary?.total??rows.length}</strong></div>
   <div><span>Ready in stations</span><strong>{summary?.inStation??0}</strong></div>
   <div><span>Charging / Maintenance</span><strong>{(summary?.charging??0)+(summary?.maintenance??0)}</strong></div>
   <div><span>Average SoC</span><strong>{summary?.avgSoc!=null?`${summary.avgSoc}%`:'—'}</strong></div>
  </div>
  <BatteryAdminTools onSaved={()=>void state.reload()}/>
  {Array.isArray(summary?.socBuckets)&&summary.socBuckets.some(b=>b.count>0)&&(
   <div className="fleetReportCharts" style={{gridTemplateColumns:'1fr'}}>
    <section>
     <h3>Battery charge distribution (SoC)</h3>
     <p>Registered pack charge bands across Full, Medium, Low, and Warning states</p>
     <div className="fleetChartCanvas" style={{height:220}}>
      <ResponsiveContainer width="100%" height="100%">
       <BarChart data={summary.socBuckets}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2"/>
        <XAxis dataKey="bucket"/>
        <YAxis allowDecimals={false}/>
        <Tooltip/>
        <Bar dataKey="count" name="Battery packs" radius={[6,6,0,0]}>
         {summary.socBuckets.map((_,idx)=><Cell key={idx} fill={bucketColors[idx%bucketColors.length]}/>)}
        </Bar>
       </BarChart>
      </ResponsiveContainer>
     </div>
    </section>
   </div>
  )}
  <SearchBar query={state.query} onChange={value=>{state.setQuery(value);state.setPage(1)}}/>
  <DataState error={state.error} loading={state.loading} empty={!rows.length}/>
  <Table>
   <TableHeader><TableRow>{['Serial','Model','Station','Charge (SoC)','Health','Status','Last event','Actions'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader>
   <TableBody>
    {rows.map(row=>(
     <TableRow key={row.batterySn}>
      <TableCell><strong>{row.batterySn}</strong></TableCell>
      <TableCell>{row.model||'—'}</TableCell>
      <TableCell>{row.station||'Unassigned'}</TableCell>
      <TableCell>{row.stateOfCharge!=null?`${row.stateOfCharge}%`:'Unavailable'}</TableCell>
      <TableCell><span className={`statusBadge ${row.healthStatus==='healthy'?'positive':row.healthStatus==='warning'||row.healthStatus==='maintenance'?'warning':'neutral'}`}>{row.healthStatus||'unknown'}</span></TableCell>
      <TableCell>{row.status||'—'}</TableCell>
      <TableCell>{row.lastSwap?new Date(row.lastSwap).toLocaleString():'—'}</TableCell>
      <TableCell>
       <div style={{display:'flex',gap:6}}>
        {row.registered&&row.id&&(
         <select className="opsAssignee" aria-label={`Status for ${row.batterySn}`} value={row.status} disabled={busyId===row.id} onChange={e=>void updateBattery(row.id,{status:e.target.value})}>
          <option value="in_station">In station</option>
          <option value="charging">Charging</option>
          <option value="in_use">In use</option>
          <option value="maintenance">Maintenance</option>
         </select>
        )}
        <button className='uiButton secondary' onClick={()=>setSelected(row.batterySn)}>Inspect</button>
       </div>
      </TableCell>
     </TableRow>
    ))}
   </TableBody>
  </Table>
  <Pager page={state.page} total={state.result?.total||0} onChange={state.setPage}/>
  {selected&&<BatteryRecord serial={selected} onClose={()=>setSelected('')}/>}
 </>;
}
export function MaintenanceDirectory(){
 const [statusFilter,setStatusFilter]=useState<'all'|'open'|'in_progress'|'resolved'>('all');
 const state=useData('maintenance',statusFilter==='all'?'':`status=${statusFilter}`);
 const rows=state.result?.data||[];
 const summary=state.result?.summary as {total?:number;open?:number;inProgress?:number;resolved?:number;byStatus?:{status:string;count:number}[]}|undefined;
 const [selected,setSelected]=useState('');
 const [resolvingId,setResolvingId]=useState('');
 const [resolutionNote,setResolutionNote]=useState('');
 const [busyId,setBusyId]=useState('');
 const current=rows.find(row=>row.id===selected);
 async function updateCase(row:Record<string,any>,status:'open'|'in_progress'|'resolved',resolution?:string){
  setBusyId(row.id);
  try{
   const res=await fetch('/api/fleet/maintenance',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({id:row.id,source:row.source,status,resolution})});
   if(res.ok){
    setResolvingId('');
    setResolutionNote('');
    await state.reload();
   }
  }finally{setBusyId('');}
 }
 const chartColors=['#c47b11','#4273c3','#15836b'];
 return <>
  <div className="reportMetrics" style={{padding:0,marginBottom:18}}>
   <div><span>Total cases</span><strong>{summary?.total??state.result?.total??rows.length}</strong></div>
   <div><span>Open</span><strong>{summary?.open??0}</strong></div>
   <div><span>In progress</span><strong>{summary?.inProgress??0}</strong></div>
   <div><span>Resolved</span><strong>{summary?.resolved??0}</strong></div>
  </div>
  <MaintenanceAdminTools onSaved={()=>void state.reload()}/>
  {Array.isArray(summary?.byStatus)&&summary.byStatus.some(b=>b.count>0)&&(
   <div className="fleetReportCharts" style={{gridTemplateColumns:'1fr'}}>
    <section>
     <h3>Maintenance cases by status</h3>
     <p>Workshop workload across Open, In Progress, and Resolved cases</p>
     <div className="fleetChartCanvas" style={{height:210}}>
      <ResponsiveContainer width="100%" height="100%">
       <BarChart data={summary.byStatus}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2"/>
        <XAxis dataKey="status"/>
        <YAxis allowDecimals={false}/>
        <Tooltip/>
        <Bar dataKey="count" name="Cases" radius={[6,6,0,0]}>
         {summary.byStatus.map((_,idx)=><Cell key={idx} fill={chartColors[idx%chartColors.length]}/>)}
        </Bar>
       </BarChart>
      </ResponsiveContainer>
     </div>
    </section>
   </div>
  )}
  <div className="filterTabs" style={{marginBottom:12}}>
   {([['all','All cases'],['open','Open'],['in_progress','In progress'],['resolved','Resolved']] as const).map(([key,label])=>(
    <button key={key} aria-pressed={statusFilter===key} onClick={()=>{setStatusFilter(key);state.setPage(1)}}>{label}</button>
   ))}
  </div>
  <SearchBar query={state.query} onChange={value=>{state.setQuery(value);state.setPage(1)}}/>
  <DataState error={state.error} loading={state.loading} empty={!rows.length}/>
  <Table>
   <TableHeader><TableRow>{['Issue','Bike','Status','Reported','Resolution','Actions'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader>
   <TableBody>
    {rows.map(row=>(
     <TableRow key={row.id}>
      <TableCell><strong>{row.title}</strong><small className="tableSub">{row.description}</small></TableCell>
      <TableCell>{row.serialNumber}</TableCell>
      <TableCell><span className={`statusBadge ${row.status==='resolved'||row.status==='completed'?'positive':row.status==='in_progress'?'neutral':'warning'}`}>{row.status.replaceAll('_',' ')}</span></TableCell>
      <TableCell>{new Date(row.createdAt).toLocaleString()}</TableCell>
      <TableCell>{row.resolution||'Awaiting triage'}</TableCell>
      <TableCell>
       <div style={{display:'flex',gap:6}}>
        {row.status==='open'&&(
         <button className="uiButton secondary" disabled={busyId===row.id} onClick={()=>void updateCase(row,'in_progress')}>Start</button>
        )}
        {!['resolved','completed','closed'].includes(row.status)&&(
         <button className="uiButton primary" disabled={busyId===row.id} onClick={()=>{setResolvingId(row.id);setResolutionNote('')}}>Resolve</button>
        )}
        <button className="uiButton secondary" onClick={()=>setSelected(row.id)}>Inspect</button>
       </div>
      </TableCell>
     </TableRow>
    ))}
   </TableBody>
  </Table>
  {resolvingId&&(()=>{const row=rows.find(r=>r.id===resolvingId);if(!row)return null;return <form className="alertResolution" onSubmit={e=>{e.preventDefault();void updateCase(row,'resolved',resolutionNote)}}>
   <label>Resolution note for {row.serialNumber}<input required minLength={3} maxLength={1000} value={resolutionNote} onChange={e=>setResolutionNote(e.target.value)} placeholder="Describe parts replaced or work completed"/></label>
   <button type="submit" className="uiButton primary" disabled={busyId===row.id}>Confirm resolved</button>
   <button type="button" className="uiButton secondary" onClick={()=>setResolvingId('')}>Cancel</button>
  </form>})()}
  <Pager page={state.page} total={state.result?.total||0} onChange={state.setPage}/>
  {current&&<RecordInspector title={current.title} onClose={()=>setSelected('')} fields={[{label:'Bike',value:current.serialNumber},{label:'Source',value:current.source==='rider_workflow'?'Rider report / staff task':'Maintenance case'},{label:'Status',value:current.status},{label:'Reported',value:new Date(current.createdAt).toLocaleString()},{label:'Description',value:current.description||'No description supplied'},{label:'Resolution',value:current.resolution||'Pending triage or repair review'}]} links={[{label:'Open vehicle',href:`/fleet/vehicles?selected=${encodeURIComponent(current.assetId)}`},{label:'Open staff tasks',href:'/fleet/tasks'}]}/>}
 </>;
}
export function FinanceDirectory(){
 const state=useData('finance'),rows=state.result?.data||[],swaps=state.result?.swaps||[];
 return <>
  <SearchBar query={state.query} onChange={value=>{state.setQuery(value);state.setPage(1)}}/>
  <DataState error={state.error} loading={state.loading} empty={!rows.length&&!swaps.length}/>
  <h3 className="ledgerHeading">Paystack payments · wallet deposits and other payments</h3>
  <Table><TableHeader><TableRow>{['Transaction','Rider','Purpose','Provider','Status','Amount','Provider reference','Date'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader>
   <TableBody>{rows.map(row=><TableRow key={row.id}><TableCell>{row.id.slice(0,10)}</TableCell><TableCell>{row.riderName}</TableCell><TableCell>{row.kind==='wallet_topup'?'Wallet deposit':row.kind.replaceAll('_',' ')}</TableCell><TableCell>{row.provider}</TableCell><TableCell>{row.status}</TableCell><TableCell>{row.currency} {Number(row.amount).toLocaleString()}</TableCell><TableCell>{row.providerRef||'Pending'}</TableCell><TableCell>{new Date(row.createdAt).toLocaleString()}</TableCell></TableRow>)}</TableBody>
  </Table><Pager page={state.page} total={state.result?.total||0} onChange={state.setPage}/>
  <h3 className="ledgerHeading">Battery swap charges · cabinet orders</h3>
  <Table><TableHeader><TableRow>{['Swap','Rider','Station','Battery','Payment state','Fulfilment state','Amount','Created'].map(x=><TableHead key={x}>{x}</TableHead>)}</TableRow></TableHeader>
   <TableBody>{swaps.map(row=><TableRow key={row.id}><TableCell>{row.id.slice(0,10)}</TableCell><TableCell>{row.riderName}</TableCell><TableCell>{row.cabinet}</TableCell><TableCell>{row.batterySn}</TableCell><TableCell>{row.paymentStatus}</TableCell><TableCell>{row.status}</TableCell><TableCell>₦{(row.amountKobo/100).toLocaleString()}</TableCell><TableCell>{new Date(row.createdAt).toLocaleString()}</TableCell></TableRow>)}</TableBody>
  </Table>
  <h3 className="ledgerHeading">Wallet main ledger · last 50 entries · NGN</h3>
  {Array.isArray(state.result?.ledger)&&<Table><TableHeader><TableRow>{['Ledger entry','Reference','Details','Debit','Credit','Date'].map(value=><TableHead key={value}>{value}</TableHead>)}</TableRow></TableHeader>
   <TableBody>{state.result.ledger.map((item:Record<string,any>)=><TableRow key={item.id}><TableCell>{item.id.slice(0,10)}</TableCell><TableCell>{item.reference||'—'}</TableCell><TableCell>{item.details||'—'}</TableCell><TableCell>₦{Number(item.debit).toLocaleString()}</TableCell><TableCell>₦{Number(item.credit).toLocaleString()}</TableCell><TableCell>{new Date(item.createdAt).toLocaleString()}</TableCell></TableRow>)}</TableBody>
  </Table>}
 </>;
}
export function OverviewOperations({preview,vehicles,operations,retry}:{preview:boolean;vehicles:{id:string;serialNumber:string}[];operations:any;retry:number}){if(preview)return <div className="quickModules">{['Live tracking','Vehicles','Riders','Trips','Battery swaps','Stations','Maintenance','Finance'].map((name,index)=><a href={['/fleet/live','/fleet/vehicles','/fleet/riders','/fleet/trips','/fleet/swaps','/fleet/stations','/fleet/maintenance','/fleet/finance'][index]} key={name}><strong>{name}</strong><span>Open operations module →</span></a>)}</div>;return <div className="overviewCards"><a href="/fleet/alerts"><span>Urgent exceptions</span><strong>{operations?.openAlerts??'—'}</strong><small>Open and acknowledged alerts · review queue</small></a><a href="/fleet/tasks"><span>Staff work queue</span><strong>{operations?.openTasks??'—'}</strong><small>Open or in progress tasks</small></a><a href="/fleet/swaps"><span>Swap exceptions</span><strong>{operations?.swapExceptions??'—'}</strong><small>Payment or cabinet outcome needs review</small></a><a href="/fleet/trips"><span>Trips needing verification</span><strong>{operations?.pendingTrips??'—'}</strong><small>Rider-entered sessions not yet matched to OMNI</small></a><a href="/fleet/stations"><span>Stations online</span><strong>{operations?.stations.filter((x:any)=>x.onlineStatus===1).length??'—'} / {operations?.stations.length??'—'}</strong><small>Connected cabinets</small></a><a href="/fleet/maintenance"><span>Open maintenance</span><strong>{operations?.maintenance.filter((x:any)=>!['closed','resolved'].includes(x.status)).length??'—'}</strong><small>Existing reported maintenance cases</small></a><div className="overviewQuickLinks"><span>Common operations</span><a href="/fleet/vehicles">Register or inspect a bike →</a><a href="/fleet/finance">Review Paystack and wallet ledger →</a><a href="/fleet/reports">Open fleet performance reports →</a></div></div>}
