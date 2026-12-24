import {NextResponse} from 'next/server';
import {withAuth} from '@/lib/api-handler';
import prisma from '@/lib/prisma';

export const GET=withAuth(async(_request,ctx)=>{
 const user=await prisma.user.findUnique({where:{id:ctx.user.sub},select:{role:true}});
 if(user?.role!=='customer')return NextResponse.json({error:'Rider account required.'},{status:403});
 const wallet=await prisma.wallet.findUnique({where:{userId:ctx.user.sub},select:{mainBalance:true,lockedSaving:true,updatedAt:true}});
 return NextResponse.json({data:{mainBalance:Number(wallet?.mainBalance??0),lockedSaving:Number(wallet?.lockedSaving??0),updatedAt:wallet?.updatedAt??null,currency:'NGN'}});
});
