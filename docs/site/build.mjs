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
const tone = name => {
  const color = palette.match(new RegExp('--wa-' + name + ':(#[0-9a-f]{6});'))?.[1];
  if (!color) throw new Error(name);
  return color;
};
writeFileSync(out+'site.css',palette+'\n'+read('docs/site/site.css'));
const projection=d3.geoOrthographic().rotate([-66,-29]).translate([320,320]).scale(286).precision(.45);
const path=d3.geoPath(projection).digits(1);
const cities=[[13.405,52.52],[114.06,22.54]];
const points=cities.map(projection);
const position=([x,y])=>'left:'+(x/6.4).toFixed(3)+'%;top:'+(y/6.4).toFixed(3)+'%';
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640">
<circle cx="320" cy="320" r="303" stroke="${tone('line')}" stroke-dasharray="1 6" fill="none"/>
<circle cx="320" cy="320" r="286" fill="${tone('sea')}" stroke="${tone('line')}"/>
<path d="${path(baseMap.land)}" fill="${tone('land')}" stroke="${tone('line')}" stroke-width=".7"/>
<path d="${path(baseMap.borders)}" stroke="white" stroke-width=".85" fill="none"/>
<path d="${path(d3.geoGraticule().step([15,15])())}" stroke="${tone('line')}" stroke-opacity=".4" fill="none" stroke-width=".65"/>
<path d="${path({type:'LineString',coordinates:cities})}" fill="none" stroke="${tone('focus')}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="5 8"/>
${points.map(([x,y],i)=>`<g fill="${tone(i?'focus':'alert')}"><circle cx="${x}" cy="${y}" r="20" opacity=".17"/><circle cx="${x}" cy="${y}" r="9" stroke="white" stroke-width="3"/></g>`).join('')}
</svg>`;
writeFileSync(out+'globe.svg',svg);
const root='https://ming-1984.github.io/WaveAcross/';
const template=read('docs/site/page.html');
for (const [file,lang] of [['index.html','en'],['zh.html','zh-CN']]) {
  for (const type of ['pi','mobile']) {
    const image=type+'-'+lang+'.png';
    copyFileSync('docs/site/'+image,out+image);
  }
  const cn=lang==='zh-CN';
  const values={lang,root,pictureHeight:cn?480:530,mobileHeight:cn?530:618,url:root+(cn?file:''), locale:cn?'zh_CN':'en_US',other:cn?'index.html':'zh.html',
    readme:cn?'README.zh-CN.md':'README.md',guide:cn?'walkthrough.zh-CN.md':'walkthrough.md',
    roadmap:cn?'roadmap.md#长期路线':'roadmap.md',
    ...JSON.parse(read('docs/site/'+lang+'.json'))};
  values.headline=cn ? values.slogan.replace('跨越','<br>跨越') : values.slogan;
  values.berlinPoint=position(points[0]);
  values.szPoint=position(points[1]);
  const html=template.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    if (!values[key]) throw Error(key);
    return values[key];
  });
  if (!read(values.readme).includes(values.slogan)) throw Error('README and site slogans differ');
  writeFileSync(out+file,html);
}
