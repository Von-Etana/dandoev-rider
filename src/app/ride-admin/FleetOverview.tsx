'use client';

import {useCallback,useEffect,useState} from 'react';

import LiveFleetMap from './LiveFleetMap';

import BikeAccessControls from './BikeAccessControls';
import OperationsWorkspace from './OperationsWorkspace';
import PreviewModule from './PreviewModule';
import {RiderDirectory,TripsDirectory,SwapDirectory,StationsDirectory,BatteriesDirectory,MaintenanceDirectory,FinanceDirectory,OverviewOperations} from './ModuleDirectories';
import BikeHistory from './BikeHistory';
import AreaEditor from './AreaEditor';
import CabinetTaskButton from './CabinetTaskButton';

import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '@/components/reui/card';

import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '@/components/reui/table';

import {Bike,LayoutDashboard,MapPinned,BatteryCharging,Wrench,Radio,BatteryLow,WifiOff,Search,RefreshCw,Zap,ArrowUpRight,ChevronRight,LockKeyhole,LocateFixed,Menu,X,Download,ArrowDownUp,ArrowLeft,ArrowRight,Activity,ShieldCheck,ChevronsUpDown,BarChart3} from 'lucide-react';

import './fleet-premium.css';



type Vehicle={id:string;status?:string;serialNumber:string;operatingArea?:string|null;activeTrip?:boolean;faultCount?:number;bike:{name:string};position:{latitude:number;longitude:number;ageSeconds:number;estimated?:boolean}|null;telemetry:{batteryPercent:number|null;lockState:string;speedKmh?:number|null;ageSeconds:number}|null};

type Operations={openAlerts:number;openTasks:number;pendingTrips:number;swapExceptions:number;stations:{id:string;name:string;address:string;enabled:boolean;onlineStatus:number;available:number;syncedAt:string|null}[];maintenance:{id:string;serialNumber:string;title:string;status:string;createdAt:string}[];swaps:{id:string;cabinetId:string;amountKobo:number;status:string;paymentStatus:string;createdAt:string}[]};

const pages=['Overview','Live tracking','Vehicles','Riders','Trips','Battery swaps','Stations','Battery inventory','Maintenance','Finance','Alerts & tasks','Reports & settings'];

const icons=[LayoutDashboard,MapPinned,Bike,Bike,Activity,BatteryCharging,MapPinned,BatteryLow,Wrench,Activity,ShieldCheck,BarChart3];

const routes=['/ride-admin','/fleet/live','/fleet/vehicles','/fleet/riders','/fleet/trips','/fleet/swaps','/fleet/stations','/fleet/batteries','/fleet/maintenance','/fleet/finance','/fleet/alerts','/fleet/reports'];

const metrics=['All vehicles','Online','Low battery','Offline'];

const symbols=[Bike,Radio,BatteryLow,WifiOff];

const pins=[[29,38],[54,57],[72,26],[13,68],[44,18],[84,72],[37,78],[62,36],[87,42],[18,20],[49,40],[68,80]];

const sample:Vehicle[]=pins.map((_,i)=>({

 id:String(i),serialNumber:'DEV-'+(1042+i),bike:{name:i%2?'City Plus':'Urban S'},

 position:{latitude:9.08-i*.003,longitude:7.45+i*.002,ageSeconds:12+i*6},

 telemetry:{batteryPercent:[86,18,74,60,95,42,14,83,39,68,58,30][i],lockState:i%3?'locked':'unlocked',ageSeconds:i===3||i===8?800:12}

}));

const online=(v:Vehicle)=>!!v.telemetry&&v.telemetry.ageSeconds<=120;

const low=(v:Vehicle)=>online(v)&&(v.telemetry?.batteryPercent??100)<25;

const filters=[()=>true,online,low,(v:Vehicle)=>!online(v)];



