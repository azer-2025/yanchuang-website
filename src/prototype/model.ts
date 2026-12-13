import {businessZones,isZone,ZoneId,BusinessZone} from './business';
export type Media = {id:string;name:string;kind:'image'|'video';src?:string};
export type Block = {presentation?:'caption'|'quote'|'result'|'divider';id:string;type:'heading'|'text'|'image'|'video'|'list';text:string;media?:Media};
export type CaseStory = {title:string;projectType:string;problem:string;support:string;outcome:string;summary:string;demo:boolean;visible:boolean;order:number;publishedAt?:string};
export type Case = {story?:CaseStory;zone?:ZoneId|'pending';showcaseMode?:'video'|'gallery';id:string;title:string;major:string;category:string;summary:string;cover?:Media;stack:string;features:string;tags:string;featured:boolean;status:'draft'|'published';blocks:Block[];updated:string;visual:string};
export type Category = {id:string;name:string;zone:ZoneId|'pending'|'computer'|'other'};
export type Database = {publishedByZone?:Record<string,number>;zones?:BusinessZone[];partitionsV2?:boolean;version:1;cases:Case[];categories:Category[];home:{heroTitle?:string;heroSubtitle?:string;noteIntro?:string;noteBody?:string;title:string;subtitle:string;advantages:string;services:string};company:{intro:string;timeline:string;process:string;contact:string};contact:{wechat:string;note:string;qr?:Media}};
export const uid=()=>crypto.randomUUID();
export const mediaSource=(m?:Media)=>m?.src;
export const STORAGE_KEY='yanchuang-prototype-v01';
export const split=(s:string)=>s.split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean);
export const lines=(s:string)=>s.split('\n').map(x=>x.trim()).filter(Boolean);
export const rows=(s:string)=>lines(s).map(x=>{const [title,...desc]=x.split('|');return {title,desc:desc.join('|')}});

// Old browser snapshots are user data. Import only what the user actually saved;
// never fill gaps with development examples or infer ownership from a project ID.
export function normalizeBusiness(data:Database):Database {
  const zones=data.zones??structuredClone(businessZones);
  if(data.partitionsV2)return {...data,zones};
  const legacyZones=new Map<string,ZoneId>([
    ['system','software'],['data','software'],['ai','software'],['miniapp','software'],
    ['engineering','mechanical'],['business','management']
  ]);
  const byCategory=new Map<string,ZoneId|'pending'>();
  const categories=data.categories.map(category=>{
    const zone=isZone(category.zone)||category.zone==='pending'
      ? category.zone : legacyZones.get(category.id)??'pending';
    byCategory.set(category.id,zone);
    return {...category,zone};
  });
  const cases=data.cases.map(item=>({
    ...item,
    zone:isZone(item.zone)||item.zone==='pending' ? item.zone : byCategory.get(item.category)??'pending'
  }));
  return {...data,categories,cases,zones,partitionsV2:true};
}
