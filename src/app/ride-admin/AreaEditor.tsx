'use client';
import {useEffect,useState} from 'react';
export default function AreaEditor({assetId,area,onSaved}:{assetId:string;area:string|null|undefined;onSaved:()=>void}){
 const [value,setValue]=useState(area||''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{setValue(area||'');setMessage('')},[assetId,area]);
 async function save(){setBusy(true);setMessage('');try{const response=await fetch(`/api/fleet/assets/${encodeURIComponent(assetId)}/area`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({operatingArea:value.trim()||null})});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not save area');setMessage('Area saved');onSaved()}catch(cause){setMessage(cause instanceof Error?cause.message:'Could not save area')}finally{setBusy(false)}}
 return <div className="areaEditor"><label>Operating area<input value={value} maxLength={80} placeholder="e.g. Abuja Central" onChange={event=>setValue(event.target.value)}/></label><button className="uiButton secondary" disabled={busy||value.trim()===(area||'')} onClick={save}>Save</button>{message&&<small role="status">{message}</small>}</div>;
}