function Diagram(){

 return <svg viewBox="0 0 800 350" preserveAspectRatio="none" aria-hidden="true">

 <defs><pattern id="roads" width="110" height="68" patternUnits="userSpaceOnUse" patternTransform="rotate(-23)">

 <rect width="110" height="68" fill="#e5e9e6"/><path d="M0 0H110V68H0ZM0 32H110M38 0V32M70 32V68" stroke="white" strokeWidth="4" fill="none"/></pattern></defs>

 <rect width="800" height="350" fill="url(#roads)"/>

 <path fill="#c7e5ca" d="M0 20L125 0 155 62 56 108 0 84ZM510 190L605 144 637 221 540 253ZM210 350L176 279 243 246 282 350Z"/>

 <path d="M620 -20Q725 90 655 174T789 370" stroke="#a9daed" strokeWidth="18" fill="none"/>

 {[15,10].map(w=><path key={w} stroke={w===15?'#d4d9d4':'white'} strokeWidth={w} fill="none" d="M-10 265L323 123Q420 85 510 126T820 62M212 -20L375 365M455 360Q397 192 519 126L753 -12M-10 80Q186 203 407 261L810 322"/>)}

 <g fill="#61746f" fontSize="15" fontWeight="600"><text x="90" y="146">Wuse II</text><text x="365" y="208">Maitama</text><text x="520" y="309">Asokoro</text></g></svg>

}



