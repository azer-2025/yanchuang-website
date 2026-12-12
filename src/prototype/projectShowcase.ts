import {Case,Media,mediaSource} from './model';

export type ProjectVideo={media:Media;title:string;description:string;demo:boolean};

export function projectShowcaseMode(c:Case):'video'|'gallery'{
 if(c.showcaseMode)return c.showcaseMode;
 return projectVideo(c)?'video':'gallery';
}

export function projectVideo(c:Case):ProjectVideo|undefined{
 const block=c.blocks.find(b=>b.type==='video'&&b.media&&mediaSource(b.media));
 if(!block?.media)return undefined;
 return {
  media:block.media,
  title:block.text.trim()||'项目运行演示',
  description:'通过实际运行画面，了解项目的功能组成与实现效果。',
  demo:block.media.src?.startsWith('/demo/')??false,
 };
}

export function projectImages(c:Case):Media[]{
 const media=[c.cover,...c.blocks.filter(b=>b.type==='image').map(b=>b.media)].filter((m):m is Media=>Boolean(m&&mediaSource(m)));
 return media.filter((m,index)=>media.findIndex(x=>mediaSource(x)===mediaSource(m))===index);
}
