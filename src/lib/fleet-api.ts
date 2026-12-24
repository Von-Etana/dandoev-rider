import {NextRequest,NextResponse} from 'next/server';
export const fleetRoles=['super_admin','operations_admin'];
export function pageParams(request:NextRequest){
 const value=Number(request.nextUrl.searchParams.get('page')||1),size=Number(request.nextUrl.searchParams.get('size')||20);
 return {page:Number.isInteger(value)?Math.max(1,Math.min(value,100000)):1,size:Number.isInteger(size)?Math.max(1,Math.min(size,100)):20};
}
export function invalid(message:string){return NextResponse.json({error:message},{status:400})}