export default function FleetOverview({preview=false,initialPage=0,initialFilter,initialOpsView='alerts'}:{preview?:boolean;initialPage?:number;initialFilter?:Record<string,string>;initialOpsView?:'alerts'|'tasks'}){

 const [vehicles,setVehicles]=useState<Vehicle[]>(preview?sample:[]);

 const [page,setPage]=useState(initialPage),[filter,setFilter]=useState(initialFilter?.connection==='online'?1:initialFilter?.connection==='low_battery'?2:initialFilter?.connection==='offline'?3:0),[query,setQuery]=useState(initialFilter?.search||''),[selected,setSelected]=useState(initialFilter?.selected||''),[rideFilter,setRideFilter]=useState(initialFilter?.ride||'all'),[faultFilter,setFaultFilter]=useState(initialFilter?.fault==='open'?'faults':'all'),[areaFilter,setAreaFilter]=useState(initialFilter?.area||'all');

 const [error,setError]=useState(''),[updated,setUpdated]=useState(''),[retry,setRetry]=useState(0),[busy,setBusy]=useState(false),[alertCount,setAlertCount]=useState(0);

 useEffect(()=>{if(preview)return;let active=true;async function count(){try{const response=await fetch('/api/fleet/alerts?status=open&size=1',{cache:'no-store'});if(response.ok){const result=await response.json();if(active)setAlertCount(result.total||0)}}catch{}}void count();const timer=setInterval(count,30000);return()=>{active=false;clearInterval(timer)}},[preview,retry]);

 const [registration,setRegistration]=useState('');

 const [sidebarOpen,setSidebarOpen]=useState(false),[sortAsc,setSortAsc]=useState(true),[tablePage,setTablePage]=useState(Math.max(0,Number(initialFilter?.page||1)-1));

 const [operations,setOperations]=useState<Operations|null>(null),[operationsError,setOperationsError]=useState('');

 useEffect(()=>{if(preview)return;let active=true;fetch('/api/fleet/operations',{cache:'no-store'}).then(async response=>{if(!response.ok)throw new Error('Ride operations data is unavailable');return response.json()}).then(result=>{if(active){setOperations(result.data);setOperationsError('')}}).catch(error=>{if(active)setOperationsError(error.message)});return()=>{active=false}},[page,preview,retry]);

 const [products,setProducts]=useState<{id:string;name:string}[]>([]);

 useEffect(()=>{if(preview||page!==2)return;let active=true;fetch('/api/fleet/assets',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(result=>{if(active&&Array.isArray(result?.data))setProducts(result.data)}).catch(()=>{});return()=>{active=false}},[page,preview]);

 const [mapsKey,setMapsKey]=useState(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY||'');

 useEffect(()=>{if(preview)return;let active=true;fetch('/api/fleet/maps-config',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(result=>{if(active&&result?.data?.apiKey)setMapsKey(result.data.apiKey)}).catch(()=>{});return()=>{active=false}},[preview]);

 useEffect(()=>{const url=new URL(window.location.href);if(page>0)url.searchParams.set('view',pages[page].toLowerCase().replaceAll(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,''));else url.searchParams.delete('view');if(filter)url.searchParams.set('connection',['all','online','low_battery','offline'][filter]);else url.searchParams.delete('connection');if(rideFilter!=='all')url.searchParams.set('ride',rideFilter);else url.searchParams.delete('ride');if(faultFilter!=='all')url.searchParams.set('fault',faultFilter==='faults'?'open':'clear');else url.searchParams.delete('fault');if(areaFilter!=='all')url.searchParams.set('area',areaFilter);else url.searchParams.delete('area');if(query)url.searchParams.set('search',query);else url.searchParams.delete('search');if(tablePage)url.searchParams.set('page',String(tablePage+1));else url.searchParams.delete('page');if(selected)url.searchParams.set('selected',selected);else url.searchParams.delete('selected');window.history.replaceState({},'',url)},[page,filter,rideFilter,faultFilter,areaFilter,query,tablePage,selected]);

 useEffect(()=>{

   if(preview)return;

   let active=true,timer:ReturnType<typeof setTimeout>;

   const controller=new AbortController();

   async function load(){

     setBusy(true);

     try{

       const common=new URLSearchParams({size:'100'});if(areaFilter!=='all')common.set('area',areaFilter);if(rideFilter!=='all')common.set('ride',rideFilter);if(faultFilter==='faults')common.set('fault','open');
       const fetchPage=async(pageNumber:number)=>{const params=new URLSearchParams(common);params.set('page',String(pageNumber));const response=await fetch('/api/fleet/live?'+params,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])});if(!response.ok)throw Error([401,403].includes(response.status)?'Staff access required.':response.status===503?'Live Ride telemetry is not configured on this backend.':'Fleet service unavailable.');const result=await response.json();if(!Array.isArray(result.data))throw Error('Invalid fleet response');return result};
       const first=await fetchPage(1),pages=Math.ceil((first.total||first.data.length)/100);let all=first.data as Vehicle[];
       for(let start=2;start<=pages;start+=8){const batch=await Promise.all(Array.from({length:Math.min(8,pages-start+1)},(_,index)=>fetchPage(start+index)));all=all.concat(...batch.map(result=>result.data as Vehicle[]));}
       if(active){setVehicles(all);setUpdated(new Date().toLocaleTimeString());setError('');}

     }catch(e){if(active)setError(e instanceof Error?e.message:'Fleet service unavailable.');}

     finally{if(active){setBusy(false);timer=setTimeout(load,15000);}}

   }

   void load();

   return ()=>{active=false;controller.abort();clearTimeout(timer);};

 },[retry,preview,areaFilter,rideFilter,faultFilter]);

 const rows=vehicles.filter(filters[filter]).filter(v=>rideFilter==='all'||(rideFilter==='riding')===!!v.activeTrip).filter(v=>faultFilter==='all'||(faultFilter==='faults')===(!!v.faultCount)).filter(v=>areaFilter==='all'||v.operatingArea===areaFilter).filter(v=>(v.serialNumber+' '+v.bike.name).toLowerCase().includes(query.trim().toLowerCase()));

 const sortedRows=[...rows].sort((a,b)=>sortAsc?a.serialNumber.localeCompare(b.serialNumber):b.serialNumber.localeCompare(a.serialNumber));

 const activeTablePage=Math.min(tablePage,Math.max(0,Math.ceil(rows.length/6)-1));

 const visibleRows=sortedRows.slice(activeTablePage*6,activeTablePage*6+6);

 const current=rows.find(v=>v.id===selected)??rows.find(v=>v.position)??rows[0];

 const p=current?.position,key=mapsKey;

 const selectVehicle=useCallback((id:string)=>setSelected(id),[]);

 function navigate(i:number){setPage(i);setQuery('');setFilter(0);setRideFilter('all');setFaultFilter('all');setAreaFilter('all');setSelected('');setSidebarOpen(false);setTablePage(0);}

 async function registerVehicle(event:React.FormEvent<HTMLFormElement>){

  event.preventDefault();setRegistration('Registering…');

  const form=event.currentTarget,fields=new FormData(form);

  try{const response=await fetch('/api/fleet/assets',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({imei:fields.get('imei'),serialNumber:fields.get('serialNumber'),bikeId:fields.get('bikeId'),operatingArea:fields.get('operatingArea')||undefined})});

   if(!response.ok)throw new Error('Vehicle registration failed. Check the IMEI and serial number.');

   form.reset();setRegistration('Vehicle registered');setRetry(value=>value+1);

  }catch(cause){setRegistration(cause instanceof Error?cause.message:'Vehicle registration failed')}

 }

 function exportFleet(){

  const quote=(value:unknown)=>{const text=String(value??'');return '"'+(typeof value==='string'&&/^[=+@\-\t\r]/.test(text)?"'"+text:text).replaceAll('"','""')+'"'};

  const csv=[['Bike','Model','Connection','Last reported battery percent','Last reported lock state','Last reported latitude','Last reported longitude'],...sortedRows.map(vehicle=>[vehicle.serialNumber,vehicle.bike.name,error?'Unknown':online(vehicle)?'Online':'Offline / stale',vehicle.telemetry?.batteryPercent,vehicle.telemetry?.lockState,vehicle.position?.latitude,vehicle.position?.longitude])].map(row=>row.map(quote).join(',')).join('\r\n');

  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const link=document.createElement('a');link.href=url;link.download=preview?'dandoev-sample-fleet.csv':'dandoev-fleet.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);

 }

 const badge=(vehicle:Vehicle)=><span className={'statusBadge '+(error?'neutral':online(vehicle)?'positive':'neutral')}><span/>{error?'Unknown':online(vehicle)?'Online':'Offline'}</span>;

 const stationRows=operations?.stations??[],maintenanceRows=operations?.maintenance??[];

 return <div className="rideOps">

 {sidebarOpen&&<button className="sidebarScrim" aria-label="Close navigation" onClick={()=>setSidebarOpen(false)}/>}

 <aside className={sidebarOpen?'sidebar isOpen':'sidebar'}>

  <a className="brand" href="/ride-admin"><img className="brandLogo" src="/dandoev-ride-logo.png" alt="DandoEV Ride"/><span className="brandPortal">Operations portal</span></a>

  <div className="workspaceLabel"><span className="workspaceAvatar"><Bike size={19}/></span><div>Fleet workspace<small>Operations management</small></div><ChevronsUpDown size={14}/></div>

  <nav aria-label="Operations">{[{label:'COMMAND CENTER',indices:[0,1,2,3,4]},{label:'ENERGY & SERVICE',indices:[5,6,7,8]},{label:'BUSINESS',indices:[9,10,11]}].map(group=><div className="navGroup" key={group.label}><div className="navCaption">{group.label}</div>{group.indices.map(index=>{const name=pages[index],Icon=icons[index];return <a key={name} href={routes[index]} aria-current={page===index?'page':undefined}><Icon size={18}/><span>{name}</span>{index===10&&alertCount>0?<span className="navCount">{alertCount}</span>:index===0?<span className="navDot"/>:null}</a>})}</div>)}</nav>

  <div className="sidebarBottom"><div className="sidebarNote"><ShieldCheck size={20}/><strong>Connected fleet operations</strong><p>Track your bikes. Keep your riders moving.</p></div><div className="operator"><span>DR</span><div>DandoEV Ride<small>Operations portal</small></div><span className="operatorDot"/></div></div>

 </aside>

 <div className="workspaceMain">

 <div className="topbar"><div className="breadcrumb"><button className="iconButton menuToggle" aria-label={sidebarOpen?'Close navigation':'Open navigation'} onClick={()=>setSidebarOpen(value=>!value)}>{sidebarOpen?<X size={20}/>:<Menu size={20}/>}</button><span>Workspace</span><ChevronRight size={13}/><strong>{pages[page]}</strong></div><div className="topbarRight"><span className={'connectionPill '+(preview?'sample':error?'disconnected':'')}><span/>{preview?'Sample workspace':error?'Connection unavailable':updated?'Fleet data connected':'Awaiting connection'}</span><span className="profileAvatar">DR</span></div></div>

 <main id="ride-main">

  <header className="pageHeader"><div><div className="eyebrow">DANDOEV RIDE OPERATIONS</div><h1>{pages[page]}</h1><p>{['Daily fleet health, work queue and integration readiness.','Current vehicle positions and connection freshness.','Register and manage connected OMNI vehicles.','Rider accounts and their active bike assignments.','Verified trips reported by the OMNI gateway.','Battery swap payments and cabinet outcomes.','Station availability, connectivity and replenishment.','Battery serial records tied to swap transactions.','Reported faults, maintenance cases and workshop tasks.','Wallet funding, swap payments and ledger reconciliation.','Prioritized exceptions and assigned staff work.','Operational trends, metric definitions and setup readiness.'][page]}</p></div><div className="headerActions">{[1,2].includes(page)&&<button className="uiButton secondary" onClick={exportFleet} disabled={!rows.length}><Download size={15}/>Export fleet</button>}{preview?<span className="statusBadge warning">Preview · Sample data</span>:<button className="uiButton primary" disabled={busy} onClick={()=>setRetry(value=>value+1)}><RefreshCw size={15} className={busy?'spin':''}/>{busy?'Refreshing':'Refresh data'}</button>}</div></header>
  {preview&&<div className="ridePreviewNotice" role="status"><div><strong>Sample workspace</strong><p>Sign in with a fleet staff account to open connected records, forms and analytics. The figures below are examples.</p></div><a className="uiButton primary" href="/auth/signin?redirect=%2Fride-admin">Sign in to live operations</a></div>}

  {error&&<div className="notice" role="alert"><WifiOff size={18}/><div><strong>{error}</strong><p>{updated?'Showing the last available snapshot.':'Fleet data will appear when the service is available.'}</p></div><button className="uiButton secondary" onClick={()=>setRetry(value=>value+1)}>Try again</button></div>}

  {page===0&&!preview&&!error&&updated&&(!vehicles.length||!mapsKey||!vehicles.some(vehicle=>online(vehicle))||!operations?.stations.length)&&<Card className="setupCard"><CardHeader><CardTitle>Complete your fleet setup</CardTitle><CardDescription>Live operations appear as each connection is verified.</CardDescription></CardHeader><div className="setupItems"><span>{vehicles.length?'✓':'1'} Register an OMNI bike</span><span>{mapsKey?'✓':'2'} Configure a Google Maps browser key</span><span>{vehicles.some(vehicle=>online(vehicle))?'✓':'3'} Receive current OMNI telemetry</span><span>{operations?.stations.length?'✓':'4'} Connect a Yunku swap cabinet</span></div></Card>}

  {page===0&&<>
    <section className="fleetCommandHero" aria-label="Fleet command summary">
      <div><span className="fleetCommandEyebrow"><Radio size={15}/> LIVE OPERATIONS</span><h2>Keep every ride moving.</h2><p>{preview?'Explore the sample fleet workspace.':updated?`Fleet snapshot updated ${updated}. Review exceptions and open work below.`:'Waiting for a connected fleet snapshot.'}</p><div className="fleetCommandActions"><a href="/fleet/live">Open live map <ArrowUpRight size={15}/></a><a href="/fleet/alerts">Review alerts <ArrowUpRight size={15}/></a></div></div>
      <div className="fleetCommandStatus"><span>Fleet readiness</span><strong>{preview||updated?`${vehicles.filter(online).length} / ${vehicles.length}`:'—'}</strong><small>vehicles reporting within two minutes</small><div className="fleetReadinessTrack"><span style={{width:vehicles.length?`${100*vehicles.filter(online).length/vehicles.length}%`:'0%'}}/></div><p>{operations?.openAlerts??0} open alerts · {operations?.openTasks??0} active tasks</p></div>
    </section>
    <div className="metrics">{metrics.map((name,index)=>{const Icon=symbols[index];const value=vehicles.filter(filters[index]).length;return <Card key={name} className={'metricCard metric'+index+(filter===index?' selected':'')}><button aria-pressed={filter===index} onClick={()=>{setFilter(index);if(page===0){setPage(1);setSelected('')}}}><span className="metricTop">{name}<Icon size={18}/></span><strong>{preview||updated?value:'—'}<small>bikes</small></strong></button></Card>})}</div>
    <OverviewOperations preview={preview} vehicles={vehicles} operations={operations} retry={retry}/>
  </>}
  {(page===1||page===2)&&<>
    {page===1&&<Card className="inventoryCard liveTrackingCard"><CardHeader><CardTitle>Fleet tracking</CardTitle><CardDescription>Live GPS and last reported freshness. Estimated positions remain labeled by source.</CardDescription></CardHeader><div className="liveTools"><input aria-label="Search bikes" placeholder="Search bike serial or model" value={query} onChange={event=>setQuery(event.target.value)}/><select aria-label="Connection filter" value={filter} onChange={event=>setFilter(Number(event.target.value))}>{metrics.map((name,index)=><option key={name} value={index}>{name}</option>)}</select><select aria-label="Ride status filter" value={rideFilter} onChange={event=>setRideFilter(event.target.value)}><option value="all">All ride states</option><option value="riding">In ride</option><option value="idle">Not in ride</option></select><select aria-label="Fault filter" value={faultFilter} onChange={event=>setFaultFilter(event.target.value)}><option value="all">All fault states</option><option value="faults">Open faults</option><option value="clear">No open faults</option></select><select aria-label="Operating area filter" value={areaFilter} onChange={event=>setAreaFilter(event.target.value)}><option value="all">All areas</option>{[...new Set(vehicles.map(vehicle=>vehicle.operatingArea).filter((value):value is string=>!!value))].map(value=><option key={value} value={value}>{value}</option>)}</select></div><div className="liveWorkspace"><div className="trackingMap">{mapsKey?<LiveFleetMap vehicles={rows} selected={current?.id} onSelect={selectVehicle} apiKey={mapsKey}/>:<div className="emptyState">Google Maps key is not configured</div>}</div><aside className="liveRail" aria-label="Filtered vehicles"><div className="liveRailHead"><strong>Vehicles in view</strong><span>{rows.length}</span></div><div className="trackingList">{rows.map(vehicle=><button className={'trackingBike '+(selected===vehicle.id?'isSelected':'')} key={vehicle.id} onClick={()=>setSelected(vehicle.id)}><strong>{vehicle.serialNumber}</strong><span>{online(vehicle)?'Online':'Offline / stale'} · {vehicle.position?`${vehicle.position.ageSeconds}s since GPS${vehicle.position.estimated?' · estimated':''}`:'No GPS report'}</span></button>)}{!rows.length&&<div className="emptyState">No bikes match these filters.</div>}</div></aside></div></Card>}
    {page===2&&<><Card className="assetRegistration"><CardHeader><CardTitle>Register an OMNI bike</CardTitle><CardDescription>Connect a physical bike using its IMEI and model.</CardDescription></CardHeader><CardContent><form onSubmit={registerVehicle}><label>Device IMEI<input name="imei" inputMode="numeric" pattern="[0-9]{15}" maxLength={15} required/></label><label>Bike serial<input name="serialNumber" required maxLength={80}/></label><label>Operating area<input name="operatingArea" maxLength={80}/></label><label>Bike model<select name="bikeId" required defaultValue=""><option value="" disabled>Select model</option>{products.map(product=><option key={product.id} value={product.id}>{product.name}</option>)}</select></label><button className="uiButton primary" disabled={!products.length}>Register bike</button></form>{registration&&<p role="status">{registration}</p>}</CardContent></Card><Card><CardHeader><CardTitle>Vehicle register</CardTitle><CardDescription>Choose a bike for telemetry, access controls and history.</CardDescription></CardHeader>{rows.map(vehicle=><button className="trackingBike" key={vehicle.id} onClick={()=>setSelected(vehicle.id)}><strong>{vehicle.serialNumber} · {vehicle.bike.name}</strong><span>{vehicle.status} · {vehicle.operatingArea||'Area not set'} · {vehicle.faultCount||0} open faults</span></button>)}{!rows.length&&<div className="emptyState">No registered bikes yet.</div>}</Card></>}
  </>}

  {(page===1||page===2)&&current&&<Card className="bikeDetailCard"><CardHeader><CardTitle>{current.serialNumber} · {current.bike.name}</CardTitle><CardDescription>{online(current)?'Connected':'Offline or telemetry stale'} · {current.operatingArea||'Area not configured'} · {current.faultCount||0} open faults</CardDescription></CardHeader><div className="bikeDetailGrid"><div><span>Battery</span><strong>{current.telemetry?.batteryPercent==null?'Unknown':`${current.telemetry.batteryPercent}%`}</strong></div><div><span>Speed</span><strong>{current.telemetry?.speedKmh==null?'Unknown':`${current.telemetry.speedKmh} km/h`}</strong></div><div><span>Lock</span><strong>{current.telemetry?.lockState||'Unknown'}</strong></div><div><span>Last telemetry</span><strong>{current.telemetry?`${current.telemetry.ageSeconds}s ago`:'Never'}</strong></div><div><span>GPS</span><strong>{current.position?`${current.position.ageSeconds}s ago${current.position.estimated?' · estimated':''}`:'Unavailable'}</strong></div></div>{!preview&&<><BikeAccessControls assetId={current.id}/><AreaEditor assetId={current.id} area={current.operatingArea} onSaved={()=>setRetry(value=>value+1)}/><BikeHistory assetId={current.id}/></>}</Card>}
  {preview&&page>=3&&page<=11&&<PreviewModule key={page} page={page}/>}
  {page===3&&!preview&&<Card><CardHeader><CardTitle>Riders and bike assignments</CardTitle><CardDescription>Rider accounts and their current vehicle assignments.</CardDescription></CardHeader><RiderDirectory/></Card>}
  {page===4&&!preview&&<Card><CardHeader><CardTitle>Verified trips</CardTitle><CardDescription>Trips reported by the OMNI gateway.</CardDescription></CardHeader><TripsDirectory/></Card>}
  {page===5&&!preview&&<Card><CardHeader><CardTitle>Battery swaps</CardTitle><CardDescription>Payment and cabinet fulfilment states.</CardDescription></CardHeader><SwapDirectory/></Card>}
  {page===6&&!preview&&<Card><CardHeader><CardTitle>Stations</CardTitle><CardDescription>Cabinet connectivity and replenishment.</CardDescription></CardHeader><StationsDirectory apiKey={mapsKey}/></Card>}
  {page===7&&!preview&&<Card><CardHeader><CardTitle>Battery inventory</CardTitle><CardDescription>Charge and health require verified pack telemetry.</CardDescription></CardHeader><BatteriesDirectory/></Card>}
  {page===8&&!preview&&<Card><CardHeader><CardTitle>Maintenance</CardTitle><CardDescription>Reported bike faults and service cases.</CardDescription></CardHeader><MaintenanceDirectory/></Card>}
  {page===9&&!preview&&<Card><CardHeader><CardTitle>Finance</CardTitle><CardDescription>Paystack payment records and wallet ledger.</CardDescription></CardHeader><FinanceDirectory/></Card>}
  {(page===10||page===11)&&!preview&&<OperationsWorkspace page={page===10?(initialOpsView==='tasks'?6:5):7} preview={preview} vehicles={vehicles} retry={retry} initialFilter={initialFilter}/>}

  <footer className="workspaceFooter"><span>© {new Date().getFullYear()} DandoEV Ride</span><span><ShieldCheck size={13}/>Fleet operations workspace</span></footer>

 </main></div></div>;

}

