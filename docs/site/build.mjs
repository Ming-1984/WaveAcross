// Build a public site from a fixed set of repository assets. No workspace export.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const out='test-results/pages/';
mkdirSync(out,{recursive:true});
const read = path => readFileSync(path,'utf8');
for (const [file,source] of Object.entries({
  'site.css':'docs/site/site.css', 'share.png':'docs/site/share.png',
  'wordmark.svg':'assets/brand/svg/wordmark-black.svg','favicon.svg':'assets/brand/icons/favicon.svg',
  'map.png':'docs/images/meeting-map.png', 'WaveAcross.html':'apps/web/index.html',
})) copyFileSync(source,out+file);

// Render with the product's own D3 projection and Natural Earth geometry at build time.
const {d3,baseMap}=runInNewContext(read('apps/web/vendor/geo.js')+';({d3,baseMap})');
const projection=d3.geoOrthographic().rotate([-66,-28]).translate([320,320]).scale(263).precision(.45);
const path=d3.geoPath(projection).digits(1);
const cities=[[13.405,52.52],[114.06,22.54],[36.82,-1.29],[139.69,35.69],[103.82,1.35],[-.12,51.5]];
const points=cities.map(projection);
const lines=[[0,1],[2,0],[1,2],[0,3],[3,4],[4,2],[5,2]];
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640">
<g fill="none" stroke="#b8c8c3"><circle cx="320" cy="320" r="296" stroke-dasharray="1 6"/>
<circle cx="320" cy="320" r="280" opacity=".55"/></g>
<circle cx="320" cy="320" r="263" fill="#e6efea" stroke="#adbfba"/>
<path d="${path(baseMap.land)}" fill="#164c40"/>
<path d="${path(d3.geoGraticule().step([15,15])())}" stroke="#9abfb1" stroke-opacity=".36" fill="none" stroke-width=".8"/>
<g fill="none" stroke="#d99446" stroke-width="1.6" stroke-dasharray="5 5">
${lines.map(([a,b])=>`<path d="${path({type:'LineString',coordinates:[cities[a],cities[b]]})}"/>`).join('')}
</g>
${points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="11" fill="#ffb96d" opacity=".3"/><circle cx="${x}" cy="${y}" r="5.5" fill="#fa9e47" stroke="white" stroke-width="2"/>`).join('')}
</svg>`;
writeFileSync(out+'globe.svg',svg);

const root='https://ming-1984.github.io/WaveAcross/';
const template=read('docs/site/page.html');
for (const [file,lang] of [['index.html','en'],['zh.html','zh-CN']]) {
  const cn=lang==='zh-CN';
  const values={lang,root,url:root+(cn?file:''), locale:cn?'zh_CN':'en_US',other:cn?'./':'zh.html',
    readme:cn?'README.zh-CN.md':'README.md',guide:cn?'walkthrough.zh-CN.md':'walkthrough.md',
    roadmap:cn?'roadmap.md#长期路线':'roadmap.md',
    ...JSON.parse(read('docs/site/'+lang+'.json'))};
  const html=template.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    if (!values[key]) throw Error(key);
    return values[key];
  });
  if (!read(values.readme).includes(values.slogan)) throw Error('README and site slogans differ');
  writeFileSync(out+file,html);
}
