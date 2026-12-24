'use client';
import {useState} from 'react';
export default function CabinetTaskButton({cabinetId,name}:{cabinetId:string;name:string}){
 const [open,setOpen]=useState(false),[title,setTitle]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function submit(event:React.FormEvent){event.preventDefault();setBusy(true);setMessage('');try{const response=await fetch('/api/fleet/tasks',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'cabinet_service',cabinetId,title,priority:'high'})});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not create task');setOpen(false);setTitle('');setMessage('Task created')}catch(cause){setMessage(cause instanceof Error?cause.message:'Could not create task')}finally{setBusy(false)}}
 return <div className="cabinetTask"><button className="uiButton secondary" onClick={()=>setOpen(value=>!value)}>{open?'Cancel':'Create task'}</button>{open&&<form onSubmit={submit}><label>Task for {name}<input value={title} onChange={event=>setTitle(event.target.value)} minLength={5} maxLength={160} placeholder="e.g. Replenish charged batteries" required/></label><button className="uiButton primary" disabled={busy}>Save</button></form>}{message&&<small role="status">{message}</small>}</div>;
}
