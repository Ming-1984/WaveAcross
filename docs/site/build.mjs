// Build a public site from a fixed set of repository assets. No workspace export.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const out='test-results/pages/';
mkdirSync(out,{recursive:true});
const read = path => readFileSync(path,'utf8');
for (const [file,source] of Object.entries({
  'share.png':'docs/site/share.png','story.js':'docs/site/story.js',
  'wordmark.svg':'assets/brand/svg/wordmark-black.svg','favicon.svg':'assets/brand/icons/favicon.svg',
  'WaveAcross.html':'apps/web/index.html',
})) copyFileSync(source,out+file);

// Render with the product's own D3 projection and Natural Earth geometry at build time.
const {d3,baseMap}=runInNewContext(read('apps/web/vendor/geo.js')+';({d3,baseMap})');
const palette=read('apps/web/palette.css');
writeFileSync(out+'site.css',palette+'\n'+read('docs/site/site.css'));
// Reuse the product projection. The illustration is complete before JS or a network response.
const home=[112,3], cities=[[-155.47,19.82],[-70.4,-24.63]];
const projection=d3.geoOrthographic().rotate(home).translate([320,320]).scale(286).precision(.45);
const path=d3.geoPath(projection).digits(1);
const points=cities.map(projection);
const position=([x,y])=>'left:'+(x/6.4).toFixed(3)+'%;top:'+(y/6.4).toFixed(3)+'%';
const route=path({type:'LineString',coordinates:cities});
const geography=[
  ['land',baseMap.land,'fill="#337979" stroke="#79b6ab" stroke-width=".85"'],
  ['borders',baseMap.borders,'stroke="#a7d6c6" opacity=".4" stroke-width=".75"'],
  ['grid',d3.geoGraticule().step([15,15])(),'stroke="#c6e6e0" opacity=".2" stroke-width=".65"']
];
const paths=draw=>geography.map(([id,shape,style])=>
  `<path class="${id}" ${style} d="${draw?path(shape):''}"/>`).join('');
writeFileSync(out+'globe.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">${paths(true)}</svg>`);
// The geometry library is only requested on interaction.
writeFileSync(out+'globe.js',read('apps/web/vendor/geo.js')+'\n'+read('docs/site/globe.js'));
const root='https://ming-1984.github.io/WaveAcross/';
const template=read('docs/site/page.html');
for (const [file,lang] of [['index.html','en'],['zh.html','zh-CN']]) {
  const image='pi-'+lang+'.png';
  copyFileSync('docs/site/'+image,out+image);
  const cn=lang==='zh-CN';
  const values={lang,root,shapes:paths(false),home:home.join(','),cities:cities.flat().join(','),routePath:route,hawaiiX:points[0][0],hawaiiY:points[0][1],chileX:points[1][0],chileY:points[1][1],url:root+(cn?file:''), locale:cn?'zh_CN':'en_US',other:cn?'index.html':'zh.html',
    readme:cn?'README.zh-CN.md':'README.md',guide:cn?'walkthrough.zh-CN.md':'walkthrough.md',
    roadmap:cn?'roadmap.md#长期路线':'roadmap.md',
    ...JSON.parse(read('docs/site/'+lang+'.json'))};
  values.headline=cn ? values.slogan.replace('跨越','<br>跨越') : values.slogan;
  values.hawaiiPoint=position(points[0]);
  values.chilePoint=position(points[1]);
  const html=template.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    if (!values[key]) throw Error(key);
    return values[key];
  });
  if (!read(values.readme).includes(values.slogan)) throw Error('README and site slogans differ');
  writeFileSync(out+file,html);
}
