'use client';
import {useEffect,useRef,useState} from 'react';
import {MarkerClusterer} from '@googlemaps/markerclusterer';

type VehiclePoint={id:string;serialNumber:string;position:{latitude:number;longitude:number;ageSeconds:number;estimated?:boolean}|null;telemetry:{batteryPercent:number|null;ageSeconds:number}|null};
declare global {interface Window {__rideFleetMapsReady?:()=>void}}
let scriptPromise:Promise<void>|null=null;
function loadMaps(key:string){
 if(window.google?.maps?.Map)return Promise.resolve();
 if(!scriptPromise)scriptPromise=new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script');
  window.__rideFleetMapsReady=()=>resolve();
  script.src=`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=__rideFleetMapsReady`;
  script.async=true;
  script.onerror=()=>{scriptPromise=null;reject(new Error('Google Maps could not load'))};
  document.head.appendChild(script);
 });
 return scriptPromise;
}
export default function LiveFleetMap({vehicles,selected,onSelect,apiKey}:{vehicles:VehiclePoint[];selected?:string;onSelect:(id:string)=>void;apiKey:string}){
 const host=useRef<HTMLDivElement>(null),map=useRef<google.maps.Map|null>(null),cluster=useRef<MarkerClusterer|null>(null),markers=useRef<google.maps.Marker[]>([]),fitted=useRef(false);
 const [error,setError]=useState(''),[ready,setReady]=useState(false);
 useEffect(()=>{let active=true;loadMaps(apiKey).then(()=>{
  if(!active||!host.current||!window.google?.maps)return;
  map.current=new google.maps.Map(host.current,{center:{lat:9.0765,lng:7.3986},zoom:11,mapTypeControl:false,streetViewControl:false});
  setError('');setReady(true);
 }).catch(()=>{if(active)setError('Google Maps could not load')});return()=>{active=false;cluster.current?.clearMarkers();cluster.current=null;map.current=null;fitted.current=false}},[apiKey]);
 useEffect(()=>{if(!ready||!map.current||!window.google?.maps)return;
  cluster.current?.clearMarkers();cluster.current=null;
  for(const marker of markers.current)marker.setMap(null);markers.current=[];
  const bounds=new google.maps.LatLngBounds();let count=0;
  for(const vehicle of vehicles){const position=vehicle.position;if(!position||!Number.isFinite(position.latitude)||!Number.isFinite(position.longitude))continue;
   const point={lat:position.latitude,lng:position.longitude};bounds.extend(point);count++;
   const stale=position.ageSeconds>120||!vehicle.telemetry||vehicle.telemetry.ageSeconds>120;
   const color=stale?'#64748b':(vehicle.telemetry?.batteryPercent??100)<25?'#c26b0a':'#087d63';
   const marker=new google.maps.Marker({position:point,title:`${vehicle.serialNumber} · ${position.estimated?'estimated':'GPS'} ${position.ageSeconds}s ago${stale?' · stale':''}`,icon:{path:google.maps.SymbolPath.CIRCLE,scale:vehicle.id===selected?11:8,fillColor:color,fillOpacity:position.estimated?.65:1,strokeColor:'#ffffff',strokeWeight:2}});
   marker.addListener('click',()=>onSelect(vehicle.id));markers.current.push(marker);
  }
  cluster.current=new MarkerClusterer({map:map.current,markers:markers.current});
  if(count&&!fitted.current){map.current.fitBounds(bounds);fitted.current=true}
  return()=>{cluster.current?.clearMarkers();cluster.current=null;for(const marker of markers.current)marker.setMap(null);markers.current=[]};
 },[vehicles,selected,onSelect,ready]);
 return error?<div role="alert">{error}</div>:<><div ref={host} className="fleetGoogleMap" aria-label="Live fleet map"/>{!vehicles.some(vehicle=>vehicle.position)&&<span className="fleetMapEmpty">No bike GPS reports yet</span>}</>;
}
