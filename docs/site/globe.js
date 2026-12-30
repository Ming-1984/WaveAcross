// Loaded on first interaction. Keep D3 and Natural Earth out of the initial document.
(() => {
  const route = document.querySelector('.route');
  const home = route.dataset.home.split(',').map(Number);
  const coordinates = route.dataset.sites.split(',').map(Number);
  const sites = [coordinates.slice(0,2),coordinates.slice(2)];
  const orbit = {type:'LineString',coordinates:sites};
  const grid = d3.geoGraticule().step([15,15])();
  const projection = d3.geoOrthographic().translate([320,320]).scale(286).precision(.45);
  const path = d3.geoPath(projection).digits(1);
  const shape = name => route.querySelector('.'+name);
  const pins = [
    {events:[shape('west'),shape('reply')],labels:document.querySelectorAll('.hawaii,.handoff-pin')},
    {events:[shape('east'),shape('origin')],labels:document.querySelectorAll('.pin.chile,.pin.chile-slot')}
  ];
  window.drawEarth = (longitude,latitude) => {
    projection.rotate([home[0]+longitude,home[1]+latitude]);
    for(const [id,feature] of [['land',baseMap.land],['borders',baseMap.borders],['grid',grid]]){
      shape(id).setAttribute('d',path(feature)||'');
    }
    const line=path(orbit)||'';
    for(const key of ['link','signal']) shape(key).setAttribute('d',line);
    for(const [i,point] of sites.entries()){
      const [x,y]=projection(point);
      const visible=path({type:'Point',coordinates:point})!=null;
      for(const dot of pins[i].events){
        dot.setAttribute('cx',x);
        dot.setAttribute('cy',y);
        dot.style.display=visible?'':'none';
      }
      for(const el of pins[i].labels){
        el.style.left=x/6.4+'%';
        el.style.top=y/6.4+'%';
        // Anchor the same fraction of the label and the globe at the site.
        // This keeps the whole link on the disc's bounding box near either limb.
        el.style.setProperty('--anchor',x/6.4+'%');
        el.classList.toggle('under',y<144 || (i===1 && y<496));
        el.style.visibility=visible?'':'hidden';
      }
    }
  };
})();