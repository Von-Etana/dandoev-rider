export type FleetSearchParams=Promise<Record<string,string|string[]|undefined>>;
export async function fleetInitialFilter(searchParams:FleetSearchParams){
 const values=await searchParams;const get=(name:string)=>{const value=values[name];return Array.isArray(value)?value[0]||'':value||''};
 const result:Record<string,string>={};for(const name of ['connection','ride','fault','area','search','page','selected','from','to']){const value=get(name);if(value)result[name]=value;}return result;
}
