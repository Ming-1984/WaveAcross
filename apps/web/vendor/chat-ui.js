(()=>{var Zl=Object.defineProperty;var Gl=e=>{throw TypeError(e)};var bf=(e,n,t)=>n in e?Zl(e,n,{enumerable:!0,configurable:!0,writable:!0,value:t}):e[n]=t;var gs=(e,n,t)=>()=>{if(t)throw t[0];try{return e&&(n=e(e=0)),n}catch(i){throw t=[i],i}};var _s=(e,n)=>{for(var t in n)Zl(e,t,{get:n[t],enumerable:!0})};var B=(e,n,t)=>bf(e,typeof n!="symbol"?n+"":n,t),vs=(e,n,t)=>n.has(e)||Gl("Cannot "+t);var R=(e,n,t)=>(vs(e,n,"read from private field"),t?t.call(e):n.get(e)),U=(e,n,t)=>n.has(e)?Gl("Cannot add the same private member more than once"):n instanceof WeakSet?n.add(e):n.set(e,t),re=(e,n,t,i)=>(vs(e,n,"write to private field"),i?i.call(e,t):n.set(e,t),t),I=(e,n,t)=>(vs(e,n,"access private method"),t);var bs=(e,n,t,i)=>({set _(r){re(e,n,r,t)},get _(){return R(e,n,i)}});function A_(e,n){this.v=e,this.k=n}function xh(e,n){(n==null||n>e.length)&&(n=e.length);for(var t=0,i=Array(n);t<n;t++)i[t]=e[t];return i}function E_(e,n){var t=e==null?null:typeof Symbol<"u"&&e[Symbol.iterator]||e["@@iterator"];if(Array.isArray(e)&&(t==null||t===(typeof Symbol<"u"&&[][Symbol.iterator])||t===[]["@@iterator"]))return e;if(t!=null){var i,r,o,s,a=[],l=!0,c=!1;try{if(o=(t=t.call(e)).next,n===0){if(Object(t)!==t)return;l=!1}else for(;!(l=(i=o.call(t)).done)&&(a.push(i.value),a.length!==n);l=!0);}catch(u){c=!0,r=u}finally{try{if(!l&&(s=t.return)!=null&&(s=s.call(t),Object(s)!==s))return}finally{if(c)throw r}}return a}}function R_(){throw new TypeError(`Invalid attempt to destructure non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`)}function T_(e,n){return E_(e,n)||S_(e,n)||R_()}function S_(e,n){if(e){if(typeof e=="string")return xh(e,n);var t={}.toString.call(e).slice(8,-1);return t==="Object"&&e.constructor&&(t=e.constructor.name),t==="Map"||t==="Set"?Array.from(e):t==="Arguments"||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t)?xh(e,n):void 0}}function po(e){var n,t;function i(o,s){try{var a=e[o](s),l=a.value,c=l instanceof A_;Promise.resolve(c?l.v:l).then(function(u){if(c){var d=o==="return"&&l.k?o:"next";if(!l.k||u.done)return i(d,u);u=e[d](u).value}r(!!a.done,u)},function(u){i("throw",u)})}catch(u){r(2,u)}}function r(o,s){o===2?n.reject(s):n.resolve({value:s,done:o}),(n=n.next)?i(n.key,n.arg):t=null}this._invoke=function(o,s){return new Promise(function(a,l){var c={key:o,arg:s,resolve:a,reject:l,next:null};t?t=t.next=c:(n=t=c,i(o,s))})},typeof e.return!="function"&&(this.return=void 0)}function me(e){return function(n){for(var t=arguments.length,i=new Array(t>1?t-1:0),r=1;r<t;r++)i[r-1]=arguments[r];return Nh(e,n,i)}}function Ea(e){return function(){for(var n=arguments.length,t=new Array(n),i=0;i<n;i++)t[i]=arguments[i];return F_(e,t)}}function te(e,n){let t=arguments.length>2&&arguments[2]!==void 0?arguments[2]:Ke;if(I_(e,null),!Zn(n))return e;let i=n.length;for(;i--;){let r=n[i];e[typeof r=="string"?t(r):r]=!0}return e}function H_(e){let n=[];for(let t=0;t<e.length;t++)n[t]=Be(e,t)?e[t]:null;return n}function _o(e){let n=gn(null);for(let i of D_(e)){var t=T_(i,2);let r=t[0],o=t[1];Zn(o)?n[r]=H_(o):o&&typeof o=="object"&&o.constructor===Object?n[r]=_o(o):n[r]=o}return n}function Yi(e){let n=gn(null),t=M_(e),i=t.length;for(;i--;)n[t[i]]=e[t[i]];return n}function q_(e){switch(typeof e){case"string":return e;case"number":return B_(e);case"boolean":return j_(e);case"bigint":return Ch?Ch(e):"0";case"symbol":return Ah?Ah(e):"Symbol()";case"undefined":return Ki(e);case"function":case"object":{if(e===null)return Ki(e);let n=e,t=Ye(n,"toString");if(typeof t=="function"){let i=t(n);return typeof i=="string"?i:Ki(i)}return Ki(e)}default:return Ki(e)}}function Ye(e,n){for(;e!==null;){let i=Oh(e,n);if(i){if(i.get)return me(i.get);if(typeof i.value=="function")return me(i.value)}e=Ph(e)}function t(){return null}return t}function W_(e,n){for(;e!==null;){let t=Oh(e,n);if(t)return t.get?me(t.get):null;e=Ph(e)}return null}function V_(e){if(!e)return!1;try{return Ae(e,""),!0}catch{return!1}}function hv(e){let n=e.getAttributes,t=e.getChildNodes,i=e.getParentNode,r=e.getShadowRoot,o=e.removeChild,s=e.MutationObserver,a=e.readNodeType,l=e.readNodeName,c=e.isDocumentFragment,u=e.stripAttributeNode,d=e.isPatchLinkageAttribute,f=e.transformCase,m=e.isAllowedAttribute,p=e.isSafeForXml,y=e.getRemoved,v=e.createNodeIterator,k=e.sanitizeNode,D=e.runShadowNodeHooks,_=null,w=null,b=function(){return{visitedNodes:_,returnCounts:w}},A=function(){_=mo(),w=N_()},C=function(j){_=j.visitedNodes,w=j.returnCounts},M=function(j,N){let q=arguments.length>2&&arguments[2]!==void 0?arguments[2]:!1,V=[j];for(;V.length>0;){let be=V.pop();if(N(be)===!1)continue;if(q&&a(be)===ue.element){let He=r(be);c(He)&&V.push(He)}let de=t(be);if(de)for(let He=de.length-1;He>=0;--He)V.push(de[He])}},S=function(j,N){let q=n(j);if(q)for(let V=q.length-1;V>=0;--V){let be=q[V],de=be&&be.name;typeof de=="string"&&!(N&&m(de))&&u(j,be,de)}},H=function(j){M(j,N=>{a(N)===ue.element&&S(N,!0)})},F=function(j){H(j);let N=t(j);N&&De(Aa(N),q=>{try{o(j,q)}catch{}}),a(j)===ue.element&&S(j,!1)},X=function(j){let N=[];return M(j,q=>{N.push(q)},!0),N},J=function(j){let N=null;return s&&De(j,q=>{a(q)===ue.element&&f(l(q))==="selectedcontent"&&(N=N||new s(()=>{}),N.observe(q,{childList:!0}))}),N},L=function(j){De(j.takeRecords(),N=>{De(N.addedNodes,H),De(N.removedNodes,H)}),j.disconnect()},P=function(j,N){let q=mo();De(X(j),V=>{a(V)===ue.element&&go(q,V)}),De(N,V=>{a(V)===ue.element&&!Jn(q,V)&&S(V,!0)})},ve=function(j,N){let q=!1;return De(y(),V=>{V.element&&(q=q||V.element===j,H(V.element))}),P(j,N),q},ie=function(j,N){F(j),ve(j,N)},We=8,et="the tree kept changing during in-place sanitization; refusing to return it",tt=function(j){if(!_)return;go(_,j);let N=kh(w,j);if(N!==void 0){if(N>=We)throw yt(et);wh(w,j,N+1)}},ut=function(j){_&&(O_(_,j),kh(w,j)===void 0&&wh(w,j,0))},Dn=function(j,N,q,V){let be=v(j),de;for(;de=be.nextNode();)!Jn(V,de)||Jn(_,de)||(N&&D(de),k(de,q))};return{saveTracking:b,startTracking:A,restoreTracking:C,markVisited:tt,unmarkVisited:ut,neutralizeSubtree:H,neutralizePatchLinkage:function(j){p()&&M(j,N=>{let q=a(N);if(q===ue.processingInstruction||q===ue.comment&&Ae(sv,N.data)){let V=N===j?null:i(N);return V&&(_n(y(),{element:N}),o(V,N)),!1}if(q===ue.element){let V=N,be=f(l(N));try{V.hasAttribute&&V.hasAttribute("patchsrc")&&V.removeAttribute("patchsrc"),V.hasAttribute&&V.hasAttribute("for")&&d("for",be)&&V.removeAttribute("for")}catch{}}return!0})},collectLiveNodes:X,observeMirrorTargets:J,neutralizeMirrorCopies:L,sanitizeUnvisitedNodes:function(j,N){let q=_,V=null,be=()=>(V||(V=mo(),De(N,de=>{go(V,de)})),V);for(let de=0;;de++){let He=X(j),ne=[j],qe=!1;if(De(He,Fe=>{a(Fe)===ue.documentFragment?_n(ne,Fe):!qe&&!Jn(q,Fe)&&(qe=Jn(be(),Fe))}),!qe)return;if(de>=We)throw yt(et);De(ne,(Fe,Qt)=>{Dn(Fe,Qt>0,j,be())})}},neutralizeDiscarded:ve,failClosed:ie}}function $h(){let e=arguments.length>0&&arguments[0]!==void 0?arguments[0]:mv(),n=T=>$h(T);if(n.version="3.5.2",n.removed=[],!e||!e.document||e.document.nodeType!==ue.document||!e.Element)return n.isSupported=!1,n;let t=e.document,i=t,r=e.HTMLTemplateElement,o=e.Node,s=e.Element,a=e.NodeFilter,l=e.DOMParser,c=e.MutationObserver,u=e.trustedTypes,d=s.prototype,f=Ye(d,"removeChild"),m=Ye(d,"removeAttributeNode"),p=Ye(d,"nextSibling"),y=Ye(d,"closest"),v=Ye(d,"childNodes"),k=Ye(d,"parentNode"),D=Ye(d,"shadowRoot"),_=Ye(d,"attributes"),w=o&&o.prototype?Ye(o.prototype,"nodeType"):null,b=o&&o.prototype?Ye(o.prototype,"nodeName"):null,A=o&&o.prototype?Ye(o.prototype,"ownerDocument"):null,C=function(h){return w?w(h):h.nodeType},M=function(h){return b?b(h):h.nodeName},S=i.currentScript,H=S&&b&&Ke(b(S))==="script"?S:null,F=W_(d,"namespaceURI"),X=function(h){return F?F(h):h.namespaceURI},J=function(h){return C(h)===ue.element?_(h):null};if(typeof r=="function"){let T=t.createElement("template");T.content&&T.content.ownerDocument&&(t=T.content.ownerDocument)}let L,P="",ve,ie=!1,We=0,et=function(){if(We>0)throw yt('A configured TRUSTED_TYPES_POLICY callback (createHTML or createScriptURL) must not call DOMPurify.sanitize, as that causes infinite recursion. Do not pass a policy whose callbacks wrap DOMPurify as TRUSTED_TYPES_POLICY; see the "DOMPurify and Trusted Types" section of the README.')},tt=function(h,g){et(),We++;try{return L[h](g)}finally{We--}},ut=function(h){return tt("createHTML",h)},Dn=function(h){return tt("createScriptURL",h)},ge=function(h){return L&&as?ut(h):h},j=function(){return ie||(ve=gv(u,H),ie=!0),ve},N=t,q=N.implementation,V=N.createNodeIterator,be=N.createDocumentFragment,de=N.getElementsByTagName,He=i.importNode,ne=Lh();n.isSupported=!!q&&typeof q.createDocument=="function";let qe=G_,Fe=X_,Qt=K_,mi=ev,gi=tv,Ne=nv,Je=iv,$e=ov,ht=Ih,Q=null,nt=te({},[...Eh,...ba,...xa,...ya,...Rh]),oe=null,Pt=te({},[...Th,...ka,...Sh,...fo]),ke=null,_i=null,wl=null,vi=null,_r=null,Cl=!0,rs=!0,Al=!1,os=!0,wt=!1,en=!0,tn=!1,vr=!1,br=null,xr=null,ss=!1,Mn=!1,yr=!1,as=!1,El=!0,Rl=!1,Tl="user-content-",ls=!0,cs=!1,nn=null,In=!1,rn=null,Sl=te({},["annotation-xml","audio","colgroup","desc","foreignobject","head","iframe","math","mi","mn","mo","ms","mtext","noembed","noframes","noscript","plaintext","script","selectedcontent","style","svg","template","thead","title","video","xmp"]),Dl=null,Ml=te({},["audio","video","img","source","image","track"]),Il=null,Fl=te({},["alt","class","for","id","label","name","pattern","placeholder","role","summary","title","value","style","xmlns"]),kr="http://www.w3.org/1998/Math/MathML",wr="http://www.w3.org/2000/svg",it="http://www.w3.org/1999/xhtml",Fn=it,Ll=null,Up=te({},[kr,wr,it],va),Hp=Me(te({},["mi","mo","mn","ms","mtext"])),us=null,qp=Me(te({},["annotation-xml"])),hs=null,Wp=Me(gn(null)),Vp=te({},["title","style","font","a","script"]),on=null,Jp=["application/xhtml+xml","text/html"],Zp="text/html",we=null,bi=null,Cr=null,Gp=t.createElement("form"),Pl=function(h){return h instanceof RegExp||h instanceof Function},Ar=function(){let h=arguments.length>0&&arguments[0]!==void 0?arguments[0]:{};(!h||typeof h!="object")&&(h={}),h=_o(h),on=Jp.indexOf(h.PARSER_MEDIA_TYPE)===-1?Zp:h.PARSER_MEDIA_TYPE,we=on==="application/xhtml+xml"?va:Ke,Q=Vt(h,"ALLOWED_TAGS",nt,{transform:we}),oe=Vt(h,"ALLOWED_ATTR",Pt,{transform:we}),Ll=Vt(h,"ALLOWED_NAMESPACES",Up,{transform:va}),Il=Vt(h,"ADD_URI_SAFE_ATTR",Fl,{transform:we,base:Fl}),Dl=Vt(h,"ADD_DATA_URI_TAGS",Ml,{transform:we,base:Ml}),rn=Vt(h,"FORBID_CONTENTS",Sl,{transform:we}),_i=Vt(h,"FORBID_TAGS",gn(null),{transform:we}),wl=Vt(h,"FORBID_ATTR",gn(null),{transform:we}),In=Be(h,"USE_PROFILES")?h.USE_PROFILES&&typeof h.USE_PROFILES=="object"?_o(h.USE_PROFILES):h.USE_PROFILES:!1,Cl=h.ALLOW_ARIA_ATTR!==!1,rs=h.ALLOW_DATA_ATTR!==!1,Al=h.ALLOW_UNKNOWN_PROTOCOLS||!1,os=h.ALLOW_SELF_CLOSE_IN_ATTR!==!1,wt=h.SAFE_FOR_TEMPLATES||!1,en=h.SAFE_FOR_XML!==!1,tn=h.WHOLE_DOCUMENT||!1,Mn=h.RETURN_DOM||!1,yr=h.RETURN_DOM_FRAGMENT||!1,as=h.RETURN_TRUSTED_TYPE||!1,ss=h.FORCE_BODY||!1,El=h.SANITIZE_DOM!==!1,Rl=h.SANITIZE_NAMED_PROPS||!1,ls=h.KEEP_CONTENT!==!1,cs=h.IN_PLACE||!1,ht=V_(h.ALLOWED_URI_REGEXP)?h.ALLOWED_URI_REGEXP:Ih,Fn=typeof h.NAMESPACE=="string"?h.NAMESPACE:it,us=Ca(h,"MATHML_TEXT_INTEGRATION_POINTS",Hp),hs=Ca(h,"HTML_INTEGRATION_POINTS",qp);let g=Ca(h,"CUSTOM_ELEMENT_HANDLING",Wp);if(ke=gn(null),Be(g,"tagNameCheck")&&Pl(g.tagNameCheck)&&(ke.tagNameCheck=g.tagNameCheck),Be(g,"attributeNameCheck")&&Pl(g.attributeNameCheck)&&(ke.attributeNameCheck=g.attributeNameCheck),Be(g,"allowCustomizedBuiltInElements")&&typeof g.allowCustomizedBuiltInElements=="boolean"&&(ke.allowCustomizedBuiltInElements=g.allowCustomizedBuiltInElements),ye(ke),wt&&(rs=!1),yr&&(Mn=!0),In&&((Be(h,"ALLOWED_TAGS")||Be(h,"ALLOWED_ATTR"))&&typeof console<"u"&&typeof console.warn=="function"&&console.warn("DOMPurify: USE_PROFILES overrides ALLOWED_TAGS and ALLOWED_ATTR. Do not use these options together."),Q=te({},Rh),oe=gn(null),In.html===!0&&(te(Q,Eh),te(oe,Th)),In.svg===!0&&(te(Q,ba),te(oe,ka),te(oe,fo)),In.svgFilters===!0&&(te(Q,xa),te(oe,ka),te(oe,fo)),In.mathMl===!0&&(te(Q,ya),te(oe,Sh),te(oe,fo))),vi=null,_r=null,Be(h,"ADD_TAGS")&&(typeof h.ADD_TAGS=="function"?vi=h.ADD_TAGS:Zn(h.ADD_TAGS)&&(Q===nt&&(Q=Yi(Q)),te(Q,h.ADD_TAGS,we))),Be(h,"ADD_ATTR")&&(typeof h.ADD_ATTR=="function"?_r=h.ADD_ATTR:Zn(h.ADD_ATTR)&&(oe===Pt&&(oe=Yi(oe)),te(oe,h.ADD_ATTR,we))),Be(h,"ADD_FORBID_CONTENTS")&&Zn(h.ADD_FORBID_CONTENTS)&&(rn===Sl&&(rn=Yi(rn)),te(rn,h.ADD_FORBID_CONTENTS,we)),ls&&(Q["#text"]=!0),tn&&te(Q,["html","head","body"]),Q.table&&(Q.tbody=!0,delete _i.tbody),h.TRUSTED_TYPES_POLICY){if(typeof h.TRUSTED_TYPES_POLICY.createHTML!="function")throw yt('TRUSTED_TYPES_POLICY configuration option must provide a "createHTML" hook.');if(typeof h.TRUSTED_TYPES_POLICY.createScriptURL!="function")throw yt('TRUSTED_TYPES_POLICY configuration option must provide a "createScriptURL" hook.');let x=L;L=h.TRUSTED_TYPES_POLICY;try{P=ut("")}catch(E){throw L=x,E}}else h.TRUSTED_TYPES_POLICY===null?(L=void 0,P=""):(L===void 0&&(L=j()),L&&typeof P=="string"&&(P=ut("")));bi=Me(h)},Ol=te({},[...ba,...xa,...J_]),Nl=te({},[...ya,...Z_]),Xp=function(h,g,x){return g===it?h==="svg":g===kr?h==="svg"&&(x==="annotation-xml"||us[x]):!!Ol[h]},Kp=function(h,g,x){return g===it?h==="math":g===wr?h==="math"&&hs[x]:!!Nl[h]},Yp=function(h,g,x){return g===wr&&!hs[x]||g===kr&&!us[x]?!1:!Nl[h]&&(Vp[h]||!Ol[h])},Qp=function(h){let g=X(h),x=Ke(M(h)),E=k(h),W=Fn,Z="template";return E&&C(E)===ue.element&&(W=X(E),Z=Ke(M(E))),Ll[g]?g===wr?Xp(x,W,Z):g===kr?Kp(x,W,Z):g===it?Yp(x,W,Z):on==="application/xhtml+xml":!1},Ot=function(h){_n(n.removed,{element:h}),Le.unmarkVisited(h);let g=h?k(h):null;if(!g)throw yt("a node selected for removal could not be detached from its tree and cannot be safely returned; refusing to sanitize in place");f(g,h)},$l=function(h,g,x){try{m(h,g)}catch{try{h.removeAttribute(x)}catch{}}},Ln=function(h,g,x){if(!x)try{x=g.getAttributeNode(h)}catch{x=null}if(_n(n.removed,{attribute:x||null,from:g}),x)$l(g,x,h);else try{g.removeAttribute(h)}catch{}if(h==="is")if(Mn||yr)try{Ot(g)}catch{}else try{g.setAttribute(h,"")}catch{}},zl=function(h,g){return en?h==="patchsrc"?!0:h==="for"&&g!=="label"&&g!=="output":!1},Le=hv({getAttributes:_,getChildNodes:v,getParentNode:k,getShadowRoot:D,removeChild:f,MutationObserver:c,readNodeType:C,readNodeName:M,isDocumentFragment:T=>Pn(T),stripAttributeNode:$l,isPatchLinkageAttribute:zl,transformCase:T=>we(T),isAllowedAttribute:T=>!!oe[we(T)],isSafeForXml:()=>en,getRemoved:()=>n.removed,createNodeIterator:T=>xi(T),sanitizeNode(T,h){Sr(T,h)},runShadowNodeHooks(T){dt(ne.uponSanitizeShadowNode,T,null)}}),ef=function(h){let g=v(h)[0];g&&Ke(M(g))==="remove"&&Ot(g)},Bl=function(h){let g=null,x=null;if(ss)h="<remove></remove>"+h;else{let Z=$_(h,uv);x=Z&&Z[0]}on==="application/xhtml+xml"&&Fn===it&&(h='<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>'+h+"</body></html>");let E=L?ut(h):h;if(Fn===it)try{g=new l().parseFromString(E,on)}catch{}if(!g||!g.documentElement){g=q.createDocument(Fn,"template",null);try{g.documentElement.innerHTML=E}catch{}}let W=g.body||g.documentElement;return ss&&ef(W),h&&x&&W.insertBefore(t.createTextNode(x),W.childNodes[0]||null),Fn===it?de.call(g,tn?"html":"body")[0]:tn?g.documentElement:W},xi=function(h){let g=arguments.length>1&&arguments[1]!==void 0?arguments[1]:!1,x=A?A(h):h.ownerDocument;return V.call(x||h,h,(g?0:a.SHOW_ELEMENT)|a.SHOW_COMMENT|a.SHOW_TEXT|a.SHOW_PROCESSING_INSTRUCTION|a.SHOW_CDATA_SECTION,null)},Er=function(h){return h=Vn(h,qe," "),h=Vn(h,Fe," "),h=Vn(h,Qt," "),h},ds=function(h){var g;ps(h);let x=(g=h.querySelectorAll)===null||g===void 0?void 0:g.call(h,"template");x&&De(x,E=>{Pn(E.content)&&ds(E.content)})},tf="table,tbody,thead,tfoot,tr,colgroup",nf="caption caption,caption col,caption colgroup,caption tbody,caption td,caption tfoot,caption th,caption thead,caption tr,td caption,td col,td colgroup,td tbody,td td,td tfoot,td th,td thead,td tr,th caption,th col,th colgroup,th tbody,th td,th tfoot,th th,th thead,th tr",rf=te({},["caption","colgroup","col","thead","tbody","tfoot","tr","td","th","style","script","template"]),of=function(h){var g;if(on==="application/xhtml+xml")return;let x=(g=h.querySelectorAll)===null||g===void 0?void 0:g.call(h,tf);!x||x.length===0||De(x,E=>{De(Aa(v(E)),W=>{let Z=C(W);if(!(Z===ue.text?Ae(Q_,W.data):Z===ue.element&&!rf[Ke(M(W))]))return;let z=E;for(;z&&Ke(M(z))!=="table";)z=z===h?null:k(z);let G=z&&z!==h?k(z):null;if(G)try{G.insertBefore(W,z)}catch{}})})},sf=function(h){var g;if(on==="application/xhtml+xml")return!1;let x=(g=h.querySelectorAll)===null||g===void 0?void 0:g.call(h,nf);if(!x||x.length===0)return!1;let E=!1;return De(x,W=>{if(E)return;let Z=k(W),z=Z&&C(Z)===ue.element?y(Z,"table,caption,td,th"):null;z&&Ke(M(z))!=="table"&&(E=!0)}),E},af="{}%$<",lf="{}%>",cf=function(h,g){return ze(h,"{")!==-1&&ze(g,"{")!==-1||ze(h,"}")!==-1&&ze(g,"}")!==-1||ze(h,"$")!==-1&&ze(g,"{")!==-1||ze(h,"<")!==-1&&ze(g,"%")!==-1||ze(h,"%")!==-1&&ze(g,">")!==-1},ps=function(h){of(h),h.normalize();let g=xi(h,!0),x=null,E=[],W="",Z="",z=g.nextNode();for(;z;){let G=z.data;if(Ae(Mh,G)&&(G=Vn(G,Mh,""),z.data=G),Ae(Dh,G)&&(G=Er(G),z.data=G),G&&C(z)===ue.text){let Nt=G[0],sn=G.slice(-1);if(ze(af,sn)!==-1&&(W+=sn,_n(E,z)),ze(lf,Nt)!==-1&&(Z+=Nt),x){let Ve=x.data,Ct=Ve[Ve.length-1]+G[0];Ae(Dh,Ct)&&(x.data=Er(Ve+G[0]))}x=z}z=g.nextNode()}cf(W,Z)&&sf(h)&&De(E,G=>{G.data=Vn(G.data,Y_,"")})},Rr=function(h){let g=b?b(h):null;return typeof g!="string"||we(g)!=="form"?!1:typeof h.nodeName!="string"||typeof h.textContent!="string"||typeof h.removeChild!="function"||h.attributes!==_(h)||typeof h.removeAttribute!="function"||typeof h.removeAttributeNode!="function"||typeof h.getAttributeNode!="function"||typeof h.setAttribute!="function"||typeof h.namespaceURI!="string"||typeof h.insertBefore!="function"||typeof h.hasChildNodes!="function"||h.nodeType!==w(h)||h.childNodes!==v(h)},jl=function(h){if(!w||typeof h!="object"||h===null)return null;try{let g=w(h);return typeof g=="number"?g:null}catch{return null}},Pn=function(h){return jl(h)===ue.documentFragment},On=function(h){return jl(h)!==null};function dt(T,h,g){T.length!==0&&De(T,x=>{x.call(n,h,g,bi)})}let uf=function(h,g){let x=!!fv[g],E=!!dv[g];return!x&&!E&&!pv[g]||X(h)!==it?!1:x?h.hasChildNodes():On(h.firstElementChild)?!0:E&&typeof h.textContent=="string"&&Ae(wa,h.textContent)},hf=function(h,g,x,E){return!!(en&&x===ue.element&&!(g==="body"&&k(h)===E)&&h.hasChildNodes()&&!On(h.firstElementChild)&&Ae(wa,h.textContent)&&Ae(wa,h.innerHTML)||en&&x===ue.element&&uf(h,g)||x===ue.processingInstruction||en&&x===ue.comment&&Ae(av,h.data))},Tr=function(h,g){if(h instanceof RegExp)return Ae(h,g);if(h instanceof Function){for(var x=arguments.length,E=new Array(x>2?x-2:0),W=2;W<x;W++)E[W-2]=arguments[W];return!!h(g,...E)}return!1},df=function(h,g,x){if(!_i[g]&&ql(g)&&Tr(ke.tagNameCheck,g))return!1;if(ls&&!rn[g]&&!rn[Ke(g)]){let E=k(h),W=v(h);if(W&&E&&h!==x){let Z=W.length;for(let z=Z-1;z>=0;--z)E.insertBefore(W[z],p(h))}}return Ot(h),!0},Ul=function(h,g,x,E){return h.length===0?g:g===x||g===E?Yi(g):g},yi=function(h,g){return h===g||k(h)!==null?!1:(cs&&Le.neutralizeSubtree(h),Le.unmarkVisited(h),!0)},pf=function(h,g){if(Le.markVisited(h),dt(ne.beforeSanitizeElements,h,null),yi(h,g))return!0;if(Rr(h))return Ot(h),!0;let x=we(M(h)),E=C(h);if(Q=Ul(ne.uponSanitizeElement,Q,nt,br),dt(ne.uponSanitizeElement,h,{tagName:x,allowedTags:Q}),yi(h,g))return!0;if(hf(h,x,E,g))return Ot(h),!0;if((_i[x]||!Q[x]&&!(vi&&vi(x)))&&df(h,x,g))return!0;if(E===ue.element&&!Qp(h)||(x==="noscript"||x==="noembed"||x==="noframes")&&Ae(lv,h.innerHTML))return Ot(h),!0;if(wt&&E===ue.text){let W=h.textContent,Z=Er(W);W!==Z&&(_n(n.removed,{element:h.cloneNode()}),h.textContent=Z)}return dt(ne.afterSanitizeElements,h,null),yi(h,g)},Hl=function(h,g,x){if(wl[g]||zl(g,h)||El&&(g==="id"||g==="name")&&(x in t||x in Gp))return!1;if(rs&&Ae(mi,g)||Cl&&Ae(gi,g))return!0;if(!(oe[g]||_r&&_r(g,h)))return ql(h)&&Tr(ke.tagNameCheck,h)&&Tr(ke.attributeNameCheck,g,h)||g==="is"&&ke.allowCustomizedBuiltInElements&&Tr(ke.tagNameCheck,x);if(Il[g])return!0;let E=Vn(x,Je,"");return Ae(ht,E)||(g==="src"||g==="xlink:href"||g==="href")&&h!=="script"&&ze(x,"data:")===0&&Dl[h]||Al&&!Ae(Ne,E)?!0:!x},ff=te({},["annotation-xml","color-profile","font-face","font-face-format","font-face-name","font-face-src","font-face-uri","missing-glyph"]),ql=function(h){return!ff[Ke(h)]&&Ae($e,h)},mf=function(h,g,x,E){if(L&&typeof u=="object"&&typeof u.getAttributeType=="function"&&!x)switch(u.getAttributeType(h,g)){case"TrustedHTML":return ut(E);case"TrustedScriptURL":return Dn(E)}return E},gf=function(h,g,x,E){try{return x?h.setAttributeNS(x,g,E):h.setAttribute(g,E),Rr(h)?(Ot(h),!1):!0}catch{return Ln(g,h),!1}},Wl=function(h,g){return en&&Ae(cv,g)?!0:Ke(h)==="attributename"&&ze(g,"href")!==-1},_f=function(h,g){if(dt(ne.beforeSanitizeAttributes,h,null),yi(h,g))return;let x=J(h);if(!x||Rr(h))return;oe=Ul(ne.uponSanitizeAttribute,oe,Pt,xr);let E={attrName:"",attrValue:"",keepAttr:!0,allowedAttributes:oe,forceKeepAttr:void 0},W=x.length,Z=we(M(h));for(;W--;){let z=x[W];if(!z)continue;let G=z.name,Nt=z.namespaceURI,sn=z.value,Ve=we(G),Ct=sn,ae=G==="value"?Ct:z_(Ct),$t=!1;if(E.attrName=Ve,E.attrValue=ae,E.keepAttr=!0,E.forceKeepAttr=void 0,dt(ne.uponSanitizeAttribute,h,E),ae=E.attrValue,Rl&&(Ve==="id"||Ve==="name")&&ze(ae,Tl)!==0&&(Ln(G,h,z),ae=Tl+ae,$t=!0),Wl(G,ae)){Ln(G,h,z);continue}if(!E.forceKeepAttr){if(!E.keepAttr){Ln(G,h,z);continue}if(!os&&Ae(Fh,ae)){Ln(G,h,z);continue}if(wt&&(ae=Er(ae)),!Hl(Z,Ve,ae)){Ln(G,h,z);continue}ae=mf(Z,Ve,Nt,ae),ae!==Ct&&gf(h,G,Nt,ae)&&$t&&yh(n.removed)}}dt(ne.afterSanitizeAttributes,h,null),yi(h,g)},Sr=function(h,g){pf(h,g),_f(h,g),Pn(h.content)&&fs(h.content)},Vl=function(h){var g;if(!Q.selectedcontent&&!vi)return;let x=(g=h.querySelectorAll)===null||g===void 0?void 0:g.call(h,"selectedcontent");!x||x.length===0||De(Aa(x),E=>{let W=xi(E),Z=W.nextNode();for(;Z=W.nextNode();)Sr(Z,E)})},Jl=function(h){return nn!==null&&Jn(nn,h)},fs=function(h){nn&&go(nn,h);let g=null,x=xi(h);for(dt(ne.beforeSanitizeShadowDOM,h,null);g=x.nextNode();)if(dt(ne.uponSanitizeShadowNode,g,null),Sr(g,h),C(g)===ue.element){let E=D(g);Pn(E)&&!Jl(E)&&(ms(E),fs(E))}Vl(h),wt&&ps(h),dt(ne.afterSanitizeShadowDOM,h,null)},ms=function(h){let g=[{node:h,shadow:null}];for(;g.length>0;){let x=g.pop();if(x.shadow){Jl(x.shadow)||fs(x.shadow);continue}let E=x.node,W=C(E)===ue.element,Z=v(E);if(Z)for(let z=Z.length-1;z>=0;--z)g.push({node:Z[z],shadow:null});if(W){let z=b?b(E):null;if(typeof z=="string"&&we(z)==="template"){let G=E.content;Pn(G)&&g.push({node:G,shadow:null})}}if(W){let z=D(E);Pn(z)&&g.push({node:null,shadow:z},{node:z,shadow:null})}}},vf=function(h){let g=arguments.length>1&&arguments[1]!==void 0?arguments[1]:{},x=null,E=null,W=null,Z=null;if(h||(h=""),typeof h!="string"&&!On(h)&&(h=q_(h),typeof h!="string"))throw yt("dirty is not a string, aborting");if(!n.isSupported)return h;vr?(Q=br,oe=xr):Ar(g),Cr=bi,n.removed=[];let z=cs&&typeof h!="string"&&On(h),G=[],Nt=Le.saveTracking();if(nn=On(h)?mo():null,z){Le.neutralizePatchLinkage(h),G=Le.collectLiveNodes(h);let ae=M(h);if(typeof ae=="string"){let $t=we(ae);if(!Q[$t]||_i[$t])throw Le.failClosed(h,G),yt("root node is forbidden and cannot be sanitized in-place")}if(Rr(h))throw Le.failClosed(h,G),yt("root node is clobbered and cannot be sanitized in-place");Le.startTracking()}else if(On(h)){x=Bl("<!---->");let ae=x.ownerDocument;E=ae.importNode(h,!0);let $t=E.nodeType===ue.element&&X(E)===it;$t&&ae.body&&E.nodeName==="BODY"?(ae.documentElement.replaceChild(E,ae.body),x=E):$t&&E.nodeName==="HTML"?(ae.replaceChild(E,ae.documentElement),x=E):x.appendChild(E),ms(x)}else{if(!Mn&&!wt&&!tn&&h.indexOf("<")===-1)return ge(h);if(x=Bl(h),!x)return Mn?null:as?P:""}let sn=z?h:x,Ve=null;try{z&&(Ve=Le.observeMirrorTargets(G),ms(h));let ae=xi(sn);for(;W=ae.nextNode();)Sr(W,sn);z?Le.sanitizeUnvisitedNodes(h,G):Vl(x)}catch(ae){throw z&&Le.failClosed(h,G),ae}finally{Ve&&Le.neutralizeMirrorCopies(Ve),Le.restoreTracking(Nt)}if(z){if(Le.neutralizeDiscarded(h,G))throw yt("a node selected for removal could not be safely returned; refusing to sanitize in place");return wt&&ds(h),h}if(Mn){if(wt&&ds(x),yr)for(Z=be.call(x.ownerDocument);x.firstChild;)Z.appendChild(x.firstChild);else Z=x;return(oe.shadowroot||oe.shadowrootmode)&&(Z=He.call(i,Z,!0)),Z}wt&&ps(x);let Ct=tn?x.outerHTML:x.innerHTML;return tn&&Q["!doctype"]&&x.ownerDocument&&x.ownerDocument.doctype&&x.ownerDocument.doctype.name&&Ae(rv,x.ownerDocument.doctype.name)&&(Ct="<!DOCTYPE "+x.ownerDocument.doctype.name+`>
`+Ct),ge(Ct)};return n.sanitize=function(T){let h=arguments.length>1&&arguments[1]!==void 0?arguments[1]:{},g=Cr,x=Q,E=oe,W=n.removed,Z=nn;Cr=null;try{return vf(T,h)}finally{Cr=g,nn=Z,g&&(vr||Ar(g),Q=x,oe=E,n.removed=W)}},n.setConfig=function(){let T=arguments.length>0&&arguments[0]!==void 0?arguments[0]:{};Ar(T),vr=!0,br=Q,xr=oe},n.clearConfig=function(){bi=null,vr=!1,br=null,xr=null,L=ve,P=""},n.isValidAttribute=function(T,h,g){bi||Ar({});let x=we(T),E=we(h);return typeof g=="string"&&(Wl(h,g)||!os&&Ae(Fh,g))?!1:Hl(x,E,g)},n.addHook=function(T,h){typeof h=="function"&&Be(ne,T)&&_n(ne[T],h)},n.removeHook=function(T,h){if(Be(ne,T)){if(h!==void 0){let g=L_(ne[T],h);return g===-1?void 0:P_(ne[T],g,1)[0]}return yh(ne[T])}},n.removeHooks=function(T){Be(ne,T)&&(ne[T]=[])},n.removeAllHooks=function(){ne=Lh()},n}var D_,M_,I_,Ph,Oh,Me,ye,gn,Nh,F_,ue,De,L_,yh,_n,Aa,P_,Zn,mo,go,Jn,O_,N_,kh,wh,Ke,va,$_,Vn,ze,z_,B_,j_,Ch,Ah,Be,Ki,U_,Ae,yt,Eh,ba,xa,J_,ya,Z_,Rh,Th,ka,Sh,fo,G_,X_,K_,Dh,Y_,Q_,Mh,ev,tv,Ih,nv,iv,rv,ov,wa,sv,av,lv,Fh,cv,uv,dv,pv,fv,mv,gv,Lh,Vt,Ca,zh,Bh=gs(()=>{po.prototype[typeof Symbol=="function"&&Symbol.asyncIterator||"@@asyncIterator"]=function(){return this},po.prototype.next=function(e){return this._invoke("next",e)},po.prototype.throw=function(e){return this._invoke("throw",e)},po.prototype.return=function(e){return this._invoke("return",e)};D_=Object.entries,M_=Object.keys,I_=Object.setPrototypeOf,Ph=Object.getPrototypeOf,Oh=Object.getOwnPropertyDescriptor,Me=Object.freeze,ye=Object.seal,gn=Object.create,Nh=Reflect.apply,F_=Reflect.construct,ue={element:1,text:3,processingInstruction:7,comment:8,document:9,documentFragment:11},De=me(Array.prototype.forEach),L_=me(Array.prototype.lastIndexOf),yh=me(Array.prototype.pop),_n=me(Array.prototype.push),Aa=me(Array.prototype.slice),P_=me(Array.prototype.splice),Zn=Array.isArray,mo=Ea(Set),go=me(Set.prototype.add),Jn=me(Set.prototype.has),O_=me(Set.prototype.delete),N_=Ea(Map),kh=me(Map.prototype.get),wh=me(Map.prototype.set),Ke=me(String.prototype.toLowerCase),va=me(String.prototype.toString),$_=me(String.prototype.match),Vn=me(String.prototype.replace),ze=me(String.prototype.indexOf),z_=me(String.prototype.trim),B_=me(Number.prototype.toString),j_=me(Boolean.prototype.toString),Ch=typeof BigInt>"u"?null:me(BigInt.prototype.toString),Ah=typeof Symbol>"u"?null:me(Symbol.prototype.toString),Be=me(Object.prototype.hasOwnProperty),Ki=me(Object.prototype.toString),U_=RegExp.prototype.test,Ae=function(n,t){return n instanceof RegExp&&(n.lastIndex=0),Nh(U_,n,[t])},yt=Ea(TypeError);Eh=Me(["a","abbr","acronym","address","area","article","aside","audio","b","bdi","bdo","big","blink","blockquote","body","br","button","canvas","caption","center","cite","code","col","colgroup","content","data","datalist","dd","decorator","del","details","dfn","dialog","dir","div","dl","dt","element","em","fieldset","figcaption","figure","font","footer","form","h1","h2","h3","h4","h5","h6","head","header","hgroup","hr","html","i","img","input","ins","kbd","label","legend","li","main","map","mark","marquee","menu","menuitem","meter","nav","nobr","ol","optgroup","option","output","p","picture","pre","progress","q","rp","rt","ruby","s","samp","search","section","select","shadow","slot","small","source","spacer","span","strike","strong","style","sub","summary","sup","table","tbody","td","template","textarea","tfoot","th","thead","time","tr","track","tt","u","ul","var","video","wbr"]),ba=Me(["svg","a","altglyph","altglyphdef","altglyphitem","animatecolor","animatemotion","animatetransform","circle","clippath","defs","desc","ellipse","filter","font","g","glyph","glyphref","hkern","image","line","lineargradient","marker","mask","metadata","mpath","path","pattern","polygon","polyline","radialgradient","rect","stop","style","switch","symbol","text","textpath","title","tref","tspan","view","vkern"]),xa=Me(["feBlend","feColorMatrix","feComponentTransfer","feComposite","feConvolveMatrix","feDiffuseLighting","feDisplacementMap","feDistantLight","feDropShadow","feFlood","feFuncA","feFuncB","feFuncG","feFuncR","feGaussianBlur","feImage","feMerge","feMergeNode","feMorphology","feOffset","fePointLight","feSpecularLighting","feSpotLight","feTile","feTurbulence"]),J_=Me(["animate","color-profile","cursor","discard","font-face","font-face-format","font-face-name","font-face-src","font-face-uri","foreignobject","hatch","hatchpath","mesh","meshgradient","meshpatch","meshrow","missing-glyph","script","set","solidcolor","unknown","use"]),ya=Me(["math","menclose","merror","mfenced","mfrac","mglyph","mi","mlabeledtr","mmultiscripts","mn","mo","mover","mpadded","mphantom","mroot","mrow","ms","mspace","msqrt","mstyle","msub","msup","msubsup","mtable","mtd","mtext","mtr","munder","munderover","mprescripts"]),Z_=Me(["maction","maligngroup","malignmark","mlongdiv","mscarries","mscarry","msgroup","mstack","msline","msrow","semantics","annotation","annotation-xml","none"]),Rh=Me(["#text"]),Th=Me(["accept","action","align","alt","autocapitalize","autocomplete","autopictureinpicture","autoplay","background","bgcolor","border","capture","cellpadding","cellspacing","checked","cite","class","clear","color","cols","colspan","command","commandfor","controls","controlslist","coords","crossorigin","datetime","decoding","default","dir","disabled","disablepictureinpicture","disableremoteplayback","download","draggable","enctype","enterkeyhint","exportparts","face","for","headers","height","hidden","high","href","hreflang","id","inert","inputmode","integrity","ismap","kind","label","lang","list","loading","loop","low","max","maxlength","media","method","min","minlength","multiple","muted","name","nonce","noshade","novalidate","nowrap","open","optimum","part","pattern","placeholder","playsinline","popover","popovertarget","popovertargetaction","poster","preload","pubdate","radiogroup","readonly","rel","required","rev","reversed","role","rows","rowspan","spellcheck","scope","selected","shape","size","sizes","slot","span","srclang","start","src","srcset","step","style","summary","tabindex","title","translate","type","usemap","valign","value","width","wrap","xmlns"]),ka=Me(["accent-height","accumulate","additive","alignment-baseline","amplitude","ascent","attributename","attributetype","azimuth","basefrequency","baseline-shift","begin","bias","by","class","clip","clippathunits","clip-path","clip-rule","color","color-interpolation","color-interpolation-filters","color-profile","color-rendering","cx","cy","d","dx","dy","diffuseconstant","direction","display","divisor","dominant-baseline","dur","edgemode","elevation","end","exponent","fill","fill-opacity","fill-rule","filter","filterunits","flood-color","flood-opacity","font-family","font-size","font-size-adjust","font-stretch","font-style","font-variant","font-weight","fx","fy","g1","g2","glyph-name","glyphref","gradientunits","gradienttransform","height","href","id","image-rendering","in","in2","intercept","k","k1","k2","k3","k4","kerning","keypoints","keysplines","keytimes","lang","lengthadjust","letter-spacing","kernelmatrix","kernelunitlength","lighting-color","local","marker-end","marker-mid","marker-start","markerheight","markerunits","markerwidth","maskcontentunits","maskunits","max","mask","mask-type","media","method","mode","min","name","numoctaves","offset","operator","opacity","order","orient","orientation","origin","overflow","paint-order","path","pathlength","patterncontentunits","patterntransform","patternunits","pointer-events","points","preservealpha","preserveaspectratio","primitiveunits","r","rx","ry","radius","refx","refy","repeatcount","repeatdur","restart","result","rotate","scale","seed","shape-rendering","slope","specularconstant","specularexponent","spreadmethod","startoffset","stddeviation","stitchtiles","stop-color","stop-opacity","stroke-dasharray","stroke-dashoffset","stroke-linecap","stroke-linejoin","stroke-miterlimit","stroke-opacity","stroke","stroke-width","style","surfacescale","systemlanguage","tabindex","tablevalues","targetx","targety","transform","transform-origin","text-anchor","text-decoration","text-orientation","text-rendering","textlength","type","u1","u2","unicode","values","vector-effect","viewbox","visibility","version","vert-adv-y","vert-origin-x","vert-origin-y","width","word-spacing","wrap","writing-mode","xchannelselector","ychannelselector","x","x1","x2","xmlns","y","y1","y2","z","zoomandpan"]),Sh=Me(["accent","accentunder","align","bevelled","close","columnalign","columnlines","columnspacing","columnspan","denomalign","depth","dir","display","displaystyle","encoding","fence","frame","height","href","id","largeop","length","linethickness","lquote","lspace","mathbackground","mathcolor","mathsize","mathvariant","maxsize","minsize","movablelimits","notation","numalign","open","rowalign","rowlines","rowspacing","rowspan","rspace","rquote","scriptlevel","scriptminsize","scriptsizemultiplier","selection","separator","separators","stretchy","subscriptshift","supscriptshift","symmetric","voffset","width","xmlns"]),fo=Me(["xlink:href","xml:id","xlink:title","xml:space","xmlns:xlink"]),G_=ye(/{{[\w\W]*|^[\w\W]*}}/g),X_=ye(/<%[\w\W]*|^[\w\W]*%>/g),K_=ye(/\${[\w\W]*/g),Dh=ye(/{{|}}|\${|<%|%>/),Y_=ye(/[{}%$<]+$/g),Q_=ye(/[^\t\n\f\r ]/),Mh=ye(/\u0000/g),ev=ye(/^data-[\-\w.\u00B7-\uFFFF]+$/),tv=ye(/^aria-[\-\w]+$/),Ih=ye(/^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i),nv=ye(/^(?:\w+script|data):/i),iv=ye(/[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g),rv=ye(/^html$/i),ov=ye(/^[a-z][.\w]*(-[.\w]+)+$/i),wa=ye(/<[/\w!]/g),sv=ye(/<[/\w]/g),av=ye(/<[/\w]|^-?>|--!?>|<!-$/g),lv=ye(/<\/no(script|embed|frames)/i),Fh=ye(/\/>/i),cv=ye(/((--!?|])>)|<\/(style|script|title|xmp|textarea|noscript|iframe|noembed|noframes)/i),uv=ye(/^[\r\n\t ]+/);dv=Me(te({},["style","script","xmp","iframe","noembed","noframes","plaintext","noscript"])),pv=Me(te({},["textarea","title"])),fv=Me(te({},["area","base","basefont","bgsound","br","col","embed","frame","hr","img","input","keygen","link","meta","param","source","track","wbr"])),mv=function(){return typeof window>"u"?null:window},gv=function(n,t){if(typeof n!="object"||typeof n.createPolicy!="function")return null;let i=null,r="data-tt-policy-suffix";t&&t.hasAttribute(r)&&(i=t.getAttribute(r));let o="dompurify"+(i?"#"+i:"");try{return n.createPolicy(o,{createHTML(s){return s},createScriptURL(s){return s}})}catch{return console.warn("TrustedTypes policy "+o+" could not be created."),null}},Lh=function(){return{afterSanitizeAttributes:[],afterSanitizeElements:[],afterSanitizeShadowDOM:[],beforeSanitizeAttributes:[],beforeSanitizeElements:[],beforeSanitizeShadowDOM:[],uponSanitizeAttribute:[],uponSanitizeElement:[],uponSanitizeShadowNode:[]}},Vt=function(n,t,i,r){return Be(n,t)&&Zn(n[t])?te(r.base?Yi(r.base):{},n[t],r.transform):i},Ca=function(n,t,i){let r=Be(n,t)?n[t]:void 0;return r&&typeof r=="object"?_o(r):i};zh=$h()});function za(){return{async:!1,breaks:!1,extensions:null,gfm:!0,hooks:null,pedantic:!1,renderer:null,silent:!1,tokenizer:null,walkTokens:null}}function td(e){An=e}function vn(e){let n=[];return t=>{let i=Math.max(0,Math.min(3,t-1)),r=n[i];return r||(r=e(i),n[i]=r),r}}function O(e,n=""){let t=typeof e=="string"?e:e.source,i={replace:(r,o)=>{let s=typeof o=="string"?o:o.source;return s=s.replace(nd,"$1"),t=t.replace(r,s),i},getRegex:()=>new RegExp(t,n)};return i}function Tv(e){return e===ud?cd:e}function xd(e){return O(/^(?:emailHead[^a-zA-Z0-9](?=emailProtocol)|(`+|~+|[^`~])(?:(?=[`~])|(?= {2,}\n)|emailAhead[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|protocolStart(?:protocol):\/\/|wwwStart|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9](?=emailProtocol)emailTail)))/).replace("emailHead",e?/[A-Za-z0-9.+-]+(?=@)|/:"").replace("emailAhead",e?/(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|/:"").replace("emailTail",e?/|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)/:"").replace("protocolStart",Sa?"(?<![a-zA-Z])":"").replace("protocol",Va).replace(/emailProtocol/g,/(?:mailto|xmpp):/).replace("wwwStart",Sa?"(?<![^\\s*_~(])www\\.":"www\\.").getRegex()}function yd(e){return O(e).replace("\\b_","\\b_| {2,}\\n").replace(/\{2,\}/g,"*").getRegex()}function xb(e){if(e.url===nr.url){if(e.text===nr.text)return Da;if(e.text===kd.text)return bb}}function je(e,n){if(n){if(ee.escapeTest.test(e))return e.replace(ee.escapeReplace,qh)}else if(ee.escapeTestNoEncode.test(e))return e.replace(ee.escapeReplaceNoEncode,qh);return e}function kb(e){return ee.numericCharacterReference.test(e)?e.replace(ee.numericCharacterReferenceOrAmpersand,(n,t,i)=>{if(t===void 0&&i===void 0)return"&amp;";let r=t===void 0?Number.parseInt(i,16):Number.parseInt(t,10);return r===0||r>1114111||r>=55296&&r<=57343?"\uFFFD":r===38?"&amp;":String.fromCodePoint(r)}):e}function Wh(e){try{e=encodeURI(e).replace(ee.percentDecode,"%")}catch{return null}return e}function Ma(e,n){let t=e.replace(ee.findPipe,(i,r,o)=>{let s=r;for(;o[s-1]==="\\";)s--;return(r-s)%2?"|":" |"}).split(ee.splitPipe);if(ee.tableContent.test(t[0])||t.shift(),t.length>0&&!ee.tableContent.test(t[t.length-1])&&t.pop(),n)for(t.length>n&&(t.length=n);t.length<n;)t.push("");for(let i=0;i<t.length;i++){let r=t[i],o=r.search(ee.tableContent);if(o===-1){t[i]="";continue}let s=r.length;for(;!ee.tableContent.test(r[s-1]);)s--;t[i]=r.slice(o,s).replace(ee.slashPipe,"|")}return t}function It(e,n){let t=e.length;for(;t>0&&e[t-1]===n;)t--;return e.slice(0,t)}function Ta(e){let n=e.length;for(;n>0;){let t=e.charCodeAt(n-1);if(t!==32&&t!==9&&t!==10)break;n--}return e.slice(0,n)}function Vh(e){let n=e.split(`
`),t=n.length-1;for(;t>=0&&ee.blankLine.test(n[t]);)t--;return n.length-t<=2?e:n.slice(0,t+1).join(`
`)}function Eo(e,n=!1){let t=n?ee.multipleSpaceGlobal:ee.multipleSpaceTabGlobal,i=e.trim().replace(t," ").toLowerCase();return i.includes("\u0131")?i.split("\u0131").map(r=>r.toUpperCase().toLowerCase()).join("\u0131"):i.toUpperCase().toLowerCase()}function Jh(e,n){if(e.indexOf(n[0])===-1&&e.indexOf(n[1])===-1)return-1;let t=0;for(let i=0;i<e.length;i++)if(e[i]==="\\")i++;else if(e[i]===n[0])t++;else if(e[i]===n[1]&&(t--,t<0))return i;return t>0?-2:-1}function Cb(e){return e>=48&&e<=57||e>=65&&e<=90||e>=97&&e<=122}function Ab(e){let n=e.length,t;for(;n>0;){let i=e[n-1];if(i===")"){if(t===void 0){t=0;for(let r=0;r<n;r++)e[r]==="("?t--:e[r]===")"&&t++}if(t<=0)break;t--,n--}else if(i===";"){let r=n-2;for(;r>=0&&Cb(e.charCodeAt(r));)r--;n=r>=0&&r<n-2&&e[r]==="&"?r:n-1}else if(wb.includes(i))n--;else break}return n}function Za(e){let n={"*":-1,_:-1},t=-1,i=e.length;for(let r=0;r<i;r++){let o=e[r];if(o!=="*"&&o!=="_"&&o!=="~")continue;let s=r===0?`
`:e[r-1],a=r+1;for(;a<i&&e[a]===o;)a++;s!==" "&&s!=="	"&&s!==`
`&&s!=="\r"&&s!=="\f"&&(o==="~"?t=r:n[o]=r),r=a-1}return{maskedSrc:e,lastPossibleEmStrongCloserIndex:n,lastPossibleDelCloserIndex:t}}function Zh(e){let n={"*":[],_:[]},t={"*":[],_:[]},i=e.length;for(let o=0;o<i;o++){let s=e[o];if(s!=="*"&&s!=="_")continue;let a=o===0?`
`:e[o-1],l=o+1;for(;l<i&&e[l]===s;)l++;a!==" "&&a!=="	"&&a!==`
`&&a!=="\r"&&a!=="\f"&&(n[s].push(o),t[s].push(l-o)),o=l-1}let r={"*":[],_:[]};for(let o of["*","_"]){let s=t[o],a=new Array(s.length),l=0;for(let c=s.length-1;c>=0;c--)l+=s[c],a[c]=l;r[o]=a}return{closerRunStarts:n,closerCharSuffix:r}}function Eb(e,n,t){let i=n===void 0?{}:Za(n);t&&(i.tag=t);let r=Zt.get(e);r?r.push(i):Zt.set(e,[i])}function Rb(e){let n=Zt.get(e);n&&(n.pop(),n.length===0&&Zt.delete(e))}function wd(e,n,t){let i=Zt.get(e)?.at(-1);return i?.maskedSrc===n?i.lastPossibleEmStrongCloserIndex[t]:Za(n).lastPossibleEmStrongCloserIndex[t]}function Tb(e,n,t,i){let r=Zt.get(e)?.at(-1),o;r&&r.maskedSrc===n?(r.closerRunIndex||(r.closerRunIndex=Zh(n)),o=r.closerRunIndex):o=Zh(n);let s=o.closerRunStarts[t],a=0,l=s.length;for(;a<l;){let c=a+l>>>1;s[c]<i?a=c+1:l=c}return a<s.length?o.closerCharSuffix[t][a]:0}function Cd(e,n){let t=Zt.get(e)?.at(-1);return t?.maskedSrc===n?t.lastPossibleDelCloserIndex:Za(n).lastPossibleDelCloserIndex}function Ad(e,n){let t=Zt.get(e)?.at(-1)?.tag;return t&&t.currentSrc===n?t:void 0}function Ga(e,n){let t=e.lastGt??(e.lastGt=e.src.lastIndexOf(">"));if(t<=n)return!1;let i=e.src,r=i.charCodeAt(n+1);return r===63?(e.lastPiEnd??(e.lastPiEnd=i.lastIndexOf("?>")))>=n+2:r===33?i.charCodeAt(n+2)===45&&i.charCodeAt(n+3)===45?(e.lastCommentEnd??(e.lastCommentEnd=i.lastIndexOf("-->")))>=n+2:i.startsWith("<![CDATA[",n)?(e.lastCdataEnd??(e.lastCdataEnd=i.lastIndexOf("]]>")))>=n+9:t>=n+3:!0}function Ia(e,n=0){let t=n,i="";for(let r of e)if(r==="	"){let o=4-t%4;i+=" ".repeat(o),t+=o}else i+=r,t++;return i}function Ed(e,n,t){let i=t.blockquoteFenceClose.exec(e)?.[1];return i&&i[0]===n[0]&&i.length>=n.length}function Sb(e,n){let t=0,i=0;for(;e[i]===" "||e[i]==="	";){let r=e[i]==="	"?4-t%4:1;if(t+r>n)return t<n?" ".repeat(t+r-n)+e.slice(i+1):e.slice(i);t+=r,i++}return e.slice(i)}function Db(e){let n="",t=0;for(let i=0;i<e.length;i++){let r=e[i],o="",s=0,a=0,l=0,c=0,u=0;for(;u<r.length&&l<c+4;u++)if(r[u]===" "||r[u]==="	")l+=r[u]===" "?1:4-l%4;else if(r[u]===">"&&(!n||s<t))o+=" ".repeat(l-o.length)+">",l++,s++,a=u+1,c=l+ +(r[a]===" "||r[a]==="	");else break;s!==t&&(n="");let d=s?o+" ".repeat(l-o.length)+r.slice(u):r,f=d.slice(c);if(n){if(!Ed(f,n,ee)){r[a]==="	"&&o.length%4!==3&&(o+=" ".repeat(4-o.length%4),a++),e[i]=o+r.slice(a);continue}n=""}else{if(ee.blockquoteListItemStart.test(f))break;n=ee.blockquoteFenceOpen.exec(f)?.[1]??"",t=s}e[i]=d}}function Mb(e,n){let t="";for(let i=0;i<e.length;i++){if(e[i]==="`"){let r=n.inline.code.exec(e.slice(i));if(r){t+=r[0],i+=r[0].length-1;continue}}if(e[i]==="\\"&&(e[i+1]==="["||e[i+1]==="]")){t+=e[i+1],i++;continue}t+=e[i]}return t}function Gh(e,n,t,i,r){let o=n.href,s=n.title||null,a=Mb(e[1],r),l=e[0].charAt(0)==="!",c=i.state.inLink,u=i.state.linkEmitted,d=i.state.inRawBlock;i.state.inLink=!0,i.state.linkEmitted=!1;let f=i.inlineTokens(e[1]),m=i.state.linkEmitted;if(i.state.linkEmitted=u,i.state.inLink=c,!l){if(m){i.state.inRawBlock=d;return}i.state.linkEmitted=!0}return{type:l?"image":"link",raw:t,href:o,title:s,text:a,tokens:f}}function Ib(e,n,t,i){let r=t.other.indentCodeCompensation.exec(e);if(r===null)return n;let o=r[1].length;return n.split(`
`).map(s=>{let a=t.other.beginningSpace.exec(s);if(a===null)return s;let[l]=a,c=l.indexOf("	");if(c!==-1&&c<o){if(i)return" ".repeat(4-o)+s.slice(c+1);if(e[o]==="~")return s}return s.slice(Math.min(l.length,o))}).join(`
`)}function bo(e,n,t){return e.includes("	")?e.replace(t.leadingSpaceTab,i=>Ia(i,n)):e}function xo(e){let n=e.indexOf(`
`);return n<0?e:e.slice(0,n)}function Xh(e,n,t){let i=n.listTextInterrupt.exec(e);return!i||t&&i[0]==="|"}function Kh(e,n,{other:t}){if(e==="?")return e;if(e)return Ed(n,e,t)?"":e;let i=0;for(;i<3&&n[i]===" ";)i++;return n[i]==="<"||n[i]===">"||t.blockquoteListItemStart.test(n)?"?":n[i]!=="`"&&n[i]!=="~"?"":t.blockquoteFenceOpen.exec(n)?.[1]??""}function Fb(e,n,t,i,r){let o=t.split(`
`),s=0,a=0;for(let l of e){if(!n.startsWith(l.raw,s))return;let c=a,u=l.raw.split(`
`);if(s+=l.raw.length,a+=u.length-1,l.type!=="code"||l.codeBlockStyle==="indented")continue;let d=u.at(-1)?u:u.slice(0,-1),f=r.blockquoteFenceOpen.exec(d[0])?.[1],m=r.blockquoteFenceClose.exec(d.at(-1))?.[1];if(!f)continue;let p=r.indentCodeCompensation.exec(l.raw)?.[1].length??0,y=o.slice(c+1,c+d.length-(m?.[0]===f[0]&&m.length>=f.length?1:0));if(!y.some(k=>k.includes("	")))continue;let v=y.map(k=>Sb(k,i+p)).join(`
`);l.text=!v||v.endsWith(`
`)?v+`
`:v}}function Yh(e,n,t){let i=e,r;for(;!n.test(i)&&(r=t.other.nestedBlockMarker.exec(i));)i=i.slice(r[0].length);return i}function Qh(e,n,t,i,r){if(!n.includes("<"))return!1;let o=i.inline.tag===Xa,s=i.inline.autolink===Rd,a=o||s?Ad(r,e)??{src:e,currentSrc:e}:void 0,l=a?a.src.length-e.length:0,c=a?a.lastGt??(a.lastGt=a.src.lastIndexOf(">")):0;if(o&&s&&c<=l+t)return!1;for(let u=0;u<n.length;u++){if(n[u]==="\\"){u++;continue}if(n[u]==="`"){let p=i.inline.code.exec(n.slice(u));if(p){u+=p[0].length-1;continue}}if(n[u]!=="<")continue;let d=l+t+u;if(o&&s&&c<=d)return!1;let f=e.slice(t+u),m=(!o||Ga(a,d)?i.inline.tag.exec(f):null)||(!s||c>d?i.inline.autolink.exec(f):null);if(m){if(m[0].length>n.length-u)return!0;u+=m[0].length-1}}return!1}function Fa(e){if(!e)return!1;let n=e.length-1;for(;n>=0&&e[n].type==="space";){if(e[n].raw.includes(`
`))return!1;n--}let t=e[n];return!t||t.raw.endsWith(`
`)?!1:t.type==="paragraph"||t.type==="text"||t.type==="def"?!0:t.type==="list"?Fa(t.items.at(-1)?.tokens):t.type==="blockquote"?Fa(t.tokens):!1}function yo(e,n){return n?.lineColumn?.(e.length-e.indexOf(`
`)-1)===-1}function ko(e,n){if(!e||!n.other.tableDelimiter.test(e[2]))return;let t=Ma(e[1]),i=Ma(e[2]);if(t.length===i.length)return[t,i]}function Sd(e,n,t){let i=n.exec(e);if(i)return{type:"text",raw:i[0],text:t?i[0]:kb(i[0]),escaped:t}}function Oa(e,n=!1){let t;for(let i=0;i<e.length;i++){let r=e[i],o=r;if(r.type==="codespan"||r.type==="escape"||n&&r.type==="text"){let s=je(r.text,!0);s!==r.text&&(o={...r,text:s})}else if(r.type==="link"&&r.autolink){let s=je(r.text,!0),a=r.tokens,l=a&&(a.length===1&&a[0].type==="text"&&a[0].text===r.text?s!==r.text?[{...a[0],text:s}]:a:Oa(a,!0));(s!==r.text||l!==a)&&(o=l!==a?{...r,text:s,tokens:l}:{...r,text:s})}else if("tokens"in r&&r.tokens){let s=Oa(r.tokens,n);s!==r.tokens&&(o={...r,tokens:s})}o!==r?(t||(t=e.slice(0,i)),t.push(o)):t&&t.push(r)}return t||e}function Jt(e,n){if(Array.isArray(n))for(let t=0;t<n.length;t++)e.push(n[t]);else e.push(n)}function le(e,n){return wn.parse(e,n)}function zb(e,n){return wn.parseInline(e,n)}function Bb(...e){return wn.use(...e),le.defaults=wn.defaults,td(le.defaults),le}var An,Gn,nd,Sa,id,rd,Ra,od,_v,vv,bv,To,xv,yn,sd,Ba,ja,ad,tr,jh,yv,kv,wv,ee,ld,Cv,Ua,Av,Ev,Ha,Rv,So,cd,ud,qa,Sv,Uh,hd,Dv,Wa,Mv,Iv,dd,Fv,Lv,Pv,Ov,pd,Nv,Ft,Qn,ei,$v,zv,fd,Bv,jv,Uv,md,Hv,qv,Wv,Vv,gd,Jv,Zv,Gv,Xv,Kv,Yv,Qv,eb,tb,nb,ib,rb,ob,sb,ab,_d,Ao,Do,lb,cb,ub,hb,db,pb,fb,Hh,mb,gb,Va,vd,bd,_b,Ja,vb,nr,kd,Da,bb,vo,xn,yb,qh,wb,Zt,Xa,Rd,Lb,he,ir,Xn,Kn,ce,Qi,La,Dd,Co,Pa,Md,Id,er,kn,at,Ro,Ka,lt,wo,bn,Pb,Ob,Nb,Yn,Cn,$a,Fd,ed,$b,wn,C1,A1,E1,R1,Ld,T1,S1,Pd=gs(()=>{An=za();Gn={exec:()=>null};nd=/(^|[^\[])\^/g;Sa=((e="")=>{try{return!!new RegExp("(?<=1)(?<!1)"+e)}catch{return!1}})(),id=/(?!-[ \t])(?:\|[ \t]*)?:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*(?:\|[ \t]*)?/,rd=O(/^ *([^\n ].*)\n {0,3}(delimiter)/).replace("delimiter",id).getRegex(),Ra=/\[[\t\fxX\p{Z}]\]/u,od={codeRemoveIndent:/^(?: {0,3}\t| {1,4})/gm,listInterruptsParagraph:/^ {0,3}(?:[*+-]|0{0,8}1[.)])[ \t]+[^ \t\n]/,indentCodeCompensation:/^( {1,3})(?:`{3}|~{3})/,beginningSpace:/^[ \t]{1,3}/,endingHash:/#$/,startingSpaceChar:/^ /,endingSpaceChar:/ $/,endingSpaceTabChar:/[ \t]$/,nonSpaceChar:/[^ ]/,newLineCharGlobal:/\n/g,tabCharGlobal:/\t/g,leadingSpaceTab:/^[ \t]+/,leadingSpaceTabGlobal:/^[ \t]+/gm,multipleSpaceGlobal:/\s+/g,multipleSpaceTabGlobal:/[ \t\r\n]+/g,blankLine:/^[ \t]*$/,doubleBlankLine:/\n[ \t]*\n[ \t]*$/,textIndentedContinuation:/^(?:\n(?: {4}| {0,3}\t)[ \t]*[^ \t\n][^\n]*)+/,blockquoteStart:/^ {0,3}>/,blockquoteSetextReplace:/\n {0,3}((?:=+|-+)[ \t]*)(?=\n|$)/g,blockquoteSetextReplace2:/^ {0,3}>[ \t]?/gm,blockquoteMarkerWhitespace:/^( {0,3}>)(\t[ \t]*)/gm,blockquoteFenceOpen:/^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/,blockquoteFenceClose:/^ {0,3}(`{3,}|~{3,})[ \t]*$/,blockquoteListItemStart:/^ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)/,nestedBlockMarker:/^ {0,3}(?:(?:[*+-]|\d{1,9}[.)])(?: |$)|> ?)/,listSetextUnderline:/^ {0,3}(?:=+|-+)[ \t]*$/,setextContinuationIndent:/\n[ \t]+/g,listReplaceNesting:/^ {1,4}(?=( {4})*[^ ])/g,listIsTask:O(/^marker[ \t]+\S/,"u").replace("marker",Ra).getRegex(),listReplaceTask:O(/^marker[ \t]+/,"u").replace("marker",Ra).getRegex(),listTaskCheckbox:Ra,anyLine:/\n.*\n/,hrefBrackets:/^<(.*)>$/,tableHeader:O(/^header(?:\n|$)/).replace("header",rd).getRegex(),tableDelimiter:/[:|]/,tableDelimiterRow:O(/^(?=[- \t]*[:|])[ \t]*delimiter$/).replace("delimiter",id).getRegex(),tableContent:/[^ \t\r\n]/,tableRowBlankLine:/\n[ \t]*$/,tableAlignChars:/^\||\|[ \t]*$/g,tableAlignRight:/^[ \t]*-+:[ \t]*$/,tableAlignCenter:/^[ \t]*:-+:[ \t]*$/,tableAlignLeft:/^[ \t]*:-+[ \t]*$/,startATag:/^<a /i,endATag:/^<\/a>/i,startPreScriptTag:/^<(pre|code|kbd|script)(\s|>)/i,endPreScriptTag:/^<\/(pre|code|kbd|script)(\s|>)/i,startAngleBracket:/^</,endAngleBracket:/>$/,pedanticHrefTitle:/^([^'"]*[^\s])\s+(['"])(.*)\2/,unicodeAlphaNumeric:/[\p{L}\p{N}\p{M}\p{Cf}]/u,numericCharacterReference:/&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));/,numericCharacterReferenceOrAmpersand:/&#(?:(\d{1,7})|[Xx]([A-Fa-f0-9]{1,6}));|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,escapeTest:/[&<>"']/,escapeReplace:/[&<>"']/g,escapeTestNoEncode:/[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/,escapeReplaceNoEncode:/[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,caret:nd,percentDecode:/%25/g,findPipe:/\|/g,splitPipe:/ \|/,slashPipe:/\\\|/g,carriageReturn:/\r\n|\r/g,spaceLine:/^ +$/gm,notSpaceStart:/^\S*/,endingNewline:/\n$/,listItemRegex:e=>new RegExp(`^( {0,3}${e})((?:[	 ][^\\n]*)?(?:\\n|$))`),nextBulletRegex:vn(e=>new RegExp(`^ {0,${e}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`)),hrRegex:vn(e=>new RegExp(`^ {0,${e}}((?:-[ 	]*){3,}|(?:_[ 	]*){3,}|(?:\\*[ 	]*){3,})(?:\\n+|$)`)),fencesBeginRegex:vn(e=>new RegExp(`^ {0,${e}}(?:\`{3,}(?=[^\`\\n]*(?:\\n|$))|~~~)`)),headingBeginRegex:vn(e=>new RegExp(`^ {0,${e}}#{1,6}(?:[ \\t\\n]|$)`)),pedanticHeadingBeginRegex:vn(e=>new RegExp(`^ {0,${e}}#`)),htmlBeginRegex:vn(e=>new RegExp(`^ {0,${e}}(?:</?(?:${Ba})(?:[ \\t]+|\\n|$|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)`,"i")),blockquoteBeginRegex:vn(e=>new RegExp(`^ {0,${e}}>`)),nestedContainerMarkers:/^(?: {0,3}(?:(?:[*+-]|\d{1,9}[.)])[ \t]+|>[ \t]?))+/,listTextInterrupt:/^(?:[><]|#{1,6}(?:[ \t]|$)|```|~~~|(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|(?:=+|-+)[ \t]*$|(?:[-*_][ \t]*){3,}$)|\|/},_v=/^(?:[ \t]*(?:\n|$))+/,vv=/^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/,bv=/^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}(?:(?=`)\1`*|(?=~)\1~*)[ \t]*(?=\n|$)|$)/,To=/^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/,xv=/^ {0,3}(#{1,6})(?=[ \t\n]|$)(.*)(?:\n+|$)/,yn=/ {0,3}#{1,6}(?:[ \t\n]|$)/,sd=/ {0,3}(?:[*+-]|\d{1,9}[.)])/,Ba="address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul",ja=O(" {0,3}(?:</?(?:tag)(?:[ \\t]+|\\n|/?>)|<(?:(?:script|pre|style|textarea)(?:[\\s>]|$)|!--)|<\\?|<![A-Za-z]|<!\\[CDATA\\[)").replace("tag",Ba).getRegex(),ad=/^(?!bull |blockCode|fences|blockquote|heading|html)((?:.|\n(?![ \t]*\n|listInterrupt|fences|blockquote|heading|hr|html))+?)\n {0,3}(=+|-+)[ \t]*(?:\n+|$)/,tr=(e,n,t=od.listInterruptsParagraph)=>O(e).replace("listInterrupt",t).replace(/bull/g,sd).replace(/blockCode/g,/(?: {4}| {0,3}\t)/).replace(/fences/g,/ {0,3}(?:`{3,}(?=[^`\n]*(?:\n|$))|~{3,})/).replace(/blockquote/g,/ {0,3}>/).replace(/heading/g,n).replace(/hr/g,/ {0,3}(?:(?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/).replace(/html/g,ja).getRegex(),jh=tr(ad,yn),yv=/^(?:bull |blockCode)/,kv=/^(?:[ \t]*(?:\n|$)|listInterrupt|fences|blockquote|heading|hr|html)/,wv=/\n(?:[ \t]*\n|listInterrupt|fences|blockquote|heading|hr|html)/,ee={...od,lheadingStartBlocker:tr(yv,yn),lheadingLineInterrupt:tr(kv,yn),lheadingContInterrupt:tr(wv,yn)},ld=/^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table|[ \t]+\n)[^\n]+)*)/,Cv=/^[^\n]+/,Ua=/(?!\s*\])(?:\\[\s\S]|[^\[\]\\\n]|\n(?![ \t]*\n))+/,Av=O(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<(?:\\.|[^\n<>\\])*>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label",Ua).replace("title",/(?:"(?:\\[^\n]|\\(?=\n)|[^"\\\n]|\n(?![ \t]*\n))*"|'(?:\\[^\n]|\\(?=\n)|[^'\\\n]|\n(?![ \t]*\n))*'|\((?:\\[^\n]|\\(?=\n)|[^()\\\n]|\n(?![ \t]*\n))*\))/).getRegex(),Ev=O(/^(bull)([ \t][^\n]*?)?(?:\n|$)/).replace(/bull/g,sd).getRegex(),Ha=/<!--(?:-?>|[\s\S]*?(?:-->|$))/,Rv=O("^ {0,3}(?:<(script|pre|style|textarea)(?:[\\s>]|$)[\\s\\S]*?(?:</(?:script|pre|style|textarea)>[^\\n]*\\n*|$)|comment[^\\n]*(\\n+|$)|<(?=\\?)[\\s\\S]*?(?:\\?>[^\\n]*\\n*|$)|<![A-Z][\\s\\S]*?(?:>[^\\n]*\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>[^\\n]*\\n*|$)|</?(tag)(?:[ \\t]+|\\n|/?>|$)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!(?:script|pre|style|textarea)(?![a-z0-9-]))([a-z][a-z0-9-]*)(?:attribute)*?[ \\t]*/?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</[a-z][a-z0-9-]*[ \\t]*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))","i").replace("comment",Ha).replace("tag",Ba).replace("attribute",/[ \t]+[a-zA-Z:_][\w.:-]*(?:[ \t]*=[ \t]*"[^"\n]*"|[ \t]*=[ \t]*'[^'\n]*'|[ \t]*=[ \t]*[^\s"'=<>`]+)?/).getRegex(),So=(e,n=yn,t=!1)=>O(ld).replace("hr",To).replace("heading",n).replace("|lheading","").replace(t?"table":"|table",t?ee.tableHeader:"").replace("blockquote"," {0,3}>").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list",e).replace("html",ja).getRegex(),cd=So(ee.listInterruptsParagraph),ud=So(ee.listInterruptsParagraph,yn,!0);qa=/ {0,3}(?:[*+-]|\d{1,9}[.)])(?:[ \t]|\n|$)/,Sv=So(qa),Uh=/ {0,3}> ?(?:(?!blank)(paragraph)|[^\n]*)(?:\n|$)/,hd=e=>O(/^(first)(?:next)*/).replace("first",O(Uh).replace("blank",/[ \t]*(?:\n|$)| {4}/).getRegex()).replace("next",O(Uh).replace("blank",/[ \t]*(?:\n|$)/).getRegex()).replace(/paragraph/g,e).getRegex(),Dv=hd(Sv),Wa={blockquote:Dv,code:vv,def:Av,fences:bv,heading:xv,hr:To,html:Rv,lheading:jh,lheadingAfterDef:O(jh).replace("(?: {4}| {0,3}\\t)|","").getRegex(),list:Ev,newline:_v,paragraph:cd,table:Gn,text:Cv},Mv=O(/^header(?:\n((?:(?! *\n|hr|heading|blockquote|code|fences|list|html).*(?:\n|$))*)\n*|$)/).replace("header",rd).replace("hr",To).replace("heading",yn).replace("blockquote"," {0,3}>").replace("code","(?: {4}| {0,3}	)[^\\n]").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*(?:\\n|$))|~~~)[^\\n]*(?:\\n|$)").replace("list",qa).replace("html",ja).getRegex(),Iv={...Wa,table:Mv,paragraph:ud},dd=/ {0,3}#{1,6}(?:\s|$)/,Fv=tr(ad,dd,/bull /),Lv={...Wa,blockquote:hd(So(qa,dd)),html:O(`^ *(?:comment(?: *\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1>(?: *\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?>(?: *\\n{2,}|\\s*$))`).replace("comment",Ha).replace(/tag/g,"(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(),def:/^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/,heading:/^(#{1,6})(.*)(?:\n+|$)/,fences:Gn,lheading:/^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/,paragraph:O(ld).replace("hr",To).replace("heading",` *#{1,6} *[^
]`).replace("|table","").replace("blockquote"," {0,3}>").replace("|fences","").replace("|list","").replace("|html","").replace("lheading",Fv).getRegex()},Pv=/^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/,Ov=/^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/,pd=/^( {2,}|\\)\n(?!\s*$)[ \t]*/,Nv=/^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/,Ft=/[\p{P}\p{S}]/u,Qn=/[\s\p{P}\p{S}]/u,ei=/[^\s\p{P}\p{S}]/u,$v=O(/^((?![*_])punctSpace)/,"u").replace(/punctSpace/g,Qn).getRegex(),zv=/[\p{Pi}\p{Ps}"']/u,fd=/(?!~)[\p{P}\p{S}]/u,Bv=/(?!~)[\s\p{P}\p{S}]/u,jv=/(?:[^\s\p{P}\p{S}]|~)/u,Uv=O(/link|precode-code|html/,"g").replace("link",/\[(?:[^\[\]`]|(?<a>`+)[^`]+\k<a>(?!`))*?\]\((?:\\[\s\S]|[^\\\(\)]|\((?:\\[\s\S]|[^\\\(\)])*\))*\)/).replace("precode-",Sa?"(?<!`)()":"(^^|[^`])").replace("code",/(?<b>`+)[^`]+\k<b>(?!`)/).replace("html",/<(?! )(?:[^<>]*?>|(?=[^<>]*<))/).getRegex(),md=/^(?:\*+(?:((?!\*)punct)|([^\s*]))?)|^_+(?:((?!_)punct)|([^\s_]))?/,Hv=O(md,"u").replace(/punct/g,Ft).getRegex(),qv=O(md,"u").replace(/punct/g,fd).getRegex(),Wv=/^(?:\*+(?:((?!\*)(?!openQuote)punct)|([^\s*]))?)|^_+(?:((?!_)(?!openQuote)punct)|([^\s_]))?/,Vv=O(Wv,"u").replace(/openQuote/g,zv).replace(/punct/g,Ft).getRegex(),gd="^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)",Jv=O(gd,"gu").replace(/notPunctSpace/g,ei).replace(/punctSpace/g,Qn).replace(/punct/g,Ft).getRegex(),Zv=O(gd,"gu").replace(/\(\?=\[\\s\]\|\$\)/g,"(?=~*(?:[\\s]|$))").replace(/\(\?=punctSpace\|\$\)/g,"(?=~*(?:punctSpace|$))").replace(/\(\?=notPunctSpace\)/g,`(?=~*${ei.source})`).replace(/\(\?=punct\)/g,"(?=~*punct)").replace(/notPunctSpace/g,jv).replace(/punctSpace/g,Bv).replace(/punct/g,fd).getRegex(),Gv="^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)[\\s](\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|(?:(?!\\*)punct|notPunctSpace)(\\*+)(?!\\*)(?=notPunctSpace)",Xv=O(Gv,"gu").replace(/notPunctSpace/g,ei).replace(/punctSpace/g,Qn).replace(/punct/g,Ft).getRegex(),Kv=O("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)","gu").replace(/notPunctSpace/g,ei).replace(/punctSpace/g,Qn).replace(/punct/g,Ft).getRegex(),Yv="^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)[\\s](_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)|(?:(?!_)punct|notPunctSpace)(_+)(?!_)(?=notPunctSpace)",Qv=O(Yv,"gu").replace(/notPunctSpace/g,ei).replace(/punctSpace/g,Qn).replace(/punct/g,Ft).getRegex(),eb=O(/^~~?(?:((?!~)punct)|[^\s~])/,"u").replace(/punct/g,Ft).getRegex(),tb="^[^~]+(?=[^~])|(?!~)punct(~~?)(?=[\\s]|$)|notPunctSpace(~~?)(?!~)(?=punctSpace|$)|(?!~)punctSpace(~~?)(?=notPunctSpace)|[\\s](~~?)(?!~)(?=punct)|(?!~)punct(~~?)(?!~)(?=punct)|notPunctSpace(~~?)(?=notPunctSpace)",nb=O(tb,"gu").replace(/notPunctSpace/g,ei).replace(/punctSpace/g,Qn).replace(/punct/g,Ft).getRegex(),ib=/\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/g,rb=O(/(`+)(?:[^`]|[^`][\s\S]*?[^`])\1(?!`)|`+|\\(punct)/,"gu").replace(/punct/g,Ft).getRegex(),ob=O(/^<(scheme:[^ \x00-\x1f<>]*|email)>/).replace("scheme",/[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email",/[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex(),sb=O(Ha).replace("(?:-->|$)","-->").getRegex(),ab=O("^comment|^</[a-zA-Z][a-zA-Z0-9-]*\\s*>|^<[a-zA-Z][a-zA-Z0-9-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment",sb).replace("attribute",/\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex(),_d=/\[(?:\\[\s\S]|[^\[\]\\])*\]/,Ao=O(/(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\])|[^\[\]\\`])*?/).replace("brackets",_d).getRegex(),Do=/\\[^ \t\n\x00-\x1f]|\\(?=[ \t\n])|[^ \t\n\x00-\x1f\\()]/,lb=O(/\((?:char)*\)/).replace("char",Do).getRegex(),cb=O(/\((?:char|p1)*\)/).replace("char",Do).replace("p1",lb).getRegex(),ub=O(/\((?:char|p2)*\)/).replace("char",Do).replace("p2",cb).getRegex(),hb=O(/(?!<)(?:char|p3)+/).replace("char",Do).replace("p3",ub).getRegex(),db=O(/^!?\[(label)\]\([ \t\n]*(href)(?:(?:[ \t]+(?:\n[ \t]*)?|\n[ \t]*)(title))?[ \t\n]*\)/).replace("label",Ao).replace("href",O(/<(?:\\.|[^\n<>\\])*>|bareHref|(?=\))/).replace("bareHref",hb).getRegex()).replace("title",/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\((?:\\[\s\S]|[^()\\])*\)/).getRegex(),pb=O(/^!?\[(label)\]\[(ref)\]/).replace("label",Ao).replace("ref",Ua).getRegex(),fb=O(/^!?\[(ref)\](?:\[\])?/).replace("ref",Ua).getRegex(),Hh=/(?!\s*\])(?:\\[\s\S]|[^\[\]\\]){1,999}/,mb=O(/(?:[^\[\]\\`]*(?:\[(?:brackets|\\[\s\S]|[^\[\]\\])*\]|\\[\s\S]|`+(?!`)[^`]*?`+(?!`)|``+(?=\]))){0,999}?[^\[\]\\`]*?/).replace("brackets",_d).getRegex(),gb=O("reflink|nolink(?!\\()","g").replace("reflink",O(/^!?\[(label)\]\[(ref)\]/).replace("label",mb).replace("ref",Hh).getRegex()).replace("nolink",O(/^!?\[(ref)\](?:\[\])?/).replace("ref",Hh).getRegex()).getRegex(),Va=/[hH][tT][tT][pP][sS]?|[fF][tT][pP]/,vd=/[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![\w-])/,bd=O(/[A-Za-z0-9._+-]+@domain/).replace("domain",vd).getRegex(),_b=O(/(?:mailto:email|xmpp:email(?:\/[A-Za-z0-9@.]+)?)/).replace(/email/g,bd).getRegex(),Ja={anyPunctuation:ib,anyPunctuationOutsideCode:rb,autolink:ob,blockSkip:Uv,br:pd,code:Ov,del:Gn,delLDelim:Gn,delRDelim:Gn,emStrongLDelim:Hv,emStrongRDelimAst:Jv,emStrongRDelimUnd:Kv,escape:Pv,link:db,nolink:fb,punctuation:$v,reflink:pb,reflinkSearch:gb,tag:ab,text:Nv,url:Gn},vb={...Ja,emStrongLDelim:Vv,emStrongRDelimAst:Xv,emStrongRDelimUnd:Qv,link:O(/^!?\[(label)\]\((.*?)\)/).replace("label",Ao).getRegex(),reflink:O(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label",Ao).getRegex()};nr={...Ja,emStrongRDelimAst:Zv,emStrongLDelim:qv,delLDelim:eb,delRDelim:nb,url:O(/^emailProtocol|^((?:protocol):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/).replace("emailProtocol",_b).replace("protocol",Va).replace("email",O(bd).replace("@","(@)").getRegex()).getRegex(),del:/^(~~?)(?=[^\s~])((?:\\[\s\S]|[^\\])*?(?:\\[\s\S]|[^\s~\\]))\1(?=[^~]|$)/,text:xd(!0)},kd={...nr,br:O(pd).replace("{2,}","*").getRegex(),text:yd(nr.text)},Da={bare:O(/(^|[^A-Za-z0-9._+-])[A-Za-z0-9._+-]+(?=@domain)/,"g").replace("domain",vd).getRegex(),urlStart:O(/^(?:(?:protocol):\/\/|www\.[a-zA-Z0-9-]|(?:mailto|xmpp):)/).replace("protocol",Va).getRegex(),text:xd(!1)},bb={...Da,text:yd(Da.text)};vo={normal:Wa,gfm:Iv,pedantic:Lv},xn={normal:Ja,gfm:nr,breaks:kd,pedantic:vb},yb={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},qh=e=>yb[e];wb=`?!.,:*_'"~`;Zt=new WeakMap;Xa=xn.normal.tag,Rd=xn.normal.autolink;Lb=new Set(["code","heading","hr","html","table"]),he=class Td{constructor(n){B(this,"options");B(this,"rules");B(this,"lexer");this.options=n||An}space(n){let t=this.rules.block.newline.exec(n);if(t&&t[0].length>0)return{type:"space",raw:t[0]}}code(n){let t=this.lexer?.state.lastToken?.type;if(!this.options.pedantic&&(t==="def"||this.options.gfm&&(t==="paragraph"||t==="text")))return;let i=this.rules.block.code.exec(n);if(i){let r=this.options.pedantic?i[0]:Vh(i[0]),o=r.replace(this.rules.other.codeRemoveIndent,"");return{type:"code",raw:r,codeBlockStyle:"indented",text:o}}}fences(n){let t=this.rules.block.fences.exec(n);if(t){let i=t[0],r=Ib(i,t[3]||"",this.rules,this.lexer.state.top&&!this.lexer.state.inBlockquote);t[3]!==void 0&&(r===""||r.endsWith(`
`))&&(r+=`
`);let o=t[2];if(o){let s=0,a=o.length;for(;s<a&&(o[s]===" "||o[s]==="	");)s++;for(;a>s&&(o[a-1]===" "||o[a-1]==="	");)a--;o=o.slice(s,a).replace(this.rules.inline.anyPunctuation,"$1")}return{type:"code",raw:i,lang:o,text:r}}}heading(n){let t=this.rules.block.heading.exec(n);if(t){let i=t[2].trim();if(this.rules.other.endingHash.test(i)){let r=It(i,"#");(this.options.pedantic||!r||this.rules.other.endingSpaceTabChar.test(r))&&(i=r.trim())}return{type:"heading",raw:It(t[0],`
`),depth:t[1].length,text:i,tokens:this.lexer.inline(i)}}}hr(n){let t=this.rules.block.hr.exec(n);if(t)return{type:"hr",raw:It(t[0],`
`)}}blockquote(n){let t=this.rules.block.blockquote.exec(n);if(t){let i=It(t[0],`
`).split(`
`),r=i.length,o=[],s=[],{pedantic:a,gfm:l}=this.options,c=l&&!a,{state:u}=this.lexer,{other:d}=this.rules,{top:f,lineColumn:m,inBlockquote:p,lastToken:y}=u,v=t[0].includes("	"),k=m&&v?new Map:void 0,D=0,_=0,w=0,b,A="";u.inBlockquote=!0,u.lineColumn=k&&(C=>k.get(D-1-C)??0);try{for(;_<r;){let C=b?r:_;for(;C<r&&!d.blockquoteStart.test(i[C])&&!(C>_&&c&&d.tableDelimiterRow.test(i[C]));)C++;for(;C<r&&d.blockquoteStart.test(i[C]);)C++;let M=i.slice(_,C);v&&!b&&f&&!p&&Db(M);let S=w;for(let J=0;J<M.length;J++){let L=M[J];if(L[0]===">"||d.blockquoteStart.test(L)){let P=L.indexOf(">")+1;L=L.slice(P);let ve=L[0]===" "||L[0]==="	";if(v){let ie=(m?.(n.length-S)??0)+P;L[0]==="	"&&b?.type!=="blockquote"&&(L=bo(L,ie,d)),k?.set(D,ie+Number(ve))}ve&&(L=L.slice(1))}else!b&&J&&d.listSetextUnderline.test(L)?L="    "+L.trimStart():b?.type==="list"&&c&&d.tableDelimiterRow.test(L)&&(L=L.trimStart());S+=i[_+J].length+1,D+=L.length+1,M[J]=L}let H=M.join(`
`);if(b){let J=b.raw+A,L=J+`
`+H;u.lastToken=s.at(-1),u.top=f;let P=this[b.type](L);s.push(P);let ve=P.raw.slice(J.length).split(`
`).length-1;if(b.type==="blockquote"){L.slice(P.raw.length)===`
`&&(ve=M.length);let ie=o.pop();o.push(ie.slice(0,Math.max(0,ie.length-A.length-b.text.length))+P.text)}for(let ie=0;ie<ve;ie++){let We=i[_++];w+=We.length+1,b.type==="list"&&o.push(d.blockquoteStart.test(We)?M[ie]:We)}if(b=void 0,_===r||!d.blockquoteStart.test(i[_]))break;continue}if(_=C,w=S,o.push(H),u.top=!0,u.lastToken=y,this.lexer.blockTokens(H,s,!0),C===r)break;let F=s.length-1;if(A="",!a)for(;s[F]?.type==="space";)A=s[F--].raw+A;let X=s[F]?.type;if(Lb.has(X)||X==="list"&&!a&&!Fa(s[F].items.at(-1)?.tokens))break;(X==="blockquote"||X==="list")&&(b=s[F],s.length=F)}}finally{u.lineColumn=m,u.top=f,u.inBlockquote=p,u.lastToken=y}return{type:"blockquote",raw:n.slice(0,w-1),tokens:s,text:o.join(`
`)}}}list(n){let{block:t,other:i}=this.rules,r=t.list.exec(n);if(r){let{state:o,inlineQueue:s}=this.lexer,{pedantic:a,gfm:l}=this.options,c=l&&!a;if(!a&&o.lastToken?.type==="text"&&!i.listInterruptsParagraph.test(n))return;let u=n,d=r[1].trim(),f=d.length>1,m={type:"list",raw:"",ordered:f,start:f?+d.slice(0,-1):"",loose:!1,items:[]},p=i.listItemRegex(f?"\\d{1,9}\\"+d.slice(-1):a?"[*+-]":"\\"+d),{lineColumn:y,top:v}=o,k=[],D=!1,_=!this.options.pedantic&&this.fences===Td.prototype.fences&&!this.options.extensions?.block?.length,w=[];for(;n&&(r=p.exec(n))&&!t.hr.test(n);){let C="",M,S=y?.(n.length)??0,H=n;n=n.slice(r[0].length);let F=xo(r[2]),X=r[1].length,J=a?Ia(F,X):bo(F,S+X,i),L=i.blankLine.test(J),P=L?xo(n):"",ve=L?1:J.search(i.nonSpaceChar);ve>4&&(ve=1);let ie=a?2:X+ve;if(a?C=J.replace(i.leadingSpaceTab,""):L||(J=J.slice(ve),C=J),L&&i.blankLine.test(P))do n=n.slice(P.length+1),P=xo(n);while(n&&i.blankLine.test(P));else if(n){let et=i.nextBulletRegex(ie),tt=i.hrRegex(ie),ut=i.fencesBeginRegex(ie),Dn=(a?i.pedanticHeadingBeginRegex:i.headingBeginRegex)(ie),ge=i.htmlBeginRegex(ie),j=i.blockquoteBeginRegex(ie),N=!1,q=a?-2:-1,V=0,be=0,de="";for(;n;){let He=xo(n);if(P=a?He.replace(i.listReplaceNesting,"  "):He,et.test(P)||j.test(P)||ut.test(P)||Dn.test(P)||ge.test(P)||tt.test(P))break;let ne=a?P:bo(P,0,i);if(ne.search(i.nonSpaceChar)>=ie||i.blankLine.test(P))C+=`
`+ne.slice(ie),N=!1;else{if(L)break;let qe=c&&i.tableDelimiterRow.test(P);if(!a&&!N){let Ne=!1,Je="";for(let $e of C.slice(be).split(`
`)){if(de=Kh(de,$e,this.rules),q===-2)continue;let ht=$e.search(i.nonSpaceChar);if(be+=$e.length+1,Je&&(ht<0||ht>=q)){Je=Kh(Je,$e.slice(q),this.rules);continue}if(Je="",qe&&ht<0&&q>0&&!V){Ne=!0;continue}if(Ne&&ht>=q+4)continue;if(Ne=!1,q>=0&&ht>=0){let ke=$e.slice(ht);if(ht>=q+4||Xh(ke,i,qe)||qe&&i.blockquoteListItemStart.test(ke)&&!i.listInterruptsParagraph.test(ke))continue}q=-1;let Q=qe?Ia($e,S+ie):$e,nt=Q.includes("	")?Q:Yh(Q,tt,this.rules),oe=nt.search(i.nonSpaceChar);if(oe<0)continue;let Pt=nt.slice(oe);if(oe<4&&Xh(Pt,i,qe)){q=Q.length-Pt.length;let ke=Q.indexOf(">");qe&&ke>=0&&ke<q&&(q=ke),V=nt===Q?q+4:0}else if(qe&&nt!==Q&&!i.blockquoteStart.test(Q)){if(Pt[0]==="<"){let ke=nt+C.slice(be-1);t.html.exec(ke)?.[0]===ke&&(Je="?")}else Je=i.blockquoteFenceOpen.exec(nt)?.[1]??"";q=Q.length-nt.length,V=0,Ne=!0}else oe<4&&"`~<".includes(Pt[0])&&(q=-2)}if(Je||de&&de!=="?")break;Ne&&(q=-1)}let Fe=J;if(!a&&!C.includes(`
`)&&!J.includes("	")&&(Fe=Yh(J,tt,this.rules),i.blankLine.test(Fe)))break;let Qt=!N&&Fe.replace(i.tabCharGlobal,"    ").search(i.nonSpaceChar)>=4;if(!N){if(Qt&&q<0||ut.test(Fe)||Dn.test(Fe)||ge.test(Fe)||tt.test(Fe))break;if(!a){let Ne=J.replace(i.nestedContainerMarkers,"");if(t.fences.test(Ne)||t.heading.test(Ne)||t.hr.test(Ne))break}}let mi=!a&&i.listSetextUnderline.test(P)&&(Qt||N||!P.includes("	")&&t.lheading.test(`${J}
${P}`))?" ".repeat(Qt?V:q>=0&&!V?0:4)+P.trimStart():P;qe&&((M??(M=new Set)).add(C.length+1),mi=P.trimStart());let gi=!a&&!N&&ne.startsWith("    ")?t.list.exec(J):null;if(gi?.[2]){let Ne=gi[1].length,Je=bo(gi[2],Ne,i),$e=Je.search(i.nonSpaceChar);$e>0&&$e<=4&&!i.nestedBlockMarker.test(Je.slice($e))&&ne.search(i.nonSpaceChar)>=Ne+$e&&i.listInterruptsParagraph.test(ne.slice(Ne+$e))&&(mi=`    ${ne}`)}C+=`
`+mi,be=C.length+1,N=!0}L=i.blankLine.test(P),n=n.slice(He.length+1),J=ne.slice(ie)}}let We=H.slice(0,H.length-n.length);if(m.loose||(m.loose=D,D=i.doubleBlankLine.test(We)),M||c&&C.includes("	")&&C.split(`
`).some(et=>i.tableDelimiterRow.test(et.trimStart().replace(i.nestedContainerMarkers,"")))){let et=m.items.length;k[et]=tt=>M?.has(m.items[et].text.length-tt)?-1:S+ie}m.items.push({type:"list_item",raw:We,task:!!l&&i.listIsTask.test(C),loose:!1,text:C,tokens:[]}),_&&w.push(ie)}let b=m.items.at(-1);if(b)b.raw=Ta(b.raw),b.text=Ta(b.text);else return;m.raw=Ta(u.slice(0,u.length-n.length));let A=[];for(let C=0;C<m.items.length;C++){let M=m.items[C];o.top=!1,A.push(s.length),o.lineColumn=k[C];try{M.tokens=this.lexer.blockTokens(M.text,[])}finally{o.lineColumn=y,o.top=v}if(_&&M.raw.includes("	")&&M.tokens.some(S=>S.type==="code")&&Fb(M.tokens,M.text,M.raw,w[C],i),!m.loose){for(let S of M.tokens)if(S.type==="space"&&i.anyLine.test(S.raw)){m.loose=!0;break}}}for(let C=0;C<m.items.length;C++){let M=m.items[C],S=M.tokens[0];if(M.task&&(S?.type==="text"||S?.type==="paragraph")){M.text=M.text.replace(i.listReplaceTask,""),S.raw=S.raw.replace(i.listReplaceTask,""),S.text=S.text.replace(i.listReplaceTask,"");for(let F=A[C];F<s.length;F++)if(s[F].tokens===S.tokens){s[F].src=s[F].src.replace(i.listReplaceTask,"");break}let H=i.listTaskCheckbox.exec(M.raw);if(H){let F={type:"checkbox",raw:H[0]+" ",checked:H[0][1]==="x"||H[0][1]==="X"};M.checked=F.checked,m.loose?S.tokens?(S.raw=F.raw+S.raw,S.text=F.raw+S.text,S.tokens.unshift(F)):M.tokens.unshift({type:"paragraph",raw:F.raw,text:F.raw,tokens:[F]}):M.tokens.unshift(F)}}else M.task&&(M.task=!1);if(m.loose){M.loose=!0;for(let H of M.tokens)H.type==="text"&&(H.type="paragraph")}}return m}}html(n){let t=this.rules.block.html.exec(n);if(t){let i=this.lexer.state.lastToken?.type;if(!this.options.pedantic&&(i==="paragraph"||i==="text")&&!this.rules.other.htmlBeginRegex(4).test(n))return;let r=Vh(t[0]);return{type:"html",block:!0,raw:r,pre:t[1]==="pre"||t[1]==="script"||t[1]==="style",text:r}}}def(n){let t=this.rules.block.def.exec(n);if(t){if(!this.rules.other.startAngleBracket.test(t[2])&&Jh(t[2],"()")!==-1)return;let i=Eo(t[1],this.options.pedantic),r=t[2]?t[2].replace(this.rules.other.hrefBrackets,"$1").replace(this.rules.inline.anyPunctuation,"$1"):"",o=t[3]?t[3].substring(1,t[3].length-1).replace(this.rules.inline.anyPunctuation,"$1"):t[3];return{type:"def",tag:i,raw:It(t[0],`
`),href:r,title:o}}}table(n){let{block:t,other:i}=this.rules,r;if(this.options.gfm&&!this.options.pedantic){let d=n.includes(`
`)&&i.tableHeader.exec(n);if(!d)return;if(r=ko(d,this.rules),!r||yo(n,this.lexer?.state)){this.lexer&&(this.lexer.state.rejectedTable=d[0]);return}}let o=t.table.exec(n);if(!o||(r??(r=ko(o,this.rules)),!r))return;let[s,a]=r,l=o[3]&&i.tableContent.test(o[3])?o[3].replace(i.tableRowBlankLine,"").split(`
`):[],c=a.map(d=>i.tableAlignRight.test(d)?"right":i.tableAlignCenter.test(d)?"center":i.tableAlignLeft.test(d)?"left":null),u=(d,f)=>d.map((m,p)=>({text:m,tokens:this.lexer.inline(m),header:f,align:c[p]}));return{type:"table",raw:It(o[0],`
`),header:u(s,!0),align:c,rows:l.map(d=>u(Ma(d,s.length),!1))}}lheading(n){let{block:t,other:i}=this.rules,r=(!this.options.pedantic&&this.lexer?.state.lastToken?.type==="def"?t.lheadingAfterDef:t.lheading).exec(n);if(r){if(this.options.gfm&&!this.options.pedantic&&i.tableDelimiter.test(r[1]))for(let s=0,a;(a=r[1].indexOf(`
`,s))>=0;s=a+1){let l=i.tableHeader.exec(r[1].slice(s));if(l&&!yo(n.slice(s),this.lexer?.state)){if(ko(l,this.rules)){this.lexer&&(this.lexer.state.lheadingTableStop=n.length-s);return}break}}let o=r[1].trim();return!this.options.pedantic&&o.includes(`
`)&&(o=o.replace(i.setextContinuationIndent,`
`)),{type:"heading",raw:It(r[0],`
`),depth:r[2].charAt(0)==="="?1:2,text:o,tokens:this.lexer.inline(o)}}}paragraph(n){let{block:t,other:i}=this.rules,r=this.lexer.state.rejectedTable,o=(r&&n.startsWith(r)?Tv(t.paragraph):t.paragraph).exec(n);if(o){let s=o[1].endsWith(`
`)?o[1].slice(0,-1):o[1],a=s.indexOf(`
`)===-1&&s.charCodeAt(0)>32?s:s.replace(i.leadingSpaceTabGlobal,"");return{type:"paragraph",raw:o[0],text:a,tokens:this.lexer.inline(a)}}}text(n){let{block:t,other:i}=this.rules,r=t.text.exec(n);if(r){let o=this.lexer?.state,s=this.options.gfm&&!this.options.pedantic,a=i.textIndentedContinuation.exec(n.slice(r[0].length))?.[0]??"",l=r[0]+a;if(a&&s){let u=l.lastIndexOf(`
`),d=n.slice(u+1);ko(i.tableHeader.exec(d),this.rules)&&!yo(d,o)&&(l=l.slice(0,u))}let c=l;return s&&(a||yo(n,o)||o?.inBlockquote&&o.lastToken?.type==="text")?c=l.replace(i.leadingSpaceTabGlobal,""):a&&(c=r[0]+a.replace(i.codeRemoveIndent,"")),{type:"text",raw:l,text:c,tokens:this.lexer.inline(c)}}}escape(n){if(n.charCodeAt(0)!==92)return;let t=this.rules.inline.escape.exec(n);if(t)return{type:"escape",raw:t[0],text:t[1]}}tag(n){if(n.charCodeAt(0)!==60)return;if(this.rules.inline.tag===Xa){let i=Ad(this,n);if(i&&!Ga(i,i.src.length-n.length))return}let t=this.rules.inline.tag.exec(n);if(t)return!this.lexer.state.inLink&&this.rules.other.startATag.test(t[0])?this.lexer.state.inLink=!0:this.lexer.state.inLink&&this.rules.other.endATag.test(t[0])&&(this.lexer.state.inLink=!1),!this.lexer.state.inRawBlock&&this.rules.other.startPreScriptTag.test(t[0])?this.lexer.state.inRawBlock=!0:this.lexer.state.inRawBlock&&this.rules.other.endPreScriptTag.test(t[0])&&(this.lexer.state.inRawBlock=!1),{type:"html",raw:t[0],inLink:this.lexer.state.inLink,inRawBlock:this.lexer.state.inRawBlock,block:!1,text:t[0]}}link(n){if(this.lexer.state.linkParenPossible===!1)return;let t=n.charCodeAt(0);if(t!==91&&t!==33)return;let i=this.rules.inline.link.exec(n);if(i){let r=i[0].charAt(0)==="!"?2:1;if(!this.options.pedantic&&Qh(n,i[1],r,this.rules,this))return;let o=i[2].trim();if(!this.options.pedantic&&this.rules.other.startAngleBracket.test(o)){if(!this.rules.other.endAngleBracket.test(o))return;let c=It(o.slice(0,-1),"\\");if((o.length-c.length)%2===0)return}else{let c=Jh(i[2],"()");if(c===-2)return;if(c>-1){let u=(i[0].charAt(0)==="!"?5:4)+i[1].length+c;i[2]=i[2].substring(0,c),i[0]=i[0].substring(0,u).trim(),i[3]=""}}let s=It(i[0].slice(0,-1),"\\");if((i[0].length-s.length)%2===0)return;let a=i[2],l="";if(this.options.pedantic){let c=this.rules.other.pedanticHrefTitle.exec(a);c&&(a=c[1],l=c[3])}else l=i[3]?i[3].slice(1,-1):"";return this.options.pedantic&&(a=a.trim()),this.rules.other.startAngleBracket.test(a)&&(this.options.pedantic&&!this.rules.other.endAngleBracket.test(o)?a=a.slice(1):a=a.slice(1,-1)),Gh(i,{href:a&&a.replace(this.rules.inline.anyPunctuation,"$1"),title:l&&l.replace(this.rules.inline.anyPunctuation,"$1")},i[0],this.lexer,this.rules)}}reflink(n,t){let i=n.charCodeAt(0);if(i!==91&&i!==33)return;let r;if((r=this.rules.inline.reflink.exec(n))||(r=this.rules.inline.nolink.exec(n))){let o=r[0].charAt(0)==="!"?2:1;if(!this.options.pedantic&&Qh(n,r[1],o,this.rules,this))return;let s=t[Eo(r[2]||r[1],this.options.pedantic)];if(!s){let a=r[0].charAt(0);return{type:"text",raw:a,text:a}}return Gh(r,s,r[0],this.lexer,this.rules)}}emStrong(n,t,i=""){let r=n[0];if(r!=="*"&&r!=="_")return;let o=t.length-n.length,s=wd(this,t,r);if(s<=o)return;let a=this.rules.inline.emStrongLDelim.exec(n);if(!a||!a[1]&&!a[2]&&!a[3]&&!a[4])return;let l=i===r,c=o;for(;!this.options.pedantic&&c>0&&t[c-1]===r;)c--;let u=[...t.slice(Math.max(0,c-2),c)].at(-1)??"",d=u==="*"||u==="_"||this.rules.inline.punctuation.test(u);c<o&&(i=u);let f=c<o?d:i==="*"||i==="_"||this.rules.inline.punctuation.test(i);if(a[4]&&this.rules.other.unicodeAlphaNumeric.test(i))return;let m=a[1]||a[3]||"";if(!m||!i||f){let p=[...a[0]].length-1,y,v,k=p,D=0,_=0,w=0,b=0,A=r==="*"?"_":"*",C=o-c+p,M=!this.options.pedantic&&!!u.trim()&&(!!m||r==="*"&&!d),S=r==="*"?this.rules.inline.emStrongRDelimAst:this.rules.inline.emStrongRDelimUnd,H=o+p;if(s<H)return;t=t.slice(-1*n.length+p);let F=s-H;for(S.lastIndex=0;(a=S.exec(t))!==null&&!(a.index>F);){if(y=a[1]||a[2]||a[3]||a[4]||a[5]||a[6],!y)continue;v=[...y].length;let X=v>k-p,J=v<=_&&!!((w+v)%3||!(w%3||v%3));if(J){for(;b<a.index&&t[b]!==A;)b++;J=b>=a.index}if(a[3]||a[4]){k+=v;continue}else if((a[5]||a[6]||M&&X)&&C%3&&!((C+v)%3)){if(l&&(a[5]||a[6]))break;J?(D-=v,_-=v):(D+=v,!this.options.pedantic&&(a[5]||a[6])&&(_+=v,w=v));continue}if(J&&k<=v){if(v!==_||S.lastIndex>F)break;_=0,D-=v,F=t.indexOf(r,S.lastIndex);continue}if(k-=v,X&&(_=0),k>0)continue;v=Math.min(v,v+k+D);let L=[...a[0]][0].length,P=n.slice(0,p+a.index+L+v);if(Math.min(p,v)%2){let ie=P.slice(1,-1);return{type:"em",raw:P,text:ie,tokens:this.lexer.inlineTokens(ie)}}let ve=P.slice(2,-2);return{type:"strong",raw:P,text:ve,tokens:this.lexer.inlineTokens(ve)}}}}codespan(n){if(n.charCodeAt(0)!==96)return;let t=this.rules.inline.code.exec(n);if(t){let i=t[2].replace(this.rules.other.newLineCharGlobal," "),r=this.rules.other.nonSpaceChar.test(i),o=this.rules.other.startingSpaceChar.test(i)&&this.rules.other.endingSpaceChar.test(i);return r&&o&&(i=i.substring(1,i.length-1)),{type:"codespan",raw:t[0],text:i}}}br(n){let t=n.charCodeAt(0);if(t!==32&&t!==92&&t!==10)return;let i=this.rules.inline.br.exec(n);if(i)return{type:"br",raw:i[0]}}del(n,t,i=""){if(n.charCodeAt(0)!==126)return;let r=t.length-n.length,o=Cd(this,t);if(o<=r)return;let s=this.rules.inline.delLDelim.exec(n);if(s&&(!s[1]||!i||i==="*"||i==="_"||r>0&&t[r-1]==="_"||this.rules.inline.punctuation.test(i))){let a=[...s[0]].length-1,l,c,u=a,d=this.rules.inline.delRDelim,f=r+a;if(o<f)return;t=t.slice(-1*n.length+a);let m=o-f;for(d.lastIndex=0;(s=d.exec(t))!==null&&!(s.index>m);){if(l=s[1]||s[2]||s[3]||s[4]||s[5]||s[6],!l||(c=[...l].length,c!==a))continue;if(s[3]||s[4]){u+=c;continue}if(u-=c,u>0)continue;c=Math.min(c,c+u);let p=[...s[0]][0].length,y=n.slice(0,a+s.index+p+c),v=y.slice(a,-a);return{type:"del",raw:y,text:v,tokens:this.lexer.inlineTokens(v)}}}}autolink(n){if(n.charCodeAt(0)!==60)return;let t=this.rules.inline.autolink.exec(n);if(t){let i,r;return t[2]==="@"?(i=t[1],r="mailto:"+i):(i=t[1],r=i),{type:"link",raw:t[0],text:i,href:r,autolink:!0,tokens:[{type:"text",raw:i,text:i}]}}}url(n){let t;if(t=this.rules.inline.url.exec(n)){let i,r;return t[2]==="@"?(i=t[0],r="mailto:"+i):(i=t[0].slice(0,Ab(t[0])),t[1]==="www."?r="http://"+i:r=i),{type:"link",raw:i,text:i,href:r,autolink:!0,tokens:[{type:"text",raw:i,text:i}]}}}inlineText(n){return Sd(n,this.rules.inline.text,this.lexer.state.inRawBlock)}};at=(kn=class{constructor(n){U(this,ce);B(this,"tokens");B(this,"options");B(this,"state");B(this,"inlineQueue");B(this,"tokenizer");U(this,ir);U(this,Xn);U(this,Kn,!1);this.tokens=[],this.tokens.links=Object.create(null),this.options=n||An,this.options.tokenizer=this.options.tokenizer||new he,this.tokenizer=this.options.tokenizer,this.tokenizer.options=this.options,this.tokenizer.lexer=this,this.inlineQueue=[],this.state={inLink:!1,inRawBlock:!1,linkEmitted:!1,linkParenPossible:!0,top:!0,inBlockquote:!1};let t={other:ee,block:vo.normal,inline:xn.normal};this.options.pedantic?(t.block=vo.pedantic,t.inline=xn.pedantic):this.options.gfm&&(t.block=vo.gfm,this.options.breaks?t.inline=xn.breaks:t.inline=xn.gfm),this.tokenizer.rules=t}static get rules(){return{block:vo,inline:xn}}static lex(n,t){return new kn(t).lex(n)}static lexInline(n,t){let i=new kn(t);return n.includes("\r")&&(n=n.replace(ee.carriageReturn,`
`)),i.inlineTokens(n)}lex(n){n=n.replace(ee.carriageReturn,`
`),this.blockTokens(n,this.tokens);for(let t=0;t<this.inlineQueue.length;t++){let i=this.inlineQueue[t];this.state.inRawBlock=!1,this.inlineTokens(i.src,i.tokens)}return this.inlineQueue=[],this.tokens}blockTokens(n,t=[],i=!1){this.tokenizer.lexer=this;let r=this.state.lastToken;this.options.pedantic&&(n=n.replace(ee.tabCharGlobal,"    ").replace(ee.spaceLine,""));let o=!1,s=0,a=1/0,l,c=this.options.gfm&&!this.options.pedantic&&this.tokenizer.paragraph===he.prototype.paragraph;for(;n;){if(n.length<a)a=n.length;else{I(this,ce,er).call(this,n.charCodeAt(0));break}this.state.lastToken=t.at(-1);let u;if(this.options.extensions?.block?.some(f=>(u=f.call({lexer:this},n,t))?(n=n.substring(u.raw.length),t.push(u),o=!1,!0):!1))continue;if(u=this.tokenizer.space(n)){n=n.substring(u.raw.length);let f=t.at(-1);u.raw.length===1&&f!==void 0?(f.raw+=u.raw,f===R(this,Xn)&&re(this,Kn,u.raw===`
`)):(t.push(u),o=!1);continue}if(u=this.tokenizer.code(n)){n=n.substring(u.raw.length);let f=t.at(-1);f?.type==="paragraph"||f?.type==="text"?(I(this,ce,Qi).call(this,f,u.raw),f.text+=`
`+u.text,this.inlineQueue.at(-1).src=f.text,o&&u.raw.includes(`
`)&&ee.lheadingContInterrupt.test(u.raw)&&(o=!1)):(t.push(u),o=!1);continue}if(u=this.tokenizer.fences(n)){n=n.substring(u.raw.length),t.push(u),o=!1;continue}if(u=this.tokenizer.heading(n)){n=n.substring(u.raw.length),t.push(u),o=!1;continue}if(u=this.tokenizer.hr(n)){n=n.substring(u.raw.length),t.push(u),o=!1;continue}if(u=this.tokenizer.blockquote(n)){n=n.substring(u.raw.length),t.push(u),o=!1;continue}if(u=this.tokenizer.list(n)){n=n.substring(u.raw.length),t.push(u),o=!1;continue}if(u=this.tokenizer.html(n)){n=n.substring(u.raw.length),t.push(u),o=!1;continue}if(u=this.tokenizer.def(n)){n=n.substring(u.raw.length);let f=t.at(-1);f?.type==="paragraph"||f?.type==="text"?(I(this,ce,Qi).call(this,f,u.raw),f.text+=`
`+u.raw,this.inlineQueue.at(-1).src=f.text,o&&u.raw.includes(`
`)&&ee.lheadingContInterrupt.test(u.raw)&&(o=!1)):(this.tokens.links[u.tag]||(this.tokens.links[u.tag]={href:u.href,title:u.title}),t.push(u),o=!1);continue}if(u=this.tokenizer.table(n)){n=n.substring(u.raw.length),t.push(u),o=!1;continue}if(o&&n.length<s&&(o=!1,s=0),!o){if(u=this.tokenizer.lheading(n)){n=n.substring(u.raw.length),t.push(u),s=0;continue}this.state.lheadingTableStop?(s=this.state.lheadingTableStop,this.state.lheadingTableStop=void 0):s=0}let d=n;if(this.options.extensions?.startBlock){let f=1/0,m=n.slice(1),p;this.options.extensions.startBlock.forEach(y=>{p=y.call({lexer:this},m),typeof p=="number"&&p>=0&&(f=Math.min(f,p))}),f<1/0&&f>=0&&(d=n.substring(0,f+1))}if(this.state.top&&(u=this.tokenizer.paragraph(d))){let f=t.at(-1);(i||f===l&&c)&&f?.type==="paragraph"?(I(this,ce,Qi).call(this,f,u.raw),f.text+=`
`+u.text,this.inlineQueue.pop(),this.inlineQueue.at(-1).src=f.text,l=f):(t.push(u),l=u),i=d.length!==n.length,n=n.substring(u.raw.length),o=!1;continue}if(u=this.tokenizer.text(n)){n=n.substring(u.raw.length),n.indexOf(`
`,1)!==-1&&(R(this,ir)??re(this,ir,!this.options.pedantic&&this.tokenizer.lheading===he.prototype.lheading&&this.tokenizer.space===he.prototype.space&&this.tokenizer.code===he.prototype.code&&this.tokenizer.hr===he.prototype.hr&&this.tokenizer.list===he.prototype.list&&this.tokenizer.html===he.prototype.html&&this.tokenizer.def===he.prototype.def&&this.tokenizer.table===he.prototype.table&&this.tokenizer.text===he.prototype.text),R(this,ir)&&(o?ee.lheadingLineInterrupt.test(u.raw)&&(o=!1):!ee.lheadingStartBlocker.test(u.raw)&&!ee.lheadingLineInterrupt.test(u.raw)&&(o=!0)));let f=t.at(-1);f?.type==="text"?(I(this,ce,Qi).call(this,f,u.raw),f.text+=`
`+u.text,this.inlineQueue.pop(),this.inlineQueue.at(-1).src=f.text):t.push(u);continue}if(n){I(this,ce,er).call(this,n.charCodeAt(0));break}}return this.state.top=!0,this.state.rejectedTable=void 0,this.state.lastToken=r,t}inline(n,t=[]){return this.inlineQueue.push({src:n,tokens:t}),t}inlineTokens(n,t=[]){this.tokenizer.lexer=this;let i=this.state.linkParenPossible;this.state.linkParenPossible=n.includes(")");try{return I(this,ce,Dd).call(this,n,t)}finally{this.state.linkParenPossible=i}}},ir=new WeakMap,Xn=new WeakMap,Kn=new WeakMap,ce=new WeakSet,Qi=function(n,t){let i=n===R(this,Xn)?R(this,Kn):n.raw.endsWith(`
`);n.raw+=(i?"":`
`)+t,re(this,Xn,n),re(this,Kn,t.length>0?t.endsWith(`
`):!0)},La=function(n){if(!n.includes("["))return!1;let t=this.tokenizer.rules.inline.link;for(let i of n.matchAll(this.tokenizer.rules.inline.blockSkip))if(t.test(i[0])&&n.charAt(i.index-1)!=="!")return!0;for(let i of n.matchAll(this.tokenizer.rules.inline.reflinkSearch)){let r=i[0],o=r.lastIndexOf("[");if(!(r.charAt(0)==="!"||!Object.hasOwn(this.tokens.links,Eo(r.slice(o+1,-1),this.options.pedantic)))&&!(o>1&&I(this,ce,La).call(this,r.slice(1,o-1))))return!0}return!1},Dd=function(n,t){let i=n.includes("*")||n.includes("_")||n.includes("~"),r=n.indexOf("<"),o=r!==-1&&n.indexOf("<",r+1)!==-1?{src:n,currentSrc:n}:void 0,s=this.tokenizer.emStrong===he.prototype.emStrong&&this.tokenizer.del===he.prototype.del,a=i||this.options.hooks?.emStrongMask||!s?I(this,ce,Id).call(this,n,o):n;if(!i&&!o)return I(this,ce,Pa).call(this,n,a,t,!1);let l=i&&s&&!this.options.extensions?.inline?.length&&this.tokenizer.escape===he.prototype.escape&&this.tokenizer.tag===he.prototype.tag&&this.tokenizer.link===he.prototype.link&&this.tokenizer.reflink===he.prototype.reflink&&this.tokenizer.codespan===he.prototype.codespan&&this.tokenizer.br===he.prototype.br&&this.tokenizer.autolink===he.prototype.autolink&&this.tokenizer.url===he.prototype.url&&this.tokenizer.inlineText===he.prototype.inlineText,c=this.tokenizer;Eb(c,i?a:void 0,o);try{return I(this,ce,Pa).call(this,n,a,t,l,o)}finally{Rb(c)}},Co=function(n,t){let i=n.at(-1);i?.type==="text"&&!!i.escaped===this.state.inRawBlock?(i.raw+=t,i.text+=t):n.push({type:"text",raw:t,text:t,escaped:this.state.inRawBlock})},Pa=function(n,t,i,r,o){let s=this.tokenizer.url===he.prototype.url&&this.tokenizer.inlineText===he.prototype.inlineText&&xb(this.tokenizer.rules.inline),a=n.length,l=s&&n.includes("@")?n.matchAll(s.bare):void 0,c=l?.next().value,u=!1,d="",f=1/0,m=-1;for(;n;){if(o&&(o.currentSrc=n),n.length<f)f=n.length;else{I(this,ce,er).call(this,n.charCodeAt(0));break}u||(d=""),u=!1;let p;if(this.options.extensions?.inline?.some(_=>(p=_.call({lexer:this},n,i))?(n=n.substring(p.raw.length),i.push(p),!0):!1))continue;if(p=this.tokenizer.escape(n)){n=n.substring(p.raw.length),i.push(p);continue}if(p=this.tokenizer.tag(n)){n=n.substring(p.raw.length),i.push(p);continue}if(p=this.tokenizer.link(n)){n=n.substring(p.raw.length),i.push(p);continue}if(p=this.tokenizer.reflink(n,this.tokens.links)){n=n.substring(p.raw.length);let _=i.at(-1);p.type==="text"&&_?.type==="text"?(_.raw+=p.raw,_.text+=p.text):i.push(p);continue}let y=r?n[0]:"";if(y==="*"||y==="_"){let _=t.length-n.length;if(wd(this.tokenizer,t,y)<=_){let w=1;for(;w<n.length&&n.charCodeAt(w)===y.charCodeAt(0);)w++;I(this,ce,Co).call(this,i,n.substring(0,w)),n=n.substring(w),d=y,u=!0;continue}else if(_>=m){let w=!1;if(y==="_"&&l&&!this.state.inLink){for(;c&&c.index+c[0].length<=_;)c=l.next().value;w=!!c&&c.index+c[1].length<=_}if(!w){let b=1;for(;b<n.length&&n.charCodeAt(b)===y.charCodeAt(0);)b++;if(m=_+b,b>2){let A=Tb(this.tokenizer,t,y,_+b),C=b-A;if(C>0){I(this,ce,Co).call(this,i,n.slice(0,C)),n=n.slice(C),y!=="_"&&(d=y),u=!0;continue}}}}}else if(y==="~"){let _=t.length-n.length;if(Cd(this.tokenizer,t)<=_){let w=1;for(;w<n.length&&n.charCodeAt(w)===126;)w++;I(this,ce,Co).call(this,i,n.substring(0,w)),n=n.substring(w),d=y,u=!0;continue}}if(p=this.tokenizer.emStrong(n,t,d)){n=n.substring(p.raw.length),i.push(p);continue}if(p=this.tokenizer.codespan(n)){n=n.substring(p.raw.length),i.push(p);continue}if(p=this.tokenizer.br(n)){n=n.substring(p.raw.length),i.push(p);continue}if(p=this.tokenizer.del(n,t,d)){n=n.substring(p.raw.length),i.push(p);continue}if(p=this.tokenizer.autolink(n)){n=n.substring(p.raw.length),i.push(p);continue}let v=1/0,k=1/0;if(l&&!this.state.inLink){let _=a-n.length;for(;c&&c.index+c[0].length<=_;)c=l.next().value;c&&(v=c.index+c[1].length-_,k=c.index+c[0].length-_)}if(!this.state.inLink&&(!s||v<=0||s.urlStart.test(n))&&(p=this.tokenizer.url(n))){n=n.substring(p.raw.length),i.push(p);continue}let D=n;if(this.options.extensions?.startInline){let _=1/0,w=n.slice(1),b;this.options.extensions.startInline.forEach(A=>{b=A.call({lexer:this},w),typeof b=="number"&&b>=0&&(_=Math.min(_,b))}),_<1/0&&_>=0&&(D=n.substring(0,_+1))}if(v>0&&k<D.length&&(D=D.slice(0,v)),p=s?Sd(D,s.text,this.state.inRawBlock):this.tokenizer.inlineText(D),p){if(n=n.substring(p.raw.length),p.raw.slice(-1)!=="_"){let w=p.raw,b=w.charCodeAt(w.length-1);d=b>=56320&&b<=57343&&w.length>=2&&w.charCodeAt(w.length-2)>=55296&&w.charCodeAt(w.length-2)<=56319?w.slice(-2):w.slice(-1)}u=!0;let _=i.at(-1);_?.type==="text"?(_.raw+=p.raw,_.text+=p.text):i.push(p);continue}if(n){I(this,ce,er).call(this,n.charCodeAt(0));break}}return i},Md=function(n,t,i){let{blockSkip:r,tag:o,autolink:s}=this.tokenizer.rules.inline,a=o===Xa,l=s===Rd,c=i&&n!==t,u="",d=0,f;for(r.lastIndex=0;f=r.exec(n);){let m=f.index+(f[2]?f[2].length:0),p=f.index+f[0].length;if(n.charAt(m)==="<"){let y=!a||!i||Ga(i,m),v=!l||!i||f[0]!=="<"||c&&(i.lastGt??(i.lastGt=t.lastIndexOf(">")))>m;if(!y&&!v){r.lastIndex=m+1;continue}let k=t.slice(m),D=y&&o.exec(k)||v&&s.exec(k);if(!D){r.lastIndex=m+1;continue}p=m+D[0].length,r.lastIndex=p}u+=n.slice(d,m)+"["+"a".repeat(p-m-2)+"]",d=p}return u+n.slice(d)},Id=function(n,t){let i=n;if(this.tokens.links&&n.includes("[")){let r=this.tokenizer.rules.inline.reflinkSearch,o=s=>{let a=s.lastIndexOf("[");if(!Object.hasOwn(this.tokens.links,Eo(s.slice(a+1,-1),this.options.pedantic)))return s;if(a>1&&s.charAt(0)!=="!"){let l=s.slice(1,a-1);if(I(this,ce,La).call(this,l))return"["+l.replace(r,o)+"]["+"a".repeat(s.length-a-2)+"]"}return"["+"a".repeat(s.length-2)+"]"};i=i.replace(r,o)}return i=i.replace(this.tokenizer.rules.inline.anyPunctuationOutsideCode,(r,o,s)=>s?"+".repeat(r.length):o?o+r.slice(o.length,-o.length).replaceAll("`","+")+o:r),i=I(this,ce,Md).call(this,i,n,t),i=this.options.hooks?.emStrongMask?.call({lexer:this},i)??i,i},er=function(n){let t="Infinite loop on byte: "+n;if(this.options.silent)console.error(t);else throw new Error(t)},kn);Ro=class{constructor(e){B(this,"options");B(this,"parser");this.options=e||An}space(e){return""}code({text:e,lang:n,escaped:t}){let i=(n||"").trim().match(ee.notSpaceStart)?.[0],r=e?e.replace(ee.endingNewline,"")+`
`:"";return i?'<pre><code class="language-'+je(i)+'">'+(t?r:je(r,!0))+`</code></pre>
`:"<pre><code>"+(t?r:je(r,!0))+`</code></pre>
`}blockquote({tokens:e}){return`<blockquote>
${this.parser.parse(e)}</blockquote>
`}html({text:e}){return e}def(e){return""}heading({tokens:e,depth:n}){return`<h${n}>${this.parser.parseInline(e)}</h${n}>
`}hr(e){return`<hr>
`}list(e){let n=e.ordered,t=e.start,i="";for(let s=0;s<e.items.length;s++){let a=e.items[s];i+=this.listitem(a)}let r=n?"ol":"ul",o=n&&t!==1?' start="'+t+'"':"";return"<"+r+o+`>
`+i+"</"+r+`>
`}listitem(e){return`<li>${this.parser.parse(e.tokens)}</li>
`}checkbox({checked:e}){return"<input "+(e?'checked="" ':"")+'disabled="" type="checkbox"> '}paragraph({tokens:e}){return`<p>${this.parser.parseInline(e)}</p>
`}table(e){let n="",t="";for(let r=0;r<e.header.length;r++)t+=this.tablecell(e.header[r]);n+=this.tablerow({text:t});let i="";for(let r=0;r<e.rows.length;r++){let o=e.rows[r];t="";for(let s=0;s<o.length;s++)t+=this.tablecell(o[s]);i+=this.tablerow({text:t})}return i&&(i=`<tbody>${i}</tbody>`),`<table>
<thead>
`+n+`</thead>
`+i+`</table>
`}tablerow({text:e}){return`<tr>
${e}</tr>
`}tablecell(e){let n=this.parser.parseInline(e.tokens),t=e.header?"th":"td";return(e.align?`<${t} align="${e.align}">`:`<${t}>`)+n+`</${t}>
`}strong({tokens:e}){return`<strong>${this.parser.parseInline(e)}</strong>`}em({tokens:e}){return`<em>${this.parser.parseInline(e)}</em>`}codespan({text:e}){return`<code>${je(e,!0)}</code>`}br(e){return"<br>"}del({tokens:e}){return`<del>${this.parser.parseInline(e)}</del>`}link({href:e,title:n,text:t,tokens:i,autolink:r}){let o=r?je(t,!0):this.parser.parseInline(i),s=Wh(e);if(s===null)return o;e=je(s,r);let a='<a href="'+e+'"';return n&&(a+=' title="'+je(n)+'"'),a+=">"+o+"</a>",a}image({href:e,title:n,text:t,tokens:i}){i&&(t=this.parser.parseInline(Oa(i),this.parser.textRenderer));let r=Wh(e);if(r===null)return je(t);e=r;let o=`<img src="${je(e)}" alt="${je(t)}"`;return n&&(o+=` title="${je(n)}"`),o+=">",o}text(e){return"tokens"in e&&e.tokens?this.parser.parseInline(e.tokens):"escaped"in e&&e.escaped?e.text:je(e.text)}},Ka=class{constructor(){B(this,"parser")}strong({text:e,tokens:n}){return n?this.parser.parseInline(n,this):e}em({text:e,tokens:n}){return n?this.parser.parseInline(n,this):e}codespan({text:e}){return e}del({text:e,tokens:n}){return n?this.parser.parseInline(n,this):e}html({text:e}){return e}text({text:e}){return e}link({text:e,tokens:n}){return n?this.parser.parseInline(n,this):e}image({text:e,tokens:n}){return n?this.parser.parseInline(n,this):e}br(){return`
`}checkbox({raw:e}){return e}},lt=class Na{constructor(n){B(this,"options");B(this,"renderer");B(this,"textRenderer");this.options=n||An,this.options.renderer=this.options.renderer||new Ro,this.renderer=this.options.renderer,this.renderer.options=this.options,this.renderer.parser=this,this.textRenderer=new Ka,this.textRenderer.parser=this}static parse(n,t){return new Na(t).parse(n)}static parseInline(n,t){return new Na(t).parseInline(n)}parse(n){this.renderer.parser=this;let t="";for(let i=0;i<n.length;i++){let r=n[i],o=this.options.extensions?.renderers;if(o&&Object.hasOwn(o,r.type)&&o[r.type]){let a=r,l=o[a.type].call({parser:this},a);if(l!==!1||!["space","hr","heading","code","table","blockquote","list","checkbox","html","def","paragraph","text"].includes(a.type)){t+=l===!1?"":l??"";continue}}let s=r;switch(s.type){case"space":{t+=this.renderer.space(s);break}case"hr":{t+=this.renderer.hr(s);break}case"heading":{t+=this.renderer.heading(s);break}case"code":{t+=this.renderer.code(s);break}case"table":{t+=this.renderer.table(s);break}case"blockquote":{t+=this.renderer.blockquote(s);break}case"list":{t+=this.renderer.list(s);break}case"checkbox":{t+=this.renderer.checkbox(s);break}case"html":{t+=this.renderer.html(s);break}case"def":{t+=this.renderer.def(s);break}case"paragraph":{t+=this.renderer.paragraph(s);break}case"text":{t+=this.renderer.text(s);break}default:{let a='Token with "'+s.type+'" type was not found.';if(this.options.silent)return console.error(a),"";throw new Error(a)}}}return t}parseInline(n,t=this.renderer){t.parser=this;let i="";for(let r=0;r<n.length;r++){let o=n[r],s=this.options.extensions?.renderers;if(s&&Object.hasOwn(s,o.type)&&s[o.type]){let l=s[o.type].call({parser:this},o);if(l!==!1||!["escape","html","link","image","checkbox","strong","em","codespan","br","del","text"].includes(o.type)){i+=l===!1?"":l??"";continue}}let a=o;switch(a.type){case"escape":{i+=t.text(a);break}case"html":{i+=t.html(a);break}case"link":{i+=t.link(a);break}case"image":{i+=t.image(a);break}case"checkbox":{i+=t.checkbox(a);break}case"strong":{i+=t.strong(a);break}case"em":{i+=t.em(a);break}case"codespan":{i+=t.codespan(a);break}case"br":{i+=t.br(a);break}case"del":{i+=t.del(a);break}case"text":{i+=t.text(a);break}default:{let l='Token with "'+a.type+'" type was not found.';if(this.options.silent)return console.error(l),"";throw new Error(l)}}}return i}},bn=(wo=class{constructor(e){B(this,"options");B(this,"block");this.options=e||An}preprocess(e){return e}postprocess(e){return e}processAllTokens(e){return e}emStrongMask(e){return e}provideLexer(e=this.block){return e?at.lex:at.lexInline}provideParser(e=this.block){return e?lt.parse:lt.parseInline}},B(wo,"passThroughHooks",new Set(["preprocess","postprocess","processAllTokens","emStrongMask"])),B(wo,"passThroughHooksRespectAsync",new Set(["preprocess","postprocess","processAllTokens"])),wo),Pb=new Set(["options","parser"]),Ob=new Set(["options","rules","lexer"]),Nb=new Set(["options","block"]);$b=(ed=class{constructor(...e){U(this,Cn);U(this,Yn,0);B(this,"defaults",za());B(this,"options",this.setOptions);B(this,"parse",I(this,Cn,$a).call(this,!0));B(this,"parseInline",I(this,Cn,$a).call(this,!1));B(this,"Parser",lt);B(this,"Renderer",Ro);B(this,"TextRenderer",Ka);B(this,"Lexer",at);B(this,"Tokenizer",he);B(this,"Hooks",bn);this.use(...e)}walkTokens(e,n){return this.walkTokensWithExtensions(e,n,this.defaults.extensions)}walkTokensWithExtensions(e,n,t){let i=[];for(let r of e)switch(Jt(i,n.call(this,r)),r.type){case"table":{let o=r;for(let s of o.header)Jt(i,this.walkTokensWithExtensions(s.tokens,n,t));for(let s of o.rows)for(let a of s)Jt(i,this.walkTokensWithExtensions(a.tokens,n,t));break}case"list":{let o=r;Jt(i,this.walkTokensWithExtensions(o.items,n,t));break}default:{let o=r,s=t?.childTokens&&Object.hasOwn(t.childTokens,o.type)?t.childTokens[o.type]:void 0;s?s.forEach(a=>{if(o[a]){let l=o[a].flat(1/0);Jt(i,this.walkTokensWithExtensions(l,n,t))}}):o.tokens&&Jt(i,this.walkTokensWithExtensions(o.tokens,n,t))}}return i}use(...e){let n=this.defaults.extensions||{renderers:Object.create(null),childTokens:Object.create(null)};return e.forEach(t=>{let i={...t};if(i.async=this.defaults.async||i.async||!1,t.extensions&&(t.extensions.forEach(r=>{if(!r.name)throw new Error("extension name required");if("renderer"in r&&r.renderer){let o=r.renderer,s=n.renderers[r.name];s?n.renderers[r.name]=function(...a){let l=o.apply(this,a);return l===!1&&(l=s.apply(this,a)),l}:n.renderers[r.name]=o}if("tokenizer"in r&&r.tokenizer){if(!r.level||r.level!=="block"&&r.level!=="inline")throw new Error("extension level must be 'block' or 'inline'");let o=n[r.level];o?o.unshift(r.tokenizer):n[r.level]=[r.tokenizer],r.start&&(r.level==="block"?n.startBlock?n.startBlock.push(r.start):n.startBlock=[r.start]:r.level==="inline"&&(n.startInline?n.startInline.push(r.start):n.startInline=[r.start]))}"childTokens"in r&&r.childTokens&&(n.childTokens[r.name]=r.childTokens)}),i.extensions=n),t.renderer){let r=this.defaults.renderer||new Ro(this.defaults);for(let o in t.renderer){if(!(o in r)||o in Object.prototype)throw new Error(`renderer '${o}' does not exist`);if(Pb.has(o))continue;let s=o,a=t.renderer[s];if(a===void 0)continue;let l=r[s];r[s]=(...c)=>{let u=a.apply(r,c);return u===!1&&(u=l.apply(r,c)),u===!1?"":u??""}}i.renderer=r}if(t.tokenizer){let r=this.defaults.tokenizer||new he(this.defaults);for(let o in t.tokenizer){if(!(o in r)||o in Object.prototype)throw new Error(`tokenizer '${o}' does not exist`);if(Ob.has(o))continue;let s=o,a=t.tokenizer[s];if(a===void 0)continue;let l=r[s];r[s]=(...c)=>{let u=a.apply(r,c);return u===!1&&(u=l.apply(r,c)),u}}i.tokenizer=r}if(t.hooks){let r=this.defaults.hooks||new bn;for(let o in t.hooks){if(!(o in r)||o in Object.prototype)throw new Error(`hook '${o}' does not exist`);if(Nb.has(o))continue;let s=o,a=t.hooks[s];if(a===void 0)continue;let l=r[s];if(bn.passThroughHooks.has(o)){let c=bn.passThroughHooksRespectAsync.has(o);r[s]=function(u){let d=(this&&typeof this=="object"?"options"in this&&this.options?this:"lexer"in this?this.lexer?.options?.hooks:void 0:void 0)??r;if(c&&d.options.async)return(async()=>{let m=await a.call(d,u);return l.call(d,m)})();let f=a.call(d,u);return l.call(d,f)}}else r[s]=function(...c){let u=this&&typeof this=="object"&&this.options?this:r;if(u.options.async)return(async()=>{let f=await a.apply(u,c);return f===!1&&(f=await l.apply(u,c)),f})();let d=a.apply(u,c);return d===!1&&(d=l.apply(u,c)),d}}i.hooks=r}if(t.walkTokens){let r=this.defaults.walkTokens,o=t.walkTokens;i.walkTokens=function(s){let a=[];return Jt(a,o.call(this,s)),r&&Jt(a,r.call(this,s)),a}}this.defaults={...this.defaults,...i}}),this}setOptions(e){return this.defaults={...this.defaults,...e},this}lexer(e,n){return at.lex(e,n??this.defaults)}parser(e,n){return lt.parse(e,n??this.defaults)}},Yn=new WeakMap,Cn=new WeakSet,$a=function(e){return(n,t)=>{let i={...t},r={...this.defaults,...i},o=I(this,Cn,Fd).call(this,!!r.silent,!!r.async);if(this.defaults.async===!0&&i.async===!1)return o(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));if(typeof n>"u"||n===null)return o(new Error("marked(): input parameter is undefined or null"));if(typeof n!="string")return o(new Error("marked(): input parameter is of type "+Object.prototype.toString.call(n)+", string expected"));if(r.hooks&&((r.async||R(this,Yn)||r.hooks!==this.defaults.hooks)&&Object.getPrototypeOf(r.hooks)===bn.prototype&&(r.hooks=Object.assign(Object.create(bn.prototype),r.hooks)),r.hooks.options=r,r.hooks.block=e),r.async)return(async()=>{let a=r.hooks?await r.hooks.preprocess(n):n,l=await(r.hooks?await r.hooks.provideLexer(e):e?at.lex:at.lexInline)(a,r),c=r.hooks?await r.hooks.processAllTokens(l):l;r.walkTokens&&await Promise.all(this.walkTokensWithExtensions(c,r.walkTokens,r.extensions));let u=await(r.hooks?await r.hooks.provideParser(e):e?lt.parse:lt.parseInline)(c,r);return r.hooks?await r.hooks.postprocess(u):u})().catch(o);let s=r.hooks;try{s&&(bs(this,Yn)._++,n=s.preprocess(n));let a=(r.hooks?r.hooks.provideLexer(e):e?at.lex:at.lexInline)(n,r);r.hooks&&(a=r.hooks.processAllTokens(a)),r.walkTokens&&this.walkTokensWithExtensions(a,r.walkTokens,r.extensions);let l=(r.hooks?r.hooks.provideParser(e):e?lt.parse:lt.parseInline)(a,r);return r.hooks&&(l=r.hooks.postprocess(l)),l}catch(a){return o(a)}finally{s&&bs(this,Yn)._--}}},Fd=function(e,n){return t=>{let i=t instanceof Error?t:new Error(String(t)),r=i.message+`
Please report this to https://github.com/markedjs/marked.`;if(e){let o="<p>An error occurred:</p><pre>"+je(r,!0)+"</pre>";return n?Promise.resolve(o):o}try{i.message=r}catch{}if(n)return Promise.reject(i);throw i}},ed),wn=new $b;le.options=le.setOptions=function(e){return wn.setOptions(e),le.defaults=wn.defaults,td(le.defaults),le};le.getDefaults=za;le.defaults=An;le.use=Bb;le.walkTokens=function(e,n){return wn.walkTokens(e,n)};le.parseInline=zb;le.Parser=lt;le.parser=lt.parse;le.Renderer=Ro;le.TextRenderer=Ka;le.Lexer=at;le.lexer=at.lex;le.Tokenizer=he;le.Hooks=bn;le.parse=le;C1=le.options,A1=le.setOptions,E1=le.walkTokens,R1=le.parseInline,Ld=le,T1=lt.parse,S1=at.lex});var Nd={};_s(Nd,{renderMarkdownToElement:()=>Ub});function jb(e,n){for(let{name:t}of e.attributes)n.hasAttribute(t)||e.removeAttribute(t);for(let{name:t,value:i}of n.attributes)e.setAttribute(t,i)}function Od(e,n){let t=Array.from(n.childNodes),i=Array.from(e.childNodes),r=Math.max(t.length,i.length);for(let o=0;o<r;o++){let s=t[o],a=i[o];if(s&&!a){e.appendChild(s.cloneNode(!0));continue}if(!s&&a){e.removeChild(a);continue}if(s&&a){if(s.nodeType!==a.nodeType||s.nodeName!==a.nodeName){e.replaceChild(s.cloneNode(!0),a);continue}s.nodeType===Node.ELEMENT_NODE?(jb(a,s),Od(a,s)):s.nodeType===Node.TEXT_NODE&&a.nodeValue!==s.nodeValue&&(a.nodeValue=s.nodeValue)}}}function Ub(e,n,{lineBreaks:t=!1}={}){let i=document.createElement("template");i.innerHTML=zh.sanitize(Ld(n||"",{breaks:t}),{CUSTOM_ELEMENT_HANDLING:{tagNameCheck:r=>!0}}),Od(e,i.content)}var $d=gs(()=>{Bh();Pd();});var Dr=globalThis,Mr=Dr.ShadowRoot&&(Dr.ShadyCSS===void 0||Dr.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,xs=Symbol(),Xl=new WeakMap,Nn=class{constructor(n,t,i){if(this._$cssResult$=!0,i!==xs)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=n,this.t=t}get styleSheet(){let n=this.o,t=this.t;if(Mr&&n===void 0){let i=t!==void 0&&t.length===1;i&&(n=Xl.get(t)),n===void 0&&((this.o=n=new CSSStyleSheet).replaceSync(this.cssText),i&&Xl.set(t,n))}return n}toString(){return this.cssText}},ki=e=>new Nn(typeof e=="string"?e:e+"",void 0,xs),K=(e,...n)=>{let t=e.length===1?e[0]:n.reduce((i,r,o)=>i+(s=>{if(s._$cssResult$===!0)return s.cssText;if(typeof s=="number")return s;throw Error("Value passed to 'css' function must be a 'css' function result: "+s+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(r)+e[o+1],e[0]);return new Nn(t,e,xs)},Ir=(e,n)=>{if(Mr)e.adoptedStyleSheets=n.map(t=>t instanceof CSSStyleSheet?t:t.styleSheet);else for(let t of n){let i=document.createElement("style"),r=Dr.litNonce;r!==void 0&&i.setAttribute("nonce",r),i.textContent=t.cssText,e.appendChild(i)}},ys=Mr?e=>e:e=>e instanceof CSSStyleSheet?(n=>{let t="";for(let i of n.cssRules)t+=i.cssText;return ki(t)})(e):e;var{is:xf,defineProperty:yf,getOwnPropertyDescriptor:kf,getOwnPropertyNames:wf,getOwnPropertySymbols:Cf,getPrototypeOf:Af}=Object,zt=globalThis,Kl=zt.trustedTypes,Ef=Kl?Kl.emptyScript:"",Rf=zt.reactiveElementPolyfillSupport,wi=(e,n)=>e,Ci={toAttribute(e,n){switch(n){case Boolean:e=e?Ef:null;break;case Object:case Array:e=e==null?e:JSON.stringify(e)}return e},fromAttribute(e,n){let t=e;switch(n){case Boolean:t=e!==null;break;case Number:t=e===null?null:Number(e);break;case Object:case Array:try{t=JSON.parse(e)}catch{t=null}}return t}},$n=(e,n)=>!xf(e,n),Yl={attribute:!0,type:String,converter:Ci,reflect:!1,useDefault:!1,hasChanged:$n};Symbol.metadata??(Symbol.metadata=Symbol("metadata")),zt.litPropertyMetadata??(zt.litPropertyMetadata=new WeakMap);var At=class extends HTMLElement{static addInitializer(n){this._$Ei(),(this.l??(this.l=[])).push(n)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(n,t=Yl){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(n)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(n,t),!t.noAccessor){let i=Symbol(),r=this.getPropertyDescriptor(n,i,t);r!==void 0&&yf(this.prototype,n,r)}}static getPropertyDescriptor(n,t,i){let{get:r,set:o}=kf(this.prototype,n)??{get(){return this[t]},set(s){this[t]=s}};return{get:r,set(s){let a=r?.call(this);o?.call(this,s),this.requestUpdate(n,a,i)},configurable:!0,enumerable:!0}}static getPropertyOptions(n){return this.elementProperties.get(n)??Yl}static _$Ei(){if(this.hasOwnProperty(wi("elementProperties")))return;let n=Af(this);n.finalize(),n.l!==void 0&&(this.l=[...n.l]),this.elementProperties=new Map(n.elementProperties)}static finalize(){if(this.hasOwnProperty(wi("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(wi("properties"))){let t=this.properties,i=[...wf(t),...Cf(t)];for(let r of i)this.createProperty(r,t[r])}let n=this[Symbol.metadata];if(n!==null){let t=litPropertyMetadata.get(n);if(t!==void 0)for(let[i,r]of t)this.elementProperties.set(i,r)}this._$Eh=new Map;for(let[t,i]of this.elementProperties){let r=this._$Eu(t,i);r!==void 0&&this._$Eh.set(r,t)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(n){let t=[];if(Array.isArray(n)){let i=new Set(n.flat(1/0).reverse());for(let r of i)t.unshift(ys(r))}else n!==void 0&&t.push(ys(n));return t}static _$Eu(n,t){let i=t.attribute;return i===!1?void 0:typeof i=="string"?i:typeof n=="string"?n.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(n=>this.enableUpdating=n),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(n=>n(this))}addController(n){(this._$EO??(this._$EO=new Set)).add(n),this.renderRoot!==void 0&&this.isConnected&&n.hostConnected?.()}removeController(n){this._$EO?.delete(n)}_$E_(){let n=new Map,t=this.constructor.elementProperties;for(let i of t.keys())this.hasOwnProperty(i)&&(n.set(i,this[i]),delete this[i]);n.size>0&&(this._$Ep=n)}createRenderRoot(){let n=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return Ir(n,this.constructor.elementStyles),n}connectedCallback(){this.renderRoot??(this.renderRoot=this.createRenderRoot()),this.enableUpdating(!0),this._$EO?.forEach(n=>n.hostConnected?.())}enableUpdating(n){}disconnectedCallback(){this._$EO?.forEach(n=>n.hostDisconnected?.())}attributeChangedCallback(n,t,i){this._$AK(n,i)}_$ET(n,t){let i=this.constructor.elementProperties.get(n),r=this.constructor._$Eu(n,i);if(r!==void 0&&i.reflect===!0){let o=(i.converter?.toAttribute!==void 0?i.converter:Ci).toAttribute(t,i.type);this._$Em=n,o==null?this.removeAttribute(r):this.setAttribute(r,o),this._$Em=null}}_$AK(n,t){let i=this.constructor,r=i._$Eh.get(n);if(r!==void 0&&this._$Em!==r){let o=i.getPropertyOptions(r),s=typeof o.converter=="function"?{fromAttribute:o.converter}:o.converter?.fromAttribute!==void 0?o.converter:Ci;this._$Em=r;let a=s.fromAttribute(t,o.type);this[r]=a??this._$Ej?.get(r)??a,this._$Em=null}}requestUpdate(n,t,i,r=!1,o){if(n!==void 0){let s=this.constructor;if(r===!1&&(o=this[n]),i??(i=s.getPropertyOptions(n)),!((i.hasChanged??$n)(o,t)||i.useDefault&&i.reflect&&o===this._$Ej?.get(n)&&!this.hasAttribute(s._$Eu(n,i))))return;this.C(n,t,i)}this.isUpdatePending===!1&&(this._$ES=this._$EP())}C(n,t,{useDefault:i,reflect:r,wrapped:o},s){i&&!(this._$Ej??(this._$Ej=new Map)).has(n)&&(this._$Ej.set(n,s??t??this[n]),o!==!0||s!==void 0)||(this._$AL.has(n)||(this.hasUpdated||i||(t=void 0),this._$AL.set(n,t)),r===!0&&this._$Em!==n&&(this._$Eq??(this._$Eq=new Set)).add(n))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(t){Promise.reject(t)}let n=this.scheduleUpdate();return n!=null&&await n,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??(this.renderRoot=this.createRenderRoot()),this._$Ep){for(let[r,o]of this._$Ep)this[r]=o;this._$Ep=void 0}let i=this.constructor.elementProperties;if(i.size>0)for(let[r,o]of i){let{wrapped:s}=o,a=this[r];s!==!0||this._$AL.has(r)||a===void 0||this.C(r,void 0,o,a)}}let n=!1,t=this._$AL;try{n=this.shouldUpdate(t),n?(this.willUpdate(t),this._$EO?.forEach(i=>i.hostUpdate?.()),this.update(t)):this._$EM()}catch(i){throw n=!1,this._$EM(),i}n&&this._$AE(t)}willUpdate(n){}_$AE(n){this._$EO?.forEach(t=>t.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(n)),this.updated(n)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(n){return!0}update(n){this._$Eq&&(this._$Eq=this._$Eq.forEach(t=>this._$ET(t,this[t]))),this._$EM()}updated(n){}firstUpdated(n){}};At.elementStyles=[],At.shadowRootOptions={mode:"open"},At[wi("elementProperties")]=new Map,At[wi("finalized")]=new Map,Rf?.({ReactiveElement:At}),(zt.reactiveElementVersions??(zt.reactiveElementVersions=[])).push("2.1.2");var Ei=globalThis,Ql=e=>e,Fr=Ei.trustedTypes,ec=Fr?Fr.createPolicy("lit-html",{createHTML:e=>e}):void 0,ws="$lit$",Et=`lit$${Math.random().toFixed(9).slice(2)}$`,Cs="?"+Et,Tf=`<${Cs}>`,cn=document,Ri=()=>cn.createComment(""),Ti=e=>e===null||typeof e!="object"&&typeof e!="function",As=Array.isArray,sc=e=>As(e)||typeof e?.[Symbol.iterator]=="function",ks=`[ 	
\f\r]`,Ai=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,tc=/-->/g,nc=/>/g,an=RegExp(`>|${ks}(?:([^\\s"'>=/]+)(${ks}*=${ks}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`,"g"),ic=/'/g,rc=/"/g,ac=/^(?:script|style|textarea|title)$/i,Es=e=>(n,...t)=>({_$litType$:e,strings:n,values:t}),Y=Es(1),G0=Es(2),X0=Es(3),rt=Symbol.for("lit-noChange"),pe=Symbol.for("lit-nothing"),oc=new WeakMap,ln=cn.createTreeWalker(cn,129);function lc(e,n){if(!As(e)||!e.hasOwnProperty("raw"))throw Error("invalid template strings array");return ec!==void 0?ec.createHTML(n):n}var cc=(e,n)=>{let t=e.length-1,i=[],r,o=n===2?"<svg>":n===3?"<math>":"",s=Ai;for(let a=0;a<t;a++){let l=e[a],c,u,d=-1,f=0;for(;f<l.length&&(s.lastIndex=f,u=s.exec(l),u!==null);)f=s.lastIndex,s===Ai?u[1]==="!--"?s=tc:u[1]!==void 0?s=nc:u[2]!==void 0?(ac.test(u[2])&&(r=RegExp("</"+u[2],"g")),s=an):u[3]!==void 0&&(s=an):s===an?u[0]===">"?(s=r??Ai,d=-1):u[1]===void 0?d=-2:(d=s.lastIndex-u[2].length,c=u[1],s=u[3]===void 0?an:u[3]==='"'?rc:ic):s===rc||s===ic?s=an:s===tc||s===nc?s=Ai:(s=an,r=void 0);let m=s===an&&e[a+1].startsWith("/>")?" ":"";o+=s===Ai?l+Tf:d>=0?(i.push(c),l.slice(0,d)+ws+l.slice(d)+Et+m):l+Et+(d===-2?a:m)}return[lc(e,o+(e[t]||"<?>")+(n===2?"</svg>":n===3?"</math>":"")),i]},Si=class e{constructor({strings:n,_$litType$:t},i){let r;this.parts=[];let o=0,s=0,a=n.length-1,l=this.parts,[c,u]=cc(n,t);if(this.el=e.createElement(c,i),ln.currentNode=this.el.content,t===2||t===3){let d=this.el.content.firstChild;d.replaceWith(...d.childNodes)}for(;(r=ln.nextNode())!==null&&l.length<a;){if(r.nodeType===1){if(r.hasAttributes())for(let d of r.getAttributeNames())if(d.endsWith(ws)){let f=u[s++],m=r.getAttribute(d).split(Et),p=/([.?@])?(.*)/.exec(f);l.push({type:1,index:o,name:p[2],strings:m,ctor:p[1]==="."?Pr:p[1]==="?"?Or:p[1]==="@"?Nr:hn}),r.removeAttribute(d)}else d.startsWith(Et)&&(l.push({type:6,index:o}),r.removeAttribute(d));if(ac.test(r.tagName)){let d=r.textContent.split(Et),f=d.length-1;if(f>0){r.textContent=Fr?Fr.emptyScript:"";for(let m=0;m<f;m++)r.append(d[m],Ri()),ln.nextNode(),l.push({type:2,index:++o});r.append(d[f],Ri())}}}else if(r.nodeType===8)if(r.data===Cs)l.push({type:2,index:o});else{let d=-1;for(;(d=r.data.indexOf(Et,d+1))!==-1;)l.push({type:7,index:o}),d+=Et.length-1}o++}}static createElement(n,t){let i=cn.createElement("template");return i.innerHTML=n,i}};function un(e,n,t=e,i){if(n===rt)return n;let r=i!==void 0?t._$Co?.[i]:t._$Cl,o=Ti(n)?void 0:n._$litDirective$;return r?.constructor!==o&&(r?._$AO?.(!1),o===void 0?r=void 0:(r=new o(e),r._$AT(e,t,i)),i!==void 0?(t._$Co??(t._$Co=[]))[i]=r:t._$Cl=r),r!==void 0&&(n=un(e,r._$AS(e,n.values),r,i)),n}var Lr=class{constructor(n,t){this._$AV=[],this._$AN=void 0,this._$AD=n,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(n){let{el:{content:t},parts:i}=this._$AD,r=(n?.creationScope??cn).importNode(t,!0);ln.currentNode=r;let o=ln.nextNode(),s=0,a=0,l=i[0];for(;l!==void 0;){if(s===l.index){let c;l.type===2?c=new zn(o,o.nextSibling,this,n):l.type===1?c=new l.ctor(o,l.name,l.strings,this,n):l.type===6&&(c=new $r(o,this,n)),this._$AV.push(c),l=i[++a]}s!==l?.index&&(o=ln.nextNode(),s++)}return ln.currentNode=cn,r}p(n){let t=0;for(let i of this._$AV)i!==void 0&&(i.strings!==void 0?(i._$AI(n,i,t),t+=i.strings.length-2):i._$AI(n[t])),t++}},zn=class e{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(n,t,i,r){this.type=2,this._$AH=pe,this._$AN=void 0,this._$AA=n,this._$AB=t,this._$AM=i,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let n=this._$AA.parentNode,t=this._$AM;return t!==void 0&&n?.nodeType===11&&(n=t.parentNode),n}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(n,t=this){n=un(this,n,t),Ti(n)?n===pe||n==null||n===""?(this._$AH!==pe&&this._$AR(),this._$AH=pe):n!==this._$AH&&n!==rt&&this._(n):n._$litType$!==void 0?this.$(n):n.nodeType!==void 0?this.T(n):sc(n)?this.k(n):this._(n)}O(n){return this._$AA.parentNode.insertBefore(n,this._$AB)}T(n){this._$AH!==n&&(this._$AR(),this._$AH=this.O(n))}_(n){this._$AH!==pe&&Ti(this._$AH)?this._$AA.nextSibling.data=n:this.T(cn.createTextNode(n)),this._$AH=n}$(n){let{values:t,_$litType$:i}=n,r=typeof i=="number"?this._$AC(n):(i.el===void 0&&(i.el=Si.createElement(lc(i.h,i.h[0]),this.options)),i);if(this._$AH?._$AD===r)this._$AH.p(t);else{let o=new Lr(r,this),s=o.u(this.options);o.p(t),this.T(s),this._$AH=o}}_$AC(n){let t=oc.get(n.strings);return t===void 0&&oc.set(n.strings,t=new Si(n)),t}k(n){As(this._$AH)||(this._$AH=[],this._$AR());let t=this._$AH,i,r=0;for(let o of n)r===t.length?t.push(i=new e(this.O(Ri()),this.O(Ri()),this,this.options)):i=t[r],i._$AI(o),r++;r<t.length&&(this._$AR(i&&i._$AB.nextSibling,r),t.length=r)}_$AR(n=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);n!==this._$AB;){let i=Ql(n).nextSibling;Ql(n).remove(),n=i}}setConnected(n){this._$AM===void 0&&(this._$Cv=n,this._$AP?.(n))}},hn=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(n,t,i,r,o){this.type=1,this._$AH=pe,this._$AN=void 0,this.element=n,this.name=t,this._$AM=r,this.options=o,i.length>2||i[0]!==""||i[1]!==""?(this._$AH=Array(i.length-1).fill(new String),this.strings=i):this._$AH=pe}_$AI(n,t=this,i,r){let o=this.strings,s=!1;if(o===void 0)n=un(this,n,t,0),s=!Ti(n)||n!==this._$AH&&n!==rt,s&&(this._$AH=n);else{let a=n,l,c;for(n=o[0],l=0;l<o.length-1;l++)c=un(this,a[i+l],t,l),c===rt&&(c=this._$AH[l]),s||(s=!Ti(c)||c!==this._$AH[l]),c===pe?n=pe:n!==pe&&(n+=(c??"")+o[l+1]),this._$AH[l]=c}s&&!r&&this.j(n)}j(n){n===pe?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,n??"")}},Pr=class extends hn{constructor(){super(...arguments),this.type=3}j(n){this.element[this.name]=n===pe?void 0:n}},Or=class extends hn{constructor(){super(...arguments),this.type=4}j(n){this.element.toggleAttribute(this.name,!!n&&n!==pe)}},Nr=class extends hn{constructor(n,t,i,r,o){super(n,t,i,r,o),this.type=5}_$AI(n,t=this){if((n=un(this,n,t,0)??pe)===rt)return;let i=this._$AH,r=n===pe&&i!==pe||n.capture!==i.capture||n.once!==i.once||n.passive!==i.passive,o=n!==pe&&(i===pe||r);r&&this.element.removeEventListener(this.name,this,i),o&&this.element.addEventListener(this.name,this,n),this._$AH=n}handleEvent(n){typeof this._$AH=="function"?this._$AH.call(this.options?.host??this.element,n):this._$AH.handleEvent(n)}},$r=class{constructor(n,t,i){this.element=n,this.type=6,this._$AN=void 0,this._$AM=t,this.options=i}get _$AU(){return this._$AM._$AU}_$AI(n){un(this,n)}},uc={M:ws,P:Et,A:Cs,C:1,L:cc,R:Lr,D:sc,V:un,I:zn,H:hn,N:Or,U:Nr,B:Pr,F:$r},Sf=Ei.litHtmlPolyfillSupport;Sf?.(Si,zn),(Ei.litHtmlVersions??(Ei.litHtmlVersions=[])).push("3.3.3");var hc=(e,n,t)=>{let i=t?.renderBefore??n,r=i._$litPart$;if(r===void 0){let o=t?.renderBefore??null;i._$litPart$=r=new zn(n.insertBefore(Ri(),o),o,void 0,t??{})}return r._$AI(e),r};var Di=globalThis,se=class extends At{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){var t;let n=super.createRenderRoot();return(t=this.renderOptions).renderBefore??(t.renderBefore=n.firstChild),n}update(n){let t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(n),this._$Do=hc(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return rt}};se._$litElement$=!0,se.finalized=!0,Di.litElementHydrateSupport?.({LitElement:se});var Df=Di.litElementPolyfillSupport;Df?.({LitElement:se});(Di.litElementVersions??(Di.litElementVersions=[])).push("4.2.2");var zr={ATTRIBUTE:1,CHILD:2,PROPERTY:3,BOOLEAN_ATTRIBUTE:4,EVENT:5,ELEMENT:6},Br=e=>(...n)=>({_$litDirective$:e,values:n}),Bn=class{constructor(n){}get _$AU(){return this._$AM._$AU}_$AT(n,t,i){this._$Ct=n,this._$AM=t,this._$Ci=i}_$AS(n,t){return this.update(n,t)}update(n,t){return this.render(...t)}};var Mi=class extends Bn{constructor(n){if(super(n),this.it=pe,n.type!==zr.CHILD)throw Error(this.constructor.directiveName+"() can only be used in child bindings")}render(n){if(n===pe||n==null)return this._t=void 0,this.it=n;if(n===rt)return n;if(typeof n!="string")throw Error(this.constructor.directiveName+"() called with a non-string value");if(n===this.it)return this._t;this.it=n;let t=[n];return t.raw=t,this._t={_$litType$:this.constructor.resultType,strings:t,values:[]}}};Mi.directiveName="unsafeHTML",Mi.resultType=1;var Rs=Br(Mi);var Ts={};_s(Ts,{decode:()=>Ii,encode:()=>Bt,format:()=>jn,parse:()=>Fi});var dc={};function Mf(e){let n=dc[e];if(n)return n;n=dc[e]=[];for(let t=0;t<128;t++){let i=String.fromCharCode(t);n.push(i)}for(let t=0;t<e.length;t++){let i=e.charCodeAt(t);n[i]="%"+("0"+i.toString(16).toUpperCase()).slice(-2)}return n}function jr(e,n){typeof n!="string"&&(n=jr.defaultChars);let t=Mf(n);return e.replace(/(%[a-f0-9]{2})+/gi,function(i){let r="";for(let o=0,s=i.length;o<s;o+=3){let a=parseInt(i.slice(o+1,o+3),16);if(a<128){r+=t[a];continue}if((a&224)===192&&o+3<s){let l=parseInt(i.slice(o+4,o+6),16);if((l&192)===128){let c=a<<6&1984|l&63;c<128?r+="\uFFFD\uFFFD":r+=String.fromCharCode(c),o+=3;continue}}if((a&240)===224&&o+6<s){let l=parseInt(i.slice(o+4,o+6),16),c=parseInt(i.slice(o+7,o+9),16);if((l&192)===128&&(c&192)===128){let u=a<<12&61440|l<<6&4032|c&63;u<2048||u>=55296&&u<=57343?r+="\uFFFD\uFFFD\uFFFD":r+=String.fromCharCode(u),o+=6;continue}}if((a&248)===240&&o+9<s){let l=parseInt(i.slice(o+4,o+6),16),c=parseInt(i.slice(o+7,o+9),16),u=parseInt(i.slice(o+10,o+12),16);if((l&192)===128&&(c&192)===128&&(u&192)===128){let d=a<<18&1835008|l<<12&258048|c<<6&4032|u&63;d<65536||d>1114111?r+="\uFFFD\uFFFD\uFFFD\uFFFD":(d-=65536,r+=String.fromCharCode(55296+(d>>10),56320+(d&1023))),o+=9;continue}}r+="\uFFFD"}return r})}jr.defaultChars=";/?:@&=+$,#";jr.componentChars="";var Ii=jr;var pc={};function If(e){let n=pc[e];if(n)return n;n=pc[e]=[];for(let t=0;t<128;t++){let i=String.fromCharCode(t);/^[0-9a-z]$/i.test(i)?n.push(i):n.push("%"+("0"+t.toString(16).toUpperCase()).slice(-2))}for(let t=0;t<e.length;t++)n[e.charCodeAt(t)]=e[t];return n}function Ur(e,n,t){typeof n!="string"&&(t=n,n=Ur.defaultChars),typeof t>"u"&&(t=!0);let i=If(n),r="";for(let o=0,s=e.length;o<s;o++){let a=e.charCodeAt(o);if(t&&a===37&&o+2<s&&/^[0-9a-f]{2}$/i.test(e.slice(o+1,o+3))){r+=e.slice(o,o+3),o+=2;continue}if(a<128){r+=i[a];continue}if(a>=55296&&a<=57343){if(a>=55296&&a<=56319&&o+1<s){let l=e.charCodeAt(o+1);if(l>=56320&&l<=57343){r+=encodeURIComponent(e[o]+e[o+1]),o++;continue}}r+="%EF%BF%BD";continue}r+=encodeURIComponent(e[o])}return r}Ur.defaultChars=";/?:@&=+$,-_.!~*'()#";Ur.componentChars="-_.!~*'()";var Bt=Ur;function jn(e){let n="";return n+=e.protocol||"",n+=e.slashes?"//":"",n+=e.auth?e.auth+"@":"",e.hostname&&e.hostname.indexOf(":")!==-1?n+="["+e.hostname+"]":n+=e.hostname||"",n+=e.port?":"+e.port:"",n+=e.pathname||"",n+=e.search||"",n+=e.hash||"",n}function Hr(){this.protocol=null,this.slashes=null,this.auth=null,this.port=null,this.hostname=null,this.hash=null,this.search=null,this.pathname=null}var Ff=/^([a-z0-9.+-]+:)/i,Lf=/:[0-9]*$/,Pf=/^(\/\/?(?!\/)[^\?\s]*)(\?[^\s]*)?$/,Of=["<",">",'"',"`"," ","\r",`
`,"	"],Nf=["{","}","|","\\","^","`"].concat(Of),$f=["'"].concat(Nf),fc=["%","/","?",";","#"].concat($f),mc=["/","?","#"],zf=255,gc=/^[+a-z0-9A-Z_-]{0,63}$/,Bf=/^([+a-z0-9A-Z_-]{0,63})(.*)$/,_c={javascript:!0,"javascript:":!0},vc={http:!0,https:!0,ftp:!0,gopher:!0,file:!0,"http:":!0,"https:":!0,"ftp:":!0,"gopher:":!0,"file:":!0};function jf(e,n){if(e&&e instanceof Hr)return e;let t=new Hr;return t.parse(e,n),t}Hr.prototype.parse=function(e,n){let t,i,r,o=e;if(o=o.trim(),!n&&e.split("#").length===1){let c=Pf.exec(o);if(c)return this.pathname=c[1],c[2]&&(this.search=c[2]),this}let s=Ff.exec(o);if(s&&(s=s[0],t=s.toLowerCase(),this.protocol=s,o=o.substr(s.length)),(n||s||o.match(/^\/\/[^@\/]+@[^@\/]+/))&&(r=o.substr(0,2)==="//",r&&!(s&&_c[s])&&(o=o.substr(2),this.slashes=!0)),!_c[s]&&(r||s&&!vc[s])){let c=-1;for(let p=0;p<mc.length;p++)i=o.indexOf(mc[p]),i!==-1&&(c===-1||i<c)&&(c=i);let u,d;c===-1?d=o.lastIndexOf("@"):d=o.lastIndexOf("@",c),d!==-1&&(u=o.slice(0,d),o=o.slice(d+1),this.auth=u),c=-1;for(let p=0;p<fc.length;p++)i=o.indexOf(fc[p]),i!==-1&&(c===-1||i<c)&&(c=i);c===-1&&(c=o.length),o[c-1]===":"&&c--;let f=o.slice(0,c);o=o.slice(c),this.parseHost(f),this.hostname=this.hostname||"";let m=this.hostname[0]==="["&&this.hostname[this.hostname.length-1]==="]";if(!m){let p=this.hostname.split(/\./);for(let y=0,v=p.length;y<v;y++){let k=p[y];if(k&&!k.match(gc)){let D="";for(let _=0,w=k.length;_<w;_++)k.charCodeAt(_)>127?D+="x":D+=k[_];if(!D.match(gc)){let _=p.slice(0,y),w=p.slice(y+1),b=k.match(Bf);b&&(_.push(b[1]),w.unshift(b[2])),w.length&&(o=w.join(".")+o),this.hostname=_.join(".");break}}}}this.hostname.length>zf&&(this.hostname=""),m&&(this.hostname=this.hostname.substr(1,this.hostname.length-2))}let a=o.indexOf("#");a!==-1&&(this.hash=o.substr(a),o=o.slice(0,a));let l=o.indexOf("?");return l!==-1&&(this.search=o.substr(l),o=o.slice(0,l)),o&&(this.pathname=o),vc[t]&&this.hostname&&!this.pathname&&(this.pathname=""),this};Hr.prototype.parseHost=function(e){let n=Lf.exec(e);n&&(n=n[0],n!==":"&&(this.port=n.substr(1)),e=e.substr(0,e.length-n.length)),e&&(this.hostname=e)};var Fi=jf;var Fs={};_s(Fs,{Any:()=>Ss,Cc:()=>Ds,Cf:()=>Uf,P:()=>Li,S:()=>Ms,Z:()=>Is});var Ss=/[\0-\uD7FF\uE000-\uFFFF]|[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/,Ds=/[\0-\x1F\x7F-\x9F]/,Uf=/[\xAD\u0600-\u0605\u061C\u06DD\u070F\u0890\u0891\u08E2\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\uFFF9-\uFFFB]|\uD804[\uDCBD\uDCCD]|\uD80D[\uDC30-\uDC3F]|\uD82F[\uDCA0-\uDCA3]|\uD834[\uDD73-\uDD7A]|\uDB40[\uDC01\uDC20-\uDC7F]/,Li=/[!-#%-\*,-\/:;\?@\[-\]_\{\}\xA1\xA7\xAB\xB6\xB7\xBB\xBF\u037E\u0387\u055A-\u055F\u0589\u058A\u05BE\u05C0\u05C3\u05C6\u05F3\u05F4\u0609\u060A\u060C\u060D\u061B\u061D-\u061F\u066A-\u066D\u06D4\u0700-\u070D\u07F7-\u07F9\u0830-\u083E\u085E\u0964\u0965\u0970\u09FD\u0A76\u0AF0\u0C77\u0C84\u0DF4\u0E4F\u0E5A\u0E5B\u0F04-\u0F12\u0F14\u0F3A-\u0F3D\u0F85\u0FD0-\u0FD4\u0FD9\u0FDA\u104A-\u104F\u10FB\u1360-\u1368\u1400\u166E\u169B\u169C\u16EB-\u16ED\u1735\u1736\u17D4-\u17D6\u17D8-\u17DA\u1800-\u180A\u1944\u1945\u1A1E\u1A1F\u1AA0-\u1AA6\u1AA8-\u1AAD\u1B4E\u1B4F\u1B5A-\u1B60\u1B7D-\u1B7F\u1BFC-\u1BFF\u1C3B-\u1C3F\u1C7E\u1C7F\u1CC0-\u1CC7\u1CD3\u2010-\u2027\u2030-\u2043\u2045-\u2051\u2053-\u205E\u207D\u207E\u208D\u208E\u2308-\u230B\u2329\u232A\u2768-\u2775\u27C5\u27C6\u27E6-\u27EF\u2983-\u2998\u29D8-\u29DB\u29FC\u29FD\u2CF9-\u2CFC\u2CFE\u2CFF\u2D70\u2E00-\u2E2E\u2E30-\u2E4F\u2E52-\u2E5D\u3001-\u3003\u3008-\u3011\u3014-\u301F\u3030\u303D\u30A0\u30FB\uA4FE\uA4FF\uA60D-\uA60F\uA673\uA67E\uA6F2-\uA6F7\uA874-\uA877\uA8CE\uA8CF\uA8F8-\uA8FA\uA8FC\uA92E\uA92F\uA95F\uA9C1-\uA9CD\uA9DE\uA9DF\uAA5C-\uAA5F\uAADE\uAADF\uAAF0\uAAF1\uABEB\uFD3E\uFD3F\uFE10-\uFE19\uFE30-\uFE52\uFE54-\uFE61\uFE63\uFE68\uFE6A\uFE6B\uFF01-\uFF03\uFF05-\uFF0A\uFF0C-\uFF0F\uFF1A\uFF1B\uFF1F\uFF20\uFF3B-\uFF3D\uFF3F\uFF5B\uFF5D\uFF5F-\uFF65]|\uD800[\uDD00-\uDD02\uDF9F\uDFD0]|\uD801\uDD6F|\uD802[\uDC57\uDD1F\uDD3F\uDE50-\uDE58\uDE7F\uDEF0-\uDEF6\uDF39-\uDF3F\uDF99-\uDF9C]|\uD803[\uDD6E\uDEAD\uDED0\uDF55-\uDF59\uDF86-\uDF89]|\uD804[\uDC47-\uDC4D\uDCBB\uDCBC\uDCBE-\uDCC1\uDD40-\uDD43\uDD74\uDD75\uDDC5-\uDDC8\uDDCD\uDDDB\uDDDD-\uDDDF\uDE38-\uDE3D\uDEA9\uDFD4\uDFD5\uDFD7\uDFD8]|\uD805[\uDC4B-\uDC4F\uDC5A\uDC5B\uDC5D\uDCC6\uDDC1-\uDDD7\uDE41-\uDE43\uDE60-\uDE6C\uDEB9\uDF3C-\uDF3E]|\uD806[\uDC3B\uDD44-\uDD46\uDDE2\uDE3F-\uDE46\uDE9A-\uDE9C\uDE9E-\uDEA2\uDF00-\uDF09\uDFE1]|\uD807[\uDC41-\uDC45\uDC70\uDC71\uDEF7\uDEF8\uDF43-\uDF4F\uDFFF]|\uD809[\uDC70-\uDC74]|\uD80B[\uDFF1\uDFF2]|\uD81A[\uDE6E\uDE6F\uDEF5\uDF37-\uDF3B\uDF44]|\uD81B[\uDD6D-\uDD6F\uDE97-\uDE9A\uDFE2]|\uD82F\uDC9F|\uD836[\uDE87-\uDE8B]|\uD839\uDDFF|\uD83A[\uDD5E\uDD5F]/,Ms=/[\$\+<->\^`\|~\xA2-\xA6\xA8\xA9\xAC\xAE-\xB1\xB4\xB8\xD7\xF7\u02C2-\u02C5\u02D2-\u02DF\u02E5-\u02EB\u02ED\u02EF-\u02FF\u0375\u0384\u0385\u03F6\u0482\u058D-\u058F\u0606-\u0608\u060B\u060E\u060F\u06DE\u06E9\u06FD\u06FE\u07F6\u07FE\u07FF\u0888\u09F2\u09F3\u09FA\u09FB\u0AF1\u0B70\u0BF3-\u0BFA\u0C7F\u0D4F\u0D79\u0E3F\u0F01-\u0F03\u0F13\u0F15-\u0F17\u0F1A-\u0F1F\u0F34\u0F36\u0F38\u0FBE-\u0FC5\u0FC7-\u0FCC\u0FCE\u0FCF\u0FD5-\u0FD8\u109E\u109F\u1390-\u1399\u166D\u17DB\u1940\u19DE-\u19FF\u1B61-\u1B6A\u1B74-\u1B7C\u1FBD\u1FBF-\u1FC1\u1FCD-\u1FCF\u1FDD-\u1FDF\u1FED-\u1FEF\u1FFD\u1FFE\u2044\u2052\u207A-\u207C\u208A-\u208C\u20A0-\u20C1\u2100\u2101\u2103-\u2106\u2108\u2109\u2114\u2116-\u2118\u211E-\u2123\u2125\u2127\u2129\u212E\u213A\u213B\u2140-\u2144\u214A-\u214D\u214F\u218A\u218B\u2190-\u2307\u230C-\u2328\u232B-\u2429\u2440-\u244A\u249C-\u24E9\u2500-\u2767\u2794-\u27C4\u27C7-\u27E5\u27F0-\u2982\u2999-\u29D7\u29DC-\u29FB\u29FE-\u2B73\u2B76-\u2BFF\u2CE5-\u2CEA\u2E50\u2E51\u2E80-\u2E99\u2E9B-\u2EF3\u2F00-\u2FD5\u2FF0-\u2FFF\u3004\u3012\u3013\u3020\u3036\u3037\u303E\u303F\u309B\u309C\u3190\u3191\u3196-\u319F\u31C0-\u31E5\u31EF\u3200-\u321E\u322A-\u3247\u3250\u3260-\u327F\u328A-\u32B0\u32C0-\u33FF\u4DC0-\u4DFF\uA490-\uA4C6\uA700-\uA716\uA720\uA721\uA789\uA78A\uA828-\uA82B\uA836-\uA839\uAA77-\uAA79\uAB5B\uAB6A\uAB6B\uFB29\uFBB2-\uFBD2\uFD40-\uFD4F\uFD90\uFD91\uFDC8-\uFDCF\uFDFC-\uFDFF\uFE62\uFE64-\uFE66\uFE69\uFF04\uFF0B\uFF1C-\uFF1E\uFF3E\uFF40\uFF5C\uFF5E\uFFE0-\uFFE6\uFFE8-\uFFEE\uFFFC\uFFFD]|\uD800[\uDD37-\uDD3F\uDD79-\uDD89\uDD8C-\uDD8E\uDD90-\uDD9C\uDDA0\uDDD0-\uDDFC]|\uD802[\uDC77\uDC78\uDEC8]|\uD803[\uDD8E\uDD8F\uDED1-\uDED8]|\uD805\uDF3F|\uD807[\uDFD5-\uDFF1]|\uD81A[\uDF3C-\uDF3F\uDF45]|\uD82F\uDC9C|\uD833[\uDC00-\uDCEF\uDCFA-\uDCFC\uDD00-\uDEB3\uDEBA-\uDED0\uDEE0-\uDEF0\uDF50-\uDFC3]|\uD834[\uDC00-\uDCF5\uDD00-\uDD26\uDD29-\uDD64\uDD6A-\uDD6C\uDD83\uDD84\uDD8C-\uDDA9\uDDAE-\uDDEA\uDE00-\uDE41\uDE45\uDF00-\uDF56]|\uD835[\uDEC1\uDEDB\uDEFB\uDF15\uDF35\uDF4F\uDF6F\uDF89\uDFA9\uDFC3]|\uD836[\uDC00-\uDDFF\uDE37-\uDE3A\uDE6D-\uDE74\uDE76-\uDE83\uDE85\uDE86]|\uD838[\uDD4F\uDEFF]|\uD83B[\uDCAC\uDCB0\uDD2E\uDEF0\uDEF1]|\uD83C[\uDC00-\uDC2B\uDC30-\uDC93\uDCA0-\uDCAE\uDCB1-\uDCBF\uDCC1-\uDCCF\uDCD1-\uDCF5\uDD0D-\uDDAD\uDDE6-\uDE02\uDE10-\uDE3B\uDE40-\uDE48\uDE50\uDE51\uDE60-\uDE65\uDF00-\uDFFF]|\uD83D[\uDC00-\uDED8\uDEDC-\uDEEC\uDEF0-\uDEFC\uDF00-\uDFD9\uDFE0-\uDFEB\uDFF0]|\uD83E[\uDC00-\uDC0B\uDC10-\uDC47\uDC50-\uDC59\uDC60-\uDC87\uDC90-\uDCAD\uDCB0-\uDCBB\uDCC0\uDCC1\uDCD0-\uDCD8\uDD00-\uDE57\uDE60-\uDE6D\uDE70-\uDE7C\uDE80-\uDE8A\uDE8E-\uDEC6\uDEC8\uDECD-\uDEDC\uDEDF-\uDEEA\uDEEF-\uDEF8\uDF00-\uDF92\uDF94-\uDFEF\uDFFA]/,Is=/[ \xA0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/;var Hf=[8364,0,8218,402,8222,8230,8224,8225,710,8240,352,8249,338,0,381,0,0,8216,8217,8220,8221,8226,8211,8212,732,8482,353,8250,339,0,382,376];function qf(e){return e===0||e>=55296&&e<=57343||e>1114111}function bc(e){return qf(e)?65533:e>=128&&e<=159&&Hf[e-128]||e}function xc(e){return e-1>>>0<127||e-160>>>0<55136?String.fromCharCode(e):String.fromCodePoint(bc(e))}var ot=(()=>{let e=new Uint8Array(127),n=0;for(let t=33;t<=126;t++)t!==34&&t!==36&&t!==92&&(e[t]=n++);return e})();function yc(e,n,t,i,r,o){let a=e.length,l=o*90,c=0,u=()=>{let S=ot[e.charCodeAt(c++)];return S<o?S:S*91-l+ot[e.charCodeAt(c++)]},d=t-i,f=t+r,m=new Int32Array(f);m.fill(-1,i,o),m.fill(-1,o+d,f);let p=new Int32Array(f),y=new Int32Array(f);function v(S,H){let F=0,X=H,J=H+S;for(;X<J;){let L=ot[e.charCodeAt(c++)];if(L<89)F+=L,m[X++]=F;else if(L===89){let P=ot[e.charCodeAt(c++)]+2;for(;P--;)m[X++]=++F}else{let P=ot[e.charCodeAt(c++)];F+=89+(P<90?P*91+ot[e.charCodeAt(c++)]:ot[e.charCodeAt(c++)]*8281+ot[e.charCodeAt(c++)]*91+ot[e.charCodeAt(c++)]),m[X++]=F}}}v(i,0),v(d,o);let k=new Int32Array(r*2),D=0,_=0;function w(S,H){for(let F=0;F<S;F++){let X=H+F,J=u(),L=u();k[_*2]=J,k[_*2+1]=L,_+=1,p[X]=D;let P=(m[J]<0?y[J]:1)+(m[L]<0?y[L]:1);y[X]=P,D+=P}}w(r-o+i,o+d),w(o-i,i);let b=new Uint16Array(D),A=0;for(let S=0;S<_;S++)for(let H=0;H<2;H++){let F=k[S*2+H],X=m[F];if(X<0){let J=p[F],L=J+y[F];for(;J<L;)b[A++]=b[J++]}else b[A++]=X}let C=new Uint16Array(n),M=0;for(;c<a;){let S=ot[e.charCodeAt(c++)];S>=o&&(S=S*91-l+ot[e.charCodeAt(c++)]);let H=m[S];if(H<0){let F=p[S],X=F+y[S];for(;F<X;)C[M++]=b[F++]}else C[M++]=H}return C}var kc=yc("!}.&u%}'&}*'~!6*)%&,~!J~!J~%L~y<~!R,~~%Lu~~#GD~~#|)1#%}^%}2%+#.##%##%}&%##%'#%##&%#%#'%#&#%#&#'#%%#&#%##%#)%''%&%#%#'%#%%#%%}%%%#%#&(23#%%#&-%0%('1#(##%#'##+%'*.:1}#%#6-+(%'%%#%%%}#L'2351&('%}&/N'(0(/*-%(%%}#'+&T%7.2}#&%&#%#36/5##%&%%#&#%%#))2%%##%&&'0~!#*+&'%1~!%).'3q?&%'1~!.##%6(~!+%%%(Gw'rT~!E#<nA%#jZ~!H%(~!42##~!*31&~!G%U~#)5~#`3~!J~!Z~%]~%Y~%C~!q~!u~#kz~%#~!6'~!D~!U~!?~#T~!c%~!G#'~%7|~!G~!J~!G&~#pb~(Df}#%}*&}#%##%##%##&#-}&'#'&%#.++}%mI,#,@&(}*%}*'%&##&#%##%}&0}#.},U},%}+%}&%}#%##&}B%(}(%}+%)})%##%#&}&%##%&}<%}>%#%&}*%}(%}9%}/%})%}*%}*%}?&}&%}3%}&*#%})%#%#)}#&#-#+*%E%%'%'#%}#*V##&##I}#&&##%&%#&&Qf%%))w/0+&%#(#.%-''''++++7}>%4'',##1,#%#&%##&#'##&#*#9)%&%}#*}%,#+P(%A&%#'&##wSD',9E00#y#@}(+}&%&>~!#~!X}#*}(&&}(&}(,%}%&#+&}#&}I%#%}%)#(},'%#*}4%%#%}(''}#/##(##),%-##%%)#&}(.}&%#&}%%}*&#%},&&}&%}#%*'#%})%}D&}&%}-&}6&#&}-,%}#%})-(~+`~,=?~I9'9%~!,#%})%})%}@%}?%}(~!?~#<~#pP~#BG~#=1#%K+~#?#~%;)~#A~#mF1~#A'~'X%'~#lR~#N~'N~#r~#m#-~#i'?%#'%~#B%##%,%#~#_%#0%~#]732~,w~2+#:&#%&'0%&>%}#>##F+)#%&&#(+_}4&}-%}(&}@&}O7Fdf0@+/v4}&WU##&/0#&'('B#%}.%}'+#%}#%%&#&%#%##+#&#)#6#'#.},%}c%},%#%##%&#&%#&~#>'*-.%##%##%}#%%}%'~#)D1}#%*&~#_%%'(~#S2%'.}#~#=##*'*-%}&'%'##&&~'E%.#&~#M4}%%##&'%#~#O1##%&#'+~#<B%##%%'%+~#;#@%}#&%#&&%#(~#H1}'%'##&&~#?A}&'~#D#%32}'&&&&~#[}'(#%}'~#;C})&}%%#%~#=&%,3}%'(#%%~#^'#&&)#%'~#Y%-~#d-%'~#^%%&#&&&}#~#b~2t*&'~&(~&@~0%~e~3}%*''0})&}+~!9##-}#%-hD*)1fC#%/&/fB#40~!+#)*4~!+~!K'&:~!/*7~!.#~!H~!L':~%x&~!H#~!*~%1~!I#~!+A~#p'~!F~~#-#~,,(~.Z~!V~%;'B'mq-W~!N~%I%#&&#&}#%},%%}'%}+X#%}#&}(%}'%}<%}#%}%%'}'%}:~![)9@~%>~#UA%-%##&~!C%~!-.9:~!1~!-^2/:a~!y,D*J#-5)/4~%23,~#G~!L1~!0X3`~!2+~!!0-~&E~!W~!o,>Y&]~%cZx_&~#O*9#A#'#+I'%#)~!0B*-5A+-((F&*M#)(-7-5+'-3a5Vi~!Y~!?+[)%3),ERHm~!+:D,VG.+)?fB%%*(%)'(#&80%1'8`K8?`+'Z#&O&'H5#*9)A%%5&3))0%39+.*7#()&&*=4@**L)<'_&*+..;(#*+)./&0#3)%')-8(4ixD(&.}%,('aI:,)%,k2231T)I'#/-W7,/'Q#.'Y24+h')37</31&83##&0#),H(?'&?/1##%#&&#%''-%&&&#(&''&#.-'%#%%(,')*'&#&#'##%(%(#%('#&##%%%%('%#%#%%#%#&%##h>w+v<ayvyvcg.uuhKr}g/v|g>u9i[~>g5uI~=RvdwEg;v/g;uk!!TTSx]@RT!U!#!@VBRUU!'UTe-d0c`e&gSdicedFcrdTaqb.kYcAohdYd@a3e+d}dMdtd.aJ#bqcK`dle/e.e'dwdPdodddjbEb}ogd^ofdpduc6j?l%d{drdqc)d7bacOdQ%T#Y)X.sR[yH>6Vyv3[xwLu>vo'!*.[yBacahoj>6Rew3[xqdZa#!a&#^(X-[yG>6Vyu3[xvg3sEr|g.u/Ri9db0T#^(Xa)!-[y;>6Vylg4wKs{JwNZt3@3r=c4Z([xlg;wKt!cpq's@v7A'*a(a+!-a#[y<3Dt?3Dt'>6Vym3[xmg9rxsNJwLZt4~?r?db1T#`-!(Xa,!0[yS>6Vz%NuQs.g4wKtnJwNZtS@3r>c4Z([y%g;wKtrdga8!a(!#&T*Y-Xa#!a0<or[yc3Dtq>6Vz43[y3JwNZtf@3s!Ju}!%Dti:pm3c_%X#tjB5pkd6q!r]u?voC'*-a.a2!0a&a+[yI3DtI3Ds~3DtH>6Vyw3[xx;:s#~<5pKJwNZtE@3r~d`a)!a2T#a.(!+U.X1[yT3Dt`3Dtv>6Vz&3[y&g9rxwzcxstPu.<rAJwLZtT~?r@dZa%!a.&^*Za(/Reu[ya>6Vz23[y1g3sEr}wkg{NuQRg{ci(U#5@b`~,cg#U(2WnH5wugcRh7dX#T(Y,a'Ta!!a,[yZ<]mj>6Vz,3[y+Pv#5ReZKu+=,%!H}7ABwkaS?Rh:BcW(X#<]mrj:ubv/ARekdg%!(!a.*Ta(Y.X1!#sP>Rl*Dt6[y>>6Vyo3Wf*jOvuumvuRgRJuq*!:9<B@bX~3jVv&v@s@5Re[d/rQt{uAvo&a&a*)a2!,0Wf!3Dt0=Bs'>6Re}3[xy~<5s%JwJZt1~Gs)c;&!#2sJkNuXvzq7rxu,Re8dka4!a8(aEZ+a@Y.X1Xa)[yd=Bs(3DtP>6Vz53[y4cX#X&Re:avRe9~<5s&JwJZtQ~Gs*i^rzvdRg+Jv{%!2sbB@bX}kdga,!Za?&^*T1/!a'Dt+[y6>6Vyf3Wf%g/u;s4hGu6?Rh-JvZ,!c%#&RoX54Rivj7uyvf8RgTKvZB%*!2sGh<vu5Rgq<=C::9bb~#dZ#T&Ta6Y.X*Dt>[y93Wf)coZ(T,6VyifluvRgC@95@B@bX~/hFu34cC#T,k/unq8w8Q5RkUklwQuzunq8w8Q5Rk8d/rJu?v8w9)-&!a0a;a&aIWejg3sEr/h1s<DtDJvyZqY5aws3Jvy!&Wei~Hr1:au5@Bag>23E~5c:Z&bX};kKv?w&unuVu5Rjc;>bs)#~@:Rh.=ay<a]C;b`}Vd6s/t{uAvoaxa()!a,a7%-a#a2Dt,[yF2Wo[>6Vyt3[xuNuPRi&NuPwpi#RoWh?vf8Ri%Jv]!%Ri:KvxD!.'2WeAjZu`q9rxu,Re7woeAg-unLq(qA_/*2Wg_g3u5q^9:4E}/jTrxrzv=Wkkd~0UX#^^Xa-a1a5T&a=U1a'*aEa]!a*aPaA-adok[y54Rn>;:p3~Dp5g9rpsFNvZqjg3uJp4~<5p0Pw;5qlJwNZt*@3p1Pw:5p/Ou!5p2JvG'!6Vye=<qnJvh_[xhg3v,Rh3kOwOw-sDuev/Re^dha[a%!%!a+#Ta7)-5TaCaO!aka!a)sf[yb2>Rl!9ARiq5E}Qg=ucRkBE|oJrJ_@Wk~@Wk{JrJ_@Wk|@WkyJrJ_@Wk}@WkzJvO_[y2g-vMRmiKuYC!)&>Ri;>Ri<@3RkNc](X#@9Rk=g5vuRmhKvDB!+'=]meg3u4Rmgd)#Y'Vz3CARmfd`a+!%T'!+#Ta1Ta6TaM-sTDt9[yA9sYd'%Y#s[[xpj:ueunaXRgEjRq,v-vuqdd2'`#6Rev<32@5>:2<E}5xIo9a*X#Y(;5RePJvD_g>vyRgNj8w)v8<wggs:RgXiZt|vjx,hSq3ah!-(~@:Ro/Ou!5RhWj^v(pyw8unRhUdx-UY#^Ua.a3a70!)%UX1TaDa)'omRiRRhE[y:3Dsz=Br,>6Vyj3[xkg6ruwjcqsrPw;5r*Ku]D'Zt-@3r(~?r.i[vwv]dU1a--U#`a4(g/vsRhPOu!5RhLj:rmu9Wo!~@:wdh@g/vsRiTjXuvvNr}:RhBj^v(pyw8unRn]dz1UYa'a+^Y(!aETZalaRY.Ta?a4[yDJw1!#qLsW>6Vyrfzq-pLflpwRe|Js>%!Dt@3Dt&Jvy_[xs~HrnjMuwpsw'RecKu+D#'!t<~Grl~?rjg5u-x,gwp{ah!-(~@:Rg~Ou!5Rh'jXuvvNr}:Rh#cW#X/c;&!#2sLi[v7u7RgpJv)(!iLrxu,Re6j7v@s@5Se[e7d`aW!Za(a`T.a#!a3!&aDa-!9)Dt_=6s+3[x~~DR|h~DS6avhGun5RkZj3w)v-]mkKunB!&*]kb97R|i<ARk<c:Z(6Vy}Juh'!wziMRoS:F|vkLuauJv5vtvQRh1d='T+Y#VyO~DR|jcF#T'7R|g97R|kJv3'!ay<Rj,Jvh&!:ReXcsa6*a+#a#_aIRf9aLRf?c,Z&Rf5Rf7c.Z&Rf;Rf>cQ#%T'p-Rf8Rf=ct#%'(*!,p,Rf4p+Rf6Rf:Rf<d~'Ua%U*^UYa(!a,-!#a4YaTalaEX0a8a<Weo3Dt/3Dsx=Br93Wen~Dr;~<5p<JwNZt2@3p=Pw:5p;Ou!5r3c7&!#:p>3Ds}KvGB)_6Vyk2sM=<r7x'eovA(!hFu1ARf}cV#X&@r5j6rvwQa^Rf3c=Za'wkghJv__g;unRggA53B9=b^}%j6uduo5Jq;!(hIv%2Re`Ou4ARe_e%a#^^^Xa&!a*a2!&a6YaP!*ad!#a:aE/5Rn?[y@>6Vyp;:pE~DrY~<5pBJwNZt8@3pCh=rt3rWPw:5pAJup_[xoNuPpF9c!#'45pD5ARn)d8#X'X*3@rU72s]h>v<<sSjJpqvewOJq/(!hNw'5ReBk0s2u3w/w'5ReE5@Jq.!a+JQ!&WeU23d(#Y&RjG5]jBk!u7w&u0udARjEe#+^^^Ub#!a2/a`Z(agT1!a-a;|@TaG!aS[yV=Re~fow'RguNuPRe?bz#'>RoUWeL>:Cbb|?JwPZtVg6ruRmzJvD'!6Vz(g/vmRh~Jvy_[y(g9voRgyx*cy(#2>Ri2B9b]~9kIw9u7rluJu3Rg]dI#a%UY'@=p%CAx.gQZ&RhwwygtRm{x5g_Z'+ABqR9Woa=Bp&dV#^*Xa'!&@o{g4v]Rk;Jv{!%Rk[wkkiA5RkiwwfUB=x,fUuqC&*!>RfTg8v0RfV~ARfSd;rJsAuAv9wR'ae+/aO!a@aza/a#[yQ@Wg!2Wemg3sEr0JvB_g>uvReWg2v+Re=KupB_+[y!2AbY~-~Hr2AJwD!(h<~El>h<~El?Kun@+_:9b`}Kg-v/Ri3g;vtwyk_9]k_d=&T#*U.6qh@Ab`|K9:H|CJv[!&3Dtex'fDwC%!Rf[9WlMd[(^X,!a%Z06Vz!@WgBg=v~Rgvg,QRe@awd,#Y+jTv|Q~EfWj]uNr|~FRfXdy#Y&^Ua%!aO.!(a)Ua;=!a@aKap!a-,a!Ta]a[rSa]p?[y82sK=Bq~;:p:~<5p8Pw:5p7d'#Y'Wf(;RnRi[u4w&RgJJvG'!6Vyh=<r#ijuuv/sIKuYD'ZtG@3p9~Gr&d2#`(g<vtRgFj`u5w&rqpxRf2CJuY!+:wfnTOu!5Rg}jNs1ucv&RfwJvA!&3@q|BDcC#T,k/unq8w8Q5RkTklwQuzunq8w8Q5Rk9dga#!a'!a=#a0!:+Tb*b@aO.a4!aba8aFJv^}?!VyR~Dr<g;u%Rn.~<5p[x'e`wNZtR@3p]Pw:5pZhNvjBp.woe_g5u-r4JwF!%DtO3:ooc7&!#:p^3DtpLuGw(!+%)Dtk6Vz#2sd=<r8d'#Y([y#<x3gJt`w@!)%}MRiowzikRij=]ilxAf3,U(#B2Rf#g0v-Rm[ck{`U#]giKv3>)!&6Ri154s,KuGB_%@r68r:dJ|t`#X(9<E|u2@H|rx3gJu?w'!+'1Nu7Reg4=H~+9<wxgY95Rm]xLggZ-`(X}U2:Ri4h<uOawRmsJv__5@bb{jbV~3dka#a'a]!,#a+U=a>b6a3b%!/aKa/)!arwve^VyJ;:pR~DpTg3uJpS~<5pOPw;5qmPw:5pNOu!5pQJvG'!6Vyx=<qoJvA!{~Jup!%@qk7Rn/KvyD!}''[xz;>wkh'?Rh,x8gyt`w5D!&),(SgyccRgztJ@3pPB5p#d'(Y#<]mmifubw&RgoJvE&!82s^JvF&!8Rf,ADb]~;x=h'rNu]vK!,%'*0RnORh)4Rh*AqQg-vaRnNg;wHwkh'ba~4cE#Ta*x3gctyw@'!+%RnFRnD<4Rn@hFvK5RnCxWg[#`&a0Ua()`1Rm75Rg[c]%X#qi8Rg^NvdRj>BwzgZauwji7Rm6A4wgg]d1#&(*,.0a#Rm;Rm<Rm=Rm>Rm?Rm@RmARmBe%#^^^Xaea?aC/b+(,!a+a#!a/!>a&Ta<aKbD!2wphBRnk[yPw}hE|.=Br-3Dtm>6Vy~g6urRf.x,hPrNav!%'RnqRo%Ro#Nu;q[Pw;5r+JwNZtM@3r)d'#Y'Weh;xChL#`&RnmRnoKu}>%(!Rne~Bs-;2wjcussJv+'!aYSO}6@B<5?ba~8LrNvj!.%*ROwungw~ng~:9;Ri^>wtnig;wHRnixDh@|(UZ.x1h@|)!#:2<H|*xHn]#-UX'3Ro)z=iT}6ARns=Bwsn_wpnaRncw]aR(#UXa&Ua*a/=]iPd'#Y&Ro'WnXf{QRm2hNvj]nZd`'T~&1`{|`#9b]{}c:'!#Wl{>@=be}]?cl{{U#:5Abb}Jds#^YaF!a*b4a#a3aPa>&Tb!bH!*a_!Eau?/a&RjY<]gj>6Vz*;:pe~DrZg,QRj1JwNZtX@wihspcJvZ&!VyX9WmOJu|!|N2WmHJvh&!]ht~Bpbcn&T(!#RmQ<s7Nu;padH#X'`+WmJ@>RmKCARhnKup=!)&Wf+:RhqNuPpf9c!#'45pd5AwghpARn(Ls@w!%,)!RmP@Wfe<E|IJva!&WmNg8vsRmLd`*.`#Y'Xa!axRn*]hrA8Rhug5s@rXg8u!RmMd8#X'X*3@rV72smdI*#UY&RmICARho~GsgxVgd)Ta'U-Y&Xa!T#RnEWnA@Wffg1uDRi0hFvK5RnBxGnG&#`%owp)@wsf+bX}Ze-*1!a*^^^Ua|!#a.aq&Ya2!a>.a6!a:aO`aJDtL[y`@Wg#>6Vz12@wzoYRoZNuPRi!NuPRhzg=ucRi,@=b`{Yg=ucRi-ACJvB!&Sh[ebSh]ebi`wUuFRm4Jw2_[y0JvB!.<Ju(!&SoG}6Shd}6<Ju(!&SoH}6She}6Kur@._g5vHRieJvx!{L2G{Kx6gd'T#?Rh82Wi5cZ#X(g1w)Rm5dW-Y(Ta#!a)!#aYa=wnfE=su2>>bU{0j9udv:<svj8uQv-7RgHdE%#^'sq9sp=>Bb_{TJv`!&g/r|snj6v(us5d,#Y(56H}[978H}]Jw5!&g1rushJvB!+j;v{u5?zDhd}6}bj;v{u5?zDhe}6}ce*#`(^^^a[aea!=!a6a*aoXb1a.!aAbL!b>,b'aL!aV@Wf|2Wlg3[y/JwNZt^@3piPw:5pgJunZou3@rsJva&!Vy_g<v~Rm#JvG'!6Vz0=<r{Ju{%!:pj@WfsiXuJu3Rm:JvZ&!WfA~Bph@c4Z&Dtwax5rubx(#:awRk1@d,#Y&RfjRfid1#,Y(@Wfp2Wlrg5s@ryKu[@!,'=]ig9wlk?Rk>g5u-rqJvy'!@9RkQcH(T#=>Ri~@<wkj(Wj(KuZB*!&<7rw@9RkRcH(T#=>Ri}@<wkj)Wj)dg(Ta2Xa9X#`-!a*CARhg@@=I}d9x;c~#X%so=<sj>2@@=aybb}XjWv0Q~EfEj3vLv;<d,#Y(56H}`978H}_dgaPaFa'a/!#a3Y0a_a;a|!1(a7-[yE3[xt;:pJNvZrrg3uJrvJwNZt=@3pIh=rt3rxPw:5pGOu!5rpJvG'!6Vys=<rz@c4Z&Dt(ax5rtJvZ!&~BpH@wsfNg-vaRlNci*U#=<wei<F}a5@Jq.!a*JQ!%@qZ23d(#Y&RjH5]jCk!u7w&u0udARjFd/prq=tyvpaEa(a:.!a1aZ(@@=I}:9wpd%=<sX55w_h}@@=I{t=ay<aU@@=I}T=ay<2@@=I})?C9:9au@9Cb]}DP~=x-fAZ(2Wl1=ay<aU@@=I}>5@d##Y+jTv|vV~EfFj]uNpn~FRfGdgaK!Z2&!a8a-Tb({E!acTbM*!a(DtY[yYd'%Y#sl[y*hHvh>Re5x2c{Z}.j4uCvcawRiMd+#X+_x&d!},<5RkX;2Hzw@x,gavfB-!{CcF&T#Roe;RodwWbBg5urRgaKvHC*_6Vz+<4opieuew&Rmq@d]&Y)X,T#X0Rh}<BqP=4qS9:ReMg/ujReNJw0!/<Jui%!bd{kawwnemRelAxUa?a3#*.&UX(Ya+a/RhvRnQ<o}9Wmtd-#Y&RgSRmw9;Rmxay=Rmyg-vaRmuxEhSrNu,v-voC!%(aR.a(a7+1Ro1>Ro5CE{A9b]{@;5x#eO{:g;urRi+KrNA!%(Ro3>Ro79;Ri_Ku@>{;&!x%gX|{KunA_+g5QRj/g3u5Rj#g>uERj%wio/xRhS&!,!#^1U}wba{8>>@=be}qC@:D5ba{7Ku+A&!}x?ba}t>>@=be}se(aA^^^Uat!b0#{pa+awUazbGa#aLb9bgaWac'a5TbS=Br!d1#`%scp_Jvl!#rT>Re0JvX&!VyN=H{Fcm#U&:pY=ReaJv2&!]h0=]nUJvG'!6Vy|=<r%JrM_=]h2@Wlud'#)U'Wf'b]{i=]h/Jvh!&~BpWg=v]RnMx+ny#'Nu;pVwjnu=]nwxJnx,T#`&Reqwjnt=]nvieu9vrRjLLuYwP(#+!th@wih5pX~Gr'g5v/Rh4KunA'!-CARnP@wwiN:Rm_9x'cvw>!|l=<saKvAA!0&3@q}>w^e1bp#&Re2Re3BDx7gH#T|f5H|eKuZ>!%(:qNAH{]Jv6!+3B2B9=b^{X<5<B92:E{ZLvhwA(a;a%!igQuyRmad+#Y}m@3Rh5d8#X'X*:AqUAHzmaxwbh<aXRnVcF}RT#Nw&cj#U(BWnug/vsRntdka)(a3+.Zb7aYYan1!bVa@Xa}[y^@b[{G=H{+hFu73Rj&Pv#5ReQcK%T#sig1v{Rj'Ku+D#'!t]~Grm~?rkKuMB!01d5#`'Vy.ta3Dtu~Hroc8#'{^45s85AwZbP&!#Rn!wghxWn#KvEA!)&2RlA2RlBx:h|#(T,=]j09Wobz>x]z/@awRoTd+#Y(az]hFhCrm4d,#Y+jTv|Q~EfMj]uNr|~FRfOdCa!Xa9_X#@<plJvf!%b`{(9;Rgwc;.!#2x7cw#T|UDb]|T5Ju={(!=@E{&Jv)&!Ab`{'awJvf!~*>>@=be{#KuY>!+&4Ezyi[ugv&RjIdea+T)#UXa&T-T&a!Rh9auRmW=]kLg5vuRn+g3u4Rn-Ow6ARn,hHus5xNk?#UX(U~)/g8v0RkD~AwkkF?Ri.OuNBwkkA?Ri/d|a2`a*^UYa.!aBTZaTa'Xa;!(!2!-a#b2[yC>6Vyq3[xr2Wi?g1rusVh%s?DtF~<5rbJs;%!DtBfswKtCj[uvuSsEu3RgVx3o:u+wN'*Zt;@3rd~Grh~?rfg8w)Lq)qE&-a%!>bI|`jWv0vV~EfCjTv|vV~Ef@j]uNpn~FRfBcK#T']gWNu7x,k7q4ai(0!hHv8<RhmkMu9vrsBuev/RhlCJvB!,g<v{wchh~@:Rhji[vrv{wchi~@:RhkdS&a5UY#Ta!RgPwwiI5BwciI~@:Rh`x'iJvj'!5]iJPu8Bwch]~@:Rhach)U#h3rp]gLh@t|Ax,hTq3ah!-(~@:Ro0Ou!5RhXj^v(pyw8unRhVd|)`,^UYas!a?/a2Z'a^Ta{Tb7Ta(a#!a,Wf&9sZ3DtAadamov=Bqt3[xig8vsRm~>waiL2b`{QJv*_Ouv2qgj<v]v2BqfdR'X*X#Y-@3qr~Gqv~?p6hHv-]glPup5Lq+q?_%*b_{qF{n9b^{rOu4ARhpKvCD!+&~Bqp:5Dbb}nwoiKl&unuTuBv]v+ueunaXRf0=Jvh!0nKufu8v1w&w7q%w&uHrz:Rgnj5w,uxDJq/(!hNw'5ReCk0s2u3w/w'5ReFd>Za&!*UaA=<wkgsRnSJv^!%Refifw3vyRgOKu_B'!,<]gkiiu:w&Rh<=C@a^<B57@2F{[<B5@aW:=3away9A5aW=<B=C@a^<B57@2F{Ie-#`(^^^bCara.b8aza6!/bZ,!adTbnTbOb+aFaS!aAT9@Wf~2Wli3Dtl2@d,#Y&RfnRfmJwJZtN~GqyJva&!VyMg<v~Rm%iXuJu3Rm9Jv[_=]ih9wlkDRkCd1#`(@Wg>2Wls3cH#T(@<Rj*=>Ri|b~'#23s9h<~El.d'#Y&Dtxi^rzvdRl#d*#U%(o|B2s`hJwSaxRmDKv4B&!1:Rmdd5#`'Vx}to~Hq{x'f1v3(!BA5ba|bJv_&!Wfug1v]ReIdO+U/Y#&G}-8wze=Rh{g1v]ReHg/uQRf/by#)ibQwERl/cH#T(@<Rj+=>Ri{cNu+vlax-!(#a0qa9<Rii2;;bU{H;x<i=&X#Rk`<4wwi=C9H~8xAI(Y#<azRi@45wXI<B9;5bb~7dL(X#Xa(+!aL6Vy{g5QqOau:5au2@ay547EzbxOcU(UX-T#Ta#:Cbb|A?wjh/b_|SOw6ARgtihr}u7Rhy<d1#T)X1@@=I|~=ay<2@@=aybb}Sj3vLv;<d,#Y(56H}A978H}@dGpvs@uAu`vcw9*!aFa+ai%(b!aXa8.a?a[ozWey=sU2@G}Nch&U#Rf_WexKu+D#'!t:~Gr`~?r^j]uNr|~FRg*j^psurwJt|RmcKv)@&!)7Rkv~Br[@wxfO:Rl3co#U'6Rezj_q#vIuavjRltwzeyh@vr5JqD0!>aY?C9:9au@9Cb]}9cl#U*5;5<H||jbuus1ucv&Rfvg1v~d/pppzqFr^a--a~!aMat1(hFv;Wiz@@=Izoj5uuv-7Rix~Cw`fk2WlVcZ#X,k)u3vWs@u2]ktg;wEx'fBq(_2Wg/jTv|vV~EfoJv]!15x'hzqG!(P~EfU~CRl_j6v(us5x4i-#T(2WmZ?C2F|d>Kq<aj1!*jTqIsBv=Wl`~Cw`fi2WlWj`v0u*~>RlR=c>Z,k#u3vWs@u2]kr<c1Z+jTqIsBv=Wla~Cw`fm2WlXdmb3!a{(arZa`bkTa%TbQTa-a9+c'!aM!/[yL=Bqug.w'RifhFvyDRj.g>vgwyk^9]k^Jv3_@WfbAARkhJw2_[x|JvB_wkoIRoKwkoJRoLd'(Y#<]gm=<9<H|yd'%_X#skDtb3awwqkgNulRkgdB#^',9:p'hJwSaxRmEBwVb8@4=H|qLu+w50&!)@3qs~?pU>Awwn;;Rn=c:Z'ARn<=<qwKvC@!/&~BqqJv6!&]eVb^z^xRge'/a%+^`#Sge}6<4Rn3=]n0Pw2>Rn8Jw0!&>Rn:>Rn6cY#a7+!a&=<wkaNw~h3z_c5Z{=wjh#=]nLKv^D!&)Vyz=bW|swYb<WetcG#T(2wxa@qVx@gD#Y&b^|V5JwG&!5bb|pg/w&RgD@x=kHs=uAvn!a%%/'+RmSRh694Ro`g-vaRmRhHv-]mlxCcS#`&ba~.5cD#Ta)P~=d,#Y(56H{>978H{Dd_#{2^Y%_+qbbb{6g3sERhsbU{?dfa.,`a(Xa<!aiX#(55RiG54RiHcI#T'WiU3RiVNvdwtfcRlKNvdd,#Y&RlHRlExQgf.1*^T'X#Sgf}6Wn4=]hfPrk>Rn7Jw0!&>Rn5>Rn9Lunw?&a2!,5<oq@@wqfdRlJj5Q~=d,#Y(~ARfcOuN]fdDKw;ay(}i!547E}j?cI#T(@5bV}iCbV}hdv(^^Tb?a40,b##Tbo!a*bR!a<b|a/!aKai!aU[yK=]o^g:v>ReGJwPZtK<7Rh+h<~El,Pv#5ReR@awwxjCg,ulRjDJv6&!]j!z?aQeeg>w=Sh<eeJw;!&axEzOg,Qosc!#*:wkeJ]eJ>x'h-u(!%Ro.w~h.zPdNZ(X,Ya![x{;9ReY;wkgxRiF:x?ap#Y&RmUg<s2Rkod]+UY0TZ'!a&A9sw<=bczLNvuw{gqzNhJwSaxRmCKuLay!#&s_Rf-55b^{uJvZa!!c%#(55Ri654wmiu5RiuawLu,vp!+}^%b_}Y9;wkgxba}o>A9:=b^}zKuh=a''!3awRk3c*'!#aHRk6c+Z&Rk5Rk4Jv)&!awRjSawd9*`#0?C2@EzMj8u<uJ5RmbjQrquJu3x,k>uq@_+=ayb^|W~ARkEOuN]k@7dhzV^X/X&a-#zRzSb`zXcJzTT#2WkVKvDBzW!%FzY9;5bbzWjQrquJu3Jw3%!b`zU=ayb^zQd:#X(T-a!6Vyywxh}=b]{Jg=u1RiAdGp~qHtzv!w(wA+a+a;<!aJaYai'anasb(=azRmV:Cbb{MLq2vb!%')RjuRjrRjtRjqx3jnqCw3!%')Rk(Rk+Rk&Rk)Lq2vb!%')Rj{RjxRjzRjwLq2vb!%')RjsRjpRjfRjex3jcqCw3!%')Rk'Rk*RjkRjl9<CbbzfOu4ARhxLq2vb!%')RjyRjvRjhRjgx=joq*uKvb!%')+-Rk.Rk%Rj~Rk-Rk#Rj}x=jdq*uKvb!%')+-Rk,Rk!Rj|RjmRjjRjidAq&qKs@uAv8Aa.'*-a@a&0!aM@a5[y73Dsy3Ds|3Dt):wxgI2sHJwJZt.~Gqxwsf0ikrzt}Rl0Jvy_[xj~HqzKv_A|D!&WfP8axRoVcf,U#k(v]v+ueunaXRf1Ju}'!g8u#Ri=jQw!sCunLprq>!,')~<5qeGzq9F{W=c##%s5au:5aU3CBE|;d4#X(D!a&6Vygx(b;#(=]ed?C2F{N<capoq2r[a&!aPa9,'Pw;5s:@@=I|,55w_h|@@=IzcP~=x'fCqB_2Wl2>aU@@=I|1OuNBc1Z+jTqIsBv=Wlc~Cw`fl2WlZ~AcTa%!Z+jTqIsBv=Wlb~Cw`fh2WlYk+uNqJsBv=WlSg,u3dca3#UXaMYa)TaB-=cM|7T#<bI}l5@B932:aV2G{BOuNBJq:|M!5Ezt=<B=C@a^<B57@2F{v>cB{/T#=ay<bI{3Jv6!a.6BKq0ah&+!5E}HP~Ef{978BaU@@=Iza<7d#.Y#978BaU@@=IzH~AJq0!(@@=IzG978BaU@@=IzFe,aU*Y&^^^bvJb,b:bFad!a,c2Ta>aL.bo6!a#CbTa'T#Re{2Wlh2@G{yg6t~Ro_NvdRfticuRQRllJv3&!x&c|zs@Jw3!%RflwpfkRlpKuL;%(!Re<@G|C2GzdhIvuBwgjAg-u0RjAKQB%!(GzZ@G|5NuuRl7d='T+Y#Vy[g<v~Rm!==G|>JvA!)@wma=]m1ifuaw&RmnLs@vT'!|/+[y,g:v>ReTJw1!#qX=x!eC{bLu+wT&)ZtZauq_~Graci&U#F|89:r_Lupvq!.)&2RlG8RfaC=x!eF{_h?rpWlmd&'!#X|&]k::xJey#`'T|+<E|&2@H|%dE#(^,g;u.RiEg6vjRiC9xCkA{O|zY#g=ucRmXKs0@!&*@G|m@awRknJuh!,3d(}gY}eJvj!%Rm):Jw3!%Rm+Rm-Ls0w(&!a(a#@b[|6cZ#X'7RkxWgAOu4ARn'dH'U#Y*Vz-Wm'CARm}d]*#a%^a*T'aK!a<9bV{PC=p*Jw4!&SgxcbB5r]idw(wBRmF7xFkt#&`(Rm/Rm8E|!JuY_9:Rl5=wrgr2:bbxd@xXfB(a*#T+!.X0X1Ta/a'T&RlDRfL>RlyARl9b[z[>RfZ:RlL:RfRwlg/ARl;9;RlxKv,A/!%7s69<74=BA5ba{-8Bde#`a<XaKYa1,a'P~=wxfB2bZ}}?C972@@=I}r8@55B9;5bb}G978B2@@=aybb}3j3vLv;<Jw3&!>Rfk=ayb^}4~Ad1#`*@@=aybb{w2@>==<bbz]dx+UY#^UaF!a9!bB'Ya1.!ajXa#%olRhD[y=3Dt#Ov5BrHKuMB%!(Rf^Wep~HrJwkiQjKr|~FRg)Ku+D#'!t5~GrF~?rDdV)UY,Z/_7RkuG{<~BrBg,rlsO:235B@bX}|d?a1!#`(6Vyn5@d##Y+jTv|vV~EfIj]uNpn~FRfH7Lq2vb1!a9-978BaU@@=Iz9978BbU}#~AJq0!(@@=Iz8978BaU@@=Iz7~AJQ|}!978BbU}!JvkaK!AdUa21-U#`a+(g/vsRn~Ou!5RPj:rmu9WhOjXuvvNr}:RhAj^v(pyw8unRn[kPr}p|u7vwv]RiSBd;pppzq@qHQa?(b.!a.a`@.|xa(hFv;Wiyj5uuv-7Riw~Cw`fg2WlU978BbU|wOuNBJqG!(P~EfD~CRlQcZ#X,k)u3vWs@u2]ksg;wEx'f@q1_2Wg.j]uNpn~FRfqJv]!15x'h{qG!(@@=IzK~CRl^j6v(us5x4i,#T(2WmY?C2F{1>Kq<aj1!*jTqIsBv=Wld~Cw`fj2Wl[j`v0u*~>RlT=c>Z,k#u3vWs@u2]kq<c1Z+jTqIsBv=Wle~Cw`fn2Wl]dn1#c(a(b^a2!b/bAT(bj!aDa7bu,a_a{c0!2T0g:v>ReD2@G{42@G{5~DpM~<5rc=Bx6i>{RT#RnI@zCx]y]z:2Jv[!zr5Awyk]9]k]dD(Y+X#6Vz.g=wKtgwhaCwgmTWj2Lu,w%_+/[y-B;b^xeg3u3Rj-2@bX{*KrJ<!+'@Wg(g?QRlC@Jv`!%b[zIwsfII}8JQ_@w|kW|=Jv(%!AqcOuNBJvEzh!bYzjLs@wP#(0!oy@>RkdJwMZtc3Dtd@BcG#T'9bWxg2@2Fznd*#Y+;2x'c}w<zizixNgwa#Z'U+!/!a'!a+w~g~z6wcn{Rn}wcnzRn|5Rh%=]nJg5vuRmvNvdRlvcprJu}w*az*a#!%.a.'Bot9qT]kj@Wg'ay2Gzv@Jv`!%b[zEwsfHI}1;ck#Ux`<Cbbx_Lu+w!a&0*!wko*wwo,So,}6Juqxf!E}PigQuyRm`d3(`#8>Rn%:A5B;bZ~%KvhCa!a2!x>k7#Uxb@b{#xaRk7Jw0!)>wwhlShl}6>wwhmShm}6CJvB!.x'hhvj{!!5Bwkhhbaz}x'hivjz~!5Bwkhibaz|xEhTrNu,v-vpD!a%&/)a3a.,%Ro2t[CE{)@3re9b]{%wjo09:rgc:Z&Ro6=<riifuaw&RmoKrNA!%(Ro4>Ro89;Ri`dSaL'UYzxZb)7Rka3xRhT&!,!#^1U}vbaz{>>@=be}yC@:D5bazzKu+A&!}{?ba}y>>@=be}wxBh[t`u~vJvr!%a!a()a,a0a4RoC=]o;Ju(!%RoGRhdwjh`=]oAg>w#Ro?g5vuRo=NvdRl|Ku]C.!&;RoEJvB!%RoORoMBx'h[v+_?w~h`}~5?w~hd~!xKh]oiptu-utv.vp!#%&a30a@a'a+(a/aOp(o~p!RoDJu(!%RoHRhewjha=]oBNvdRl}g>w#Ro@g5vuRo>c[#X']o<CauRoRAd-#Y':RkpauRoQKu]C.!&;RoFJvB!%RoNRoPBx'h]v+_?w~ha}t5?w~he}ue!/UbhYacXaW^Tc&a;b:a-c/#b&aja1(!cL+!bKbt!bmcRc9aIc?8[yW3Dtt94Rg`Jv}!&SiRMzBhEebShEMNuPRe>x7gL#TzuwjirRipc<Z&>on;>z=h-MSh.Mwqczx'a7vj&!>Re4@=ResJt__NuPRi*NuPRi)j]uNr|~FRfzKrJ>_+@Wfy@Wf]2WocKrJ<!+'@Wg%g/QRl@@Jv`!&awRl<wsfFIzgLu(w*!.*&ShBMwvhIRhI9;RhNx1hK'!#Sn]Mx1hK~0!#:2<H~7cNu+w7D*'1ZtW>Rn1~?rOc:Z&Rn2=<rQ<7wjh&=BSnLMc]#X(6Vz)w[b=a!U#9wzgMc3#&(RgMRitRis<x,gKt`ax!&+SioM=BSilMc3#&(RgKRinRimKurB,!&SiQMzBhDebShDM6BJQ!(P~Efx978B2@@=I}WLrJw!!,a*&@G}O@9wkibRid@@x'fKwC!&SlDMSfLMjUv~Q~EfKKv3@a+!(hFv-]mpx/hYZ(C5RiWz<o/MwkhY?So/M@x,gbvfB*&!SgEM:SoeeehFu3:Rgbda(,^TZa)X/7Sg[eb:2RgI~BrMC@wgkc:wwkcRerx3h(uUvK!&*,SnOM4Sh*MArRg;wHRh(x=h;rJvPwI!a4',a'0@Wg&=BSh/Mg>w=Rh=g3w*wwgGRgGcW(X#;Sg}M2Gzk@Jv`!&awRl=wsfGIz`dKZ*T'Y-:RhR7RhQg5u-p`j6v(us5d,#Y+~Awkia?RicOuNBwkibba}Ld6p~tyu_vbAa'a+!a/'a3aEa8a!>Sh,ebJv{!&Sh@ebSaReb9;SgwebNuPRi(NvdRl)NuPRi'hHu^<Rm^Jvv_@Wl(g;u1Si/ebKu'B&!*Sh?eb@Wl'z@aPeb95Si.ebcpputyvjB)!,&a+0a%ShAMWeK@G}C@WfJ9;RhMwvhH9w{ia}ix,hJvRA1(!zAn[MRhHx1hJ~*!#hFv(BSn[MBJQ!(@@=I~'978B2@@=I}2db.Ua<'X}+T#a0XaG2G}E;wkg|wuh!Rh!x,hZu,@)!&So0MVy)C5RiXACJvB!&5RiY5RiZg8w)cG}*T#2@bU}=KsA>(!a.3wkhZba~(x,h^u(A!&(SoCMRhb5Bz=h[eb?w~hb~6x,h_u(A!&(SoDMRhc5Bz=h]eb?w~hc~6e)aA1T#T,^^^c-bMb&blcPaP(a/!0!bA=b5c@a(!bfbrc#2afwmhARnjwchORnp2Wlf3DtsNvdRl-2@wpa<]m0bx(#:awRk2@Jw3!%RfhwpfgRlnKQB%!(G{V@G|'NuuRl6d='T+Y#VyUg<v~Rl~==G|<Jv+'!aYShC}6@B<5?ba~8@Jw3'!g2QRljhLrpWlOd+#Y'g.w'rIg>w*wgj@g-u0Rj@Lu+wT&)ZtUauq]~GrGci&U#F|39:rELrNvj!.%*RhCwunfw~nf~:9;Ri]>wtnhg;wHRnhx3hDs@v~!/+'@Wfr@9RkSNu&Rlo=@<5GzoKs0@_+@Wl+@awRkmJuh!-3d(}pY#qWJvj!%Rm(:Jw3!%Rm,Rm*de&!1U-U#`)Re;@G|.@9Ri82@wjfvRlq=@<5GzpLvOvr!).&2RlF8Rf`C=x!eE{.Jw3_g2QRlkhLrpWlPde(!#U{s,UXa*Ta'[y'g:v>ReS;x0PZ&RnlRnn~HrKJw1}f!=x!eB|2w]aP(#Xa&a*Ta.Ua2a7=]iOd'#Y&Ro&WnWg;u.RiDg6vjRiBNvdRlzhNvj]nYJuW_2Wm3x)kFze{9d])!a.!,Y01!#&aC!a3RndC=ox~BrC@2b^{pg,rlse7x'ksuq!%Rm.E{xidw(wBRmGx9o+)X#wwo-So-}69:Rl4@xSf@a#XZ'X)X,Ta(/ARl8b[xc>RfY:RlI:RfQwlg.ARl:9;Rlwdn'#^XafaQa1X1TaHTa)@b[{zcZ#X'7RkwWg@Ou4ARn&x)kG#{,g7u/RkGdH'U#Y*Vz'Wm&CARm|bx#(A]gUbUzJj9Q~=d,#Y(56H}l978H{U7d,0#U*2>ABb_xZ978BbU{e~AJQ{g!978BbU{hxMh?ad{oUYZ.x1h?{l!#:2<H{mx3n[t{vl!,&a%3Ro(z=iS}6ARnr=Bwsn^wvn`Rnbd`*T}B0!#^X'BG{c9b]{a>>@=be}F?JvS!&BG{d7BG}(Bde#`a1X,Ya@!a'P~=wxf@2bZ}I56B2@@=aybb}08@55B9;5bb}<j3vLv;<Jw3&!>Rfg=ayb^}&OuNBKuLA!)a!P~=x#fD{f2@>==<bbzl?C972@@=Ix^d6rSu,v7w*C(0a)a6#B+a%!sQ[y?3Dt%3[xn~<5rLOu!5p@Ku+D#'!t7~GrP~?rNKvlaya7'!h+v-5qMg=t|cd,U#5AAaa5Abb{S@52B5@a[@52B5Gx[iXueu;d<#`a(!/549C;ag>23ExY5@Dah89b^~689Jv)!~2b[~1Lv'w(%*!a#bX|aPrmawRe]keu7uhv-q6rxu,q`xTo]/a5aU!bNaDXbi!b-!ao!b<bwA!#5@B932:aV2G|:d-)Y#hJrL>RhG<7@C5<H|_=Cau:5aj5@B932:bJ|ng>vIbs)#?C2F|9jPv0w.vISh-MKvUaz(.!9ABbb|[5;5<H|Eg>unwfh;9:4E|YjQsBt|vjx'hYq3!(?C2F|J:2<BaY?C2F|GOu!5x,g|p{ah!-(?C2F|c9:4E|OjXuvvNr}:Rh&i[w*t|cd+U#jJvsu)vsSn~Mkfrmu9p}u7vwv]So!McW#Xa!ax5@A5aY:5;5<H|>kJv~vYrquJu3x4ib#T)2@SmZM?C2F|Bj:rmu9@xPhI(a*a#U#`a3-5Abb|L~@:RhK9:4E|0@52B5G|#C::aY?C2F|-:2<BaY?C2F|.5Jvk!a)javYrquJu3x4ia#T)2@SmYM?C2F|HAxPhH(!a#U#`a*-5Abb|4~@:RhJ9:4E|R@52B5G|F:2<BaY?C2F|Sc^#Xa2j=Qq5CJvB!-g<v{z;hhM?C2F|Zi[vrv{z;hiM?C2F|XKsA>!a)-g<v{z;h[eb?C2F|]i[vrv{z;h]eb?C2F|^iZu.vix,hZq3ah!.(?C2F|QOu!5ShXM:2<BaY?C2F|P",13494,2713,49,25,61);var Ce;(function(e){e[e.VALUE_LENGTH=49152]="VALUE_LENGTH",e[e.FLAG13=8192]="FLAG13",e[e.BRANCH_LENGTH=8064]="BRANCH_LENGTH",e[e.JUMP_TABLE=127]="JUMP_TABLE",e[e.VALUE_MASK=8191]="VALUE_MASK"})(Ce||(Ce={}));var Ie;(function(e){e[e.AMP=38]="AMP",e[e.NUM=35]="NUM",e[e.SEMI=59]="SEMI",e[e.EQUALS=61]="EQUALS",e[e.ZERO=48]="ZERO",e[e.NINE=57]="NINE",e[e.LOWER_A=97]="LOWER_A",e[e.LOWER_X=120]="LOWER_X"})(Ie||(Ie={}));var qr=32,Ac=21,Wf=2097151,Ls=2047,Ec=0;function Vf(e){let n=e>>>Ac;return n===Ls?Ec:n}function Rc(e){return e-Ie.ZERO>>>0<=9}function Jf(e){return(e|qr)-Ie.LOWER_A>>>0<=5}function Tc(e){return(e|qr)-Ie.LOWER_A>>>0<=25}function Zf(e){return e===Ie.EQUALS||Tc(e)||Rc(e)}var wc;(function(e){e[e.EntityStart=0]="EntityStart",e[e.NumericStart=1]="NumericStart",e[e.NumericDecimal=2]="NumericDecimal",e[e.NumericHex=3]="NumericHex",e[e.NamedEntity=4]="NamedEntity"})(wc||(wc={}));var Ps;(function(e){e[e.Legacy=0]="Legacy",e[e.Strict=1]="Strict",e[e.Attribute=2]="Attribute"})(Ps||(Ps={}));function Gf(e,n,t,i){let r=(n&Ce.BRANCH_LENGTH)>>7,o=n&Ce.JUMP_TABLE;if(o){if(r===0)return i===o?t:-1;let l=i-o;if(l>>>0>=r)return-1;let c=e[t+l];return c===0?-1:t+r+c-1&65535}if(r===0)return-1;let s=r+1>>1,a=t+s+r;for(let l=0;l<r;l++){let u=e[t+(l>>1)]>>((l&1)<<3)&255;if(u===i){let d=t+s+l;return a+e[d]&65535}if(u>i)return-1}return-1}function Cc(e,n,t){return t===1?String.fromCharCode(e[n]&Ce.VALUE_MASK):t===2?String.fromCharCode(e[n+1]):String.fromCharCode(e[n+1],e[n+2])}function Xf(e,n,t){let i=n+1,r=0,o=i;if(i<t&&(e.charCodeAt(i)|qr)===Ie.LOWER_X)for(i+=1,o=i;i<t;){let a=e.charCodeAt(i);if(Rc(a))r=r*16+(a-Ie.ZERO);else if(Jf(a))r=r*16+((a|qr)-Ie.LOWER_A+10);else break;i+=1}else for(;i<t;){let a=e.charCodeAt(i)-Ie.ZERO;if(a>>>0>9)break;r=r*10+a,i+=1}if(i===o)return 0;i<t&&e.charCodeAt(i)===Ie.SEMI&&(i+=1),r>1114111&&(r=1114112);let s=i-n;return s>=Ls&&(Ec=s,s=Ls),s<<Ac|r}function Kf(e,n,t){let i=kc,r=e.indexOf("&");if(r<0)return e;let o=e.length,s=0,a="",l=i[0],c=l&Ce.JUMP_TABLE,u=(l&Ce.BRANCH_LENGTH)>>7;do{let d=r+1,f=e.charCodeAt(d),m,p;if(f===Ie.NUM){let y=Xf(e,d,o);m=Vf(y),n&&m>0&&e.charCodeAt(d+m-1)!==Ie.SEMI&&(m=0),p=m===0?"":xc(y&Wf)}else if(Tc(f)){m=0,p="";let y=f-c,v;if(y>>>0<u){let b=i[1+y];v=b===0?-1:u+b&65535}else v=-1;let k=0,D=0,_=v<0?0:i[v],w=d+1;e:for(;w<o;){for(;(_&(Ce.VALUE_LENGTH|Ce.FLAG13))===0&&(_&Ce.JUMP_TABLE)!==0;){let M=_&Ce.JUMP_TABLE,S=(_&Ce.BRANCH_LENGTH)>>7;if(S===0){if(e.charCodeAt(w)!==M)break e;v+=1}else{let H=e.charCodeAt(w)-M;if(H>>>0>=S)break e;let F=i[v+1+H];if(F===0)break e;v=v+S+F&65535}if(_=i[v],w+=1,w>=o)break e}if((_&(Ce.VALUE_LENGTH|Ce.FLAG13))===Ce.FLAG13){let M=(_&Ce.BRANCH_LENGTH)>>7;if(e.charCodeAt(w)!==(_&Ce.JUMP_TABLE))break;w+=1;let S=M-1,H=v+1,F=0;for(;F+1<S;F+=2){let X=i[H];if(e.charCodeAt(w)!==(X&255)||(w+=1,e.charCodeAt(w)!==(X>>8&255)))break e;w+=1,H+=1}if(F<S){if(e.charCodeAt(w)!==(i[H]&255))break;w+=1}v+=1+(M>>1),_=i[v];continue}let b=_>>>14,A=e.charCodeAt(w);if(b!==0){if(A===Ie.SEMI){m=w-d+1,p=b===1?String.fromCharCode(_&Ce.VALUE_MASK):Cc(i,v,b);break}if(!n&&(_&Ce.FLAG13)===0&&(m=w-d,k=v,D=b),b===1)break}let C=Gf(i,_,v+(b||1),A);if(C<0)break;v=C,_=i[v],w+=1}if(p===""){let b=_>>>14;b!==0&&!n&&(_&Ce.FLAG13)===0&&(m=w-d,k=v,D=b),m>0&&(p=Cc(i,k,D))}}else m=0,p="";m===0||t&&f!==Ie.NUM&&e.charCodeAt(d+m-1)!==Ie.SEMI&&d+m<o&&Zf(e.charCodeAt(d+m))?r=d:(s<r&&(a+=e.slice(s,r)),a+=p,r=s=d+m),e.charCodeAt(r)!==Ie.AMP&&(r=e.indexOf("&",r))}while(r>=0);return a+e.slice(s)}function Wr(e){return Kf(e,!0,!1)}var Sc;(function(e){e[e.XML=0]="XML",e[e.HTML=1]="HTML"})(Sc||(Sc={}));var Dc;(function(e){e[e.UTF8=0]="UTF8",e[e.ASCII=1]="ASCII",e[e.Extensive=2]="Extensive",e[e.Attribute=3]="Attribute",e[e.Text=4]="Text"})(Dc||(Dc={}));var Qf=class{constructor(e={}){B(this,"src_Any",Ss.source);B(this,"src_Cc",Ds.source);B(this,"src_Z",Is.source);B(this,"src_P",Li.source);B(this,"src_ZPCc",[this.src_Z,this.src_P,this.src_Cc].join("|"));B(this,"src_ZCc",[this.src_Z,this.src_Cc].join("|"));B(this,"cache",{});B(this,"opts",{maxLength:1e4,urlAuth:!1,schema_names:[]});this.opts={...this.opts,...e}}set(e={}){return this.opts={...this.opts,...e},this.cache={},this}escapeRE(e){return e.replace(/[.?*+^$[\]\\(){}|-]/g,"\\$&")}nestedPairRE(e,n,t=4){let i=this.escapeRE(e),r=this.escapeRE(n),o=`(?:(?!${this.src_ZCc}|${i}|${r}).)`,s=`${i}${o}{0,1000}${r}`;for(let a=2;a<=t;a++)s=`${i}(?:${o}|${s}){0,1000}${r}`;return s}get_text_separators(){var e;return(e=this.cache).text_separators??(e.text_separators=/[><\uff5c]/)}get_pseudo_letter(){var e;return(e=this.cache).src_pseudo_letter??(e.src_pseudo_letter=new RegExp(`(?:(?!${this.get_text_separators().source}|${this.src_ZPCc})(?:${this.src_Any}))`))}get_ipv4_addr(){var e;return(e=this.cache).src_ip4??(e.src_ip4=new RegExp("(?:(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9][0-9]|[0-9])[.]){3}(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9][0-9]|[0-9])"))}get_ipv6_addr(){var t;let e="[0-9A-Fa-f]{1,4}",n=`(?:(?:${e}:${e})|${this.get_ipv4_addr().source})`;return(t=this.cache).src_ip6_addr??(t.src_ip6_addr=new RegExp(`(?:(?:${e}:){6}${n}|::(?:${e}:){5}${n}|(?:${e})?::(?:${e}:){4}${n}|(?:(?:${e}:){0,1}${e})?::(?:${e}:){3}${n}|(?:(?:${e}:){0,2}${e})?::(?:${e}:){2}${n}|(?:(?:${e}:){0,3}${e})?::${e}:${n}|(?:(?:${e}:){0,4}${e})?::${n}|(?:(?:${e}:){0,5}${e})?::${e}|(?:(?:${e}:){0,6}${e})?::)`))}get_ipv6_url_host(){var e;return(e=this.cache).src_ip6_host??(e.src_ip6_host=new RegExp(`\\[${this.get_ipv6_addr().source}\\]`))}get_ipv6_mail_host(){var e;return(e=this.cache).src_ipv6_mail_host??(e.src_ipv6_mail_host=new RegExp(`\\[IPv6:${this.get_ipv6_addr().source}\\]`))}get_auth(){var e;return(e=this.cache).src_auth??(e.src_auth=new RegExp(`(?:(?:(?!${this.src_ZCc}|[@/\\[\\]()]).){1,50}@)?`))}get_port(){var e;return(e=this.cache).src_port??(e.src_port=new RegExp("(?::(?:6(?:[0-4]\\d{3}|5(?:[0-4]\\d{2}|5(?:[0-2]\\d|3[0-5])))|[1-5]?\\d{1,4}))?"))}get_host_terminator(){var e;return(e=this.cache).src_host_terminator??(e.src_host_terminator=new RegExp(`(?=$|${this.get_text_separators().source}|${this.src_ZPCc})(?!${this.opts["---"]?"-(?!--)|":"-|"}_|:\\d|\\.-|\\.(?!$|${this.src_ZPCc}))`))}get_path_terminator(){var e;return(e=this.cache).src_path_terminator??(e.src_path_terminator=new RegExp(`${this.src_ZPCc}|${this.get_text_separators().source}`))}get_path(){var e;return(e=this.cache).src_path??(e.src_path=new RegExp(`(?:[/?#](?:${this.nestedPairRE("[","]")}|${this.nestedPairRE("(",")")}|${this.nestedPairRE("{","}")}|\\"(?:(?!${this.src_ZCc}|["]).){1,100}\\"|\\'(?:(?!${this.src_ZCc}|[']).){1,100}\\'|\\'(?=${this.get_pseudo_letter().source}|[-]|:[a-zA-Z0-9])|\\.{2,20}[:]?[a-zA-Z0-9%/&]|\\.(?!${this.src_ZCc}|[.)]|$)|`+(this.opts["---"]?"\\-(?!--(?:[^-]|$))(?:-{0,19})|":"\\-{1,20}|")+`,(?!${this.src_ZCc}|$)|;(?!${this.src_ZCc}|$)|\\!{1,20}(?!${this.src_ZCc}|[!]|$)|\\?(?!${this.src_ZCc}|[?]|$)|`+this.get_path_extra().source+`[\\\\/:%@#&=_~*]|(?!${this.get_path_terminator().source}).){1,${this.opts.maxLength}}|\\/)?`))}get_mail_name(){var e;return(e=this.cache).src_mail_name??(e.src_mail_name=new RegExp("[-!#$%&'*+/=?^_`{|}~a-zA-Z0-9](?:[-!#$%&'*+/=?^_`{|}~a-zA-Z0-9]|[.](?=[-!#$%&'*+/=?^_`{|}~a-zA-Z0-9])){0,63}"))}get_xn(){var e;return(e=this.cache).src_xn??(e.src_xn=new RegExp("xn--[a-z0-9\\-]{1,59}"))}get_tld(){if(this.cache.tld)return this.cache.tld;let e=[...new Set(this.opts.tlds||[])].sort().reverse().join("|");return this.cache.tld=new RegExp(`${e||"$#none#$"}|${this.get_xn().source}`),this.cache.tld}get_domain_root(){var e;return(e=this.cache).src_domain_root??(e.src_domain_root=new RegExp("(?:"+this.get_xn().source+`|${this.get_pseudo_letter().source}{1,63})`))}get_domain(){var e;return(e=this.cache).src_domain??(e.src_domain=new RegExp(`(?:(?:${this.get_pseudo_letter().source})|(?:${this.get_pseudo_letter().source}(?:-|${this.get_pseudo_letter().source}){0,61}${this.get_pseudo_letter().source}))`))}get_url_host_port(){var e;return(e=this.cache).url_host_port??(e.url_host_port=new RegExp("(?:"+this.get_ipv6_url_host().source+`|(?:(?:(?:${this.get_domain().source})\\.){0,10}${this.get_domain().source}))`+this.get_port().source+this.get_host_terminator().source))}get_fuzzy_url_host(){var e;return(e=this.cache).fuzzy_url_host??(e.fuzzy_url_host=new RegExp(`(?:(?:${this.get_domain().source})\\.){1,10}(?:${this.get_tld().source})`+this.get_host_terminator().source,"i"))}get_mail_host(){var e;return(e=this.cache).src_mail_host??(e.src_mail_host=new RegExp("(?:"+this.get_ipv6_mail_host().source+`|(?:(?:(?:${this.get_domain().source})\\.){0,4}${this.get_domain().source}))`+this.get_host_terminator().source))}get_fuzzy_mail_host(){var e;return(e=this.cache).src_fuzzy_mail_host??(e.src_fuzzy_mail_host=new RegExp("(?:"+this.get_ipv6_mail_host().source+`|(?:(?:(?:${this.get_domain().source})[.]){1,4}${this.get_domain_root().source}))`+this.get_host_terminator().source))}get_path_extra(){var e;return(e=this.cache).src_path_extra??(e.src_path_extra=new RegExp(""))}get_fuzzy_mail_host_search(){var e;return(e=this.cache).mail_fuzzy_host_search??(e.mail_fuzzy_host_search=new RegExp(`@${this.get_fuzzy_mail_host().source}`,"ig"))}get_tld_search(){var e;return(e=this.cache).tld_search??(e.tld_search=new RegExp(`\\.(?:${this.get_tld().source})`+this.get_host_terminator().source,"ig"))}get_fuzzy_ipv4_search(){var e;return(e=this.cache).fuzzy_ipv4_search??(e.fuzzy_ipv4_search=new RegExp(`(?:^|(?![.:/\\-_@])(?:[$+<=>^\`|\uFF5C]|${this.src_ZPCc}))(${this.get_ipv4_addr().source})`+this.get_host_terminator().source,"ig"))}get_fuzzy_link_host_validator(){var e;return(e=this.cache).fuzzy_link_host_validator??(e.fuzzy_link_host_validator=new RegExp(`(?![.:/\\-_@])(?:[$+<=>^\`|\uFF5C]|${this.src_ZPCc})((?![$+<=>^\`|\uFF5C])${this.get_fuzzy_url_host().source})$`,"i"))}get_fuzzy_link_host_at_start_validator(){var e;return(e=this.cache).fuzzy_link_host_at_start_validator??(e.fuzzy_link_host_at_start_validator=new RegExp(`(?:^|(?![.:/\\-_@])(?:[$+<=>^\`|\uFF5C]|${this.src_ZPCc}))((?![$+<=>^\`|\uFF5C])${this.get_fuzzy_url_host().source})$`,"i"))}get_path_validator(){var e;return(e=this.cache).path_validator??(e.path_validator=new RegExp(this.get_path().source,"iy"))}get_http_validator(){var e;return(e=this.cache).http_validator??(e.http_validator=new RegExp("\\/\\/"+(this.opts.urlAuth?this.get_auth().source:"")+this.get_url_host_port().source+this.get_path().source,"iy"))}get_relative_proto_validator(){var e;return(e=this.cache).relative_proto_validator??(e.relative_proto_validator=new RegExp((this.opts.urlAuth?this.get_auth().source:"")+`(?:localhost|${this.get_ipv6_url_host().source}|(?:(?:${this.get_domain().source})[.]){1,10}${this.get_domain_root().source})`+this.get_port().source+this.get_host_terminator().source+this.get_path().source,"iy"))}get_mail_name_validator(){var e;return(e=this.cache).mail_name_validator??(e.mail_name_validator=new RegExp(`(?:^|${this.get_text_separators().source}|"|\\(|${this.src_ZCc})(${this.get_mail_name().source})$`))}get_mailto_validator(){var e;return(e=this.cache).mailto_validator??(e.mailto_validator=new RegExp(`${this.get_mail_name().source}@${this.get_mail_host().source}`,"iy"))}get_schema_names(){var e;return(e=this.cache).schema_names??(e.schema_names=new RegExp((this.opts.schema_names||[]).map(n=>this.escapeRE(n)).join("|")))}get_schema_search(){var e;return(e=this.cache).schema_search??(e.schema_search=new RegExp(`(^|(?!_)(?:[><\uFF5C]|${this.src_ZPCc}))(${this.get_schema_names().source})`,"ig"))}get_schema_at_start(){var e;return(e=this.cache).schema_at_start??(e.schema_at_start=new RegExp(`^${this.get_schema_search().source}`,"i"))}},Os={validate:(e,n,t)=>{let i=t.re.get_http_validator();i.lastIndex=n;let r=i.exec(e);return r?r[0].length:0},normalize:(e,n)=>n.normalize(e)},em={"http:":Os,"https:":Os,"ftp:":Os,"//":{validate:function(e,n,t){if(n>=3&&(e[n-3]===":"||e[n-3]==="/"))return 0;let i=t.re.get_relative_proto_validator();i.lastIndex=n;let r=i.exec(e);return r?r[0].length:0},normalize:(e,n)=>n.normalize(e)},"mailto:":{validate:function(e,n,t){let i=t.re.get_mailto_validator();i.lastIndex=n;let r=i.exec(e);return r?r[0].length:0},normalize:(e,n)=>n.normalize(e)}},tm="a:cdefgilmnoqrstuwxz|b:abdefghijmnorstvwyz|c:acdfghiklmnoruvwxyz|d:ejkmoz|e:cegrstu|f:ijkmor|g:abdefghilmnpqrstuwy|h:kmnrtu|i:delmnoqrst|j:emop|k:eghimnprwyz|l:abcikrstuvy|m:acdeghklmnopqrstuvwxyz|n:acefgilopruz|o:m|p:aefghklmnrstwy|q:a|r:eosuw|s:abcdeghijklmnortuvxyz|t:cdfghjklmnortvwz|u:agksyz|v:aceginu|w:fs|y:et|z:amw",nm="biz|com|edu|gov|net|org|pro|web|xxx|aero|asia|coop|info|museum|name|shop|\u0440\u0444";function im(){let e=nm.split("|");return tm.split("|").forEach(n=>{let t=n.indexOf(":"),i=n.slice(0,t);for(let r of n.slice(t+1))e.push(i+r)}),e}var rm={fuzzyLink:!1,fuzzyEmail:!0,fuzzyIP:!1,"---":!1,tlds:im(),urlAuth:!1,maxLength:1e4},Mc=class{constructor(e,n,t,i){B(this,"schema");B(this,"index");B(this,"lastIndex");B(this,"raw");B(this,"text");B(this,"url");let r=e.slice(t,i);this.schema=n.toLowerCase(),this.index=t,this.lastIndex=i,this.raw=r,this.text=r,this.url=r}},Ic=class{constructor(e={}){B(this,"__opts__");B(this,"__schemas__");B(this,"re");let{rebuilder:n,...t}=e;this.__opts__={...rm,...t},this.__schemas__={...em},this.re=n||new Qf,this.re.set({...this.__opts__,schema_names:Object.keys(this.__schemas__)})}add(e,n=null){if(!n)delete this.__schemas__[e];else{let t={normalize:(i,r)=>r.normalize(i),...n};this.__schemas__[e]=t}return this.re.set({...this.__opts__,schema_names:Object.keys(this.__schemas__)}),this}set(e={}){return this.__opts__={...this.__opts__,...e},this.re.set({...this.__opts__,schema_names:Object.keys(this.__schemas__)}),this}test(e){if(!e.length)return!1;let n,t;for(t=this.re.get_schema_search(),t.lastIndex=0;(n=t.exec(e))!==null;)if(this.testSchemaAt(e,n[2],t.lastIndex))return!0;if(this.__opts__.fuzzyLink&&this.__schemas__["http:"]&&(this.__opts__.fuzzyIP&&(t=this.re.get_fuzzy_ipv4_search(),t.lastIndex=0,t.test(e))||this.findFuzzyLinkHost(e,0)))return!0;if(this.__opts__.fuzzyEmail&&this.__schemas__["mailto:"]&&e.indexOf("@")>=0){let i=this.re.get_fuzzy_mail_host_search(),r=this.re.get_mail_name_validator();for(i.lastIndex=0;(n=i.exec(e))!==null;){let o=e.slice(Math.max(0,n.index-65),n.index);if(r.test(o))return!0}}return!1}findFuzzyLinkHost(e,n){let t=this.re.get_tld_search();t.lastIndex=n;let i;for(;(i=t.exec(e))!==null;){let r=Math.max(0,n-2,i.index-64);r>0&&e.charCodeAt(r)>=56320&&e.charCodeAt(r)<=57343&&e.charCodeAt(r-1)>=55296&&e.charCodeAt(r-1)<=56319&&r--;let o=(r===0?this.re.get_fuzzy_link_host_at_start_validator():this.re.get_fuzzy_link_host_validator()).exec(e.slice(r,t.lastIndex));if(!o)continue;let s=t.lastIndex-o[1].length;if(!(s<n)){if(this.__opts__["---"]&&e[t.lastIndex]==="-"){let a=this.re.get_fuzzy_url_host().exec(e.slice(s));if(a&&a[0].length>o[1].length)continue}return{schema:"",index:s,lastIndex:t.lastIndex}}}}testSchemaAt(e,n,t){return this.__schemas__[n.toLowerCase()]?this.__schemas__[n.toLowerCase()].validate(e.slice(0,t+this.__opts__.maxLength),t,this):0}match(e){let n=[],t=this.re.get_schema_search(),i,r,o,s,a,l,c,u,d=!1,f=!this.__opts__.fuzzyLink||!this.__schemas__["http:"],m=f||!this.__opts__.fuzzyIP,p=!1,y=0;if(!e.length)return null;for(t.lastIndex=0,m||(i=this.re.get_fuzzy_ipv4_search(),i.lastIndex=0),this.__opts__.fuzzyEmail&&this.__schemas__["mailto:"]&&(r=this.re.get_fuzzy_mail_host_search(),r.lastIndex=0,o=this.re.get_mail_name_validator());;){let v=Math.max(y-1,0);if(r&&o&&!p&&(!c||c.index<y))for(r.lastIndex<v&&(r.lastIndex=v);;){let b=r.exec(e);if(!b){p=!0,c=void 0;break}let A=o.exec(e.slice(Math.max(0,b.index-65),b.index));if(A){if(c={schema:"mailto:",index:b.index-A[1].length,lastIndex:b.index+b[0].length},c.index>=y)break;r.lastIndex<v&&(r.lastIndex=v)}}if((!f||!m)&&(!l||l.index<y)){if(!f&&(!s||s.index<y)&&(s=this.findFuzzyLinkHost(e,y),s||(f=!0)),i&&!m&&(!a||a.index<y))for(i.lastIndex<y-2&&(i.lastIndex=y-2);;){let b=i.exec(e);if(!b){m=!0,a=void 0;break}if(a={schema:"",index:i.lastIndex-b[1].length,lastIndex:i.lastIndex},a.index>=y)break}l=s,a&&(!l||a.index<=l.index)&&(l=a)}let k=c;(!k||l&&l.index<k.index)&&(k=l);let D;if(!d)for(;;){if(!u){t.lastIndex<v&&(t.lastIndex=v);let C=t.exec(e);if(!C){d=!0;break}u={schema:C[2],index:C.index+C[1].length,lastIndex:C.index+C[0].length}}if(u.index<y){u=void 0;continue}if(k&&u.index>k.index)break;let b=u;u=void 0;let A=this.testSchemaAt(e,b.schema,b.lastIndex);if(A){D={schema:b.schema,index:b.index,lastIndex:b.lastIndex+A};break}}let _=D;if((!_||c&&(c.index<_.index||c.index===_.index&&c.lastIndex>_.lastIndex))&&(_=c),l&&(!_||l.index<=_.index)){let b=this.re.get_path_validator();b.lastIndex=l.lastIndex;let A=b.exec(e);l={schema:"",index:l.index,lastIndex:A?b.lastIndex:l.lastIndex}}if((!_||l&&(l.index<_.index||l.index===_.index&&l.lastIndex>_.lastIndex))&&(_=l),!_)break;_===c?c=void 0:_===l&&(l=void 0);let w=new Mc(e,_.schema,_.index,_.lastIndex);w.schema?this.__schemas__[w.schema].normalize(w,this):this.normalize(w),n.push(w),y=_.lastIndex}return n.length?n:null}matchAtStart(e){if(!e.length)return null;let n=this.re.get_schema_at_start().exec(e);if(!n)return null;let t=this.testSchemaAt(e,n[2],n[0].length);if(!t)return null;let i=new Mc(e,n[2],n.index+n[1].length,n.index+n[0].length+t);return this.__schemas__[i.schema].normalize(i,this),i}tlds(e,n=!1){return e=Array.isArray(e)?e:[e],n?this.__opts__.tlds=this.__opts__.tlds.concat(e):this.__opts__.tlds=e,this.re.set({...this.__opts__,schema_names:Object.keys(this.__schemas__)}),this}normalize(e){e.schema||(e.url=`http://${e.url}`),e.schema==="mailto:"&&!/^mailto:/i.test(e.url)&&(e.url=`mailto:${e.url}`)}};var om=/^xn--/,sm=/[^\0-\x7F]/,am=/[\x2E\u3002\uFF0E\uFF61]/g,lm={overflow:"Overflow: input needs wider integers to process","not-basic":"Illegal input >= 0x80 (not a basic code point)","invalid-input":"Invalid input"},Ns=35,pt=Math.floor,$s=String.fromCharCode;function jt(e){throw new RangeError(lm[e])}function cm(e,n){let t=[],i=e.length;for(;i--;)t[i]=n(e[i]);return t}function Lc(e,n){let t=e.split("@"),i="";t.length>1&&(i=t[0]+"@",e=t[1]),e=e.replace(am,".");let r=e.split("."),o=cm(r,n).join(".");return i+o}function Pc(e){let n=[],t=0,i=e.length;for(;t<i;){let r=e.charCodeAt(t++);if(r>=55296&&r<=56319&&t<i){let o=e.charCodeAt(t++);(o&64512)==56320?n.push(((r&1023)<<10)+(o&1023)+65536):(n.push(r),t--)}else n.push(r)}return n}var um=e=>String.fromCodePoint(...e),hm=function(e){return e>=48&&e<58?26+(e-48):e>=65&&e<91?e-65:e>=97&&e<123?e-97:36},Fc=function(e,n){return e+22+75*(e<26)-((n!=0)<<5)},Oc=function(e,n,t){let i=0;for(e=t?pt(e/700):e>>1,e+=pt(e/n);e>Ns*26>>1;i+=36)e=pt(e/Ns);return pt(i+(Ns+1)*e/(e+38))},Nc=function(e){let n=[],t=e.length,i=0,r=128,o=72,s=e.lastIndexOf("-");s<0&&(s=0);for(let a=0;a<s;++a)e.charCodeAt(a)>=128&&jt("not-basic"),n.push(e.charCodeAt(a));for(let a=s>0?s+1:0;a<t;){let l=i;for(let u=1,d=36;;d+=36){a>=t&&jt("invalid-input");let f=hm(e.charCodeAt(a++));f>=36&&jt("invalid-input"),f>pt((2147483647-i)/u)&&jt("overflow"),i+=f*u;let m=d<=o?1:d>=o+26?26:d-o;if(f<m)break;let p=36-m;u>pt(2147483647/p)&&jt("overflow"),u*=p}let c=n.length+1;o=Oc(i-l,c,l==0),pt(i/c)>2147483647-r&&jt("overflow"),r+=pt(i/c),i%=c,n.splice(i++,0,r)}return String.fromCodePoint(...n)},$c=function(e){let n=[];e=Pc(e);let t=e.length,i=128,r=0,o=72;for(let l of e)l<128&&n.push($s(l));let s=n.length,a=s;for(s&&n.push("-");a<t;){let l=2147483647;for(let u of e)u>=i&&u<l&&(l=u);let c=a+1;l-i>pt((2147483647-r)/c)&&jt("overflow"),r+=(l-i)*c,i=l;for(let u of e)if(u<i&&++r>2147483647&&jt("overflow"),u===i){let d=r;for(let f=36;;f+=36){let m=f<=o?1:f>=o+26?26:f-o;if(d<m)break;let p=d-m,y=36-m;n.push($s(Fc(m+p%y,0))),d=pt(p/y)}n.push($s(Fc(d,0))),o=Oc(r,c,a===s),r=0,++a}++r,++i}return n.join("")},dm=function(e){return Lc(e,function(n){return om.test(n)?Nc(n.slice(4).toLowerCase()):n})},pm=function(e){return Lc(e,function(n){return sm.test(n)?"xn--"+$c(n):n})},fm={version:"2.3.1",ucs2:{decode:Pc,encode:um},decode:Nc,encode:$c,toASCII:pm,toUnicode:dm};var zs=fm;var zc=Object.defineProperty,Yc=(e,n)=>{let t=Object.setPrototypeOf({},null);for(var i in e)zc(t,i,{get:e[i],enumerable:!0});return n&1||zc(t,Symbol.toStringTag,{value:"Module"}),n&2?t:Object.preventExtensions(t)},mm=Yc({arrayReplaceAt:()=>gm,asciiTrim:()=>Ui,callable:()=>Qc,escapeHtml:()=>Ut,escapeRE:()=>Em,fromCodePoint:()=>Ni,isMdAsciiPunct:()=>Gr,isPunctChar:()=>tu,isPunctCharCode:()=>zi,isSpace:()=>fe,isValidEntityCode:()=>Ws,isWhiteSpace:()=>$i,lib:()=>Rm,normalizeReference:()=>Xr,unescapeAll:()=>Un,unescapeMd:()=>xm});function Qc(e){let n=function(...t){return Reflect.construct(e,t,new.target&&new.target!==n?new.target:e)};return Object.defineProperty(n,"name",{value:e.name}),Object.setPrototypeOf(n,e),n.prototype=e.prototype,n}function gm(e,n,t){return[].concat(e.slice(0,n),t,e.slice(n+1))}function Ws(e){return!(e>=55296&&e<=57343||e>=64976&&e<=65007||(e&65535)===65535||(e&65535)===65534||e>=0&&e<=8||e===11||e>=14&&e<=31||e>=127&&e<=159||e>1114111)}function Ni(e){if(e>65535){e-=65536;let n=55296+(e>>10),t=56320+(e&1023);return String.fromCharCode(n,t)}return String.fromCharCode(e)}var eu=/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g,_m=new RegExp(`${eu.source}|${/&([a-z#][a-z0-9]{1,31});/gi.source}`,"gi"),vm=/^#((?:x[a-f0-9]{1,8}|[0-9]{1,8}))$/i;function bm(e,n){if(n.charCodeAt(0)===35&&vm.test(n)){let i=n[1].toLowerCase()==="x"?parseInt(n.slice(2),16):parseInt(n.slice(1),10);return Ws(i)?Ni(i):e}let t=Wr(e);return t!==e?t:e}function xm(e){return e.indexOf("\\")<0?e:e.replace(eu,"$1")}function Un(e){return e.indexOf("\\")<0&&e.indexOf("&")<0?e:e.replace(_m,function(n,t,i){return t||bm(n,i)})}var ym=/[&<>"]/,km=/[&<>"]/g,wm={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"};function Cm(e){return wm[e]}function Ut(e){return ym.test(e)?e.replace(km,Cm):e}var Am=/[.?*+^$[\]\\(){}|-]/g;function Em(e){return e.replace(Am,"\\$&")}function fe(e){switch(e){case 9:case 32:return!0}return!1}function $i(e){if(e>=8192&&e<=8202)return!0;switch(e){case 9:case 10:case 11:case 12:case 13:case 32:case 160:case 5760:case 8239:case 8287:case 12288:return!0}return!1}function tu(e){return Li.test(e)||Ms.test(e)}function zi(e){return e<128?Gr(e):tu(Ni(e))}function Gr(e){switch(e){case 33:case 34:case 35:case 36:case 37:case 38:case 39:case 40:case 41:case 42:case 43:case 44:case 45:case 46:case 47:case 58:case 59:case 60:case 61:case 62:case 63:case 64:case 91:case 92:case 93:case 94:case 95:case 96:case 123:case 124:case 125:case 126:return!0;default:return!1}}function Xr(e){return e=Ui(e).replace(/[ \t\n\r]+/g," "),e.toLowerCase().toUpperCase()}function Bc(e){return e===32||e===9||e===10||e===13}function Ui(e){let n=0;for(;n<e.length&&Bc(e.charCodeAt(n));n++);let t=e.length-1;for(;t>=n&&Bc(e.charCodeAt(t));t--);return e.slice(n,t+1)}var Rm={mdurl:Ts,ucmicro:Fs};function Tm(e,n,t){var i,r;let o=t?(i=e.linkLabelEnds)!==null&&i!==void 0?i:e.linkLabelEnds=new Map:(r=e.imageLabelEnds)!==null&&r!==void 0?r:e.imageLabelEnds=new Map,s=e.posMax,a=o.get(n);if(a!==void 0)return a<s?a:-1;let l=e.pos,c=-1,u=1;for(e.pos=n+1;e.pos<s;){var d;let f=e.src.charCodeAt(e.pos);if(f===93&&(u--,u===0)){c=e.pos;break}let m=e.pos;if(e.md.inline.skipToken(e),f!==91)continue;if(e.pos!==m+1){if(t)break;continue}let p=o.get(m);if(p===-1)break;let y=p??((d=e.linkLabelEnds)===null||d===void 0?void 0:d.get(m));y!==void 0&&y>=0&&(e.pos=y),u++}return e.pos=l,(c>=0||s===e.src.length)&&o.set(n,c),c}function Sm(e,n,t){let i,r=n,o={ok:!1,pos:0,str:""};if(e.charCodeAt(r)===60){for(r++;r<t;){if(i=e.charCodeAt(r),i===10||i===60)return o;if(i===62)return o.pos=r+1,o.str=Un(e.slice(n+1,r)),o.ok=!0,o;if(i===92&&r+1<t&&Gr(e.charCodeAt(r+1))){r+=2;continue}r++}return o}let s=0;for(;r<t&&(i=e.charCodeAt(r),!(i===32||i<32||i===127));){if(i===92&&r+1<t&&Gr(e.charCodeAt(r+1))){r+=2;continue}if(i===40&&(s++,s>32))return o;if(i===41){if(s===0)break;s--}r++}return n===r||s!==0||(o.str=Un(e.slice(n,r)),o.pos=r,o.ok=!0),o}function Dm(e,n,t,i){let r,o=n,s={ok:!1,can_continue:!1,pos:0,str:"",marker:0};if(i)s.str=i.str,s.marker=i.marker;else{if(o>=t)return s;let a=e.charCodeAt(o);if(a!==34&&a!==39&&a!==40)return s;n++,o++,a===40&&(a=41),s.marker=a}for(;o<t;){if(r=e.charCodeAt(o),r===s.marker)return s.pos=o+1,s.str+=Un(e.slice(n,o)),s.ok=!0,s;if(r===40&&s.marker===41)return s;r===92&&o+1<t&&o++,o++}return s.can_continue=!0,s.str+=Un(e.slice(n,o)),s}var Mm=Yc({parseLinkDestination:()=>Sm,parseLinkLabel:()=>Tm,parseLinkTitle:()=>Dm}),pn=class{constructor(e,n,t){this.map=null,this.level=0,this.children=null,this.content="",this.markup="",this.info="",this.block=!1,this.hidden=!1,this.type=e,this.tag=n,this.attrs=null,this.nesting=t,this.meta=null}attrIndex(e){if(!this.attrs)return-1;let n=this.attrs;for(let t=0,i=n.length;t<i;t++)if(n[t][0]===e)return t;return-1}attrPush(e){this.attrs?this.attrs.push(e):this.attrs=[e]}attrSet(e,n){let t=this.attrIndex(e),i=[e,n];t<0?this.attrPush(i):this.attrs[t]=i}attrGet(e){let n=this.attrIndex(e),t=null;return n>=0&&(t=this.attrs[n][1]),t}attrJoin(e,n){let t=this.attrIndex(e);t<0?this.attrPush([e,n]):this.attrs[t][1]=`${this.attrs[t][1]} ${n}`}};function Bi(e){"@babel/helpers - typeof";return Bi=typeof Symbol=="function"&&typeof Symbol.iterator=="symbol"?function(n){return typeof n}:function(n){return n&&typeof Symbol=="function"&&n.constructor===Symbol&&n!==Symbol.prototype?"symbol":typeof n},Bi(e)}function Im(e,n){if(Bi(e)!="object"||!e)return e;var t;if(typeof Symbol<"u"&&(t=e[Symbol.toPrimitive])!==void 0){var i=t.call(e,n||"default");if(Bi(i)!="object")return i;throw new TypeError("@@toPrimitive must return a primitive value.")}return(n==="string"?String:Number)(e)}function Fm(e){var n=Im(e,"string");return Bi(n)=="symbol"?n:n+""}function $(e,n,t){return(n=Fm(n))in e?Object.defineProperty(e,n,{value:t,enumerable:!0,configurable:!0,writable:!0}):e[n]=t,e}var ji=class{constructor(){$(this,"__rules__",[]),$(this,"__cache__",null)}__find__(e){for(let n=0;n<this.__rules__.length;n++)if(this.__rules__[n].name===e)return n;return-1}__compile__(){let e=new Set;this.__rules__.forEach(n=>{n.enabled&&n.alt.forEach(t=>{t&&e.add(t)})}),this.__cache__=Object.create(null),this.__cache__[""]=[],this.__rules__.forEach(n=>{n.enabled&&this.__cache__[""].push(n.fn)}),e.forEach(n=>{this.__cache__[n]=[],this.__rules__.forEach(t=>{t.enabled&&t.alt.indexOf(n)>=0&&this.__cache__[n].push(t.fn)})})}at(e,n,t={}){let i=this.__find__(e);if(i===-1)throw new Error(`Parser rule not found: ${e}`);this.__rules__[i].fn=n,this.__rules__[i].alt=t.alt||[],this.__cache__=null}before(e,n,t,i={}){let r=this.__find__(e);if(r===-1)throw new Error(`Parser rule not found: ${e}`);this.__rules__.splice(r,0,{name:n,enabled:!0,fn:t,alt:i.alt||[]}),this.__cache__=null}after(e,n,t,i={}){let r=this.__find__(e);if(r===-1)throw new Error(`Parser rule not found: ${e}`);this.__rules__.splice(r+1,0,{name:n,enabled:!0,fn:t,alt:i.alt||[]}),this.__cache__=null}push(e,n,t={}){this.__rules__.push({name:e,enabled:!0,fn:n,alt:t.alt||[]}),this.__cache__=null}enable(e,n=!1){Array.isArray(e)||(e=[e]);let t=[];return e.forEach(i=>{let r=this.__find__(i);if(r<0){if(n)return;throw new Error(`Rules manager: invalid rule name ${i}`)}this.__rules__[r].enabled=!0,t.push(i)}),this.__cache__=null,t}enableOnly(e,n=!1){Array.isArray(e)||(e=[e]),this.__rules__.forEach(t=>{t.enabled=!1}),this.enable(e,n)}disable(e,n=!1){Array.isArray(e)||(e=[e]);let t=[];return e.forEach(i=>{let r=this.__find__(i);if(r<0){if(n)return;throw new Error(`Rules manager: invalid rule name ${i}`)}this.__rules__[r].enabled=!1,t.push(i)}),this.__cache__=null,t}getRules(e){return this.__cache__||this.__compile__(),this.__cache__[e]||[]}},ft={};ft.code_inline=function(e,n,t,i,r){let o=e[n];return`<code${r.renderAttrs(o)}>${Ut(o.content)}</code>`};ft.code_block=function(e,n,t,i,r){let o=e[n];return`<pre${r.renderAttrs(o)}><code>${Ut(e[n].content)}</code></pre>
`};ft.fence=function(e,n,t,i,r){let o=e[n],s=o.info?Un(o.info).trim():"",a="",l="";if(s){let u=s.split(/(\s+)/g);a=u[0],l=u.slice(2).join("")}let c;if(t.highlight?c=t.highlight(o.content,a,l)||Ut(o.content):c=Ut(o.content),c.indexOf("<pre")===0)return c+`
`;if(s){let u=o.attrIndex("class"),d=o.attrs?o.attrs.slice():[];u<0?d.push(["class",`${t.langPrefix}${a}`]):(d[u]=[d[u][0],d[u][1]],d[u][1]+=` ${t.langPrefix}${a}`);let f={attrs:d};return`<pre><code${r.renderAttrs(f)}>${c}</code></pre>
`}return`<pre><code${r.renderAttrs(o)}>${c}</code></pre>
`};ft.image=function(e,n,t,i,r){let o=e[n];return o.attrs[o.attrIndex("alt")][1]=r.renderInlineAsText(o.children,t,i),r.renderToken(e,n,t)};ft.hardbreak=function(e,n,t){return t.xhtmlOut?`<br />
`:`<br>
`};ft.softbreak=function(e,n,t){return t.breaks?t.xhtmlOut?`<br />
`:`<br>
`:`
`};ft.text=function(e,n){return Ut(e[n].content)};ft.html_block=function(e,n){return e[n].content};ft.html_inline=function(e,n){return e[n].content};var nu=class{constructor(){$(this,"rules",Object.assign({},ft))}renderAttrs(e){let n,t,i;if(!e.attrs)return"";for(i="",n=0,t=e.attrs.length;n<t;n++)i+=` ${Ut(e.attrs[n][0])}="${Ut(String(e.attrs[n][1]))}"`;return i}renderToken(e,n,t){let i=e[n],r="";if(i.hidden)return"";let o=n-1;for(;o>=0&&e[o].hidden&&e[o].nesting===0;)o--;i.block&&i.nesting!==-1&&o>=0&&e[o].hidden&&e[o].nesting===-1&&(r+=`
`),r+=(i.nesting===-1?"</":"<")+i.tag,r+=this.renderAttrs(i),i.nesting===0&&t.xhtmlOut&&(r+=" /");let s=!1;if(i.block&&(s=!0,i.nesting===1)){let a=n+1;for(;a<e.length&&e[a].hidden&&e[a].nesting===0;)a++;if(a<e.length){let l=e[a];(l.type==="inline"||l.hidden||l.nesting===-1&&l.tag===i.tag)&&(s=!1)}}return r+=s?`>
`:">",r}renderInline(e,n,t){let i="",r=this.rules;for(let o=0,s=e.length;o<s;o++){let a=e[o].type;typeof r[a]<"u"?i+=r[a](e,o,n,t,this):i+=this.renderToken(e,o,n)}return i}renderInlineAsText(e,n,t){let i="";for(let r=0,o=e.length;r<o;r++)switch(e[r].type){case"text":case"code_inline":i+=e[r].content;break;case"image":i+=this.renderInlineAsText(e[r].children,n,t);break;case"html_inline":case"html_block":i+=e[r].content;break;case"softbreak":case"hardbreak":i+=`
`}return i}render(e,n,t){let i="",r=this.rules;for(let o=0,s=e.length;o<s;o++){let a=e[o].type;a==="inline"?i+=this.renderInline(e[o].children,n,t):typeof r[a]<"u"?i+=r[a](e,o,n,t,this):i+=this.renderToken(e,o,n)}return i}},iu=class{constructor(e,n,t){$(this,"tokens",[]),$(this,"inlineMode",!1),$(this,"Token",pn),this.src=e,this.env=t,this.md=n}},Lm=/\r\n?/g,Pm=/\0/g;function Om(e){let n=e.src;n.indexOf("\r")>=0&&(n=n.replace(Lm,`
`)),n.indexOf("\0")>=0&&(n=n.replace(Pm,"\uFFFD")),e.src=n}function Nm(e){let n;e.inlineMode?(n=new e.Token("inline","",0),n.content=e.src,n.map=[0,1],n.children=[],e.tokens.push(n)):e.md.block.parse(e.src,e.md,e.env,e.tokens)}function $m(e){let n=e.tokens,t=0;for(let i=0;i<n.length;i++)n[i].type!=="reference_definition"&&(i!==t&&(n[t]=n[i]),t++);n.length!==t&&(n.length=t)}function zm(e){var n;let t=e.tokens;!((n=e.env)===null||n===void 0)&&n.references&&(e.env.referenceBudget=Math.max(1e5,e.src.length));for(let i=0,r=t.length;i<r;i++){let o=t[i];o.type==="inline"&&e.md.inline.parse(o.content,e.md,e.env,o.children)}}function Bm(e){return/^<a[>\s]/i.test(e)}function jm(e){return/^<\/a\s*>/i.test(e)}function Um(e){let n=e.tokens;if(e.md.options.linkify)for(let t=0,i=n.length;t<i;t++){if(n[t].type!=="inline"||!e.md.linkify.test(n[t].content))continue;let r=n[t].children,o=[],s=0;for(let a=r.length-1;a>=0;a--){let l=r[a];if(l.type==="link_close"){for(a--;r[a].level!==l.level&&r[a].type!=="link_open";)a--;continue}if(l.type==="html_inline"&&(Bm(l.content)&&s>0&&s--,jm(l.content)&&s++),!(s>0)&&l.type==="text"&&e.md.linkify.test(l.content)){let c=l.content,u=e.md.linkify.match(c),d=[],f=l.level,m=0;u.length>0&&u[0].index===0&&a>0&&r[a-1].type==="text_special"&&(u=u.slice(1));for(let p=0;p<u.length;p++){let y=u[p].url,v=e.md.normalizeLink(y);if(!e.md.validateLink(v))continue;let k=u[p].text;u[p].schema?u[p].schema==="mailto:"&&!/^mailto:/i.test(k)?k=e.md.normalizeLinkText(`mailto:${k}`).replace(/^mailto:/,""):k=e.md.normalizeLinkText(k):k=e.md.normalizeLinkText(`http://${k}`).replace(/^http:\/\//,"");let D=u[p].index;if(D>m){let A=new e.Token("text","",0);A.content=c.slice(m,D),A.level=f,d.push(A)}let _=new e.Token("link_open","a",1);_.attrs=[["href",v]],_.level=f++,_.markup="linkify",_.info="auto",d.push(_);let w=new e.Token("text","",0);w.content=k,w.level=f,d.push(w);let b=new e.Token("link_close","a",-1);b.level=--f,b.markup="linkify",b.info="auto",d.push(b),m=u[p].lastIndex}if(m<c.length){let p=new e.Token("text","",0);p.content=c.slice(m),p.level=f,d.push(p)}o.push({index:a,nodes:d})}}if(o.length>0){let a=r.length;for(let d of o)a+=d.nodes.length-1;let l=new Array(a),c=0,u=0;o.reverse();for(let d=0;d<r.length;d++){let f=o[c];if(f?.index===d){for(let m of f.nodes)l[u++]=m;c++}else l[u++]=r[d]}n[t].children=l}}}var ru=/\+-|\.\.|\?\?\?\?|!!!!|,,|--/,Hm=/\((c|tm|r)\)/i,qm=/\((c|tm|r)\)/gi,Wm={c:"\xA9",r:"\xAE",tm:"\u2122"};function Vm(e,n){return Wm[n.toLowerCase()]}function Jm(e){let n=0;for(let t=e.length-1;t>=0;t--){let i=e[t];i.type==="text"&&!n&&(i.content=i.content.replace(qm,Vm)),i.type==="link_open"&&i.info==="auto"&&n--,i.type==="link_close"&&i.info==="auto"&&n++}}function Zm(e){let n=0;for(let t=e.length-1;t>=0;t--){let i=e[t];i.type==="text"&&!n&&ru.test(i.content)&&(i.content=i.content.replace(/\+-/g,"\xB1").replace(/\.{2,}/g,"\u2026").replace(/([?!])…/g,"$1..").replace(/([?!]){4,}/g,"$1$1$1").replace(/,{2,}/g,",").replace(/(^|[^-])---(?=[^-]|$)/gm,"$1\u2014").replace(/(^|\s)--(?=\s|$)/gm,"$1\u2013").replace(/(^|[^-\s])--(?=[^-\s]|$)/gm,"$1\u2013")),i.type==="link_open"&&i.info==="auto"&&n--,i.type==="link_close"&&i.info==="auto"&&n++}}function Gm(e){let n;if(e.md.options.typographer)for(n=e.tokens.length-1;n>=0;n--)e.tokens[n].type==="inline"&&(Hm.test(e.tokens[n].content)&&Jm(e.tokens[n].children),ru.test(e.tokens[n].content)&&Zm(e.tokens[n].children))}var Xm=/['"]/,jc=/['"]/g,Uc="\u2019",Km=1e3;function Hc(e,n,t){for(;e.length>t;){let i=e.pop();i.isSingleQuote?n.single=i.prevSameQuoteIdx:n.double=i.prevSameQuoteIdx}}function Vr(e,n,t,i){e[n]||(e[n]=[]),e[n].push({pos:t,ch:i})}function Ym(e,n){let t="",i=0;n.sort((r,o)=>r.pos-o.pos);for(let r=0;r<n.length;r++){let o=n[r];t+=e.slice(i,o.pos)+o.ch,i=o.pos+1}return t+e.slice(i)}function Qm(e,n){let t,i=[],r={single:-1,double:-1},o={};for(let s=0;s<e.length;s++){let a=e[s],l=e[s].level;for(t=i.length-1;t>=0&&!(i[t].level<=l);t--);if(Hc(i,r,t+1),a.type!=="text")continue;let c=a.content,u=0,d=c.length;e:for(;u<d;){jc.lastIndex=u;let f=jc.exec(c);if(!f)break;let m=!0,p=!0;u=f.index+1;let y=f[0]==="'",v=32;if(f.index-1>=0)v=c.charCodeAt(f.index-1);else for(t=s-1;t>=0&&!(e[t].type==="softbreak"||e[t].type==="hardbreak");t--)if(e[t].content){v=e[t].content.charCodeAt(e[t].content.length-1);break}let k=32;if(u<d)k=c.charCodeAt(u);else for(t=s+1;t<e.length&&!(e[t].type==="softbreak"||e[t].type==="hardbreak");t++)if(e[t].content){k=e[t].content.charCodeAt(0);break}let D=zi(v),_=zi(k),w=$i(v),b=$i(k);if(b?m=!1:_&&(w||D||(m=!1)),w?p=!1:D&&(b||_||(p=!1)),k===34&&f[0]==='"'&&v>=48&&v<=57&&(p=m=!1),m&&p&&(m=D,p=_),!m&&!p){y&&Vr(o,s,f.index,Uc);continue}if(p&&(t=y?r.single:r.double,t>=0&&i[t].level===l)){let A=i[t],C,M;y?(C=n.md.options.quotes[2],M=n.md.options.quotes[3]):(C=n.md.options.quotes[0],M=n.md.options.quotes[1]),Vr(o,s,f.index,M),Vr(o,A.tokenIdx,A.contentPos,C),Hc(i,r,t);continue e}if(m){if(i.length>=Km)return;i.push({tokenIdx:s,contentPos:f.index,isSingleQuote:y,level:l,prevSameQuoteIdx:y?r.single:r.double}),y?r.single=i.length-1:r.double=i.length-1}else p&&y&&Vr(o,s,f.index,Uc)}}Object.keys(o).forEach(function(s){let a=Number(s);e[a].content=Ym(e[a].content,o[s])})}function eg(e){if(e.md.options.typographer)for(let n=e.tokens.length-1;n>=0;n--)e.tokens[n].type!=="inline"||!Xm.test(e.tokens[n].content)||Qm(e.tokens[n].children,e)}function tg(e){let n,t,i=e.length;for(n=0;n<i;n++)e[n].type==="text_special"&&(e[n].type="text");for(n=t=0;n<i;n++)e[n].type==="text"&&n+1<i&&e[n+1].type==="text"?e[n+1].content=e[n].content+e[n+1].content:(n!==t&&(e[t]=e[n]),t++);n!==t&&(e.length=t)}function ng(e){let n,t,i=e.tokens,r=i.length;for(let o=0;o<r;o++){if(i[o].type!=="inline")continue;let s=i[o].children,a=s.length;for(n=0;n<a;n++)s[n].type==="text_special"&&(s[n].type="text"),s[n].children&&tg(s[n].children);for(n=t=0;n<a;n++)s[n].type==="text"&&n+1<a&&s[n+1].type==="text"?s[n+1].content=s[n].content+s[n+1].content:(n!==t&&(s[t]=s[n]),t++);n!==t&&(s.length=t)}}var Bs=[["normalize",Om],["block",Nm],["strip_references",$m],["inline",zm],["linkify",Um],["replacements",Gm],["smartquotes",eg],["text_join",ng]],ou=class{constructor(){$(this,"ruler",new ji),$(this,"State",iu);for(let e=0;e<Bs.length;e++)this.ruler.push(Bs[e][0],Bs[e][1])}process(e){let n=this.ruler.getRules("");for(let t=0,i=n.length;t<i;t++)n[t](e)}},su=class{constructor(e,n,t,i){$(this,"bMarks",[]),$(this,"eMarks",[]),$(this,"tShift",[]),$(this,"sCount",[]),$(this,"bsCount",[]),$(this,"blkIndent",0),$(this,"line",0),$(this,"lineMax",0),$(this,"tight",!1),$(this,"listIndent",-1),$(this,"afterReference",!1),$(this,"parentType","root"),$(this,"level",0),$(this,"Token",pn),this.src=e,this.md=n,this.env=t,this.tokens=i;let r=this.src;for(let o=0,s=0,a=0,l=0,c=r.length,u=!1;s<c;s++){let d=r.charCodeAt(s);if(!u)if(fe(d)){a++,d===9?l+=4-l%4:l++;continue}else u=!0;(d===10||s===c-1)&&(d!==10&&s++,this.bMarks.push(o),this.eMarks.push(s),this.tShift.push(a),this.sCount.push(l),this.bsCount.push(0),u=!1,a=0,l=0,o=s+1)}this.bMarks.push(r.length),this.eMarks.push(r.length),this.tShift.push(0),this.sCount.push(0),this.bsCount.push(0),this.lineMax=this.bMarks.length-1}push(e,n,t){let i=new pn(e,n,t);return i.block=!0,t<0&&this.level--,i.level=this.level,t>0&&this.level++,this.tokens.push(i),i}isEmpty(e){return this.bMarks[e]+this.tShift[e]>=this.eMarks[e]}skipEmptyLines(e){for(let n=this.lineMax;e<n&&!(this.bMarks[e]+this.tShift[e]<this.eMarks[e]);e++);return e}skipSpaces(e){for(let n=this.src.length;e<n&&fe(this.src.charCodeAt(e));e++);return e}skipSpacesBack(e,n){if(e<=n)return e;for(;e>n;)if(!fe(this.src.charCodeAt(--e)))return e+1;return e}skipChars(e,n){for(let t=this.src.length;e<t&&this.src.charCodeAt(e)===n;e++);return e}skipCharsBack(e,n,t){if(e<=t)return e;for(;e>t;)if(n!==this.src.charCodeAt(--e))return e+1;return e}getLines(e,n,t,i){if(e>=n)return"";let r=new Array(n-e);for(let o=0,s=e;s<n;s++,o++){let a=0,l=this.bMarks[s],c=l,u;for(s+1<n||i?u=this.eMarks[s]+1:u=this.eMarks[s];c<u&&a<t;){let d=this.src.charCodeAt(c);if(fe(d))d===9?a+=4-(a+this.bsCount[s])%4:a++;else if(c-l<this.tShift[s])a++;else break;c++}a>t?r[o]=new Array(a-t+1).join(" ")+this.src.slice(c,u):r[o]=this.src.slice(c,u)}return r.join("")}};function js(e,n){let t=e.bMarks[n]+e.tShift[n],i=e.eMarks[n];return e.src.slice(t,i)}function qc(e){let n=[],t=e.length,i=0,r=e.charCodeAt(i),o=!1,s=0,a="";for(;i<t;)r===124&&(o?(a+=e.substring(s,i-1),s=i):(n.push(a+e.substring(s,i)),a="",s=i+1)),o=r===92,i++,r=e.charCodeAt(i);return n.push(a+e.substring(s)),n}function ig(e,n,t,i){var r,o,s;if(e.afterReference&&!i||n+2>t)return!1;let a=n+1;if(e.sCount[a]<e.blkIndent||e.sCount[a]-e.blkIndent>=4)return!1;let l=e.bMarks[a]+e.tShift[a];if(l>=e.eMarks[a])return!1;let c=e.src.charCodeAt(l++);if(c!==124&&c!==45&&c!==58||l>=e.eMarks[a])return!1;let u=e.src.charCodeAt(l++);if(u!==124&&u!==45&&u!==58&&!fe(u)||c===45&&fe(u))return!1;for(;l<e.eMarks[a];){let A=e.src.charCodeAt(l);if(A!==124&&A!==45&&A!==58&&!fe(A))return!1;l++}let d=js(e,n+1),f=d.split("|"),m=[];for(let A=0;A<f.length;A++){let C=f[A].trim();if(!C){if(A===0||A===f.length-1)continue;return!1}if(!/^:?-+:?$/.test(C))return!1;C.charCodeAt(C.length-1)===58?m.push(C.charCodeAt(0)===58?"center":"right"):C.charCodeAt(0)===58?m.push("left"):m.push("")}if(d=js(e,n).trim(),d.indexOf("|")===-1||e.sCount[n]-e.blkIndent>=4)return!1;f=qc(d),f.length&&f[0]===""&&f.shift(),f.length&&f[f.length-1]===""&&f.pop();let p=f.length;if(p===0||p!==m.length)return!1;if(i)return!0;(r=e.env)!==null&&r!==void 0||(e.env={}),(s=(o=e.env).tableCellBudget)!==null&&s!==void 0||(o.tableCellBudget=1e5);let y=e.parentType;e.parentType="table";let v=e.md.block.ruler.getRules("blockquote"),k=e.push("table_open","table",1),D=[n,0];k.map=D;let _=e.push("thead_open","thead",1);_.map=[n,n+1];let w=e.push("tr_open","tr",1);w.map=[n,n+1];for(let A=0;A<f.length;A++){let C=e.push("th_open","th",1);m[A]&&(C.attrs=[["style",`text-align:${m[A]}`]]);let M=e.push("inline","",0);M.content=f[A].trim(),M.children=[],e.push("th_close","th",-1)}e.push("tr_close","tr",-1),e.push("thead_close","thead",-1);let b;for(a=n+2;a<t&&!(e.sCount[a]<e.blkIndent);a++){let A=!1;for(let S=0,H=v.length;S<H;S++)if(v[S](e,a,t,!0)){A=!0;break}if(A||(d=js(e,a).trim(),!d)||e.sCount[a]-e.blkIndent>=4)break;f=qc(d),f.length&&f[0]===""&&f.shift(),f.length&&f[f.length-1]===""&&f.pop();let C=Math.max(0,p-f.length);if(C>e.env.tableCellBudget)break;if(e.env.tableCellBudget-=C,a===n+2){let S=e.push("tbody_open","tbody",1);S.map=b=[n+2,0]}let M=e.push("tr_open","tr",1);M.map=[a,a+1];for(let S=0;S<p;S++){let H=e.push("td_open","td",1);m[S]&&(H.attrs=[["style",`text-align:${m[S]}`]]);let F=e.push("inline","",0);F.content=f[S]?f[S].trim():"",F.children=[],e.push("td_close","td",-1)}e.push("tr_close","tr",-1)}return b&&(e.push("tbody_close","tbody",-1),b[1]=a),e.push("table_close","table",-1),D[1]=a,e.parentType=y,e.line=a,!0}function rg(e,n,t,i){if(e.afterReference&&!i||e.sCount[n]-e.blkIndent<4)return!1;let r=n+1,o=r;for(;r<t;){if(e.isEmpty(r)){r++;continue}if(e.sCount[r]-e.blkIndent>=4){r++,o=r;continue}break}e.line=o;let s=e.push("code_block","code",0);return s.content=e.getLines(n,o,4+e.blkIndent,!1)+`
`,s.map=[n,e.line],!0}function og(e,n,t,i){if(e.afterReference&&!i)return!1;let r=e.bMarks[n]+e.tShift[n],o=e.eMarks[n];if(e.sCount[n]-e.blkIndent>=4||r+3>o)return!1;let s=e.src.charCodeAt(r);if(s!==126&&s!==96)return!1;let a=r;r=e.skipChars(r,s);let l=r-a;if(l<3)return!1;let c=e.src.slice(a,r),u=e.src.slice(r,o);if(s===96&&u.indexOf(String.fromCharCode(s))>=0)return!1;if(i)return!0;let d=n,f=!1;for(;d++,!(d>=t||(r=a=e.bMarks[d]+e.tShift[d],o=e.eMarks[d],r<o&&e.sCount[d]<e.blkIndent));)if(e.src.charCodeAt(r)===s&&!(e.sCount[d]-e.blkIndent>=4)&&(r=e.skipChars(r,s),!(r-a<l)&&(r=e.skipSpaces(r),!(r<o)))){f=!0;break}l=e.sCount[n],e.line=d+(f?1:0);let m=e.push("fence","code",0);return m.info=u,m.content=e.getLines(n+1,d,l,!0),m.markup=c,m.map=[n,e.line],!0}function sg(e,n,t,i){let r=e.bMarks[n]+e.tShift[n],o=e.eMarks[n],s=e.lineMax;if(e.sCount[n]<0||e.sCount[n]-e.blkIndent>=4||e.src.charCodeAt(r)!==62)return!1;if(i)return!0;let a=[],l=[],c=[],u=[],d=e.md.block.ruler.getRules("blockquote"),f=e.parentType;e.parentType="blockquote";let m=!1,p;for(p=n;p<t;p++){let _=e.sCount[p]-e.blkIndent;if(r=e.bMarks[p]+e.tShift[p],o=e.eMarks[p],r>=o)break;if(e.src.charCodeAt(r++)===62&&_>=0&&_<4){let b=e.sCount[p]+1,A,C;e.src.charCodeAt(r)===32?(r++,b++,C=!1,A=!0):e.src.charCodeAt(r)===9?(A=!0,(e.bsCount[p]+b)%4===3?(r++,b++,C=!1):C=!0):A=!1;let M=b;for(a.push(e.bMarks[p]),e.bMarks[p]=r;r<o;){let S=e.src.charCodeAt(r);if(fe(S))S===9?M+=4-(M+e.bsCount[p]+(C?1:0))%4:M++;else break;r++}m=r>=o,l.push(e.bsCount[p]),e.bsCount[p]=e.sCount[p]+1+(A?1:0),c.push(e.sCount[p]),e.sCount[p]=M-b,u.push(e.tShift[p]),e.tShift[p]=r-e.bMarks[p];continue}if(m)break;let w=!1;for(let b=0,A=d.length;b<A;b++)if(d[b](e,p,t,!0)){w=!0;break}if(w){e.lineMax=p,e.blkIndent!==0&&(a.push(e.bMarks[p]),l.push(e.bsCount[p]),u.push(e.tShift[p]),c.push(e.sCount[p]),e.sCount[p]-=e.blkIndent);break}a.push(e.bMarks[p]),l.push(e.bsCount[p]),u.push(e.tShift[p]),c.push(e.sCount[p]),e.sCount[p]=-1}let y=e.blkIndent;e.blkIndent=0;let v=e.push("blockquote_open","blockquote",1);v.markup=">";let k=[n,0];v.map=k,e.md.block.tokenize(e,n,p);let D=e.push("blockquote_close","blockquote",-1);D.markup=">",e.lineMax=s,e.parentType=f,k[1]=e.line;for(let _=0;_<u.length;_++)e.bMarks[_+n]=a[_],e.tShift[_+n]=u[_],e.sCount[_+n]=c[_],e.bsCount[_+n]=l[_];return e.blkIndent=y,!0}function ag(e,n,t,i){if(e.afterReference&&!i)return!1;let r=e.eMarks[n];if(e.sCount[n]-e.blkIndent>=4)return!1;let o=e.bMarks[n]+e.tShift[n],s=e.src.charCodeAt(o++);if(s!==42&&s!==45&&s!==95)return!1;let a=1;for(;o<r;){let c=e.src.charCodeAt(o++);if(c!==s&&!fe(c))return!1;c===s&&a++}if(a<3)return!1;if(i)return!0;e.line=n+1;let l=e.push("hr","hr",0);return l.map=[n,e.line],l.markup=Array(a+1).join(String.fromCharCode(s)),!0}function Wc(e,n){let t=e.eMarks[n],i=e.bMarks[n]+e.tShift[n],r=e.src.charCodeAt(i++);return r!==42&&r!==45&&r!==43||i<t&&!fe(e.src.charCodeAt(i))?-1:i}function Vc(e,n){let t=e.bMarks[n]+e.tShift[n],i=e.eMarks[n],r=t;if(r+1>=i)return-1;let o=e.src.charCodeAt(r++);if(o<48||o>57)return-1;for(;;){if(r>=i)return-1;if(o=e.src.charCodeAt(r++),o>=48&&o<=57){if(r-t>=10)return-1;continue}if(o===41||o===46)break;return-1}return r<i&&(o=e.src.charCodeAt(r),!fe(o))?-1:r}function lg(e,n){let t=e.level+2;for(let i=n+2,r=e.tokens.length-2;i<r;i++)e.tokens[i].level===t&&e.tokens[i].type==="paragraph_open"&&(e.tokens[i+2].hidden=!0,e.tokens[i].hidden=!0,i+=2)}function cg(e,n,t,i){if(e.afterReference&&!i)return!1;let r,o,s,a,l=n,c=!0;if(e.sCount[l]-e.blkIndent>=4||e.listIndent>=0&&e.sCount[l]-e.listIndent>=4&&e.sCount[l]<e.blkIndent)return!1;let u=!1;i&&(e.parentType==="paragraph"||e.parentType==="reference")&&e.sCount[l]>=e.blkIndent&&(u=!0);let d,f,m;if((m=Vc(e,l))>=0){if(d=!0,s=e.bMarks[l]+e.tShift[l],f=Number(e.src.slice(s,m-1)),u&&f!==1)return!1}else if((m=Wc(e,l))>=0)d=!1;else return!1;if(u&&e.skipSpaces(m)>=e.eMarks[l])return!1;if(i)return!0;let p=e.src.charCodeAt(m-1),y=e.tokens.length;d?(a=e.push("ordered_list_open","ol",1),f!==1&&(a.attrs=[["start",f]])):a=e.push("bullet_list_open","ul",1);let v=[l,0];a.map=v,a.markup=String.fromCharCode(p);let k=!1,D=e.md.block.ruler.getRules("list"),_=e.parentType;for(e.parentType="list";l<t;){o=m,r=e.eMarks[l];let w=e.sCount[l]+m-(e.bMarks[l]+e.tShift[l]),b=w;for(;o<r;){let P=e.src.charCodeAt(o);if(P===9)b+=4-(b+e.bsCount[l])%4;else if(P===32)b++;else break;o++}let A=o,C;A>=r?C=1:C=b-w,C>4&&(C=1);let M=w+C;a=e.push("list_item_open","li",1),a.markup=String.fromCharCode(p);let S=[l,0];a.map=S,d&&(a.info=e.src.slice(s,m-1));let H=e.tight,F=e.tShift[l],X=e.sCount[l],J=e.listIndent;if(e.listIndent=e.blkIndent,e.blkIndent=M,e.tight=!0,e.tShift[l]=A-e.bMarks[l],e.sCount[l]=b,A>=r&&e.isEmpty(l+1)?e.line=Math.min(e.line+2,t):e.md.block.tokenize(e,l,t),(!e.tight||k)&&(c=!1),k=e.line-l>1&&e.isEmpty(e.line-1),e.blkIndent=e.listIndent,e.listIndent=J,e.tShift[l]=F,e.sCount[l]=X,e.tight=H,a=e.push("list_item_close","li",-1),a.markup=String.fromCharCode(p),l=e.line,S[1]=l,l>=t||e.sCount[l]<e.blkIndent||e.sCount[l]-e.blkIndent>=4)break;let L=!1;for(let P=0,ve=D.length;P<ve;P++)if(D[P](e,l,t,!0)){L=!0;break}if(L)break;if(d){if(m=Vc(e,l),m<0)break;s=e.bMarks[l]+e.tShift[l]}else if(m=Wc(e,l),m<0)break;if(p!==e.src.charCodeAt(m-1))break}return d?a=e.push("ordered_list_close","ol",-1):a=e.push("bullet_list_close","ul",-1),a.markup=String.fromCharCode(p),v[1]=l,e.line=l,e.parentType=_,c&&lg(e,y),!0}var Us=999;function ug(e){let n=e.length;for(let t=0;t<e.length-1;t++){let i=e.charCodeAt(t);if(i<55296||i>56319)continue;let r=e.charCodeAt(t+1);r>=56320&&r<=57343&&(n--,t++)}return n}function Pi(e,n){return Math.min(e.eMarks[n]+1,e.src.length)}function Jr(e,n){let t=e.lineMax;if(n>=t||e.isEmpty(n))return-1;let i=!1;if(e.sCount[n]-e.blkIndent>3&&(i=!0),e.sCount[n]<0&&(i=!0),!i){let r=e.md.block.ruler.getRules("reference"),o=e.parentType;e.parentType="reference";let s=!1;for(let a=0,l=r.length;a<l;a++)if(r[a](e,n,t,!0)){s=!0;break}if(e.parentType=o,s)return-1}return e.bMarks[n]+e.tShift[n]}function au(e,n,t,i){let r=e.src,o=e.bMarks[n]+e.tShift[n],s=n+1;if(e.sCount[n]-e.blkIndent>=4&&(i||!e.afterReference)||r.charCodeAt(o)!==91)return!1;let a=Pi(e,n),l="",c=-1,u=++o;for(;o<a;){if(l.length+o-u>Us*2)return!1;let A=r.charCodeAt(o);if(A===91)return!1;if(A===93){c=o;break}if(A===92&&(A=r.charCodeAt(++o)),A===10&&o<a){let C=Jr(e,s);if(C<0)return!1;l+=r.slice(u,a),o=u=C,a=Pi(e,s++);continue}o++}if(c<0||r.charCodeAt(c+1)!==58||(l+=r.slice(u,c),l.length>Us&&ug(l)>Us))return!1;for(o=c+2;o<a;){let A=r.charCodeAt(o);if(A===10){let C=Jr(e,s);if(C<0)break;o=C,a=Pi(e,s++)}else if(fe(A))o++;else break}let d=e.md.helpers.parseLinkDestination(r,o,a);if(!d.ok)return!1;let f=e.md.normalizeLink(d.str);if(!e.md.validateLink(f))return!1;o=d.pos;let m=o,p=a,y=s;for(;o<a;){let A=r.charCodeAt(o);if(A===10){let C=Jr(e,s);if(C<0)break;o=C,a=Pi(e,s++)}else if(fe(A))o++;else break}let v=o,k=e.md.helpers.parseLinkTitle(r,o,a);for(;k.can_continue;){let A=Jr(e,s);if(A<0)break;o=A,a=Pi(e,s++),k=e.md.helpers.parseLinkTitle(r,o,a,k)}let D;for(v!==m&&k.ok?(D=k.str,o=k.pos):(D="",o=m,a=p,s=y);o<a&&fe(r.charCodeAt(o));)o++;if(o<a&&r.charCodeAt(o)!==10&&D)for(D="",o=m,a=p,s=y;o<a&&fe(r.charCodeAt(o));)o++;if(o<a&&r.charCodeAt(o)!==10)return!1;let _=Xr(l);if(!_)return!1;if(i)return!0;typeof e.env.references>"u"&&(e.env.references={}),typeof e.env.references[_]>"u"&&(e.env.references[_]={title:D,href:f});let w=e.push("reference_definition","",0);w.map=[n,s],w.hidden=!0;let b=Object.create(null);return b.label=_,w.meta=b,e.line=s,!0}var hg=["address","article","aside","base","basefont","blockquote","body","caption","center","col","colgroup","dd","details","dialog","dir","div","dl","dt","fieldset","figcaption","figure","footer","form","frame","frameset","h1","h2","h3","h4","h5","h6","head","header","hr","html","iframe","legend","li","link","main","menu","menuitem","nav","noframes","ol","optgroup","option","p","param","search","section","summary","table","tbody","td","tfoot","th","thead","title","tr","track","ul"],dg="[a-zA-Z_:][a-zA-Z0-9:._-]*",pg=`(?:[^"'=<>\`\\x00-\\x20]+|'[^']*'|"[^"]*")`,Oi="[ \\t\\n\\r]",lu=`<[A-Za-z][A-Za-z0-9\\-]*${`(?:${Oi}+${dg}(?:${Oi}*=${Oi}*${pg})?)`}*${Oi}*\\/?>`,cu=`<\\/[A-Za-z][A-Za-z0-9\\-]*${Oi}*>`;new RegExp(`^(?:${lu}|${cu}|<!---?>|<!--(?:[^-]|-[^-]|--[^>])*-->|<[?][\\s\\S]*?[?]>|<![A-Za-z][^>]*>|<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)`);var uu=new RegExp(`^(?:${lu}|${cu})`),dn=[[/^<(script|pre|style|textarea)(?=([ \t]|>|$))/i,/<\/(script|pre|style|textarea)>/i,!0],[/^<!--/,/-->/,!0],[/^<\?/,/\?>/,!0],[/^<![A-Za-z]/,/>/,!0],[/^<!\[CDATA\[/,/\]\]>/,!0],[new RegExp(`^</?(${hg.join("|")})(?=([ \\t]|/?>|$))`,"i"),/^$/,!0],[new RegExp(`${uu.source}[ \\t]*$`),/^$/,!1]];function fg(e,n,t,i){if(e.afterReference&&!i)return!1;let r=e.bMarks[n]+e.tShift[n],o=e.eMarks[n];if(e.sCount[n]-e.blkIndent>=4||!e.md.options.html||e.src.charCodeAt(r)!==60)return!1;let s=e.src.slice(r,o),a=0;for(;a<dn.length&&!dn[a][0].test(s);a++);if(a===dn.length)return!1;if(i)return dn[a][2];let l=n+1,c=dn[a][1].test("");if(!dn[a][1].test(s)){for(;l<t&&!(e.sCount[l]<e.blkIndent&&(c||!e.isEmpty(l)));l++)if(r=e.bMarks[l]+e.tShift[l],o=e.eMarks[l],s=e.src.slice(r,o),dn[a][1].test(s)){s.length!==0&&l++;break}}e.line=l;let u=e.push("html_block","",0);return u.map=[n,l],u.content=e.getLines(n,l,e.blkIndent,!0),!0}function mg(e,n,t,i){if(e.afterReference&&!i)return!1;let r=e.bMarks[n]+e.tShift[n],o=e.eMarks[n];if(e.sCount[n]-e.blkIndent>=4)return!1;let s=e.src.charCodeAt(r);if(s!==35||r>=o)return!1;let a=1;for(s=e.src.charCodeAt(++r);s===35&&r<o&&a<=6;)a++,s=e.src.charCodeAt(++r);if(a>6||r<o&&!fe(s))return!1;if(i)return!0;o=e.skipSpacesBack(o,r);let l=e.skipCharsBack(o,35,r);l>r&&fe(e.src.charCodeAt(l-1))&&(o=l),e.line=n+1;let c=e.push("heading_open",`h${a}`,1);c.markup="########".slice(0,a),c.map=[n,e.line];let u=e.push("inline","",0);u.content=Ui(e.src.slice(r,o)),u.map=[n,e.line],u.children=[];let d=e.push("heading_close",`h${a}`,-1);return d.markup="########".slice(0,a),!0}function Jc(e,n){if(e.sCount[n]<e.blkIndent)return 0;let t=e.bMarks[n]+e.tShift[n],i=e.src.charCodeAt(t);return i!==45&&i!==61?0:e.skipSpaces(e.skipChars(t,i))>=e.eMarks[n]?i:0}function gg(e,n,t,i){if(i)return Jc(e,n)!==0;if(e.sCount[n]-e.blkIndent>=4&&!e.afterReference)return!1;let r=e.md.block.ruler.getRules("paragraph"),o=e.parentType;e.parentType="paragraph";let s=0,a=n+1;for(;a<t&&!e.isEmpty(a);a++){if(e.sCount[a]-e.blkIndent>3)continue;if(s=Jc(e,a),s)break;if(e.sCount[a]<0)continue;let m=!1;for(let p=0,y=r.length;p<y;p++)if(r[p](e,a,t,!0)){m=!0;break}if(m)break}if(!s)return e.parentType=o,!1;let l=s===61?1:2,c=Ui(e.getLines(n,a,e.blkIndent,!1));e.line=a+1;let u=e.push("heading_open",`h${l}`,1);u.markup=String.fromCharCode(s),u.map=[n,e.line];let d=e.push("inline","",0);d.content=c,d.map=[n,e.line-1],d.children=[];let f=e.push("heading_close",`h${l}`,-1);return f.markup=u.markup,e.parentType=o,!0}function _g(e,n,t){let i=e.md.block.ruler.getRules("paragraph"),r=e.parentType,o=n+1;for(e.parentType="paragraph";o<t&&!e.isEmpty(o);o++){if(e.sCount[o]-e.blkIndent>3||e.sCount[o]<0)continue;let c=!1;for(let u=0,d=i.length;u<d;u++)if(i[u](e,o,t,!0)){c=!0;break}if(c)break}let s=Ui(e.getLines(n,o,e.blkIndent,!1));e.line=o;let a=e.push("paragraph_open","p",1);a.map=[n,e.line];let l=e.push("inline","",0);return l.content=s,l.map=[n,e.line],l.children=[],e.push("paragraph_close","p",-1),e.parentType=r,!0}var Zr=[["table",ig,["paragraph","reference"]],["code",rg],["fence",og,["paragraph","reference","blockquote","list"]],["blockquote",sg,["paragraph","reference","blockquote","list"]],["hr",ag,["paragraph","reference","blockquote","list"]],["list",cg,["paragraph","reference","blockquote"]],["reference",au],["html_block",fg,["paragraph","reference","blockquote"]],["heading",mg,["paragraph","reference","blockquote"]],["lheading",gg,["reference"]],["paragraph",_g]],hu=class{constructor(){$(this,"ruler",new ji),$(this,"State",su);for(let e=0;e<Zr.length;e++)this.ruler.push(Zr[e][0],Zr[e][1],{alt:(Zr[e][2]||[]).slice()})}tokenize(e,n,t){let i=this.ruler.getRules(""),r=i.length,o=e.md.options.maxNesting,s=e.afterReference;e.afterReference=!1;let a=n,l=!1;for(;a<t&&(e.line=a=e.skipEmptyLines(a),!(a>=t));){if(e.afterReference&&e.sCount[a]>=0&&e.sCount[a]-e.blkIndent<4){let d=this.ruler.getRules("paragraph"),f=e.parentType;e.parentType="paragraph";for(let m=0;m<d.length;m++)if(d[m](e,a,t,!0)){e.afterReference=!1;break}e.parentType=f}if(e.sCount[a]<e.blkIndent&&!e.afterReference)break;if(e.level>=o){e.line=t;break}let c=e.line,u=!1;for(let d=0;d<r;d++)if(u=i[d](e,a,t,!1),u){if(c>=e.line)throw new Error("block rule didn't increment state.line");e.afterReference=i[d]===au&&e.line<t&&!e.isEmpty(e.line);break}if(!u)throw new Error("none of the block rules matched");e.tight=!l,e.isEmpty(e.line-1)&&(l=!0),a=e.line,a<t&&e.isEmpty(a)&&(l=!0,a++,e.line=a)}e.afterReference=s}parse(e,n,t,i){if(!e)return;let r=new this.State(e,n,t,i);this.tokenize(r,r.line,r.lineMax)}},du=class{constructor(e,n,t,i){$(this,"pos",0),$(this,"level",0),$(this,"pending",""),$(this,"pendingLevel",0),$(this,"cache",{}),$(this,"linkLabelEnds",void 0),$(this,"imageLabelEnds",void 0),$(this,"backticks",{}),$(this,"backticksScanned",!1),$(this,"linkLevel",0),$(this,"delimiters",[]),$(this,"_prev_delimiters",[]),$(this,"Token",pn),this.src=e,this.env=t,this.md=n,this.tokens=i,this.tokens_meta=Array(i.length),this.posMax=e.length,this.htmlCommentEnd=e.length,this.htmlCdataEnd=e.length,this.htmlPiEnd=e.length,this.htmlDeclarationEnd=e.length}pushPending(){let e=new pn("text","",0);return e.content=this.pending,e.level=this.pendingLevel,this.tokens.push(e),this.pending="",e}push(e,n,t){this.pending&&this.pushPending();let i=new pn(e,n,t),r;return t<0&&(this.level--,this.delimiters=this._prev_delimiters.pop()),i.level=this.level,t>0&&(this.level++,this._prev_delimiters.push(this.delimiters),this.delimiters=[],r={delimiters:this.delimiters}),this.pendingLevel=this.level,this.tokens.push(i),this.tokens_meta.push(r),i}scanDelims(e,n){let t=this.posMax,i=this.src.charCodeAt(e),r;if(e===0)r=32;else if(e===1)r=this.src.charCodeAt(0),(r&63488)===55296&&(r=65533);else if(r=this.src.charCodeAt(e-1),(r&64512)===56320){let p=this.src.charCodeAt(e-2);r=(p&64512)===55296?65536+(p-55296<<10)+(r-56320):65533}else(r&64512)===55296&&(r=65533);let o=e;for(;o<t&&this.src.charCodeAt(o)===i;)o++;let s=o-e,a=o<t?this.src.charCodeAt(o):32;if((a&64512)===55296){let p=this.src.charCodeAt(o+1);a=(p&64512)===56320?65536+(a-55296<<10)+(p-56320):65533}else(a&64512)===56320&&(a=65533);let l=zi(r),c=zi(a),u=$i(r),d=$i(a),f=!d&&(!c||u||l),m=!u&&(!l||d||c);return{can_open:f&&(n||!m||l),can_close:m&&(n||!f||c),length:s}}};function vg(e){switch(e){case 10:case 33:case 35:case 36:case 37:case 38:case 42:case 43:case 45:case 58:case 60:case 61:case 62:case 64:case 91:case 92:case 93:case 94:case 95:case 96:case 123:case 125:case 126:return!0;default:return!1}}function bg(e,n){let t=e.pos;for(;t<e.posMax&&!vg(e.src.charCodeAt(t));)t++;return t===e.pos?!1:(n||(e.pending+=e.src.slice(e.pos,t)),e.pos=t,!0)}function xg(e){return e>=65&&e<=90||e>=97&&e<=122}function yg(e){return e>=65&&e<=90||e>=97&&e<=122||e>=48&&e<=57||e===43||e===45||e===46}function kg(e,n){if(n||!e.md.options.linkify||e.linkLevel>0)return!1;let t=e.pos,i=e.posMax;if(t+3>i||e.src.charCodeAt(t)!==58||e.src.charCodeAt(t+1)!==47||e.src.charCodeAt(t+2)!==47)return!1;let r=t-Math.min(10,e.pending.length,t),o=t;for(;o>r&&yg(e.src.charCodeAt(o-1));)o--;if(o===t||!xg(e.src.charCodeAt(o)))return!1;let s=t-o,a=e.md.linkify.matchAtStart(e.src.slice(o,i));if(!a)return!1;let l=a.url;if(l.length<=s)return!1;let c=l.length;for(;c>0&&l.charCodeAt(c-1)===42;)c--;c!==l.length&&(l=l.slice(0,c));let u=e.md.normalizeLink(l);if(!e.md.validateLink(u))return!1;e.pending=e.pending.slice(0,-s);let d=e.push("link_open","a",1);d.attrs=[["href",u]],d.markup="linkify",d.info="auto";let f=e.push("text","",0);f.content=e.md.normalizeLinkText(l);let m=e.push("link_close","a",-1);return m.markup="linkify",m.info="auto",e.pos+=l.length-s,!0}function wg(e,n){let t=e.pos;if(e.src.charCodeAt(t)!==10)return!1;let i=e.pending.length-1,r=e.posMax;if(!n)if(i>=0&&e.pending.charCodeAt(i)===32)if(i>=1&&e.pending.charCodeAt(i-1)===32){let o=i-1;for(;o>=1&&e.pending.charCodeAt(o-1)===32;)o--;e.pending=e.pending.slice(0,o),e.push("hardbreak","br",0)}else e.pending=e.pending.slice(0,-1),e.push("softbreak","br",0);else e.push("softbreak","br",0);for(t++;t<r&&fe(e.src.charCodeAt(t));)t++;return e.pos=t,!0}var Vs=[];for(let e=0;e<256;e++)Vs.push(0);"\\!\"#$%&'()*+,./:;<=>?@[]^_`{|}~-".split("").forEach(function(e){Vs[e.charCodeAt(0)]=1});function Cg(e,n){let t=e.pos,i=e.posMax;if(e.src.charCodeAt(t)!==92||(t++,t>=i))return!1;let r=e.src.charCodeAt(t);if(r===10){for(n||e.push("hardbreak","br",0),t++;t<i&&(r=e.src.charCodeAt(t),!!fe(r));)t++;return e.pos=t,!0}if(r===32){if(!n){let a=e.push("text_special","",0);a.content="\\",a.markup="\\",a.info="escape"}return e.pos=t,!0}let o=e.src[t];if(r>=55296&&r<=56319&&t+1<i){let a=e.src.charCodeAt(t+1);a>=56320&&a<=57343&&(o+=e.src[t+1],t++)}let s="\\"+o;if(!n){let a=e.push("text_special","",0);r<256&&Vs[r]!==0?a.content=o:a.content=s,a.markup=s,a.info="escape"}return e.pos=t+1,!0}function Ag(e){let n={},t=0;for(;(t=e.indexOf("`",t))!==-1;){let i=t;for(;e.charCodeAt(++t)===96;);n[t-i]=i}return n}function Eg(e,n){var t;let i=e.pos;if(e.src.charCodeAt(i)!==96)return!1;let r=e.posMax,o=i+1;for(;o<r&&e.src.charCodeAt(o)===96;)o++;let s=e.src.slice(i,o),a=s.length;if(e.backticksScanned||(e.backticks=Ag(e.src),e.backticksScanned=!0),((t=e.backticks[a])!==null&&t!==void 0?t:-1)>=o){let l=o,c;for(;(c=e.src.indexOf("`",l))!==-1&&c<r;){for(l=c+1;e.src.charCodeAt(l)===96;)l++;if(l>r)break;if(l-c===a){if(!n){let u=e.push("code_inline","code",0);u.markup=s;let d=e.src.slice(o,c).replace(/\n/g," ");d.startsWith(" ")&&d.endsWith(" ")&&/[^ ]/.test(d)&&(d=d.slice(1,-1)),u.content=d}return e.pos=l,!0}}}return n||(e.pending+=s),e.pos=o,!0}function Rg(e,n){let t=e.pos,i=e.src.charCodeAt(t);if(n||i!==126)return!1;let r=e.scanDelims(e.pos,!0),o=r.length,s=String.fromCharCode(i);if(o<2)return!1;let a;o%2&&(a=e.push("text","",0),a.content=s,o--);for(let l=0;l<o;l+=2)a=e.push("text","",0),a.content=s+s,e.delimiters.push({marker:i,length:0,token:e.tokens.length-1,end:-1,open:r.can_open,close:r.can_close});return e.pos+=r.length,!0}function Zc(e,n){let t,i=[],r=n.length;for(let o=0;o<r;o++){let s=n[o];if(s.marker!==126||s.end===-1)continue;let a=n[s.end];t=e.tokens[s.token],t.type="s_open",t.tag="s",t.nesting=1,t.markup="~~",t.content="",t=e.tokens[a.token],t.type="s_close",t.tag="s",t.nesting=-1,t.markup="~~",t.content="",e.tokens[a.token-1].type==="text"&&e.tokens[a.token-1].content==="~"&&i.push(a.token-1)}for(;i.length;){let o=i.pop(),s=o+1;for(;s<e.tokens.length&&e.tokens[s].type==="s_close";)s++;s--,o!==s&&(t=e.tokens[s],e.tokens[s]=e.tokens[o],e.tokens[o]=t)}}function Tg(e){let n=e.tokens_meta,t=e.tokens_meta.length;Zc(e,e.delimiters);for(let r=0;r<t;r++){var i;let o=(i=n[r])===null||i===void 0?void 0:i.delimiters;o&&Zc(e,o)}}var pu={tokenize:Rg,postProcess:Tg};function Sg(e,n){let t=e.pos,i=e.src.charCodeAt(t);if(n||i!==95&&i!==42)return!1;let r=e.scanDelims(e.pos,i===42);for(let o=0;o<r.length;o++){let s=e.push("text","",0);s.content=String.fromCharCode(i),e.delimiters.push({marker:i,length:r.length,token:e.tokens.length-1,end:-1,open:r.can_open,close:r.can_close})}return e.pos+=r.length,!0}function Gc(e,n){let t=n.length;for(let i=t-1;i>=0;i--){let r=n[i];if(r.marker!==95&&r.marker!==42||r.end===-1)continue;let o=n[r.end],s=i>0&&n[i-1].end===r.end+1&&n[i-1].marker===r.marker&&n[i-1].token===r.token-1&&n[r.end+1].token===o.token+1,a=String.fromCharCode(r.marker),l=e.tokens[r.token];l.type=s?"strong_open":"em_open",l.tag=s?"strong":"em",l.nesting=1,l.markup=s?a+a:a,l.content="";let c=e.tokens[o.token];c.type=s?"strong_close":"em_close",c.tag=s?"strong":"em",c.nesting=-1,c.markup=s?a+a:a,c.content="",s&&(e.tokens[n[i-1].token].content="",e.tokens[n[r.end+1].token].content="",i--)}}function Dg(e){let n=e.tokens_meta,t=e.tokens_meta.length;Gc(e,e.delimiters);for(let r=0;r<t;r++){var i;let o=(i=n[r])===null||i===void 0?void 0:i.delimiters;o&&Gc(e,o)}}var fu={tokenize:Sg,postProcess:Dg};function Mg(e,n){let t,i,r,o,s="",a="",l=e.pos,c=!0;if(e.src.charCodeAt(e.pos)!==91)return!1;let u=e.pos,d=e.posMax,f=e.pos+1,m=e.md.helpers.parseLinkLabel(e,e.pos,!0);if(m<0)return!1;let p=m+1;if(p<d&&e.src.charCodeAt(p)===40){for(p++;p<d&&(t=e.src.charCodeAt(p),!(!fe(t)&&t!==10));p++);if(l=p,r=e.md.helpers.parseLinkDestination(e.src,p,e.posMax),r.ok){for(s=e.md.normalizeLink(r.str),e.md.validateLink(s)?p=r.pos:s="",l=p;p<d&&(t=e.src.charCodeAt(p),!(!fe(t)&&t!==10));p++);if(r=e.md.helpers.parseLinkTitle(e.src,p,e.posMax),p<d&&l!==p&&r.ok)for(a=r.str,p=r.pos;p<d&&(t=e.src.charCodeAt(p),!(!fe(t)&&t!==10));p++);}p<d&&e.src.charCodeAt(p)===41?(p++,c=!1):p=m+1}if(c){if(typeof e.env.references>"u")return!1;if(p<d&&e.src.charCodeAt(p)===91){let v=p+1,k=!1;for(let D=0;v<d&&D<=999&&(t=e.src.charCodeAt(v),!(!k&&t===91));D++){if(!k&&t===93){i=e.src.slice(p+1,v),p=v+1;break}if(k=!k&&t===92,v++,t>=55296&&t<=56319&&v<d){let _=e.src.charCodeAt(v);_>=56320&&_<=57343&&v++}}}if(!i){if(m-f>1998)return!1;if(m-f>999){let v=0;for(let k=f;k<m;k++){if(++v>999)return!1;e.src.codePointAt(k)>65535&&k++}}i=e.src.slice(f,m)}if(i=Xr(i),o=e.env.references[i],!o)return e.pos=u,!1;if(s=o.href,a=o.title,e.env.referenceBudget!==void 0){var y;let v=s.length+((y=a?.length)!==null&&y!==void 0?y:0);if(v>e.env.referenceBudget)return e.pos=u,!1;n||(e.env.referenceBudget-=v)}}if(!n){e.pos=f,e.posMax=m;let v=e.push("link_open","a",1),k=[["href",s]];if(v.attrs=k,a&&k.push(["title",a]),i){let D=Object.create(null);D.label=i,v.meta=D}e.linkLevel++,e.md.inline.tokenize(e),e.linkLevel--,e.push("link_close","a",-1)}return e.pos=p,e.posMax=d,!0}function Ig(e,n){let t,i,r,o,s="",a="",l=e.pos,c=!0;if(e.src.charCodeAt(e.pos)!==33||e.src.charCodeAt(e.pos+1)!==91)return!1;let u=e.pos,d=e.posMax,f=e.pos+2,m=e.md.helpers.parseLinkLabel(e,e.pos+1,!1);if(m<0)return!1;let p=m+1;if(p<d&&e.src.charCodeAt(p)===40){for(p++;p<d&&(t=e.src.charCodeAt(p),!(!fe(t)&&t!==10));p++);if(l=p,r=e.md.helpers.parseLinkDestination(e.src,p,e.posMax),r.ok){for(s=e.md.normalizeLink(r.str),e.md.validateLink(s)?p=r.pos:s="",l=p;p<d&&(t=e.src.charCodeAt(p),!(!fe(t)&&t!==10));p++);if(r=e.md.helpers.parseLinkTitle(e.src,p,e.posMax),p<d&&l!==p&&r.ok)for(a=r.str,p=r.pos;p<d&&(t=e.src.charCodeAt(p),!(!fe(t)&&t!==10));p++);}p<d&&e.src.charCodeAt(p)===41?(p++,c=!1):p=m+1}if(c){if(typeof e.env.references>"u")return!1;if(p<d&&e.src.charCodeAt(p)===91){let v=p+1,k=!1;for(let D=0;v<d&&D<=999&&(t=e.src.charCodeAt(v),!(!k&&t===91));D++){if(!k&&t===93){i=e.src.slice(p+1,v),p=v+1;break}if(k=!k&&t===92,v++,t>=55296&&t<=56319&&v<d){let _=e.src.charCodeAt(v);_>=56320&&_<=57343&&v++}}}if(!i){if(m-f>1998)return!1;if(m-f>999){let v=0;for(let k=f;k<m;k++){if(++v>999)return!1;e.src.codePointAt(k)>65535&&k++}}i=e.src.slice(f,m)}if(i=Xr(i),o=e.env.references[i],!o)return e.pos=u,!1;if(s=o.href,a=o.title,e.env.referenceBudget!==void 0){var y;let v=s.length+((y=a?.length)!==null&&y!==void 0?y:0);if(v>e.env.referenceBudget)return e.pos=u,!1;n||(e.env.referenceBudget-=v)}}if(!n){let v=e.push("image","img",0),k=[["src",s],["alt",""]];if(v.attrs=k,v.children=[],v.content=e.src.slice(f,m),f<m){let{tokens:D,tokens_meta:_,delimiters:w,_prev_delimiters:b,level:A,linkLevel:C}=e;e.pos=f,e.posMax=m,e.tokens=v.children,e.tokens_meta=[],e.delimiters=[],e._prev_delimiters=[],e.level=e.pendingLevel=0,e.linkLevel=0,e.md.inline.tokenize(e);for(let M of e.md.inline.ruler2.getRules(""))M(e);e.tokens=D,e.tokens_meta=_,e.delimiters=w,e._prev_delimiters=b,e.level=e.pendingLevel=A,e.linkLevel=C}if(a&&k.push(["title",a]),i){let D=Object.create(null);D.label=i,v.meta=D}}return e.pos=p,e.posMax=d,!0}var Fg=/^([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)$/,Lg=/^([a-zA-Z][a-zA-Z0-9+.-]{1,31}):([^<>\x00-\x20]*)$/;function Pg(e,n){let t=e.pos;if(e.src.charCodeAt(t)!==60)return!1;let i=e.pos,r=e.posMax;for(;;){if(++t>=r)return!1;let s=e.src.charCodeAt(t);if(s===60)return!1;if(s===62)break}let o=e.src.slice(i+1,t);if(Lg.test(o)){let s=e.md.normalizeLink(o);if(!e.md.validateLink(s))return!1;if(!n){let a=e.push("link_open","a",1);a.attrs=[["href",s]],a.markup="autolink",a.info="auto";let l=e.push("text","",0);l.content=e.md.normalizeLinkText(o);let c=e.push("link_close","a",-1);c.markup="autolink",c.info="auto"}return e.pos+=o.length+2,!0}if(Fg.test(o)){let s=e.md.normalizeLink(`mailto:${o}`);if(!e.md.validateLink(s))return!1;if(!n){let a=e.push("link_open","a",1);a.attrs=[["href",s]],a.markup="autolink",a.info="auto";let l=e.push("text","",0);l.content=e.md.normalizeLinkText(o);let c=e.push("link_close","a",-1);c.markup="autolink",c.info="auto"}return e.pos+=o.length+2,!0}return!1}function Og(e){return/^<a[>\s]/i.test(e)}function Ng(e){return/^<\/a\s*>/i.test(e)}function mu(e){let n=e|32;return n>=97&&n<=122}function $g(e,n){let t=e.src;if(t.startsWith("<!--",n)){let i=n+4;if(t.startsWith(">",i))return i+1;if(t.startsWith("->",i))return i+2;if(i>e.htmlCommentEnd)return-1;let r=t.indexOf("-->",i);if(r>=0)return r+3;e.htmlCommentEnd=t.lastIndexOf("-->",i-1)}else if(t.startsWith("<![CDATA[",n)){let i=n+9;if(i>e.htmlCdataEnd)return-1;let r=t.indexOf("]]>",i);if(r>=0)return r+3;e.htmlCdataEnd=t.lastIndexOf("]]>",i-1)}else if(t.charCodeAt(n+1)===63){let i=n+2;if(i>e.htmlPiEnd)return-1;let r=t.indexOf("?>",i);if(r>=0)return r+2;e.htmlPiEnd=t.lastIndexOf("?>",i-1)}else if(mu(t.charCodeAt(n+2))){let i=n+3;if(i>e.htmlDeclarationEnd)return-1;let r=t.indexOf(">",i);if(r>=0)return r+1;e.htmlDeclarationEnd=t.lastIndexOf(">",i-1)}return-1}function zg(e,n){if(!e.md.options.html)return!1;let t=e.posMax,i=e.pos;if(e.src.charCodeAt(i)!==60||i+2>=t)return!1;let r,o=e.src.charCodeAt(i+1);if(o===33||o===63)r=$g(e,i);else if(o===47||mu(o)){let s=e.src.slice(i).match(uu);r=s?i+s[0].length:-1}else return!1;if(r<0)return!1;if(!n){let s=e.push("html_inline","",0);s.content=e.src.slice(i,r),Og(s.content)&&e.linkLevel++,Ng(s.content)&&e.linkLevel--}return e.pos=r,!0}var Bg=/^&#((?:x[a-f0-9]{1,6}|[0-9]{1,7}));/i,jg=/^&([a-z][a-z0-9]{1,31});/i;function Ug(e,n){let t=e.pos,i=e.posMax;if(e.src.charCodeAt(t)!==38||t+1>=i)return!1;if(e.src.charCodeAt(t+1)===35){let r=e.src.slice(t).match(Bg);if(r){if(!n){let o=r[1][0].toLowerCase()==="x"?parseInt(r[1].slice(1),16):parseInt(r[1],10),s=e.push("text_special","",0);s.content=Ws(o)?Ni(o):Ni(65533),s.markup=r[0],s.info="entity"}return e.pos+=r[0].length,!0}}else{let r=e.src.slice(t).match(jg);if(r){let o=Wr(r[0]);if(o!==r[0]){if(!n){let s=e.push("text_special","",0);s.content=o,s.markup=r[0],s.info="entity"}return e.pos+=r[0].length,!0}}}return!1}function Xc(e){let n={},t=e.length;if(!t)return;let i=0,r=-2,o=[];for(let s=0;s<t;s++){let a=e[s];if(o.push(0),(e[i].marker!==a.marker||r!==a.token-1)&&(i=s),r=a.token,a.length=a.length||0,!a.close)continue;n.hasOwnProperty(a.marker)||(n[a.marker]=[-1,-1,-1,-1,-1,-1]);let l=n[a.marker][(a.open?3:0)+a.length%3],c=i-o[i]-1,u=c;for(;c>l;c-=o[c]+1){let d=e[c];if(d.marker===a.marker&&d.open&&d.end<0){let f=!1;if((d.close||a.open)&&(d.length+a.length)%3===0&&(d.length%3!==0||a.length%3!==0)&&(f=!0),!f){let m=c>0&&!e[c-1].open?o[c-1]+1:0;o[s]=s-c+m,o[c]=m,a.open=!1,d.end=s,d.close=!1,u=-1,r=-2;break}}}u!==-1&&(n[a.marker][(a.open?3:0)+(a.length||0)%3]=u)}}function Hg(e){let n=e.tokens_meta,t=e.tokens_meta.length;Xc(e.delimiters);for(let r=0;r<t;r++){var i;let o=(i=n[r])===null||i===void 0?void 0:i.delimiters;o&&Xc(o)}}function qg(e){let n,t,i=0,r=e.tokens,o=e.tokens.length;for(n=t=0;n<o;n++)r[n].nesting<0&&i--,r[n].level=i,r[n].nesting>0&&i++,r[n].type==="text"&&n+1<o&&r[n+1].type==="text"?r[n+1].content=r[n].content+r[n+1].content:(n!==t&&(r[t]=r[n]),t++);n!==t&&(r.length=t)}var Hs=[["text",bg],["linkify",kg],["newline",wg],["escape",Cg],["backticks",Eg],["strikethrough",pu.tokenize],["emphasis",fu.tokenize],["link",Mg],["image",Ig],["autolink",Pg],["html_inline",zg],["entity",Ug]],qs=[["balance_pairs",Hg],["strikethrough",pu.postProcess],["emphasis",fu.postProcess],["fragments_join",qg]],gu=class{constructor(){$(this,"ruler",new ji),$(this,"ruler2",new ji),$(this,"State",du);for(let e=0;e<Hs.length;e++)this.ruler.push(Hs[e][0],Hs[e][1]);for(let e=0;e<qs.length;e++)this.ruler2.push(qs[e][0],qs[e][1])}skipToken(e){let n=e.pos,t=this.ruler.getRules(""),i=t.length,r=e.md.options.maxNesting,o=e.cache;if(typeof o[n]<"u"){e.pos=o[n];return}let s=!1;if(e.level<r){for(let a=0;a<i;a++)if(e.level++,s=t[a](e,!0),e.level--,s){if(n>=e.pos)throw new Error("inline rule didn't increment state.pos");break}}else e.pos=e.posMax;s||e.pos++,o[n]=e.pos}tokenize(e){let n=this.ruler.getRules(""),t=n.length,i=e.posMax,r=e.md.options.maxNesting;for(;e.pos<i;){let o=e.pos,s=!1;if(e.level<r){for(let a=0;a<t;a++)if(s=n[a](e,!1),s){if(o>=e.pos)throw new Error("inline rule didn't increment state.pos");break}}if(s){if(e.pos>=i)break;continue}e.pending+=e.src[e.pos++]}e.pending&&e.pushPending()}parse(e,n,t,i){if(!e)return;let r=new this.State(e,n,t,i);this.tokenize(r);let o=this.ruler2.getRules(""),s=o.length;for(let a=0;a<s;a++)o[a](r)}},Wg={default:{options:{html:!1,xhtmlOut:!1,breaks:!1,langPrefix:"language-",linkify:!1,typographer:!1,quotes:"\u201C\u201D\u2018\u2019",highlight:null,maxNesting:100},components:{core:{},block:{},inline:{}}},zero:{options:{html:!1,xhtmlOut:!1,breaks:!1,langPrefix:"language-",linkify:!1,typographer:!1,quotes:"\u201C\u201D\u2018\u2019",highlight:null,maxNesting:20},components:{core:{rules:["normalize","block","strip_references","inline","text_join"]},block:{rules:["paragraph"]},inline:{rules:["text"],rules2:["balance_pairs","fragments_join"]}}},commonmark:{options:{html:!0,xhtmlOut:!0,breaks:!1,langPrefix:"language-",linkify:!1,typographer:!1,quotes:"\u201C\u201D\u2018\u2019",highlight:null,maxNesting:20},components:{core:{rules:["normalize","block","strip_references","inline","text_join"]},block:{rules:["blockquote","code","fence","heading","hr","html_block","lheading","list","reference","paragraph"]},inline:{rules:["autolink","backticks","emphasis","entity","escape","html_inline","image","link","newline","text"],rules2:["balance_pairs","emphasis","fragments_join"]}}}},Vg=/^(vbscript|javascript|file|data):/,Jg=/^data:image\/(gif|png|jpeg|webp);/,Kc=["http:","https:","mailto:"],mt=class{validateLink(e){let n=e.trim().toLowerCase();return Vg.test(n)?Jg.test(n):!0}normalizeLink(e){let n=Fi(e,!0);if(n.hostname&&(!n.protocol||Kc.indexOf(n.protocol)>=0))try{n.hostname=zs.toASCII(n.hostname)}catch{}return n.auth&&(n.auth=Bt(n.auth)),n.hostname&&(n.hostname=Bt(n.hostname)),n.pathname&&(n.pathname=Bt(n.pathname)),n.search&&(n.search=Bt(n.search)),n.hash&&(n.hash=Bt(n.hash)),jn(n)}normalizeLinkText(e){let n=Fi(e,!0);if(n.hostname&&(!n.protocol||Kc.indexOf(n.protocol)>=0))try{n.hostname=zs.toUnicode(n.hostname)}catch{}return Ii(jn(n),Ii.defaultChars+"%")}constructor(...e){$(this,"inline",new gu),$(this,"block",new hu),$(this,"core",new ou),$(this,"renderer",new nu),$(this,"linkify",new Ic),$(this,"utils",mm),$(this,"helpers",Object.assign({},Mm));let[n,t]=e;typeof n=="string"?(this.configure(n),t&&this.set(t)):(this.configure("default"),this.set(n||{}))}set(e){return Object.assign(this.options,e),this}configure(e){let n;if(typeof e=="string"){let r=e;if(n=Wg[r],!n)throw new Error(`Wrong 'markdown-it' preset "${r}", check name`)}else n=e;if(!n)throw new Error("Wrong `markdown-it` preset, can't be empty");n.options&&(this.options={...n.options});let t=n.components;if(t){var i;["core","block","inline"].forEach(o=>{var s;let a=(s=t[o])===null||s===void 0?void 0:s.rules;a&&this[o].ruler.enableOnly(a)});let r=(i=t.inline)===null||i===void 0?void 0:i.rules2;r&&this.inline.ruler2.enableOnly(r)}return this}enable(e,n=!1){let t=[];Array.isArray(e)||(e=[e]),["core","block","inline"].forEach(r=>{t=t.concat(this[r].ruler.enable(e,!0))}),t=t.concat(this.inline.ruler2.enable(e,!0));let i=e.filter(r=>t.indexOf(r)<0);if(i.length&&!n)throw new Error(`MarkdownIt. Failed to enable unknown rule(s): ${i}`);return this}disable(e,n=!1){let t=[];Array.isArray(e)||(e=[e]),["core","block","inline"].forEach(r=>{t=t.concat(this[r].ruler.disable(e,!0))}),t=t.concat(this.inline.ruler2.disable(e,!0));let i=e.filter(r=>t.indexOf(r)<0);if(i.length&&!n)throw new Error(`MarkdownIt. Failed to disable unknown rule(s): ${i}`);return this}use(e,...n){return e.apply(e,[this,...n]),this}parse(e,n){if(typeof e!="string")throw new Error("Input data should be a String");let t=new this.core.State(e,this,n);return this.core.process(t),t.tokens}render(e,n={}){return this.renderer.render(this.parse(e,n),this.options,n)}parseInline(e,n){let t=new this.core.State(e,this,n);return t.inlineMode=!0,this.core.process(t),t.tokens}renderInline(e,n={}){return this.renderer.render(this.parseInline(e,n),this.options,n)}};$(mt,"Token",pn);$(mt,"Ruler",ji);$(mt,"Renderer",nu);$(mt,"ParserCore",ou);$(mt,"StateCore",iu);$(mt,"ParserBlock",hu);$(mt,"StateBlock",su);$(mt,"ParserInline",gu);$(mt,"StateInline",du);var _u=Qc(mt);window.Vaadin||(window.Vaadin={});var vu;(vu=window.Vaadin).featureFlags||(vu.featureFlags={});function Zg(e){return e.replace(/-[a-z]/gu,n=>n[1].toUpperCase())}var Rt={};function xe(e,n="25.4.1"){if(Object.defineProperty(e,"version",{get(){return n}}),e.experimental){let i=typeof e.experimental=="string"?e.experimental:`${Zg(e.is.split("-").slice(1).join("-"))}Component`;if(!window.Vaadin.featureFlags[i]&&!Rt[i]){Rt[i]=new Set,Rt[i].add(e),Object.defineProperty(window.Vaadin.featureFlags,i,{get(){return Rt[i].size===0},set(r){r&&Rt[i].size>0&&(Rt[i].forEach(o=>{customElements.define(o.is,o)}),Rt[i].clear())}});return}else if(Rt[i]){Rt[i].add(e);return}}let t=customElements.get(e.is);if(!t)customElements.define(e.is,e);else{let i=t.version;i&&e.version&&i===e.version?console.warn(`The component ${e.is} has been loaded twice`):console.error(`Tried to define ${e.is} version ${e.version} when version ${t.version} is already in use. Something will probably break.`)}}var Tt=[];function Js(e,n,t=e.getAttribute("dir")){n?e.setAttribute("dir",n):t!=null&&e.removeAttribute("dir")}function Zs(){return document.documentElement.getAttribute("dir")}function Gg(){let e=Zs();Tt.forEach(n=>{Js(n,e)})}var Xg=new MutationObserver(Gg);Xg.observe(document.documentElement,{attributes:!0,attributeFilter:["dir"]});var gt=e=>class extends e{static get properties(){return{dir:{type:String,value:"",reflectToAttribute:!0,converter:{fromAttribute:t=>t||"",toAttribute:t=>t===""?null:t}}}}get __isRTL(){return this.getAttribute("dir")==="rtl"}connectedCallback(){super.connectedCallback(),(!this.hasAttribute("dir")||this.__restoreSubscription)&&(this.__subscribe(),Js(this,Zs(),null))}attributeChangedCallback(t,i,r){if(super.attributeChangedCallback(t,i,r),t!=="dir")return;let o=Zs(),s=r===o&&Tt.indexOf(this)===-1,a=!r&&i&&Tt.indexOf(this)===-1;s||a?(this.__subscribe(),Js(this,o,r)):r!==o&&i===o&&this.__unsubscribe()}disconnectedCallback(){super.disconnectedCallback(),this.__restoreSubscription=Tt.includes(this),this.__unsubscribe()}_valueToNodeAttribute(t,i,r){r==="dir"&&i===""&&!t.hasAttribute("dir")||super._valueToNodeAttribute(t,i,r)}_attributeToProperty(t,i,r){t==="dir"&&!i?this.dir="":super._attributeToProperty(t,i,r)}__subscribe(){Tt.includes(this)||Tt.push(this)}__unsubscribe(){Tt.includes(this)&&Tt.splice(Tt.indexOf(this),1)}};var bu=new WeakMap;function Kg(e,n){let t=n;for(;t;){if(bu.get(t)===e)return!0;t=Object.getPrototypeOf(t)}return!1}function _e(e){return n=>{if(Kg(e,n))return n;let t=e(n);return bu.set(t,e),t}}function xu(e,n){return e.split(".").reduce((t,i)=>t?t[i]:void 0,n)}function yu(e,n,t){let i=e.split("."),r=i.pop(),o=i.reduce((s,a)=>s[a],t);o[r]=n}var Gs={},Yg=/([A-Z])/gu;function ku(e){return Gs[e]||(Gs[e]=e.replace(Yg,"-$1").toLowerCase()),Gs[e]}function wu(e){return e[0].toUpperCase()+e.substring(1)}function Xs(e){let[n,t]=e.split("("),i=t.replace(")","").split(",").map(r=>r.trim());return{method:n,observerProps:i}}function Ks(e,n){return Object.prototype.hasOwnProperty.call(e,n)||(e[n]=new Map(e[n])),e[n]}var Qg=e=>{class n extends e{static createProperty(i,r){[String,Boolean,Number,Array].includes(r)&&(r={type:r}),r?.reflectToAttribute&&(r.reflect=!0),super.createProperty(i,r)}static getOrCreateMap(i){return Ks(this,i)}static finalize(){if(window.litIssuedWarnings&&(window.litIssuedWarnings.add("no-override-create-property"),window.litIssuedWarnings.add("no-override-get-property-descriptor")),super.finalize(),Array.isArray(this.observers)){let i=this.getOrCreateMap("__complexObservers");this.observers.forEach(r=>{let{method:o,observerProps:s}=Xs(r);i.set(o,s)})}}static addCheckedInitializer(i){super.addInitializer(r=>{r instanceof this&&i(r)})}static getPropertyDescriptor(i,r,o){let s=super.getPropertyDescriptor(i,r,o),a=s;if(this.getOrCreateMap("__propKeys").set(i,r),o.sync&&(a={get:s.get,set(l){let c=this[i];$n(l,c)&&(this[r]=l,this.requestUpdate(i,c,o),this.hasUpdated&&this.performUpdate())},configurable:!0,enumerable:!0}),o.readOnly){let l=a.set;this.addCheckedInitializer(c=>{c[`_set${wu(i)}`]=function(u){l.call(c,u)}}),a={get:a.get,set(){},configurable:!0,enumerable:!0}}if("value"in o&&this.addCheckedInitializer(l=>{let c=typeof o.value=="function"?o.value.call(l):o.value;o.readOnly?l[`_set${wu(i)}`](c):l[i]=c}),o.observer){let l=o.observer;this.getOrCreateMap("__observers").set(i,l),this.addCheckedInitializer(c=>{c[l]||console.warn(`observer method ${l} not defined`)})}if(o.notify){if(!this.__notifyProps)this.__notifyProps=new Set;else if(!this.hasOwnProperty("__notifyProps")){let l=this.__notifyProps;this.__notifyProps=new Set(l)}this.__notifyProps.add(i)}if(o.computed){let l=`__assignComputed${i}`,c=Xs(o.computed);this.prototype[l]=function(...u){this[i]=this[c.method](...u)},this.getOrCreateMap("__computedObservers").set(l,c.observerProps)}return o.attribute||(o.attribute=ku(i)),a}static get polylitConfig(){return{asyncFirstRender:!1}}connectedCallback(){super.connectedCallback();let{polylitConfig:i}=this.constructor;!this.hasUpdated&&!i.asyncFirstRender&&this.performUpdate()}firstUpdated(){super.firstUpdated(),this.$||(this.$={}),this.renderRoot.querySelectorAll("[id]").forEach(i=>{this.$[i.id]=i})}ready(){}willUpdate(i){this.constructor.__computedObservers&&this.__runComplexObservers(i,this.constructor.__computedObservers)}updated(i){let r=this.__isReadyInvoked;this.__isReadyInvoked=!0,this.constructor.__observers&&this.__runObservers(i,this.constructor.__observers),this.constructor.__complexObservers&&this.__runComplexObservers(i,this.constructor.__complexObservers),this.__dynamicPropertyObservers&&this.__runDynamicObservers(i,this.__dynamicPropertyObservers),this.__dynamicMethodObservers&&this.__runComplexObservers(i,this.__dynamicMethodObservers),this.constructor.__notifyProps&&this.__runNotifyProps(i,this.constructor.__notifyProps),r||this.ready()}setProperties(i){Object.entries(i).forEach(([r,o])=>{let s=this.constructor.__propKeys.get(r),a=this[s];this[s]=o,this.requestUpdate(r,a)}),this.hasUpdated&&this.performUpdate()}_createMethodObserver(i){let r=Ks(this,"__dynamicMethodObservers"),{method:o,observerProps:s}=Xs(i);r.set(o,s)}_createPropertyObserver(i,r){Ks(this,"__dynamicPropertyObservers").set(r,i)}__runComplexObservers(i,r){r.forEach((o,s)=>{o.some(a=>i.has(a))&&(this[s]?this[s](...o.map(a=>this[a])):console.warn(`observer method ${s} not defined`))})}__runDynamicObservers(i,r){r.forEach((o,s)=>{i.has(o)&&this[s]&&this[s](this[o],i.get(o))})}__runObservers(i,r){i.forEach((o,s)=>{let a=r.get(s);a!==void 0&&this[a]&&this[a](this[s],o)})}__runNotifyProps(i,r){i.forEach((o,s)=>{r.has(s)&&this.dispatchEvent(new CustomEvent(`${ku(s)}-changed`,{detail:{value:this[s]}}))})}_get(i,r){return xu(i,r)}_set(i,r,o){yu(i,r,o)}}return B(n,"enabledWarnings",[]),n},Ee=_e(Qg);function _t(e){try{CSS.registerProperty(e)}catch(n){if(n instanceof DOMException&&n.name==="InvalidModificationError")console.warn(`The CSS property ${e.name} has already been registered.`);else throw n}}var Kr=(e,...n)=>{let t=document.createElement("style");t.id=e,t.textContent=n.map(i=>i.toString()).join(`
`),document.head.insertAdjacentElement("afterbegin",t)};["--vaadin-text-color","--vaadin-text-color-disabled","--vaadin-text-color-secondary","--vaadin-border-color","--vaadin-border-color-secondary","--vaadin-background-color"].forEach(e=>{_t({name:e,syntax:"<color>",inherits:!0,initialValue:"transparent"})});Kr("vaadin-base",K`
    @layer vaadin.base {
      html {
        /* Background color */
        --vaadin-background-color: light-dark(#fff, #222);

        /* Container colors */
        --vaadin-background-container: color-mix(in oklab, var(--vaadin-text-color) 5%, var(--vaadin-background-color));
        --vaadin-background-container-strong: color-mix(
          in oklab,
          var(--vaadin-text-color) 10%,
          var(--vaadin-background-color)
        );

        /* Border colors */
        --vaadin-border-color-secondary: color-mix(in oklab, var(--vaadin-text-color) 24%, transparent);
        --vaadin-border-color: color-mix(in oklab, var(--vaadin-text-color) 48%, transparent); /* Above 3:1 contrast */

        /* Text colors */
        /* Above 3:1 contrast */
        --vaadin-text-color-disabled: color-mix(in oklab, var(--vaadin-text-color) 48%, transparent);
        /* Above 4.5:1 contrast */
        --vaadin-text-color-secondary: color-mix(in oklab, var(--vaadin-text-color) 68%, transparent);
        /* Above 7:1 contrast */
        --vaadin-text-color: light-dark(#1f1f1f, white);

        /* Padding */
        --vaadin-padding-xs: 6px;
        --vaadin-padding-s: 8px;
        --vaadin-padding-m: 12px;
        --vaadin-padding-l: 16px;
        --vaadin-padding-xl: 24px;
        --vaadin-padding-block-container: var(--vaadin-padding-xs);
        --vaadin-padding-inline-container: var(--vaadin-padding-s);

        /* Gap/spacing */
        --vaadin-gap-xs: 6px;
        --vaadin-gap-s: 8px;
        --vaadin-gap-m: 12px;
        --vaadin-gap-l: 16px;
        --vaadin-gap-xl: 24px;

        /* Border radius */
        --vaadin-radius-s: 3px;
        --vaadin-radius-m: 6px;
        --vaadin-radius-l: 12px;

        /* Focus outline */
        --vaadin-focus-ring-width: 2px;
        --vaadin-focus-ring-color: var(--vaadin-text-color);

        /* Icons, used as mask-image */
        --_vaadin-icon-arrow-up: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>');
        --_vaadin-icon-calendar: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>');
        --_vaadin-icon-checkmark: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>');
        --_vaadin-icon-checkmark-small: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="3.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>');
        --_vaadin-icon-chevron-down: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>');
        --_vaadin-icon-chevron-right: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>');
        --_vaadin-icon-clock: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="10"/></svg>');
        --_vaadin-icon-cross: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>');
        --_vaadin-icon-cross-small: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="3.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>');
        --_vaadin-icon-drag: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><path d="M11 7c0 .82843-.6716 1.5-1.5 1.5C8.67157 8.5 8 7.82843 8 7s.67157-1.5 1.5-1.5c.8284 0 1.5.67157 1.5 1.5Zm0 5c0 .8284-.6716 1.5-1.5 1.5-.82843 0-1.5-.6716-1.5-1.5s.67157-1.5 1.5-1.5c.8284 0 1.5.6716 1.5 1.5Zm0 5c0 .8284-.6716 1.5-1.5 1.5-.82843 0-1.5-.6716-1.5-1.5s.67157-1.5 1.5-1.5c.8284 0 1.5.6716 1.5 1.5Zm5-10c0 .82843-.6716 1.5-1.5 1.5S13 7.82843 13 7s.6716-1.5 1.5-1.5S16 6.17157 16 7Zm0 5c0 .8284-.6716 1.5-1.5 1.5S13 12.8284 13 12s.6716-1.5 1.5-1.5 1.5.6716 1.5 1.5Zm0 5c0 .8284-.6716 1.5-1.5 1.5S13 17.8284 13 17s.6716-1.5 1.5-1.5 1.5.6716 1.5 1.5Z" fill="currentColor"/></svg>');
        --_vaadin-icon-ellipsis: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>');
        --_vaadin-icon-eye: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" /><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>');
        --_vaadin-icon-eye-slash: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>');
        --_vaadin-icon-file: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>');
        --_vaadin-icon-fullscreen: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" /></svg>');
        --_vaadin-icon-image: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>');
        --_vaadin-icon-link: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>');
        --_vaadin-icon-menu: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" /></svg>');
        --_vaadin-icon-minus: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>');
        --_vaadin-icon-paper-airplane: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5" /></svg>');
        --_vaadin-icon-pen: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg>');
        --_vaadin-icon-play: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" /></svg>');
        --_vaadin-icon-plus: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>');
        --_vaadin-icon-redo: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/></svg>');
        --_vaadin-icon-refresh: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><path d="M22 10C22 10 19.995 7.26822 18.3662 5.63824C16.7373 4.00827 14.4864 3 12 3C7.02944 3 3 7.02944 3 12C3 16.9706 7.02944 21 12 21C16.1031 21 19.5649 18.2543 20.6482 14.5M22 10V4M22 10H16" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
        --_vaadin-icon-resize: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path fill-rule="evenodd" clip-rule="evenodd" d="M18.5303 7.46967c.2929.29289.2929.76777 0 1.06066L8.53033 18.5304c-.29289.2929-.76777.2929-1.06066 0s-.29289-.7678 0-1.0607L17.4697 7.46967c.2929-.29289.7677-.29289 1.0606 0Zm0 4.50003c.2929.2929.2929.7678 0 1.0607l-5.5 5.5c-.2929.2928-.7677.2928-1.0606 0-.2929-.2929-.2929-.7678 0-1.0607l5.4999-5.5c.2929-.2929.7678-.2929 1.0607 0Zm0 4.5c.2929.2928.2929.7677 0 1.0606l-1 1.0001c-.2929.2928-.7677.2929-1.0606 0-.2929-.2929-.2929-.7678 0-1.0607l1-1c.2929-.2929.7677-.2929 1.0606 0Z" fill="currentColor"/></svg>');
        --_vaadin-icon-slash: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect x="13.7812" y="4.22583" width="1.5" height="16" rx="0.75" transform="rotate(20 13.7812 4.22583)" fill="currentColor"/></svg>');
        --_vaadin-icon-sort: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="8" height="12" viewBox="0 0 8 12" fill="none"><path d="M7.49854 6.99951C7.92795 6.99951 8.15791 7.50528 7.87549 7.82861L4.37646 11.8296C4.17728 12.0571 3.82272 12.0571 3.62354 11.8296L0.125488 7.82861C-0.157248 7.50531 0.0719873 6.99956 0.501465 6.99951H7.49854ZM3.62354 0.17041C3.82275 -0.0573875 4.17725 -0.0573848 4.37646 0.17041L7.87549 4.17041C8.15825 4.49373 7.92806 5.00049 7.49854 5.00049L0.501465 4.99951C0.0719873 4.99946 -0.157248 4.49371 0.125488 4.17041L3.62354 0.17041Z" fill="black"/></svg>');
        --_vaadin-icon-undo: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>');
        --_vaadin-icon-upload: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>');
        --_vaadin-icon-user: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>');
        --_vaadin-icon-warn: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>');

        /* Cursors for interactive elements */
        --vaadin-clickable-cursor: pointer;
        --vaadin-disabled-cursor: not-allowed;

        /* Use units so that the values can be used in calc() */
        --safe-area-inset-top: env(safe-area-inset-top, 0px);
        --safe-area-inset-right: env(safe-area-inset-right, 0px);
        --safe-area-inset-bottom: env(safe-area-inset-bottom, 0px);
        --safe-area-inset-left: env(safe-area-inset-left, 0px);
        --safe-area-inset-inline-start: var(--safe-area-inset-left);
        --safe-area-inset-inline-end: var(--safe-area-inset-right);

        &:dir(rtl) {
          --safe-area-inset-inline-start: var(--safe-area-inset-right);
          --safe-area-inset-inline-end: var(--safe-area-inset-left);
        }
      }

      @supports not (color: hsl(0 0 0)) {
        html {
          --_vaadin-safari-17-deg: 1deg;
        }
      }

      @media (forced-colors: active) {
        html {
          --vaadin-background-color: Canvas;
          --vaadin-border-color: CanvasText;
          --vaadin-border-color-secondary: CanvasText;
          --vaadin-text-color-disabled: CanvasText;
          --vaadin-text-color-secondary: CanvasText;
          --vaadin-text-color: CanvasText;
          --vaadin-icon-color: CanvasText;
          --vaadin-focus-ring-color: Highlight;
        }
      }
    }
  `);var Cu=[{name:"--vaadin-overlay-animation-duration",syntax:"<time>",initialValue:"0s"},{name:"--vaadin-overlay-animation-delay",syntax:"<time>",initialValue:"0s"},{name:"--vaadin-overlay-animation-timing-function",syntax:"*",initialValue:"ease"},{name:"--vaadin-overlay-opacity-closed",syntax:"<number>",initialValue:"0"},{name:"--vaadin-overlay-translate-closed",syntax:"<length>+ | <percentage>+",initialValue:"0px"},{name:"--vaadin-overlay-scale-closed",syntax:"<number> | <percentage>",initialValue:"1"},{name:"--vaadin-overlay-transform-closed",syntax:"*"}];Cu.forEach(e=>{_t({inherits:!1,...e})});var e_=ki(Cu.map(({name:e})=>`${e}: inherit;`).join(`
`)),Au=K`
  :host,
  [part='overlay'],
  [part='backdrop'] {
    ${e_}
  }

  :host(:where([opening], [closing])) {
    /* This empty animation only reports the state, the parts run the visible animation */
    animation-name: --no-op;
    animation-duration: var(--vaadin-overlay-animation-duration);
    animation-delay: var(--vaadin-overlay-animation-delay);
  }

  :host(:where([closing])) [part='overlay'],
  :host(:where([closing])) ::slotted(*) {
    pointer-events: none !important;
  }

  :host(:where([opening], [closing])) :is([part='overlay'], [part='backdrop']) {
    animation-name: --fade, --transform;
    animation-duration: var(--vaadin-overlay-animation-duration);
    animation-timing-function: var(--vaadin-overlay-animation-timing-function);
    animation-delay: var(--vaadin-overlay-animation-delay);
    /* Fill backwards only, so the closed value applies during the delay without overriding theme styles */
    animation-fill-mode: backwards;

    @media (prefers-reduced-motion) {
      animation-name: --fade;
    }
  }

  :host(:where([opening], [closing])) [part='backdrop'] {
    animation-name: --fade;
    animation-timing-function: linear;
    --vaadin-overlay-opacity-closed: 0;
  }

  :host(:where([closing])) :is([part='overlay'], [part='backdrop']) {
    animation-direction: reverse;
    animation-fill-mode: both;
  }

  @keyframes --no-op {
  }

  /* Only the closed state is declared, so the animations end at the value the part already has */
  @keyframes --transform {
    0% {
      transform: var(--vaadin-overlay-transform-closed);
      translate: var(--vaadin-overlay-translate-closed);
      scale: var(--vaadin-overlay-scale-closed);
    }
  }

  @keyframes --fade {
    0% {
      opacity: var(--vaadin-overlay-opacity-closed);
    }
  }
`;var t_=K`
  :host {
    z-index: 200;
    position: fixed;

    /* Despite of what the names say, <vaadin-overlay> is just a container
          for position/sizing/alignment. The actual overlay is the overlay part. */

    /* Default position constraints. Themes can
          override this to adjust the gap between the overlay and the viewport. */
    inset: max(env(safe-area-inset-top, 0px), var(--vaadin-overlay-viewport-inset, 8px))
      max(env(safe-area-inset-right, 0px), var(--vaadin-overlay-viewport-inset, 8px))
      max(env(safe-area-inset-bottom, 0px), var(--vaadin-overlay-viewport-bottom))
      max(env(safe-area-inset-left, 0px), var(--vaadin-overlay-viewport-inset, 8px));

    /* Override native [popover] user agent styles */
    width: auto;
    height: auto;
    border: none;
    padding: 0;
    background-color: transparent;
    overflow: visible;

    /* Use flexbox alignment for the overlay part. */
    display: flex;
    flex-direction: column; /* makes dropdowns sizing easier */
    /* Align to center by default. */
    align-items: center;
    justify-content: center;

    /* Allow centering when max-width/max-height applies. */
    margin: auto;

    /* The host is not clickable, only the overlay part is. */
    pointer-events: none;

    /* Remove tap highlight on touch devices. */
    -webkit-tap-highlight-color: transparent;

    /* CSS API for host */
    --vaadin-overlay-viewport-bottom: 8px;
  }

  :host([hidden]),
  :host(:not([opened]):not([closing])),
  :host(:not([opened]):not([closing])) [part='overlay'] {
    display: none !important;
  }

  :host([suppressed]) [part='overlay'],
  :host([suppressed]) ::slotted(*) {
    pointer-events: none !important;
  }

  [part='overlay'] {
    color: var(--vaadin-overlay-text-color, var(--vaadin-text-color));
    background: var(--vaadin-overlay-background, var(--vaadin-background-color));
    border: var(--vaadin-overlay-border-width, 1px) solid
      var(--vaadin-overlay-border-color, var(--vaadin-border-color-secondary));
    border-radius: var(--vaadin-overlay-border-radius, var(--vaadin-radius-m));
    box-shadow: var(--vaadin-overlay-shadow, 0 8px 24px -4px rgba(0, 0, 0, 0.3));
    box-sizing: border-box;
    max-width: 100%;
    overflow: auto;
    overscroll-behavior: contain;
    pointer-events: auto;
    -webkit-tap-highlight-color: initial;

    /* CSS reset for font styles */
    font: initial;
    letter-spacing: initial;
    text-align: initial;
    text-decoration: initial;
    text-indent: initial;
    text-transform: initial;
    user-select: text;
    white-space: initial;
    word-spacing: initial;

    /* Inherit font-family */
    font-family: inherit;
  }

  [part='backdrop'] {
    background: var(--vaadin-overlay-backdrop-background, rgba(0, 0, 0, 0.2));
    content: '';
    inset: 0;
    pointer-events: auto;
    position: fixed;
    z-index: -1;
  }

  [part='overlay']:focus-visible {
    outline: var(--vaadin-focus-ring-width) solid var(--vaadin-focus-ring-color);
  }

  @media (forced-colors: active) {
    [part='overlay'] {
      border: 3px solid !important;
    }
  }
`,Eu=[t_,Au];var Yr=e=>e.test(navigator.userAgent),Ys=e=>e.test(navigator.platform),n_=e=>e.test(navigator.vendor),Ty=Yr(/Android/u),Sy=Yr(/Chrome/u)&&n_(/Google Inc/u),Dy=Yr(/Firefox/u),i_=Ys(/^iPad/u)||Ys(/^Mac/u)&&navigator.maxTouchPoints>1,r_=Ys(/^iPhone/u),Ru=r_||i_,My=Yr(/^((?!chrome|android).)*safari/iu),Tu=(()=>{try{return document.createEvent("TouchEvent"),!0}catch{return!1}})();var o_=new WeakSet;function Su(e){o_.add(e)}var ea=!1;window.addEventListener("keydown",()=>{ea=!0},{capture:!0});window.addEventListener("mousedown",()=>{ea=!1},{capture:!0});function Hi(){let e=document.activeElement||document.body;for(;e.shadowRoot&&e.shadowRoot.activeElement;)e=e.shadowRoot.activeElement;return e}function St(){return ea}function Du(e){let n=e.style;if(n.visibility==="hidden"||n.display==="none")return!0;let t=window.getComputedStyle(e);return t.visibility==="hidden"||t.display==="none"}function s_(e,n){let t=Math.max(e.tabIndex,0),i=Math.max(n.tabIndex,0);return t===0||i===0?i>t:t>i}function a_(e,n){let t=[];for(;e.length>0&&n.length>0;)s_(e[0],n[0])?t.push(n.shift()):t.push(e.shift());return t.concat(e,n)}function Qs(e){let n=e.length;if(n<2)return e;let t=Math.ceil(n/2),i=Qs(e.slice(0,t)),r=Qs(e.slice(t));return a_(i,r)}function Mu(e){return e.checkVisibility?!e.checkVisibility({visibilityProperty:!0}):e.offsetParent===null&&e.clientWidth===0&&e.clientHeight===0?!0:Du(e)}function l_(e){return e.matches("input, select, textarea, button, object")?e.matches(":not([disabled])"):e.matches("a[href], area[href], iframe, [tabindex], [contentEditable]")}function Ht(e){return e.getRootNode().activeElement===e}function c_(e){if(!l_(e))return-1;let n=e.getAttribute("tabindex")||0;return Number(n)}function Iu(e,n){if(e.nodeType!==Node.ELEMENT_NODE||Du(e))return!1;let t=e,i=c_(t),r=i>0;i>=0&&n.push(t);let o;return t.localName==="slot"?o=t.assignedNodes({flatten:!0}):o=(t.shadowRoot||t).children,[...o].forEach(s=>{r=Iu(s,n)||r}),r}function Qr(e){let n=[];return Iu(e,n)?Qs(n):n}var eo=class{saveFocus(n){this.focusNode=n||Hi()}restoreFocus(n){let t=this.focusNode;if(!t)return;let i={preventScroll:n?n.preventScroll:!1,focusVisible:n?n.focusVisible:!1};Hi()===document.body?setTimeout(()=>t.focus(i)):t.focus(i),this.focusNode=null}};var ta=[];var Ze,qi,na,Wi,Fu,to=class{constructor(n){U(this,Ze);B(this,"trapNode",null);U(this,Wi,n=>{if(this.trapNode&&this===Array.from(ta).pop()&&n.key==="Tab"){if(n.defaultPrevented)return;n.preventDefault();let t=n.shiftKey;I(this,Ze,Fu).call(this,t)}});this.host=n}hostConnected(){document.addEventListener("keydown",R(this,Wi))}hostDisconnected(){document.removeEventListener("keydown",R(this,Wi))}trapFocus(n){if(this.trapNode=n,R(this,Ze,qi).length===0)throw this.trapNode=null,new Error("The trap node should have at least one focusable descendant or be focusable itself.");ta.push(this),R(this,Ze,na)===-1&&R(this,Ze,qi)[0].focus({focusVisible:St()})}releaseFocus(){this.trapNode=null,ta.pop()}};Ze=new WeakSet,qi=function(){return Qr(this.trapNode)},na=function(){let n=R(this,Ze,qi);return n.indexOf(n.filter(Ht).pop())},Wi=new WeakMap,Fu=function(n=!1){let t=R(this,Ze,qi),i=n?-1:1,r=R(this,Ze,na),o=(t.length+r+i)%t.length,s=t[o];s.focus({focusVisible:!0}),s.localName==="input"&&s.select()};var Lu=e=>{var n,Pu,i;return i=class extends e{constructor(){super();U(this,n);this.__manageFocus=this.constructor.manageFocus,this.__manageFocus&&(this.__focusTrapController=new to(this),this.__focusRestorationController=new eo)}static get properties(){return{focusTrap:{type:Boolean,value:!1},autofocus:{type:Boolean,value:!1},restoreFocusOnClose:{type:Boolean,value:!1},restoreFocusNode:{type:HTMLElement}}}static get manageFocus(){return!0}get _contentRoot(){return this}ready(){super.ready(),this.__manageFocus&&(this.addController(this.__focusTrapController),this.addController(this.__focusRestorationController))}get _focusRoot(){return this.$.overlay}_resetFocus(){if(this.__manageFocus&&(this.focusTrap&&this.__focusTrapController.releaseFocus(),this.restoreFocusOnClose&&this._shouldRestoreFocus())){let s=St(),a=!s;this.__focusRestorationController.restoreFocus({preventScroll:a,focusVisible:s})}}_saveFocus(){this.__manageFocus&&this.restoreFocusOnClose&&this.__focusRestorationController.saveFocus(this.restoreFocusNode)}_initFocus(){if(!this.__manageFocus||Mu(this._focusRoot))return;let s=Qr(this._focusRoot);s.some(Ht)||(s.find(l=>I(this,n,Pu).call(this,l))??(this.autofocus?s[0]:null))?.focus({focusVisible:St()}),this.focusTrap&&this.__focusTrapController.trapFocus(this._focusRoot)}_shouldRestoreFocus(){let s=Hi();return s===document.body||this._deepContains(s)}_deepContains(s){if(this._contentRoot.contains(s))return!0;let a=s,l=s.ownerDocument;for(;a&&a!==l&&a!==this._contentRoot;)a=a.assignedSlot||a.parentNode||a.host;return a===this._contentRoot}},n=new WeakSet,Pu=function(s){let a=this._focusRoot,l=s;for(;l&&l!==a&&l!==this;){if(l.autofocus&&(l===s||customElements.get(l.localName)))return!0;l=l.assignedSlot||l.parentNode||l.host}return!1},i};var no=new Set,io=()=>[...no].filter(e=>!e.hasAttribute("closing")),u_=e=>{let n=io(),t=n.indexOf(e);return t===-1?[]:n.slice(t+1)},h_=(e,n)=>e._deepContains(n),Ou=(e,n=t=>!0)=>{let t=io().filter(n);return e===t.pop()},Nu=e=>class extends e{get _last(){return Ou(this)}get _isAttached(){return no.has(this)}bringToFront(){if(Ou(this))return;let t=u_(this),i=t.filter(r=>r._hasOverlayPositionMixin&&h_(this,r));i.length!==t.length&&[this,...i].forEach(r=>{r.matches(":popover-open")&&(r.hidePopover(),r.showPopover()),r._removeAttachedInstance(),r._appendAttachedInstance()})}_enterModalState(){document.body.style.pointerEvents!=="none"&&(this._previousDocumentPointerEvents=document.body.style.pointerEvents,document.body.style.pointerEvents="none"),io().forEach(t=>{t!==this&&t.toggleAttribute("suppressed",!0)})}_exitModalState(){this._previousDocumentPointerEvents!==void 0&&(document.body.style.pointerEvents=this._previousDocumentPointerEvents,delete this._previousDocumentPointerEvents);let t=io(),i;for(;(i=t.pop())&&!(i!==this&&(i.toggleAttribute("suppressed",!1),!i.modeless)););}_appendAttachedInstance(){no.add(this)}_removeAttachedInstance(){this._isAttached&&no.delete(this)}};function $u(e,n){let t=null,i,r=document.documentElement;function o(){i&&clearTimeout(i),t?.disconnect(),t=null}function s(a=!1,l=1){o();let{left:c,top:u,width:d,height:f}=e.getBoundingClientRect();if(a||n(),!d||!f)return;let m=Math.floor(u),p=Math.floor(r.clientWidth-(c+d)),y=Math.floor(r.clientHeight-(u+f)),v=Math.floor(c),D={rootMargin:`${-m}px ${-p}px ${-y}px ${-v}px`,threshold:Math.max(0,Math.min(1,l))||1},_=!0;function w(b){let A=b[0].intersectionRatio;if(A!==l){if(!_)return s();A?s(!1,A):i=setTimeout(()=>{s(!1,1e-7)},1e3)}_=!1}t=new IntersectionObserver(w,D),t.observe(e)}return s(!0),o}function zu(e){return e.getAnimations().filter(n=>n instanceof CSSAnimation&&n.effect.getComputedTiming().activeDuration>0)}function Pe(e,n,t){let i=[e];e.owner&&i.push(e.owner),typeof t=="string"?i.forEach(r=>{r.setAttribute(n,t)}):t?i.forEach(r=>{r.setAttribute(n,"")}):i.forEach(r=>{r.removeAttribute(n)})}var Bu=e=>class extends Lu(Nu(e)){static get properties(){return{opened:{type:Boolean,notify:!0,observer:"_openedChanged",reflectToAttribute:!0,sync:!0},owner:{type:Object,sync:!0},model:{type:Object,sync:!0},renderer:{type:Object,sync:!0},modeless:{type:Boolean,value:!1,reflectToAttribute:!0,observer:"_modelessChanged",sync:!0},hidden:{type:Boolean,reflectToAttribute:!0,observer:"_hiddenChanged",sync:!0},withBackdrop:{type:Boolean,value:!1,reflectToAttribute:!0,observer:"_withBackdropChanged",sync:!0}}}static get observers(){return["_rendererOrDataChanged(renderer, owner, model, opened)"]}get _rendererRoot(){return this}constructor(){super(),this._boundMouseDownListener=this._mouseDownListener.bind(this),this._boundMouseUpListener=this._mouseUpListener.bind(this),this._boundOutsideClickListener=this._outsideClickListener.bind(this),this._boundKeydownListener=this._keydownListener.bind(this),Ru&&(this._boundIosResizeListener=()=>this._detectIosNavbar())}firstUpdated(){super.firstUpdated(),this.popover="manual",this.addEventListener("click",()=>{}),this.$.backdrop&&this.$.backdrop.addEventListener("click",()=>{})}connectedCallback(){super.connectedCallback(),this._boundIosResizeListener&&(this._detectIosNavbar(),window.addEventListener("resize",this._boundIosResizeListener)),this.opened&&this._attachOverlay()}disconnectedCallback(){super.disconnectedCallback(),this.__scheduledOpen&&(cancelAnimationFrame(this.__scheduledOpen),this.__scheduledOpen=null),this._boundIosResizeListener&&window.removeEventListener("resize",this._boundIosResizeListener)}requestContentUpdate(){this.renderer&&this.renderer.call(this.owner,this._rendererRoot,this.owner,this.model)}close(t){let i=new CustomEvent("vaadin-overlay-close",{bubbles:!0,cancelable:!0,detail:{overlay:this,sourceEvent:t}});this.dispatchEvent(i),document.body.dispatchEvent(i),i.defaultPrevented||(this.opened=!1)}setBounds(t,i=!0){let r=this.$.overlay,o={...t};i&&r.style.position!=="absolute"&&(r.style.position="absolute"),Object.keys(o).forEach(s=>{o[s]!==null&&!isNaN(o[s])&&(o[s]=`${o[s]}px`)}),Object.assign(r.style,o)}_detectIosNavbar(){if(!this.opened)return;let t=window.innerHeight,r=window.innerWidth>t,o=document.documentElement.clientHeight;r&&o>t?this.style.setProperty("--vaadin-overlay-viewport-bottom",`${o-t}px`):this.style.setProperty("--vaadin-overlay-viewport-bottom","0px")}_shouldAddGlobalListeners(){return!this.modeless}_addGlobalListeners(){this.__hasGlobalListeners||(this.__hasGlobalListeners=!0,document.addEventListener("mousedown",this._boundMouseDownListener),document.addEventListener("mouseup",this._boundMouseUpListener),document.documentElement.addEventListener("click",this._boundOutsideClickListener,!0))}_removeGlobalListeners(){this.__hasGlobalListeners&&(this.__hasGlobalListeners=!1,document.removeEventListener("mousedown",this._boundMouseDownListener),document.removeEventListener("mouseup",this._boundMouseUpListener),document.documentElement.removeEventListener("click",this._boundOutsideClickListener,!0))}_rendererOrDataChanged(t,i,r,o){let s=this._oldOwner!==i||this._oldModel!==r;this._oldModel=r,this._oldOwner=i;let a=this._oldRenderer!==t,l=this._oldRenderer!==void 0;this._oldRenderer=t;let c=this._oldOpened!==o;this._oldOpened=o,a&&l&&(this._rendererRoot.innerHTML="",delete this._rendererRoot._$litPart$),o&&t&&(a||c||s)&&this.requestContentUpdate()}_modelessChanged(t){this.opened&&(this._shouldAddGlobalListeners()?this._addGlobalListeners():this._removeGlobalListeners()),t?this._exitModalState():this.opened&&this._enterModalState(),Pe(this,"modeless",t)}_withBackdropChanged(t){Pe(this,"with-backdrop",t)}_openedChanged(t,i){if(t){if(!this.isConnected){this.opened=!1;return}this._saveFocus(),this._animatedOpening(),this.__scheduledOpen=requestAnimationFrame(()=>{setTimeout(()=>{this._initFocus();let r=new CustomEvent("vaadin-overlay-open",{detail:{overlay:this},bubbles:!0});this.dispatchEvent(r),document.body.dispatchEvent(r)})}),document.addEventListener("keydown",this._boundKeydownListener),this._shouldAddGlobalListeners()&&this._addGlobalListeners()}else i&&(this.__scheduledOpen&&(cancelAnimationFrame(this.__scheduledOpen),this.__scheduledOpen=null),this._resetFocus(),this._animatedClosing(),document.removeEventListener("keydown",this._boundKeydownListener),this._shouldAddGlobalListeners()&&this._removeGlobalListeners())}_hiddenChanged(t){t&&this.hasAttribute("closing")&&this._flushAnimation("closing")}_enqueueAnimation(t,i){let r=zu(this);if(r.length===0){i();return}let o=`__${t}Handler`,s=()=>{this[o]===s&&(delete this[o],i())};this[o]=s,Promise.all(r.map(a=>a.finished)).then(s,s)}_flushAnimation(t){let i=`__${t}Handler`;typeof this[i]=="function"&&this[i]()}_animatedOpening(){this._isAttached&&this.hasAttribute("closing")&&this._flushAnimation("closing"),this._attachOverlay(),this._appendAttachedInstance(),this.modeless||this._enterModalState(),Pe(this,"opening",!0),this._enqueueAnimation("opening",()=>{this._finishOpening()})}_attachOverlay(){this.matches(":popover-open")||this.showPopover()}_finishOpening(){Pe(this,"opening",!1)}_finishClosing(){this._detachOverlay(),this._removeAttachedInstance(),this.toggleAttribute("suppressed",!1),Pe(this,"closing",!1),this.dispatchEvent(new CustomEvent("vaadin-overlay-closed"))}_animatedClosing(){this.hasAttribute("opening")&&this._flushAnimation("opening"),this._isAttached&&(this._exitModalState(),Pe(this,"closing",!0),this.dispatchEvent(new CustomEvent("vaadin-overlay-closing")),this._enqueueAnimation("closing",()=>{this._finishClosing()}))}_detachOverlay(){this.hidePopover()}_mouseDownListener(t){this._mouseDownInside=t.composedPath().indexOf(this.$.overlay)>=0}_mouseUpListener(t){this._mouseUpInside=t.composedPath().indexOf(this.$.overlay)>=0}_shouldCloseOnOutsideClick(t){return this._last}_outsideClickListener(t){if(t.composedPath().includes(this.$.overlay)||this._mouseDownInside||this._mouseUpInside){this._mouseDownInside=!1,this._mouseUpInside=!1;return}if(!this._shouldCloseOnOutsideClick(t))return;let i=new CustomEvent("vaadin-overlay-outside-click",{cancelable:!0,detail:{sourceEvent:t}});this.dispatchEvent(i),this.opened&&!i.defaultPrevented&&(this.close(t),!this.opened&&!this.modeless&&Su(t))}_keydownListener(t){if(!(!this._last||t.defaultPrevented)&&!(!this._shouldAddGlobalListeners()&&!t.composedPath().includes(this._focusRoot))&&t.key==="Escape"){let i=new CustomEvent("vaadin-overlay-escape-press",{cancelable:!0,detail:{sourceEvent:t}});this.dispatchEvent(i),this.opened&&!i.defaultPrevented&&this.close(t)}}};function ju(e){let n=[];for(;e;){if(e.nodeType===Node.DOCUMENT_NODE){n.push(e);break}if(e.nodeType===Node.DOCUMENT_FRAGMENT_NODE){n.push(e),e=e.host;continue}if(e.assignedSlot){e=e.assignedSlot;continue}e=e.parentNode}return n}function ia(e){return new Set(e?e.split(" ").filter(Boolean):[])}function Uu(e){return e?[...e].join(" "):""}function st(e,n,t){t?e.setAttribute(n,t):e.removeAttribute(n)}function Hu(e){return ia(Array.isArray(e)?e.join(" "):e)}function Vi(e,n,t){t=Hu(t);let i=ia(e.getAttribute(n));t.forEach(r=>i.add(r)),st(e,n,Uu(i))}function Ji(e,n,t){t=Hu(t);let i=ia(e.getAttribute(n));t.forEach(r=>i.delete(r)),st(e,n,Uu(i))}function ro(e){return e.nodeType===Node.TEXT_NODE&&e.textContent.trim()===""}function qu(e){return e?!!(e.nodeType===Node.ELEMENT_NODE&&(customElements.get(e.localName)||e.children.length>0)||e.textContent?.trim()):!1}var ra={start:"top",end:"bottom"},oa={start:"left",end:"right"},Wu=new ResizeObserver(e=>{setTimeout(()=>{e.forEach(n=>{n.target.__overlay&&n.target.__overlay._updatePosition()})})}),Vu=e=>class extends e{static get properties(){return{positionTarget:{type:Object,value:null,sync:!0},horizontalAlign:{type:String,value:"start",sync:!0},verticalAlign:{type:String,value:"top",sync:!0},noHorizontalOverlap:{type:Boolean,value:!1,sync:!0},noVerticalOverlap:{type:Boolean,value:!1,sync:!0},requiredVerticalSpace:{type:Number,value:0,sync:!0}}}constructor(){super(),this._hasOverlayPositionMixin=!0,this.__onScroll=this.__onScroll.bind(this),this._updatePosition=this._updatePosition.bind(this)}connectedCallback(){super.connectedCallback(),this.opened&&this.__addUpdatePositionEventListeners()}disconnectedCallback(){super.disconnectedCallback(),this.__removeUpdatePositionEventListeners()}updated(t){if(super.updated(t),t.has("positionTarget")){let r=t.get("positionTarget");this.__oldContentWidth=void 0,this.__oldContentHeight=void 0,(!this.positionTarget&&r||this.positionTarget&&!r&&this.__margins)&&this.__resetPosition()}(t.has("opened")||t.has("positionTarget"))&&this.__updatePositionSettings(this.opened,this.positionTarget),["horizontalAlign","verticalAlign","noHorizontalOverlap","noVerticalOverlap","requiredVerticalSpace"].some(r=>t.has(r))&&this._updatePosition()}__addUpdatePositionEventListeners(){window.visualViewport.addEventListener("resize",this._updatePosition),window.visualViewport.addEventListener("scroll",this.__onScroll,!0),this.__positionTargetAncestorRootNodes=ju(this.positionTarget),this.__positionTargetAncestorRootNodes.forEach(t=>{t.addEventListener("scroll",this.__onScroll,!0)}),this.positionTarget&&(this.__observePositionTargetMove=$u(this.positionTarget,()=>{this._updatePosition()}))}__removeUpdatePositionEventListeners(){window.visualViewport.removeEventListener("resize",this._updatePosition),window.visualViewport.removeEventListener("scroll",this.__onScroll,!0),this.__positionTargetAncestorRootNodes&&(this.__positionTargetAncestorRootNodes.forEach(t=>{t.removeEventListener("scroll",this.__onScroll,!0)}),this.__positionTargetAncestorRootNodes=null),this.__observePositionTargetMove&&(this.__observePositionTargetMove(),this.__observePositionTargetMove=null)}__updatePositionSettings(t,i){if(this.__removeUpdatePositionEventListeners(),i&&(i.__overlay=null,Wu.unobserve(i),t&&(this.__addUpdatePositionEventListeners(),i.__overlay=this,Wu.observe(i))),t){let r=getComputedStyle(this);this.__margins||(this.__margins={},["top","bottom","left","right"].forEach(o=>{this.__margins[o]=parseInt(r[o],10)})),this._updatePosition(),requestAnimationFrame(()=>this._updatePosition())}}__onScroll(t){t.target instanceof Node&&this._deepContains(t.target)||this._updatePosition()}__resetPosition(){this.__margins=null,Object.assign(this.style,{justifyContent:"",alignItems:"",top:"",bottom:"",left:"",right:""}),Pe(this,"bottom-aligned",!1),Pe(this,"top-aligned",!1),Pe(this,"end-aligned",!1),Pe(this,"start-aligned",!1)}_updatePosition(){if(!this.positionTarget||!this.opened||!this.__margins)return;let t=this.positionTarget.getBoundingClientRect();if(t.width===0&&t.height===0&&this.opened){this.opened=!1;return}let i=this.__shouldAlignStartVertically(t);this.style.justifyContent=i?"flex-start":"flex-end";let r=this.__isRTL,o=this.__shouldAlignStartHorizontally(t,r),s=!r&&o||r&&!o;this.style.alignItems=s?"flex-start":"flex-end";let a=this.getBoundingClientRect(),l=this.__calculatePositionInOneDimension(t,a,this.noVerticalOverlap,ra,this,i),c=this.__calculatePositionInOneDimension(t,a,this.noHorizontalOverlap,oa,this,o);Object.assign(this.style,l,c),Pe(this,"bottom-aligned",!i),Pe(this,"top-aligned",i),Pe(this,"end-aligned",!s),Pe(this,"start-aligned",s)}__shouldAlignStartHorizontally(t,i){let r=Math.max(this.__oldContentWidth||0,this.$.overlay.offsetWidth);this.__oldContentWidth=this.$.overlay.offsetWidth;let o=Math.min(window.innerWidth,document.documentElement.clientWidth),s=!i&&this.horizontalAlign==="start"||i&&this.horizontalAlign==="end";return this.__shouldAlignStart(t,r,o,this.__margins,s,this.noHorizontalOverlap,oa)}__shouldAlignStartVertically(t){let i=this.requiredVerticalSpace||Math.max(this.__oldContentHeight||0,this.$.overlay.offsetHeight);this.__oldContentHeight=this.$.overlay.offsetHeight;let r=Math.min(window.innerHeight,document.documentElement.clientHeight),o=this.verticalAlign==="top";return this.__shouldAlignStart(t,i,r,this.__margins,o,this.noVerticalOverlap,ra)}__shouldAlignStart(t,i,r,o,s,a,l){let c=r-t[a?l.end:l.start]-o[l.end],u=t[a?l.start:l.end]-o[l.start],d=s?c:u,m=d>(s?u:c)||d>i;return s===m}__adjustBottomProperty(t,i,r){let o;if(t===i.end){if(i.end===ra.end){let s=Math.min(window.innerHeight,document.documentElement.clientHeight);if(r>s&&this.__oldViewportHeight){let a=this.__oldViewportHeight-s;o=r-a}this.__oldViewportHeight=s}if(i.end===oa.end){let s=Math.min(window.innerWidth,document.documentElement.clientWidth);if(r>s&&this.__oldViewportWidth){let a=this.__oldViewportWidth-s;o=r-a}this.__oldViewportWidth=s}}return o}__calculatePositionInOneDimension(t,i,r,o,s,a){let l=a?o.start:o.end,c=a?o.end:o.start,u=parseFloat(s.style[l]||getComputedStyle(s)[l]),d=this.__adjustBottomProperty(l,o,u),f=i[a?o.start:o.end]-t[r===a?o.end:o.start],m=d?`${d}px`:`${u+f*(a?-1:1)}px`;return{[l]:m,[c]:""}}};var Ju=e=>class extends Vu(Bu(e)){static get properties(){return{position:{type:String,reflectToAttribute:!0}}}_updatePosition(){if(super._updatePosition(),!this.positionTarget||!this.opened)return;this.removeAttribute("arrow-centered");let t=this.positionTarget.getBoundingClientRect(),i=this.$.overlay.getBoundingClientRect(),r=Math.min(window.innerWidth,document.documentElement.clientWidth),o=!1;if(i.left<0?(this.style.left="0px",this.style.right="",o=!0):i.right>r&&(this.style.right="0px",this.style.left="",o=!0),!o&&(this.position==="bottom"||this.position==="top")){let s=t.width/2-i.width/2;if(this.style.left){let a=i.left+s;a>0&&(this.style.left=`${a}px`,this.setAttribute("arrow-centered",""))}if(this.style.right){let a=parseFloat(this.style.right)+s;a>0&&(this.style.right=`${a}px`,this.setAttribute("arrow-centered",""))}}if(this.position==="start"||this.position==="end"){let s=t.height/2-i.height/2;this.style.top=`${i.top+s}px`}}};var Dt,qt,fn,Hn,Ge,Zi,Gi,sa=class sa extends EventTarget{constructor(t){super();U(this,Ge);U(this,Dt);U(this,qt,new Set);U(this,fn);U(this,Hn,!1);re(this,Dt,t),re(this,fn,new CSSStyleSheet)}observe(t){this.connect(),!R(this,qt).has(t)&&(R(this,qt).add(t),R(this,fn).replaceSync(`
      :root::before, :host::before {
        content: '' !important;
        position: absolute !important;
        top: -9999px !important;
        left: -9999px !important;
        visibility: hidden !important;
        transition: 1ms allow-discrete step-end !important;
        transition-property: ${[...R(this,qt)].join(", ")} !important;
      }
    `))}connect(){R(this,Hn)||(R(this,Dt).adoptedStyleSheets.unshift(R(this,fn)),R(this,Ge,Gi).addEventListener("transitionstart",t=>I(this,Ge,Zi).call(this,t)),R(this,Ge,Gi).addEventListener("transitionend",t=>I(this,Ge,Zi).call(this,t)),re(this,Hn,!0))}disconnect(){R(this,qt).clear(),R(this,Dt).adoptedStyleSheets=R(this,Dt).adoptedStyleSheets.filter(t=>t!==R(this,fn)),R(this,Ge,Gi).removeEventListener("transitionstart",I(this,Ge,Zi)),R(this,Ge,Gi).removeEventListener("transitionend",I(this,Ge,Zi)),re(this,Hn,!1)}static for(t){return t.__cssPropertyObserver||(t.__cssPropertyObserver=new sa(t)),t.__cssPropertyObserver}};Dt=new WeakMap,qt=new WeakMap,fn=new WeakMap,Hn=new WeakMap,Ge=new WeakSet,Zi=function(t){let{propertyName:i}=t;R(this,qt).has(i)&&this.dispatchEvent(new CustomEvent("property-changed",{detail:{propertyName:i}}))},Gi=function(){return R(this,Dt).documentElement??R(this,Dt).host};var oo=sa;function d_(e){let{baseStyles:n,themeStyles:t,elementStyles:i,lumoInjector:r}=e.constructor,o=e.__lumoStyleSheet;return o?[...r.includeBaseStyles?n??i:[],o,...t??[]]:i}function aa(e){Ir(e.shadowRoot,d_(e))}function la(e,n){e.__lumoStyleSheet=n,aa(e)}function so(e){e.__lumoStyleSheet=void 0,aa(e)}var Zu=new Set;function ca(e){Zu.has(e)||(Zu.add(e),console.warn(e))}var Gu=new WeakMap;function Xu(e){try{return e.media.mediaText}catch{return ca('[LumoInjector] Browser denied to access property "mediaText" for some CSS rules, so they were skipped.'),""}}function p_(e){try{return e.cssRules}catch{return ca('[LumoInjector] Browser denied to access property "cssRules" for some CSS stylesheets, so they were skipped.'),[]}}function Ku(e,n={tags:new Map,modules:new Map}){for(let t of p_(e)){if(t instanceof CSSImportRule){let i=Xu(t);i.startsWith("lumo_")?n.modules.set(i,[...t.styleSheet.cssRules]):Ku(t.styleSheet,n);continue}if(t instanceof CSSMediaRule){let i=Xu(t);i.startsWith("lumo_")&&n.modules.set(i,[...t.cssRules]);continue}if(t instanceof CSSStyleRule&&t.cssText.includes("-inject")){for(let i of t.style){let r=i.match(/^--_lumo-(.*)-inject-modules$/u)?.[1];if(!r)continue;let o=t.style.getPropertyValue(i);n.tags.set(r,o.split(",").map(s=>s.trim().replace(/'|"/gu,"")))}continue}}return n}function Yu(e){let n=new Map,t=new Map;for(let i of e){let r=Gu.get(i);r||(r=Ku(i),Gu.set(i,r)),n=new Map([...n,...r.tags]),t=new Map([...t,...r.modules])}return{tags:n,modules:t}}function ua(e){return`--_lumo-${e.is}-inject`}var Xi,mn,Wt,Mt,vt,Qu,ao,eh,lo=class{constructor(n=document){U(this,vt);U(this,Xi);U(this,mn);U(this,Wt,new Map);U(this,Mt,new Map);re(this,Xi,n),this.handlePropertyChange=this.handlePropertyChange.bind(this),re(this,mn,oo.for(n)),R(this,mn).addEventListener("property-changed",this.handlePropertyChange)}disconnect(){R(this,mn).removeEventListener("property-changed",this.handlePropertyChange),R(this,Wt).clear(),R(this,Mt).values().forEach(n=>n.forEach(so))}forceUpdate(){for(let n of R(this,Wt).keys())I(this,vt,ao).call(this,n)}componentConnected(n){let{lumoInjector:t}=n.constructor,{is:i}=t;R(this,Mt).set(i,R(this,Mt).get(i)??new Set),R(this,Mt).get(i).add(n);let r=R(this,Wt).get(i);if(r){r.cssRules.length>0&&la(n,r);return}I(this,vt,Qu).call(this,i);let o=ua(t);R(this,mn).observe(o)}componentDisconnected(n){let{is:t}=n.constructor.lumoInjector;R(this,Mt).get(t)?.delete(n),so(n)}handlePropertyChange(n){let{propertyName:t}=n.detail,i=t.match(/^--_lumo-(.*)-inject$/u)?.[1];i&&I(this,vt,ao).call(this,i)}};Xi=new WeakMap,mn=new WeakMap,Wt=new WeakMap,Mt=new WeakMap,vt=new WeakSet,Qu=function(n){R(this,Wt).set(n,new CSSStyleSheet),I(this,vt,ao).call(this,n)},ao=function(n){let{tags:t,modules:i}=Yu(R(this,vt,eh)),r=(t.get(n)??[]).flatMap(s=>i.get(s)??[]).map(s=>s.cssText).join(`
`),o=R(this,Wt).get(n);o.replaceSync(r),R(this,Mt).get(n)?.forEach(s=>{r?la(s,o):so(s)})},eh=function(){let n=new Set;for(let t of[R(this,Xi),document])n=n.union(new Set(t.styleSheets)),n=n.union(new Set(t.adoptedStyleSheets));return[...n]};var th=new Set;function nh(e){let n=e.getRootNode();return n.host&&n.host.constructor.version?nh(n.host):n}var Te=e=>class extends e{static finalize(){super.finalize();let t=ua(this.lumoInjector);this.is&&!th.has(t)&&(th.add(t),_t({name:t,syntax:"<number>",inherits:!0,initialValue:"0"}))}static get lumoInjector(){return{is:this.is,includeBaseStyles:!1}}connectedCallback(){super.connectedCallback();let t=nh(this);t.__lumoInjectorDisabled||this.isConnected&&(t.__lumoInjector||(t.__lumoInjector=new lo(t)),this.__lumoInjector=t.__lumoInjector,this.__lumoInjector.componentConnected(this))}disconnectedCallback(){super.disconnectedCallback(),this.__lumoInjector&&(this.__lumoInjector.componentDisconnected(this),this.__lumoInjector=void 0)}};var co=e=>class extends e{static get properties(){return{_theme:{type:String,readOnly:!0}}}static get observedAttributes(){return[...super.observedAttributes,"theme"]}attributeChangedCallback(t,i,r){super.attributeChangedCallback(t,i,r),t==="theme"&&this._set_theme(r)}};var ha=[],f_=new Set,m_=new Set;function g_(e){return e&&Object.prototype.hasOwnProperty.call(e,"__themes")}function __(e,n){return(e||"").split(" ").some(t=>new RegExp(`^${t.split("*").join(".*")}$`,"u").test(n))}function v_(e){return e.map(n=>n.cssText).join(`
`)}var b_="vaadin-themable-mixin-style";function x_(e,n){let t=document.createElement("style");t.id=b_,t.textContent=v_(e),n.content.appendChild(t)}function y_(e=""){let n=0;return e.startsWith("lumo-")||e.startsWith("material-")?n=1:e.startsWith("vaadin-")&&(n=2),n}function ih(e){let n=[];return e.include&&[].concat(e.include).forEach(t=>{let i=ha.find(r=>r.moduleId===t);i?n.push(...ih(i),...i.styles):console.warn(`Included moduleId ${t} not found in style registry`)},e.styles),n}function k_(e){let n=`${e}-default-theme`,t=ha.filter(i=>i.moduleId!==n&&__(i.themeFor,e)).map(i=>({...i,styles:[...ih(i),...i.styles],includePriority:y_(i.moduleId)})).sort((i,r)=>r.includePriority-i.includePriority);return t.length>0?t:ha.filter(i=>i.moduleId===n)}var Se=e=>class extends co(e){constructor(){super(),f_.add(new WeakRef(this))}static finalize(){if(super.finalize(),this.is&&m_.add(this.is),this.elementStyles)return;let t=this.prototype._template;!t||g_(this)||x_(this.getStylesForThis(),t)}static finalizeStyles(t){return this.baseStyles=t?[t].flat(1/0):[],this.themeStyles=this.getStylesForThis(),[...this.baseStyles,...this.themeStyles]}static getStylesForThis(){let t=e.__themes||[],i=Object.getPrototypeOf(this.prototype),r=(i?i.constructor.__themes:[])||[];this.__themes=[...t,...r,...k_(this.is)];let o=this.__themes.flatMap(s=>s.styles);return o.filter((s,a)=>a===o.lastIndexOf(s))}};var rh=K`
  :host {
    --_vaadin-tooltip-default-offset: 4px;
    line-height: normal;
  }

  [part='overlay'] {
    overscroll-behavior: auto;
    overflow-wrap: break-word;
    max-width: var(--vaadin-tooltip-max-width, 40ch);
    padding: var(
      --vaadin-tooltip-padding,
      var(--vaadin-padding-block-container) var(--vaadin-padding-inline-container)
    );
    border: var(--vaadin-tooltip-border-width, var(--vaadin-overlay-border-width, 1px)) solid
      var(--vaadin-tooltip-border-color, var(--vaadin-overlay-border-color, var(--vaadin-border-color-secondary)));
    border-radius: var(--vaadin-tooltip-border-radius, var(--vaadin-radius-m));
    background: var(--vaadin-tooltip-background, var(--vaadin-background-color));
    color: var(--vaadin-tooltip-text-color, inherit);
    font-size: var(--vaadin-tooltip-font-size, 0.9em);
    font-weight: var(--vaadin-tooltip-font-weight, inherit);
    line-height: var(--vaadin-tooltip-line-height, inherit);
    box-shadow: var(--vaadin-tooltip-shadow, 0 3px 8px -1px rgba(0, 0, 0, 0.2));
  }

  :host(:not([markdown])) [part='content'] {
    white-space: pre-wrap;
  }

  :host([position^='top'][top-aligned]) [part='overlay'],
  :host([position^='bottom'][top-aligned]) [part='overlay'] {
    margin-top: var(--vaadin-tooltip-offset-top, var(--_vaadin-tooltip-default-offset));
  }

  :host([position^='top'][bottom-aligned]) [part='overlay'],
  :host([position^='bottom'][bottom-aligned]) [part='overlay'] {
    margin-bottom: var(--vaadin-tooltip-offset-bottom, var(--_vaadin-tooltip-default-offset));
  }

  :host([position^='start'][start-aligned]) [part='overlay'],
  :host([position^='end'][start-aligned]) [part='overlay'] {
    margin-inline-start: var(--vaadin-tooltip-offset-start, var(--_vaadin-tooltip-default-offset));
  }

  :host([position^='start'][end-aligned]) [part='overlay'],
  :host([position^='end'][end-aligned]) [part='overlay'] {
    margin-inline-end: var(--vaadin-tooltip-offset-end, var(--_vaadin-tooltip-default-offset));
  }

  @media (forced-colors: active) {
    [part='overlay'] {
      border: 1px dashed !important;
    }
  }
`;var da=class extends Ju(gt(Se(Ee(Te(se))))){static get is(){return"vaadin-tooltip-overlay"}static get styles(){return[Eu,rh]}static get lumoInjector(){return{...super.lumoInjector,includeBaseStyles:!0}}static get manageFocus(){return!1}render(){return Y`
      <div part="overlay" id="overlay">
        <div part="content" id="content"><slot></slot></div>
      </div>
    `}};xe(da);var bt=e=>e??pe;var oh=function(){};var sh=0,ah=0,qn=[],pa=!1;function w_(){pa=!1;let e=qn.length;for(let n=0;n<e;n++){let t=qn[n];if(t)try{t()}catch(i){setTimeout(()=>{throw i})}}qn.splice(0,e),ah+=e}var lh={after(e){return{run(n){return window.setTimeout(n,e)},cancel(n){window.clearTimeout(n)}}},run(e,n){return window.setTimeout(e,n)},cancel(e){window.clearTimeout(e)}};var ch={run(e){return window.requestAnimationFrame(e)},cancel(e){window.cancelAnimationFrame(e)}};var uh={run(e){return window.requestIdleCallback?window.requestIdleCallback(e):window.setTimeout(e,16)},cancel(e){window.cancelIdleCallback?window.cancelIdleCallback(e):window.clearTimeout(e)}};var uo={run(e){pa||(pa=!0,queueMicrotask(()=>w_())),qn.push(e);let n=sh;return sh+=1,n},cancel(e){let n=e-ah;if(n>=0){if(!qn[n])throw new Error(`invalid async handle: ${e}`);qn[n]=null}}};var fa=new Set,xt=class e{static debounce(n,t,i){return n instanceof e?n._cancelAsync():n=new e,n.setConfig(t,i),n}constructor(){this._asyncModule=null,this._callback=null,this._timer=null}setConfig(n,t){this._asyncModule=n,this._callback=t,this._timer=this._asyncModule.run(()=>{this._timer=null,fa.delete(this),this._callback()})}cancel(){this.isActive()&&(this._cancelAsync(),fa.delete(this))}_cancelAsync(){this.isActive()&&(this._asyncModule.cancel(this._timer),this._timer=null)}flush(){this.isActive()&&(this.cancel(),this._callback())}isActive(){return this._timer!=null}};function hh(e){fa.add(e)}window.Vaadin||(window.Vaadin={});window.Vaadin.registrations||(window.Vaadin.registrations=[]);window.Vaadin.developmentModeCallback||(window.Vaadin.developmentModeCallback={});window.Vaadin.developmentModeCallback["vaadin-usage-statistics"]=function(){oh()};var ma,dh=new Set,Xe=e=>class extends gt(e){static _ensureRegistrations(){let{is:t}=this;if(t&&!dh.has(t)){window.Vaadin.registrations.push(this),dh.add(t);let i=window.Vaadin.developmentModeCallback;i&&(ma=xt.debounce(ma,uh,()=>{i["vaadin-usage-statistics"]()}),hh(ma))}}constructor(){super(),document.doctype===null&&console.warn('Vaadin components require the "standards mode" declaration. Please add <!DOCTYPE html> to the HTML document.'),this.constructor._ensureRegistrations()}};var Wn=class{constructor(n,t,i={}){this.target=n,this.callback=t,this.forceInitial=i.forceInitial,this._storedNodes=[],this._isSlot=n instanceof HTMLSlotElement,this._connected=!1,this._scheduled=!1,this._boundSchedule=()=>{this._schedule()},this.connect(),i.syncInitial?this.flush():this._schedule()}connect(){this.target.addEventListener("slotchange",this._boundSchedule),this._connected=!0}disconnect(){this.target.removeEventListener("slotchange",this._boundSchedule),this._connected=!1}_schedule(){this._scheduled||(this._scheduled=!0,queueMicrotask(()=>{this._scheduled&&this.flush()}))}flush(){this._connected&&(this._scheduled=!1,this._processNodes())}_collectNodes(){let n=this._isSlot?[this.target]:[...this.target.querySelectorAll("slot")];return[...new Set(n.flatMap(t=>t.assignedNodes({flatten:!0})))]}_groupNodesBySlot(n){let t=new Map;return n.forEach(i=>{let r=i.assignedSlot;t.set(r,t.get(r)??[]),t.get(r).push(i)}),t}_collectMovedNodes(n){let t=this._groupNodesBySlot(n),i=this._groupNodesBySlot(this._storedNodes),r=[];return t.forEach((o,s)=>{let a=i.get(s)||[];new Set(a).difference(new Set(o)).size>0||a.forEach((l,c)=>{o.indexOf(l)!==c&&r.push(l)})}),r}_processNodes(){let n=this._collectNodes(),t=n.filter(o=>!this._storedNodes.includes(o)),i=this._storedNodes.filter(o=>!n.includes(o)),r=this._collectMovedNodes(n);(t.length||i.length||r.length||this.forceInitial)&&this.callback({addedNodes:t,currentNodes:n,movedNodes:r,removedNodes:i}),this.forceInitial&&(this.forceInitial=!1),this._storedNodes=n}};var C_=0;function ho(){return C_++}var Re=class extends EventTarget{static generateId(n,t="default"){return`${t}-${n.localName}-${ho()}`}constructor(n,t,i,r={}){super();let{initializer:o,multiple:s,observe:a,useUniqueId:l,uniqueIdPrefix:c}=r;this.host=n,this.slotName=t,this.tagName=i,this.observe=typeof a=="boolean"?a:!0,this.multiple=typeof s=="boolean"?s:!1,this.slotInitializer=o,s&&(this.nodes=[]),l&&(this.defaultId=this.constructor.generateId(n,c||t))}hostConnected(){this.initialized||(this.multiple?this.initMultiple():this.initSingle(),this.observe&&this.observeSlot(),this.initialized=!0)}initSingle(){let n=this.getSlotChild();n?(this.node=n,this.initAddedNode(n)):(n=this.attachDefaultNode(),this.initNode(n))}initMultiple(){let n=this.getSlotChildren();if(n.length===0){let t=this.attachDefaultNode();t&&(this.nodes=[t],this.initNode(t))}else this.nodes=n,n.forEach(t=>{this.initAddedNode(t)})}attachDefaultNode(){let{host:n,slotName:t,tagName:i}=this,r=this.defaultNode;return!r&&i&&(r=document.createElement(i),r instanceof Element&&(t!==""&&r.setAttribute("slot",t),this.defaultNode=r)),r&&(this.node=r,n.appendChild(r)),r}getSlotChildren(){let{slotName:n}=this;return Array.from(this.host.childNodes).filter(t=>t.nodeType===Node.ELEMENT_NODE&&t.hasAttribute("data-slot-ignore")?!1:t.nodeType===Node.ELEMENT_NODE&&t.slot===n||t.nodeType===Node.TEXT_NODE&&t.textContent.trim()&&n==="")}getSlotChild(){return this.getSlotChildren()[0]}initNode(n){let{slotInitializer:t}=this;t&&t(n,this.host)}initCustomNode(n){}teardownNode(n){}initAddedNode(n){n!==this.defaultNode&&(this.initCustomNode(n),this.initNode(n))}observeSlot(){let{slotName:n}=this,t=n===""?"slot:not([name])":`slot[name=${n}]`,i=this.host.shadowRoot.querySelector(t);new Wn(i,({addedNodes:r,removedNodes:o})=>{let s=this.multiple?this.nodes:[this.node],a=r.filter(l=>!ro(l)&&!s.includes(l)&&!(l.nodeType===Node.ELEMENT_NODE&&l.hasAttribute("data-slot-ignore")));o.length&&(this.multiple?this.nodes=s.filter(l=>!o.includes(l)):o.includes(this.node)&&(this.node=null),o.forEach(l=>{this.teardownNode(l)})),a?.length>0&&(this.multiple?(this.defaultNode&&this.defaultNode.remove(),this.nodes=[...s,...a].filter(l=>l!==this.defaultNode),a.forEach(l=>{this.initAddedNode(l)})):(this.node&&this.node.remove(),this.node=a[0],this.initAddedNode(this.node)))})}};var ph=e=>class extends e{static get properties(){return{position:{type:String},_position:{type:String,value:"bottom"},__effectivePosition:{type:String,computed:"__computePosition(position, _position)"}}}__computeHorizontalAlign(t){return["top-end","bottom-end","start-top","start","start-bottom"].includes(t)?"end":"start"}__computeNoHorizontalOverlap(t){return["start-top","start","start-bottom","end-top","end","end-bottom"].includes(t)}__computeNoVerticalOverlap(t){return["top-start","top-end","top","bottom-start","bottom","bottom-end"].includes(t)}__computeVerticalAlign(t){return["top-start","top-end","top","start-bottom","end-bottom"].includes(t)?"bottom":"top"}__computePosition(t,i){return t||i}};var fh=e=>class extends e{static get properties(){return{for:{type:String,observer:"__forChanged"},target:{type:Object,sync:!0},__isConnected:{type:Boolean,sync:!0}}}static get observers(){return["__targetOrConnectedChanged(target, __isConnected)"]}connectedCallback(){super.connectedCallback(),this.__isConnected=!0}disconnectedCallback(){super.disconnectedCallback(),this.__isConnected=!1}__forChanged(t){t&&(this.__setTargetByIdDebouncer=xt.debounce(this.__setTargetByIdDebouncer,uo,()=>this.__setTargetById(t)))}__setTargetById(t){if(!this.isConnected)return;let i=this.getRootNode().getElementById(t);i?this.target=i:console.warn(`No element with id="${t}" set via "for" property found on the page.`)}__targetOrConnectedChanged(t,i){this.__previousTarget&&(this.__previousTarget!==t||!i)&&this._removeTargetListeners(this.__previousTarget),t&&i&&this._addTargetListeners(t),this.__previousTarget=t}_addTargetListeners(t){}_removeTargetListeners(t){}};var mh={"aria-describedby":"ariaDescribedByElements","aria-labelledby":"ariaLabelledByElements"};function gh(e,n,t){let i=mh[n],r=new Set(e[i]);r.add(t),e[i]=[...r]}function _h(e,n,t){let i=mh[n],r=new Set(e[i]);r.delete(t),e[i]=r.size>0?[...r]:null}var vh=e=>{var n,t,ga,_a,bh,s;return s=class extends e{constructor(){super(...arguments);U(this,t);U(this,n,[])}static get properties(){return{ariaTarget:{type:Object},ariaLinkMode:{type:String,value:"aria-describedby"},_effectiveAriaTarget:{type:Object,computed:"__computeAriaTarget(ariaTarget, target)"}}}connectedCallback(){super.connectedCallback(),I(this,t,ga).call(this)}disconnectedCallback(){super.disconnectedCallback(),I(this,t,_a).call(this)}updated(c){super.updated(c),(c.has("_effectiveAriaTarget")||c.has("ariaLinkMode"))&&I(this,t,bh).call(this)}__computeAriaTarget(c,u){let d=m=>m?.nodeType===Node.ELEMENT_NODE,f=Array.isArray(c)?c.some(d):c;return c===null||f?c:u}},n=new WeakMap,t=new WeakSet,ga=function(){let c=this.ariaLinkMode,u=this._effectiveAriaTarget,d=this.__contentNode;!d||!u||!c||c==="none"||[u].flat().forEach(f=>{let m=f.getRootNode()!==this.getRootNode();m?gh(f,c,d):Vi(f,c,d.id),R(this,n).push({target:f,mode:c,byReference:m})})},_a=function(){let c=this.__contentNode;R(this,n).forEach(({target:u,mode:d,byReference:f})=>{f?_h(u,d,c):Ji(u,d,c.id)}),re(this,n,[])},bh=function(){I(this,t,_a).call(this),I(this,t,ga).call(this)},s};var ii=500,zd=ii,Bd=ii,jd=ii,ti=new Set,Mo=!1,ni=null,Io=null,rr=null;var Ya=class{constructor(n){this.host=n}get focusDelay(){let n=this.host;return n.focusDelay!=null&&n.focusDelay>=0?n.focusDelay:zd}get hoverDelay(){let n=this.host;return n.hoverDelay!=null&&n.hoverDelay>=0?n.hoverDelay:Bd}get hideDelay(){let n=this.host;return n.hideDelay!=null&&n.hideDelay>=0?n.hideDelay:jd}get isClosing(){return ti.has(this.host)}open(n={immediate:!1}){let{immediate:t,hover:i,focus:r}=n,o=i&&this.hoverDelay>0,s=r&&this.focusDelay>0;!t&&(o||s)&&!this.__closeTimeout?this.__warmupTooltip(s):this.__showTooltip()}close(n){!n&&this.hideDelay>0?this.__scheduleClose():(this.__abortClose(),this._setOpened(!1)),this.__abortWarmUp(),Mo&&(this.__abortCooldown(),this.__scheduleCooldown())}_isOpened(){return this.host.opened}_setOpened(n){this.host.opened=n}__flushClosingTooltips(){ti.forEach(n=>{n._stateController.close(!0),ti.delete(n)})}__showTooltip(){this.__abortClose(),this.__flushClosingTooltips(),this._setOpened(!0),Mo=!0,this.__abortWarmUp(),this.__abortCooldown()}__warmupTooltip(n){this._isOpened()||(Mo?this.__showTooltip():(ni==null||!Io.isConnected)&&(this.__abortWarmUp(),this.__scheduleWarmUp(n)))}__abortClose(){this.__closeTimeout&&(clearTimeout(this.__closeTimeout),this.__closeTimeout=null),this.isClosing&&ti.delete(this.host)}__abortCooldown(){rr&&(clearTimeout(rr),rr=null)}__abortWarmUp(){ni&&(clearTimeout(ni),ni=null,Io=null)}__scheduleClose(){this._isOpened()&&!this.isClosing&&(ti.add(this.host),this.__closeTimeout=setTimeout(()=>{ti.delete(this.host),this.__closeTimeout=null,this._setOpened(!1)},this.hideDelay))}__scheduleCooldown(){rr=setTimeout(()=>{rr=null,Mo=!1},this.hideDelay)}__scheduleWarmUp(n){let t=n?this.focusDelay:this.hoverDelay;Io=this.host,ni=setTimeout(()=>{ni=null,Io=null;let i=this.host;i.isConnected&&(i.manual||i.__isShouldShow())&&this.__showTooltip()},t)}},Ud=e=>class extends vh(ph(fh(e))){static get properties(){return{context:{type:Object,sync:!0,value:()=>({})},focusDelay:{type:Number},generator:{type:Object},hideDelay:{type:Number},hoverDelay:{type:Number},manual:{type:Boolean,value:!1,sync:!0},opened:{type:Boolean,value:!1,reflectToAttribute:!0,observer:"__openedChanged",sync:!0},shouldShow:{type:Object,value:()=>(t,i)=>!0},text:{type:String},markdown:{type:Boolean,value:!1,reflectToAttribute:!0},__isTargetHidden:{type:Boolean,value:!1},_isConnected:{type:Boolean,sync:!0}}}static setDefaultFocusDelay(t){zd=t!=null&&t>=0?t:ii}static setDefaultHideDelay(t){jd=t!=null&&t>=0?t:ii}static setDefaultHoverDelay(t){Bd=t!=null&&t>=0?t:ii}constructor(){super(),this._uniqueId=`vaadin-tooltip-${ho()}`,this.__onFocusin=this.__onFocusin.bind(this),this.__onFocusout=this.__onFocusout.bind(this),this.__onMouseDown=this.__onMouseDown.bind(this),this.__onMouseEnter=this.__onMouseEnter.bind(this),this.__onMouseLeave=this.__onMouseLeave.bind(this),this.__onKeyDown=this.__onKeyDown.bind(this),this.__onOverlayOpen=this.__onOverlayOpen.bind(this),this.__targetVisibilityObserver=new IntersectionObserver(t=>{t.forEach(i=>this.__onTargetVisibilityChange(i.isIntersecting))},{threshold:0}),this._stateController=new Ya(this)}connectedCallback(){super.connectedCallback(),this._isConnected=!0,document.body.addEventListener("vaadin-overlay-open",this.__onOverlayOpen)}disconnectedCallback(){super.disconnectedCallback(),this.opened&&!this.manual&&this._stateController.close(!0),this._isConnected=!1,document.body.removeEventListener("vaadin-overlay-open",this.__onOverlayOpen)}ready(){super.ready(),this._overlayElement=this.$.overlay,this.__contentController=new Re(this,"overlay","div",{initializer:t=>{t.id=this._uniqueId,t.setAttribute("role","tooltip"),this.__contentNode=t}}),this.addController(this.__contentController)}updated(t){super.updated(t),(t.has("text")||t.has("generator")||t.has("context")||t.has("markdown"))&&this.__updateContent()}__openedChanged(t,i){t?document.addEventListener("keydown",this.__onKeyDown,!0):i&&document.removeEventListener("keydown",this.__onKeyDown,!0)}_addTargetListeners(t){t.addEventListener("mouseenter",this.__onMouseEnter),t.addEventListener("mouseleave",this.__onMouseLeave),t.addEventListener("focusin",this.__onFocusin),t.addEventListener("focusout",this.__onFocusout),t.addEventListener("mousedown",this.__onMouseDown),requestAnimationFrame(()=>{this.__targetVisibilityObserver.observe(t)})}_removeTargetListeners(t){t.removeEventListener("mouseenter",this.__onMouseEnter),t.removeEventListener("mouseleave",this.__onMouseLeave),t.removeEventListener("focusin",this.__onFocusin),t.removeEventListener("focusout",this.__onFocusout),t.removeEventListener("mousedown",this.__onMouseDown),this.__targetVisibilityObserver.unobserve(t),this.__hoverInside=!1,this.__focusInside=!1}__onFocusin(t){this.manual||St()&&(this.target.contains(t.relatedTarget)||this.__isShouldShow()&&(this._overlayElement.hasAttribute("hidden")||(this.__focusInside=!0,!this.__isTargetHidden&&(!this.__hoverInside||!this.opened)&&this._stateController.open({focus:!0}))))}__onFocusout(t){this.manual||this.target.contains(t.relatedTarget)||(this.__focusInside=!1,this.__hoverInside||this._stateController.close(!0))}__onKeyDown(t){this.manual||t.key==="Escape"&&(t.stopPropagation(),this._stateController.close(!0))}__onMouseDown(){this.manual||this._stateController.close(!0)}__onMouseEnter(t){if(this.manual||t.isTrusted&&!this.target.matches(":hover")||!this.__isShouldShow()||this._overlayElement.hasAttribute("hidden"))return;let{relatedTarget:i}=t;this.__hoverInside&&(!i||this.target.contains(i))||(this.__hoverInside=!0,!this.__isTargetHidden&&(!this.__focusInside||!this.opened)&&this._stateController.open({hover:!0}))}__onMouseLeave(t){t.relatedTarget!==this._overlayElement&&this.__handleMouseLeave()}__onOverlayMouseEnter(){this.manual||this._stateController.isClosing&&this._stateController.open({immediate:!0})}__onOverlayMouseLeave(t){t.relatedTarget!==this.target&&this.__handleMouseLeave()}__onOverlayMouseDown(t){t.stopPropagation()}__onOverlayClick(t){t.stopPropagation()}__handleMouseLeave(){this.manual||(this.__hoverInside=!1,this.__focusInside||this._stateController.close())}__onOverlayOpen(){this.manual||this._overlayElement.opened&&!this._overlayElement._last&&this._stateController.close(!0)}__onTargetVisibilityChange(t){if(this.manual)return;let i=this.__isTargetHidden;if(this.__isTargetHidden=!t,i&&t&&(this.__focusInside||this.__hoverInside)){this._stateController.open({immediate:!0});return}!t&&this.opened&&this._stateController.close(!0)}__isShouldShow(){return!(typeof this.shouldShow=="function"&&this.shouldShow(this.target,this.context)!==!0)}async __updateContent(){let t=typeof this.generator=="function"?this.generator(this.context):this.text,i=this.__contentNode.textContent;this.markdown&&t?(await this.constructor.__importMarkdownHelpers()).renderMarkdownToElement(this.__contentNode,t):this.__contentNode.textContent=t||"",this.$.overlay.toggleAttribute("hidden",this.__contentNode.textContent.trim()==="");let r=this.__contentNode.textContent;r!==i&&this.dispatchEvent(new CustomEvent("content-changed",{detail:{content:r}}))}static __importMarkdownHelpers(){return this.__markdownHelpers||(this.__markdownHelpers=Promise.resolve().then(()=>($d(),Nd))),this.__markdownHelpers}};var Qa=class extends Ud(co(Xe(Ee(se)))){static get is(){return"vaadin-tooltip"}static get styles(){return K`
      :host {
        display: contents;
      }
    `}render(){let n=this.__effectivePosition;return Y`
      <vaadin-tooltip-overlay
        id="overlay"
        .owner="${this}"
        theme="${bt(this._theme)}"
        .opened="${this._isConnected&&this.opened}"
        .positionTarget="${this.target}"
        .position="${n}"
        ?no-horizontal-overlap="${this.__computeNoHorizontalOverlap(n)}"
        ?no-vertical-overlap="${this.__computeNoVerticalOverlap(n)}"
        .horizontalAlign="${this.__computeHorizontalAlign(n)}"
        .verticalAlign="${this.__computeVerticalAlign(n)}"
        @click="${this.__onOverlayClick}"
        @mousedown="${this.__onOverlayMouseDown}"
        @mouseenter="${this.__onOverlayMouseEnter}"
        @mouseleave="${this.__onOverlayMouseLeave}"
        modeless
        ?markdown="${this.markdown}"
        exportparts="overlay, content"
        ><slot name="overlay"></slot
      ></vaadin-tooltip-overlay>
    `}};xe(Qa);var or,ri,Fo,kt=class extends Re{constructor(t){super(t,"tooltip");U(this,ri);U(this,or,t=>{I(this,ri,Fo).call(this,t.target)});this.setTarget(t)}initCustomNode(t){t.target=this.target,this.ariaTarget!==void 0&&(t.ariaTarget=this.ariaTarget),this.context!==void 0&&(t.context=this.context),this.manual!==void 0&&(t.manual=this.manual),this.position!==void 0&&(t._position=this.position),this.shouldShow!==void 0&&(t.shouldShow=this.shouldShow),this.manual||this.host.setAttribute("has-tooltip",""),I(this,ri,Fo).call(this,t),t.addEventListener("content-changed",R(this,or))}teardownNode(t){this.manual||this.host.removeAttribute("has-tooltip"),t.removeEventListener("content-changed",R(this,or)),I(this,ri,Fo).call(this,null)}setAriaTarget(t){this.ariaTarget=t;let i=this.node;i&&(i.ariaTarget=t)}setContext(t){this.context=t;let i=this.node;i&&(i.context=t)}setManual(t){this.manual=t;let i=this.node;i&&(i.manual=t)}setPosition(t){this.position=t;let i=this.node;i&&(i._position=t)}setShouldShow(t){this.shouldShow=t;let i=this.node;i&&(i.shouldShow=t)}setTarget(t){this.target=t;let i=this.node;i&&(i.target=t)}open(t){let i=this.node;i?.isConnected&&i._stateController.open(t)}close(t){let i=this.node;i&&i._stateController.close(t)}};or=new WeakMap,ri=new WeakSet,Fo=function(t){this.dispatchEvent(new CustomEvent("tooltip-changed",{detail:{node:t}}))};Kr("vaadin-base-user-colors",K`
    @layer vaadin.base {
      html {
        --_color-count: 10;
        --_hue-step: round(360 / var(--_color-count), 1);
        --vaadin-user-color-0: var(--vaadin-user-color, oklch(0.52 0.2 240));
        --vaadin-user-color-1: oklch(
          from var(--vaadin-user-color-0) calc(0.62 + clamp(-0.15, (0.6201 - l) * 10000, 0.15)) c
            calc(h - var(--_hue-step) * 2 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-2: oklch(
          from var(--vaadin-user-color-0) l c calc(h - var(--_hue-step) * -2 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-3: oklch(
          from var(--vaadin-user-color-0) calc(0.62 + clamp(-0.15, (0.6201 - l) * 10000, 0.15)) c
            calc(h - var(--_hue-step) * 0 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-4: oklch(
          from var(--vaadin-user-color-0) l c calc(h - var(--_hue-step) * 2 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-5: oklch(
          from var(--vaadin-user-color-0) calc(0.62 + clamp(-0.15, (0.6201 - l) * 10000, 0.15)) c
            calc(h - var(--_hue-step) * -2 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-6: oklch(
          from var(--vaadin-user-color-0) l c calc(h - var(--_hue-step) * -4 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-7: oklch(
          from var(--vaadin-user-color-0) calc(0.62 + clamp(-0.15, (0.6201 - l) * 10000, 0.15)) c
            calc(h - var(--_hue-step) * 4 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-8: oklch(
          from var(--vaadin-user-color-0) l c calc(h - var(--_hue-step) * 4 * var(--_vaadin-safari-17-deg, 1))
        );
        --vaadin-user-color-9: oklch(
          from var(--vaadin-user-color-0) calc(0.62 + clamp(-0.15, (0.6201 - l) * 10000, 0.15)) c
            calc(h - var(--_hue-step) * 6 * var(--_vaadin-safari-17-deg, 1))
        );
      }
    }
  `);var Hd=K`
  :host {
    display: inline-block;
    flex: none;
    border-radius: 50%;
    color: var(--vaadin-avatar-text-color, var(--vaadin-text-color-secondary));
    overflow: hidden;
    --_size: var(--vaadin-avatar-size, calc(1lh + var(--vaadin-padding-block-container) * 2));
    height: var(--_size);
    width: var(--_size);
    border: var(--vaadin-focus-ring-width) solid transparent;
    margin: calc(var(--vaadin-focus-ring-width) * -1);
    background: var(--vaadin-avatar-background, var(--vaadin-background-container-strong));
    background-clip: content-box;
    vertical-align: middle;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    position: relative;
    font-weight: var(--vaadin-avatar-font-weight, 400);
    font-size: var(--vaadin-avatar-font-size, inherit);
    contain: strict;
  }

  /* Overlay border on top of image and icon as well */
  :host::before {
    position: absolute;
    content: '';
    inset: calc(var(--vaadin-focus-ring-width) * -1);
    border-radius: inherit;
    outline: var(--vaadin-avatar-border-width, 1px) solid var(--vaadin-avatar-border-color, transparent);
    outline-offset: calc((var(--vaadin-focus-ring-width) + var(--vaadin-avatar-border-width, 1px)) * -1);
  }

  :host([role='button']) {
    cursor: var(--vaadin-clickable-cursor);
  }

  img {
    height: 100%;
    width: 100%;
    object-fit: cover;
  }

  [part='icon'] {
    height: 100%;
    mask: var(--_vaadin-icon-user) no-repeat center / 74%;
    background: currentColor;
  }

  [part='abbr'] {
    font-size: 2.75em;
    fill: currentColor;
  }

  :host([hidden]),
  [hidden] {
    display: none !important;
  }

  :host([has-color-index]) {
    background-color: var(--vaadin-avatar-user-color);
    color: oklch(
      from var(--vaadin-avatar-user-color) clamp(0, (0.62 - l) * 1000, 1) 0 0 / clamp(0.8, (0.62 - l) * 1000, 1)
    );
    --vaadin-avatar-border-width: 2px;
    --vaadin-avatar-border-color: var(--vaadin-avatar-user-color);
  }

  :host([focus-ring]) {
    outline: var(--vaadin-focus-ring-width) solid var(--vaadin-focus-ring-color);
    outline-offset: calc((var(--vaadin-focus-ring-width)) * -1);
  }

  @media (forced-colors: active) {
    :host {
      border-color: Canvas !important;
    }

    [part='icon'] {
      background: CanvasText !important;
    }
  }
`;var Hb=e=>class extends e{get _keyboardActive(){return St()}ready(){this.addEventListener("focusin",t=>{this._shouldSetFocus(t)&&this._setFocused(!0)}),this.addEventListener("focusout",t=>{this._shouldRemoveFocus(t)&&this._setFocused(!1)}),super.ready()}disconnectedCallback(){super.disconnectedCallback(),this.hasAttribute("focused")&&this._setFocused(!1)}focus(t){super.focus(t),t?.focusVisible!==!1&&this.setAttribute("focus-ring","")}_setFocused(t){this.toggleAttribute("focused",t),this.toggleAttribute("focus-ring",t&&this._keyboardActive)}_shouldSetFocus(t){return!0}_shouldRemoveFocus(t){return!0}},Qe=_e(Hb);var qb=["__proto__","constructor","prototype"],Lo=e=>{if(!e||typeof e!="object")return!1;let n=Object.getPrototypeOf(e);return n===Object.prototype||n===null};function qd(e,n,t){return!Lo(e)||!Lo(n)||Object.keys(n).forEach(i=>{if(qb.includes(i))return;let r=n[i];if(Lo(r)){if(!Object.hasOwn(e,i)||!Lo(e[i])){if(t&&Object.hasOwn(e,i)&&e[i])return;e[i]={}}qd(e[i],r,t)}else t&&Array.isArray(r)?e[i]=[...r]:(!t||r!=null)&&(e[i]=r)}),e}function Wd(e,...n){return n.forEach(t=>qd(e,t,!0)),e}var Po=e=>class extends e{static get properties(){return{i18n:{type:Object},__effectiveI18n:{type:Object,sync:!0}}}static get defaultI18n(){return{}}constructor(){super(),this.__updateEffectiveI18n()}get i18n(){return this.__customI18n}set i18n(t){t!==this.__customI18n&&(this.__customI18n=t,this.__updateEffectiveI18n())}__updateEffectiveI18n(){this.__effectiveI18n=Wd({},this.constructor.defaultI18n,this.__customI18n)}};var Wb={anonymous:"anonymous"},Vd=e=>class extends Po(Qe(e)){static get properties(){return{img:{type:String,reflectToAttribute:!0,observer:"__imgChanged"},abbr:{type:String,reflectToAttribute:!0},name:{type:String,reflectToAttribute:!0},colorIndex:{type:Number,observer:"__colorIndexChanged"},withTooltip:{type:Boolean,value:!1,observer:"__withTooltipChanged"},__imgVisible:Boolean,__iconVisible:Boolean,__abbrVisible:Boolean,__tooltipNode:Object}}static get observers(){return["__imgOrAbbrOrNameChanged(img, abbr, name)","__i18nChanged(__effectiveI18n)","__tooltipChanged(__tooltipNode, name, abbr)"]}static get defaultI18n(){return Wb}get i18n(){return super.i18n}set i18n(t){super.i18n=t}ready(){super.ready(),this.__updateVisibility(),this.hasAttribute("role")||this.setAttribute("role","img"),!this.name&&!this.abbr&&this.__setTooltip()}__colorIndexChanged(t){t!=null?(this.setAttribute("has-color-index",""),this.style.setProperty("--vaadin-avatar-user-color",`var(--vaadin-user-color-${t})`)):(this.removeAttribute("has-color-index"),this.style.removeProperty("--vaadin-avatar-user-color"))}__imgChanged(){this.__imgFailedToLoad=!1}__imgOrAbbrOrNameChanged(t,i,r){this.__updateVisibility(),!(i&&i!==this.__generatedAbbr)&&(r?this.abbr=this.__generatedAbbr=r.split(" ").map(o=>o.charAt(0)).join(""):this.abbr=void 0)}__tooltipChanged(t,i,r){t&&(r&&r!==this.__generatedAbbr?this.__setTooltip(i?`${i} (${r})`:r):this.__setTooltip(i)),r?this.setAttribute("aria-label",!t&&i?`${i} (${r})`:r):this.removeAttribute("aria-label")}__withTooltipChanged(t,i){if(this.toggleAttribute("has-tooltip",t),t){let r=document.createElement("vaadin-tooltip");r.setAttribute("slot","tooltip"),this.appendChild(r),this.__tooltipNode=r}else i&&(this.__tooltipNode.target=null,this.__tooltipNode.remove(),this.__tooltipNode=null)}__i18nChanged(t){t?.anonymous&&(this.__oldAnonymous&&this.__tooltipNode&&this.__tooltipNode.text===this.__oldAnonymous&&this.__setTooltip(),this.__oldAnonymous=t.anonymous)}__updateVisibility(){this.__imgVisible=!!this.img&&!this.__imgFailedToLoad,this.__abbrVisible=!this.__imgVisible&&!!this.abbr,this.__iconVisible=!this.__imgVisible&&!this.abbr}__setTooltip(t){let i=this.__tooltipNode;i&&(i.text=t||this.__effectiveI18n.anonymous)}__onImageLoadError(){this.img&&(console.warn(`<vaadin-avatar> The specified image could not be loaded: ${this.img}`),this.__imgFailedToLoad=!0,this.__updateVisibility())}};var el=class extends Vd(Xe(Se(Ee(Te(se))))){static get is(){return"vaadin-avatar"}static get styles(){return Hd}static get lumoInjector(){return{...super.lumoInjector,includeBaseStyles:!0}}render(){return Y`
      <img
        ?hidden="${!this.__imgVisible}"
        src="${bt(this.img)}"
        aria-hidden="true"
        @error="${this.__onImageLoadError}"
        draggable="false"
      />
      <div part="icon" ?hidden="${!this.__iconVisible}" aria-hidden="true"></div>
      <svg
        part="abbr"
        ?hidden="${!this.__abbrVisible}"
        viewBox="-50 -50 100 100"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <text dy=".35em" text-anchor="middle">${this.abbr}</text>
      </svg>

      <slot name="tooltip"></slot>
    `}ready(){super.ready(),this._tooltipController=new kt(this),this.addController(this._tooltipController)}};xe(el);_t({name:"--_vaadin-message-typing-mask-pos",syntax:"<length-percentage>",inherits:!1,initialValue:0});var Jd=K`
  :host {
    display: flex;
    flex-direction: row;
    box-sizing: border-box;
    padding: var(--vaadin-message-padding, var(--vaadin-padding-s) var(--vaadin-padding-m));
    gap: var(--vaadin-message-gap, var(--vaadin-gap-xs) var(--vaadin-gap-s));
    outline-offset: calc(var(--vaadin-focus-ring-width) * -1);
  }

  :host([hidden]) {
    display: none !important;
  }

  :host(:focus-visible),
  :is(:focus-visible, [focus-ring]) {
    outline: var(--vaadin-focus-ring-width) solid var(--vaadin-focus-ring-color);
  }

  [part='content'] {
    display: flex;
    flex-direction: column;
    flex-grow: 1;
    gap: inherit;
    background: var(--vaadin-message-content-background, transparent);
    padding: var(--vaadin-message-content-padding, 0);
    border-radius: var(--vaadin-message-content-border-radius, 0);
  }

  [part='header'] {
    align-items: baseline;
    display: flex;
    flex-flow: row wrap;
    gap: inherit;
    row-gap: 0;
    line-height: var(--vaadin-message-header-line-height, inherit);
  }

  [part='name'] {
    font-size: var(--vaadin-message-name-font-size, inherit);
    font-weight: var(--vaadin-message-name-font-weight, 500);
    color: var(--vaadin-message-name-color, var(--vaadin-text-color));
  }

  [part='time'] {
    font-size: var(--vaadin-message-time-font-size, max(11px, 0.75em));
    font-weight: var(--vaadin-message-time-font-weight, inherit);
    color: var(--vaadin-message-time-color, var(--vaadin-text-color-secondary));
  }

  [part='message'] {
    white-space: pre-wrap;
    font-size: var(--vaadin-message-font-size, inherit);
    font-weight: var(--vaadin-message-font-weight, inherit);
    line-height: var(--vaadin-message-line-height, inherit);
    color: var(--vaadin-message-text-color, var(--vaadin-text-color));
  }

  ::slotted([slot='avatar']) {
    flex: none;
    visibility: var(--_vaadin-message-avatar-visibility, revert-layer);
    display: var(--_vaadin-message-avatar-display, revert-layer);
  }

  ::slotted(vaadin-avatar-group) {
    width: fit-content;
  }

  ::slotted(vaadin-markdown) {
    white-space: normal;
  }

  [part='attachments'] {
    display: flex;
    flex-wrap: wrap;
    gap: var(--vaadin-gap-s);
    padding-bottom: var(--vaadin-gap-xs);
    justify-content: var(--vaadin-message-attachments-alignment, start);
  }

  [part~='attachment'] {
    display: inline-grid;
    grid-template-columns: max-content 1fr;
    gap: var(--vaadin-message-attachment-gap, var(--vaadin-gap-s));
    align-items: center;
    background: var(--vaadin-message-attachment-background, var(--vaadin-background-container));
    color: var(--vaadin-message-attachment-text-color, var(--vaadin-text-color));
    cursor: var(--vaadin-clickable-cursor);
    border: var(--vaadin-message-attachment-border-width, 0) solid
      var(--vaadin-message-attachment-border-color, var(--vaadin-border-color));
    border-radius: var(--vaadin-message-attachment-border-radius, var(--vaadin-radius-m));
    padding: 0;
    margin: 0;
    font: inherit;
    font-size: var(--vaadin-message-attachment-font-size, inherit);
    line-height: var(--vaadin-message-attachment-line-height, inherit);
    font-weight: var(--vaadin-message-attachment-font-weight, inherit);
    text-align: start;
    contain: content;
  }

  [part='attachment-icon'] {
    grid-column: 1;
    align-self: stretch;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--vaadin-background-container-strong);
    padding: var(--vaadin-message-attachment-padding, var(--vaadin-padding-s));
    contain: content;

    &::before {
      content: '\\2003' / '';
      display: inline-flex;
      align-items: center;
      flex: none;
      height: var(--vaadin-icon-size, 1lh);
      width: var(--vaadin-icon-size, 1lh);
      mask-image: var(--_vaadin-icon-file);
      mask-size: var(--vaadin-icon-visual-size, 100%);
      mask-position: 50%;
      mask-repeat: no-repeat;
      background: currentColor;
    }
  }

  [part='attachment-preview'] {
    grid-column: 1 / -1;
    max-width: 100px;
    max-height: 100px;
  }

  [part='attachment-name'] {
    grid-column: 2;
    padding: var(--vaadin-message-attachment-padding, var(--vaadin-padding-s));
    padding-inline-start: 0;
  }

  :host([typing-indicator]) [part='time'] {
    display: none;
  }

  :host([typing-indicator]:not([typing-indicator='text'])) [part='message'],
  :host([typing-indicator='minimal']) [part='content'] {
    width: fit-content !important;
    color: var(--vaadin-text-color-secondary) !important;

    @media (prefers-reduced-motion: no-preference) {
      color: var(--vaadin-text-color) !important;
      mask-image: linear-gradient(
        90deg,
        hsla(0, 0%, 0%, 0.4) calc(var(--_vaadin-message-typing-mask-pos) - max(60px, 60%)),
        hsl(0, 0%, 0%) calc(var(--_vaadin-message-typing-mask-pos) - max(40px, 40%)),
        hsl(0, 0%, 0%) calc(var(--_vaadin-message-typing-mask-pos) - max(20px, 20%)),
        hsla(0, 0%, 0%, 0.4) var(--_vaadin-message-typing-mask-pos)
      );
      animation: --_vaadin-message-typing-slide 1.5s ease-in-out infinite;
    }
  }

  @keyframes --_vaadin-message-typing-slide {
    100% {
      --_vaadin-message-typing-mask-pos: calc(100% + max(60px, 60%));
    }
  }

  :host([typing-indicator='ellipsis']) {
    [part='message'] {
      line-height: inherit !important;
    }

    [part='message']::before {
      content: '';
      display: block;
      width: var(--vaadin-icon-size, 1lh);
      height: var(--vaadin-icon-size, 1lh);
      mask: var(--_vaadin-icon-ellipsis);
      background: currentColor;
    }

    [part='header'],
    [part='message'] slot {
      display: none;
    }

    [part='content'] {
      align-self: center;
    }
  }

  :host([typing-indicator='minimal']) {
    width: auto !important;
    max-width: none !important;
    align-items: center !important;
    --vaadin-avatar-size: 1lh;

    [part='content'] {
      display: block;
      background: transparent !important;
      border: 0 !important;
      padding: 0 !important;
    }

    [part='header'],
    [part='name'],
    [part='message'] {
      display: contents;
      color: inherit;
      font-size: inherit;
    }

    [part='message'] {
      text-transform: lowercase;
    }
  }
`;var Zd=e=>class extends Qe(e){static get properties(){return{time:{type:String},userName:{type:String},userAbbr:{type:String},userImg:{type:String},userColorIndex:{type:Number},attachments:{type:Array},_avatar:{type:Object}}}static get observers(){return["__avatarChanged(_avatar, userName, userAbbr, userImg, userColorIndex)"]}ready(){super.ready(),this._avatarController=new Re(this,"avatar","vaadin-avatar",{initializer:t=>{t.setAttribute("aria-hidden","true"),this._avatar=t}}),this.addController(this._avatarController)}updated(t){if(super.updated(t),t.has("userColorIndex")){let i=this.userColorIndex;i!=null?this.style.setProperty("--vaadin-message-user-color",`var(--vaadin-user-color-${i})`):this.style.removeProperty("--vaadin-message-user-color")}}__avatarChanged(t,i,r,o,s){t&&t.setProperties({name:i,abbr:r,img:o,colorIndex:s})}__renderAttachments(){let t=this.attachments;return!t||t.length===0?"":Y`
        <div part="attachments">${t.map(i=>this.__renderAttachment(i))}</div>
      `}__renderAttachment(t){return t.type&&t.type.startsWith("image/")?Y`
          <button
            type="button"
            part="attachment attachment-image"
            aria-label="${t.name||""}"
            @click="${()=>this.__onAttachmentClick(t)}"
          >
            <img part="attachment-preview" src="${bt(t.url)}" alt="" />
          </button>
        `:Y`
        <button type="button" part="attachment attachment-file" @click="${()=>this.__onAttachmentClick(t)}">
          <span part="attachment-icon" aria-hidden="true"></span>
          <span part="attachment-name">${t.name||""}</span>
        </button>
      `}__onAttachmentClick(t){this.dispatchEvent(new CustomEvent("attachment-click",{detail:{attachment:t}}))}};var tl=class extends Zd(Xe(Se(Ee(Te(se))))){static get is(){return"vaadin-message"}static get styles(){return Jd}static get lumoInjector(){return{...super.lumoInjector,includeBaseStyles:!0}}render(){return Y`
      <slot name="avatar"></slot>
      <div part="content">
        <div part="header">
          <span part="name">${this.userName}</span>
          <span part="time">${this.time}</span>
        </div>
        ${this.__renderAttachments()}
        <div part="message"><slot></slot></div>
      </div>
    `}};xe(tl);var Gd=K`
  :host {
    display: flex;
    align-items: center;
    min-height: var(--vaadin-input-field-height, auto);
    --_radius: var(--vaadin-input-field-border-radius, var(--vaadin-radius-m));
    border-radius:
      /* See https://developer.mozilla.org/en-US/docs/Web/CSS/border-radius */
      var(--vaadin-input-field-top-start-radius, var(--_radius))
      var(--vaadin-input-field-top-end-radius, var(--_radius))
      var(--vaadin-input-field-bottom-end-radius, var(--_radius))
      var(--vaadin-input-field-bottom-start-radius, var(--_radius));
    border: var(--vaadin-input-field-border-width, 1px) solid
      var(--vaadin-input-field-border-color, var(--vaadin-border-color));
    box-sizing: border-box;
    cursor: text;
    padding: var(
      --vaadin-input-field-padding,
      var(--vaadin-padding-block-container) var(--vaadin-padding-inline-container)
    );
    gap: var(--vaadin-input-field-gap, var(--vaadin-gap-s));
    background: var(--vaadin-input-field-background, var(--vaadin-background-color));
    color: var(--vaadin-input-field-value-color, var(--vaadin-text-color));
    font-size: var(--vaadin-input-field-value-font-size, inherit);
    line-height: var(--vaadin-input-field-value-line-height, inherit);
    font-weight: var(--vaadin-input-field-value-font-weight, 400);
  }

  :host([dir='rtl']) {
    --_radius: var(--vaadin-input-field-border-radius, var(--vaadin-radius-m));
    border-radius:
      /* Don't use logical props, see https://github.com/vaadin/vaadin-time-picker/issues/145 */
      var(--vaadin-input-field-top-end-radius, var(--_radius))
      var(--vaadin-input-field-top-start-radius, var(--_radius))
      var(--vaadin-input-field-bottom-start-radius, var(--_radius))
      var(--vaadin-input-field-bottom-end-radius, var(--_radius));
  }

  :host([hidden]) {
    display: none !important;
  }

  /* Reset the native input styles */
  ::slotted(:is(input, textarea)) {
    appearance: none;
    align-self: stretch;
    box-sizing: border-box;
    flex: auto;
    white-space: nowrap;
    overflow: hidden;
    width: 100%;
    height: auto;
    outline: none;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    min-width: 0;
    font: inherit;
    font-size: 1em;
    color: inherit;
    background: transparent;
    cursor: inherit;
    text-align: inherit;
    caret-color: var(--vaadin-input-field-value-color);
  }

  ::slotted(*) {
    flex: none;
  }

  slot[name$='fix'] {
    cursor: auto;
  }

  ::slotted(:is(input, textarea))::placeholder {
    /* Use ::slotted(:is(input, textarea):placeholder-shown) to style the placeholder */
    /* because ::slotted(...)::placeholder does not work in Safari. */
    font: inherit;
    color: inherit;
  }

  ::slotted(:is(input, textarea):placeholder-shown) {
    color: var(--vaadin-input-field-placeholder-color, var(--vaadin-text-color-secondary));
  }

  :host(:focus-within) {
    outline: var(--vaadin-focus-ring-width) solid var(--vaadin-focus-ring-color);
    outline-offset: calc(var(--vaadin-input-field-border-width, 1px) * -1);
  }

  :host([invalid]) {
    --vaadin-input-field-border-color: var(--vaadin-input-field-error-color, var(--vaadin-text-color));
  }

  :host([readonly]) {
    border-style: dashed;
  }

  :host([readonly]:focus-within) {
    outline-style: dashed;
    --vaadin-input-field-border-color: transparent;
  }

  :host([disabled]) {
    --vaadin-input-field-value-color: var(--vaadin-input-field-disabled-text-color, var(--vaadin-text-color-disabled));
    --vaadin-input-field-background: var(
      --vaadin-input-field-disabled-background,
      var(--vaadin-background-container-strong)
    );
    --vaadin-input-field-border-color: transparent;
  }

  :host([theme~='align-start']) slot:not([name])::slotted(*) {
    text-align: start;
  }

  :host([theme~='align-center']) slot:not([name])::slotted(*) {
    text-align: center;
  }

  :host([theme~='align-end']) slot:not([name])::slotted(*) {
    text-align: end;
  }

  :host([theme~='align-left']) slot:not([name])::slotted(*) {
    text-align: left;
  }

  :host([theme~='align-right']) slot:not([name])::slotted(*) {
    text-align: right;
  }

  @media (forced-colors: active) {
    :host {
      --vaadin-input-field-background: Field;
      --vaadin-input-field-value-color: FieldText;
      --vaadin-input-field-placeholder-color: GrayText;
    }

    :host([disabled]) {
      --vaadin-input-field-value-color: GrayText;
      --vaadin-icon-color: GrayText;
    }
  }
`;var nl=class extends Se(gt(Ee(Te(se)))){static get is(){return"vaadin-input-container"}static get styles(){return Gd}static get properties(){return{disabled:{type:Boolean,reflectToAttribute:!0},readonly:{type:Boolean,reflectToAttribute:!0},invalid:{type:Boolean,reflectToAttribute:!0}}}render(){return Y`
      <slot name="prefix"></slot>
      <slot></slot>
      <slot name="suffix"></slot>
    `}ready(){super.ready(),this.addEventListener("pointerdown",n=>{n.target===this&&n.preventDefault()}),this.addEventListener("click",n=>{n.target===this&&this.shadowRoot.querySelector("slot:not([name])").assignedNodes({flatten:!0}).forEach(t=>t.focus&&t.focus())})}};xe(nl);var Xd=K`
  [part$='button'] {
    color: var(--vaadin-input-field-button-text-color, var(--vaadin-text-color-secondary));
    cursor: var(--vaadin-clickable-cursor);
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    -webkit-user-select: none;
    user-select: none;
    /* Ensure minimum click target (WCAG) */
    padding: max(0px, (24px - var(--vaadin-icon-size, 1lh)) / 2);
    margin: min(0px, (24px - var(--vaadin-icon-size, 1lh)) / -2);
  }

  /* Icon */
  [part$='button']::before {
    background: currentColor;
    content: '';
    display: block;
    height: var(--vaadin-icon-size, 1lh);
    width: var(--vaadin-icon-size, 1lh);
    mask-size: var(--vaadin-icon-visual-size, 100%);
    mask-position: 50%;
    mask-repeat: no-repeat;
  }

  :host(:is(:not([clear-button-visible][has-value]), [disabled], [readonly])) [part~='clear-button'] {
    display: none;
  }

  [part~='clear-button']::before {
    mask-image: var(--_vaadin-icon-cross);
  }

  :host(:is([readonly], [disabled])) [part$='button'] {
    color: var(--vaadin-text-color-disabled);
    cursor: var(--vaadin-disabled-cursor);
  }

  @media (forced-colors: active) {
    [part$='button']::before {
      background: CanvasText;
    }

    :host([disabled]) [part$='button'] {
      color: GrayText;
    }

    :host([disabled]) [part$='button']::before {
      background: GrayText;
    }
  }
`;var Kd=K`
  :host {
    --_helper-below-field: initial;
    --_helper-above-field: ;
    --_no-helper: initial;
    --_has-helper: ;
    --_no-error: initial;
    --_has-error: ;
    --_rows-after-input: ;
    --_gap: var(--vaadin-input-field-container-gap, var(--vaadin-gap-xs));
    --_gap-s: round(var(--_gap) / 3, 2px);
    /* Single-line input-field height, 1lh resolves on ::before */
    --_field-input-default-height: calc(
      1lh + var(--vaadin-padding-block-container) * 2 + var(--vaadin-input-field-border-width, 1px) * 2
    );
    /* Input-field height mirrored by the baseline guide */
    --_field-input-height: var(--_field-input-default-height);
    display: inline-grid;
    grid-template:
      '                           label' auto
      var(--_helper-above-field, 'helper' auto)
      '                           baseline' 0
      '                           input' 1fr
      var(--_rows-after-input)
      var(--_helper-below-field, 'helper' auto)
      '                           error' auto
      / 100%;
    height: fit-content;
    outline: none;
    cursor: default;
    -webkit-tap-highlight-color: transparent;
  }

  :host([has-helper]) {
    --_has-helper: initial;
    --_no-helper: ;
  }

  :host([has-error-message]) {
    --_has-error: initial;
    --_no-error: ;
  }

  :host([hidden]) {
    display: none !important;
  }

  :host(:not([has-label])) [part='label'],
  :host(:not([has-helper])) [part='helper-text'],
  :host(:not([has-error-message])) [part='error-message'] {
    display: none;
  }

  /* Baseline alignment guide */
  :host::before {
    --_baseline-height: var(--vaadin-field-baseline-input-height, var(--_field-input-height));
    content: '\\2003' / '';
    grid-column: baseline;
    grid-row: 1 / baseline;
    align-self: end;
    /* Center text like the input container */
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--_baseline-height);
    font-size: var(--vaadin-input-field-value-font-size, inherit);
    line-height: var(--vaadin-input-field-value-line-height, inherit);
    padding: var(
      --vaadin-input-field-padding,
      var(--vaadin-padding-block-container) var(--vaadin-padding-inline-container)
    );
    border: var(--vaadin-input-field-border-width, 1px) solid transparent;
    pointer-events: none;
    margin-bottom: calc(var(--_baseline-height) * -1);
  }

  [class$='container'] {
    display: contents;
  }

  [part] {
    grid-column: 1;
  }

  [part='label'] {
    font-size: var(--vaadin-input-field-label-font-size, inherit);
    line-height: var(--vaadin-input-field-label-line-height, inherit);
    font-weight: var(--vaadin-input-field-label-font-weight, 500);
    color: var(--vaadin-input-field-label-color, var(--vaadin-text-color));
    word-break: break-word;
    position: relative;
    grid-area: label;
    margin-bottom: var(--_helper-below-field, var(--_gap)) var(--_helper-above-field, var(--_no-helper, var(--_gap)));
  }

  ::slotted(label) {
    cursor: inherit;
  }

  :host([disabled]) [part='label'],
  :host([disabled]) ::slotted(label) {
    opacity: 0.5;
  }

  :host([disabled]) [part='label'] ::slotted(label) {
    opacity: 1;
  }

  :host([required]) [part='label'] {
    padding-inline-end: 1em;
  }

  [part='required-indicator'] {
    display: inline-block;
    position: absolute;
    width: 1em;
    text-align: center;
    color: var(--vaadin-input-field-required-indicator-color, var(--vaadin-text-color-secondary));
  }

  [part='required-indicator']::after {
    content: var(--vaadin-input-field-required-indicator, '*');
  }

  :host(:not([required])) [part='required-indicator'] {
    display: none;
  }

  [part='label'],
  [part='helper-text'],
  [part='error-message'] {
    width: min-content;
    min-width: 100%;
    box-sizing: border-box;
  }

  [part='input-field'],
  [part='group-field'],
  [part='input-fields'] {
    grid-area: input;
  }

  [part='input-field'] {
    width: var(--vaadin-field-default-width, 12em);
    max-width: 100%;
    min-width: 100%;
  }

  :host([readonly]) [part='input-field'] {
    cursor: default;
  }

  :host([disabled]) [part='input-field'] {
    cursor: var(--vaadin-disabled-cursor);
  }

  [part='helper-text'] {
    font-size: var(--vaadin-input-field-helper-font-size, inherit);
    line-height: var(--vaadin-input-field-helper-line-height, inherit);
    font-weight: var(--vaadin-input-field-helper-font-weight, 400);
    color: var(--vaadin-input-field-helper-color, var(--vaadin-text-color-secondary));
    grid-area: helper;
    margin-top: var(--_helper-above-field, var(--_gap-s)) var(--_helper-below-field, var(--_gap));
    margin-bottom: var(--_helper-above-field, var(--_gap));
  }

  [part='error-message'] {
    font-size: var(--vaadin-input-field-error-font-size, inherit);
    line-height: var(--vaadin-input-field-error-line-height, inherit);
    font-weight: var(--vaadin-input-field-error-font-weight, 400);
    color: var(--vaadin-input-field-error-color, var(--vaadin-text-color));
    display: flex;
    gap: var(--vaadin-gap-xs);
    grid-area: error;
    margin-top: var(--_has-helper, var(--_helper-below-field, var(--_gap-s)) var(--_helper-above-field, var(--_gap)))
      var(--_no-helper, var(--_gap));
  }

  [part='error-message']::before {
    content: '';
    display: inline-block;
    flex: none;
    width: var(--vaadin-icon-size, 1lh);
    height: var(--vaadin-icon-size, 1lh);
    mask: var(--_vaadin-icon-warn) 50% / var(--vaadin-icon-visual-size, 100%) no-repeat;
    background: currentColor;
  }

  :host([theme~='helper-above-field']) {
    --_helper-above-field: initial;
    --_helper-below-field: ;
  }

  @media (forced-colors: active) {
    [part='error-message']::before {
      background: CanvasText;
    }
  }
`,Yd=K`
  :host(:is([theme~='label-aside'], [data-form-layout-has-labels-aside])) {
    --_label-aside-width: 0px;
    --_label-aside-gap: 0px;

    grid-template:
      var(--_helper-above-field, '.     helper' auto)
      '                           .     baseline' 0
      '                           label input' 1fr
      var(--_rows-after-input)
      var(--_helper-below-field, 'label helper' auto)
      '                           label error' auto
      / var(--_label-aside-width) minmax(0, 1fr);
    column-gap: var(--_label-aside-gap);
  }

  :host(:is([theme~='label-aside'][has-label], [data-form-layout-has-labels-aside])) {
    --_label-aside-width: var(--vaadin-input-field-label-aside-width, auto);
    --_label-aside-gap: var(--vaadin-input-field-label-aside-gap, 1em);
  }

  :host(:is([theme~='label-aside'], [data-form-layout-has-labels-aside])) [part='label'] {
    width: auto;
    min-width: auto;
    align-self: baseline;
    margin-bottom: 0;
    text-align: var(--vaadin-input-field-label-aside-text-align, inherit);
  }

  :host(:is([theme~='label-aside'], [data-form-layout-has-labels-aside])) [part='input-field'],
  :host(:is([theme~='label-aside'], [data-form-layout-has-labels-aside])) [part='group-field'],
  :host(:is([theme~='label-aside'], [data-form-layout-has-labels-aside])) [part='input-fields'] {
    align-self: baseline;
  }
`;_t({name:"--_field-input-custom-height",syntax:"<length>",inherits:!1,initialValue:"0px"});var Qd=K`
  :host::before {
    --_field-input-custom-height: var(--vaadin-input-field-height, 0px);
    --_field-input-height: max(var(--_field-input-custom-height), var(--_field-input-default-height));
  }
`;var Oo=[Kd,Yd,Qd,Xd];var ep=K`
  :host {
    height: auto;
  }

  /* Content stays at the top, keep the default guide height */
  :host::before {
    --_field-input-height: var(--_field-input-default-height);
  }

  [part='input-field'] {
    overflow: auto;
    scroll-padding: var(
      --vaadin-input-field-padding,
      var(--vaadin-padding-block-container) var(--vaadin-padding-inline-container)
    );
  }

  :host(:is([theme~='label-aside'], [data-form-layout-has-labels-aside])) [part='input-field'] {
    height: 100%;
  }

  ::slotted(textarea) {
    resize: none;
    white-space: pre-wrap;
  }

  [part='input-field'] ::slotted(:not(textarea)),
  [part~='clear-button'] {
    align-self: flex-start;
    position: sticky;
    top: 0;
  }

  [part~='clear-button'] {
    top: min(0px, (24px - 1lh) / -2);
  }

  /* Workaround https://bugzilla.mozilla.org/show_bug.cgi?id=1739079 */
  :host([disabled]) ::slotted(textarea) {
    user-select: none;
  }
`;var No=new ResizeObserver(e=>{setTimeout(()=>{e.forEach(n=>{n.target.isConnected&&(n.target.resizables?n.target.resizables.forEach(t=>{t._onResize(n.contentRect)}):n.target._onResize(n.contentRect))})})}),Vb=e=>class extends e{get _observeParent(){return!1}connectedCallback(){if(super.connectedCallback(),No.observe(this),this._observeParent){let t=this.parentNode instanceof ShadowRoot?this.parentNode.host:this.parentNode;t.resizables||(t.resizables=new Set),t.resizables.size===0&&No.observe(t),t.resizables.add(this),this.__parent=t}}disconnectedCallback(){super.disconnectedCallback(),No.unobserve(this);let t=this.__parent;if(this._observeParent&&t){let i=t.resizables;i&&(i.delete(this),i.size===0&&No.unobserve(t)),this.__parent=null}}_onResize(t){}},tp=_e(Vb);var Jb=e=>class extends e{static get properties(){return{disabled:{type:Boolean,value:!1,observer:"_disabledChanged",reflectToAttribute:!0,sync:!0}}}_disabledChanged(t){this._setAriaDisabled(t)}_setAriaDisabled(t){st(this,"aria-disabled",t)}click(){this.disabled||super.click()}},oi=_e(Jb);var $o=e=>class extends oi(e){static get properties(){return{tabindex:{type:Number,reflectToAttribute:!0,observer:"_tabindexChanged",sync:!0},_lastTabIndex:{type:Number}}}_disabledChanged(t,i){super._disabledChanged(t,i),!this.__shouldAllowFocusWhenDisabled()&&(t?(this.tabindex!==void 0&&(this._lastTabIndex=this.tabindex),this.setAttribute("tabindex","-1")):i&&(this._lastTabIndex!==void 0?this.setAttribute("tabindex",this._lastTabIndex):this.tabindex=void 0))}_tabindexChanged(t){this.__shouldAllowFocusWhenDisabled()||this.disabled&&t!==-1&&(this._lastTabIndex=t,this.setAttribute("tabindex","-1"))}focus(t){(!this.disabled||this.__shouldAllowFocusWhenDisabled())&&super.focus(t)}__shouldAllowFocusWhenDisabled(){return!1}};var Zb=e=>class extends Qe($o(e)){static get properties(){return{autofocus:{type:Boolean},focusElement:{type:Object,readOnly:!0,observer:"_focusElementChanged",sync:!0},_lastTabIndex:{value:0}}}constructor(){super(),this._boundOnBlur=this._onBlur.bind(this),this._boundOnFocus=this._onFocus.bind(this)}ready(){super.ready(),this.autofocus&&!this.disabled&&requestAnimationFrame(()=>{this.focus()})}focus(t){if(this.focusElement&&!this.disabled){if(this.focusElement.focus({preventScroll:!!t?.preventScroll}),!Ht(this.focusElement))return;t?.focusVisible!==!1&&this.setAttribute("focus-ring","")}}blur(){this.focusElement&&this.focusElement.blur()}click(){this.focusElement&&!this.disabled&&this.focusElement.click()}_focusElementChanged(t,i){t?(t.disabled=this.disabled,this._addFocusListeners(t),this.__forwardTabIndex(this.tabindex)):i&&this._removeFocusListeners(i)}_addFocusListeners(t){t.addEventListener("blur",this._boundOnBlur),t.addEventListener("focus",this._boundOnFocus)}_removeFocusListeners(t){t.removeEventListener("blur",this._boundOnBlur),t.removeEventListener("focus",this._boundOnFocus)}_onFocus(t){t.stopPropagation(),this.dispatchEvent(new Event("focus"))}_onBlur(t){t.stopPropagation(),this.dispatchEvent(new Event("blur"))}_shouldSetFocus(t){return t.target===this.focusElement}_shouldRemoveFocus(t){return t.target===this.focusElement}_disabledChanged(t,i){super._disabledChanged(t,i),this.focusElement&&(this.focusElement.disabled=t),t&&this.blur()}_tabindexChanged(t){this.__forwardTabIndex(t)}__forwardTabIndex(t){t!==void 0&&this.focusElement&&(this.focusElement.tabIndex=t,t!==-1&&(this.tabindex=void 0)),this.disabled&&t&&(t!==-1&&(this._lastTabIndex=t),this.tabindex=void 0),t===void 0&&this.hasAttribute("tabindex")&&this.removeAttribute("tabindex")}},np=_e(Zb);var Gb=e=>class extends e{ready(){super.ready(),this.addEventListener("keydown",t=>{this._onKeyDown(t)}),this.addEventListener("keyup",t=>{this._onKeyUp(t)})}_onKeyDown(t){switch(t.key){case"Enter":this._onEnter(t);break;case"Escape":this._onEscape(t);break;default:break}}_onKeyUp(t){}_onEnter(t){}_onEscape(t){}},si=_e(Gb);var il=new WeakMap;function Xb(e){return il.has(e)||il.set(e,new Set),il.get(e)}function Kb(e,n){let t=document.createElement("style");t.textContent=e,n===document?document.head.appendChild(t):n.insertBefore(t,n.firstChild)}var Yb=e=>class extends e{get slotStyles(){return[]}connectedCallback(){super.connectedCallback(),this.__applySlotStyles()}__applySlotStyles(){let t=this.getRootNode(),i=Xb(t);this.slotStyles.forEach(r=>{i.has(r)||(Kb(r,t),i.add(r))})}},zo=_e(Yb);var Qb=e=>class extends e{static get properties(){return{inputElement:{type:Object,readOnly:!0,observer:"_inputElementChanged",sync:!0},type:{type:String,readOnly:!0},value:{type:String,value:"",observer:"_valueChanged",notify:!0,sync:!0}}}constructor(){super(),this._boundOnInput=this._onInput.bind(this),this._boundOnChange=this._onChange.bind(this)}get _hasValue(){return this.value!=null&&this.value!==""}get _inputElementValueProperty(){return"value"}get _inputElementValue(){return this.inputElement?this.inputElement[this._inputElementValueProperty]:void 0}set _inputElementValue(t){this.inputElement&&(this.inputElement[this._inputElementValueProperty]=t)}clear(){this.value="",this._inputElementValue=""}_addInputListeners(t){t.addEventListener("input",this._boundOnInput),t.addEventListener("change",this._boundOnChange)}_removeInputListeners(t){t.removeEventListener("input",this._boundOnInput),t.removeEventListener("change",this._boundOnChange)}_forwardInputValue(t){this.inputElement&&(this._inputElementValue=t??"")}_inputElementChanged(t,i){t?this._addInputListeners(t):i&&this._removeInputListeners(i)}_onInput(t){let i=t.composedPath()[0];this.__userInput=t.isTrusted,this.value=i.value,this.__userInput=!1}_onChange(t){}_toggleHasValue(t){this.toggleAttribute("has-value",t)}_valueChanged(t,i){this._toggleHasValue(this._hasValue),!(t===""&&i===void 0)&&(this.__userInput||this._forwardInputValue(t))}},ai=_e(Qb);var ip=e=>class extends ai(si(e)){static get properties(){return{clearButtonVisible:{type:Boolean,reflectToAttribute:!0,value:!1}}}get clearElement(){return console.warn(`Please implement the 'clearElement' property in <${this.localName}>`),null}ready(){super.ready(),this.clearElement&&(this.clearElement.addEventListener("mousedown",t=>this._onClearButtonMouseDown(t)),this.clearElement.addEventListener("click",t=>this._onClearButtonClick(t)))}_onClearButtonClick(t){t.preventDefault(),this._onClearAction()}_onClearButtonMouseDown(t){this._shouldKeepFocusOnClearMousedown()&&t.preventDefault(),Tu||this.inputElement.focus()}_onEscape(t){super._onEscape(t),this.clearButtonVisible&&this.value&&!this.readonly&&(t.stopPropagation(),this._onClearAction())}_onClearAction(){this._inputElementValue="",this.inputElement.dispatchEvent(new Event("input",{bubbles:!0,composed:!0})),this.inputElement.dispatchEvent(new Event("change",{bubbles:!0}))}_shouldKeepFocusOnClearMousedown(){return Ht(this.inputElement)}};var Ue,ar,lr,cr,ur,hr,dr,li,ci,Oe,rl,ol,sr,sl,Bo=class{constructor(n){U(this,Oe);U(this,Ue);U(this,ar,!1);U(this,lr);U(this,cr);U(this,ur);U(this,hr);U(this,dr);U(this,li,[]);U(this,ci,[]);this.host=n}setTarget(n){re(this,Ue,n),I(this,Oe,rl).call(this),I(this,Oe,ol).call(this),I(this,Oe,sr).call(this),I(this,Oe,sl).call(this)}setRequired(n){re(this,ar,n),I(this,Oe,sl).call(this)}setLabel(n){re(this,lr,n),I(this,Oe,rl).call(this)}setLabelledBy(n){re(this,cr,n),I(this,Oe,ol).call(this)}setDescribedBy(n){re(this,ur,n),I(this,Oe,sr).call(this)}setErrorId(n){re(this,hr,n),I(this,Oe,sr).call(this)}setHelperId(n){re(this,dr,n),I(this,Oe,sr).call(this)}};Ue=new WeakMap,ar=new WeakMap,lr=new WeakMap,cr=new WeakMap,ur=new WeakMap,hr=new WeakMap,dr=new WeakMap,li=new WeakMap,ci=new WeakMap,Oe=new WeakSet,rl=function(){R(this,Ue)&&st(R(this,Ue),"aria-label",R(this,lr))},ol=function(){R(this,Ue)&&(Ji(R(this,Ue),"aria-labelledby",R(this,li)),re(this,li,[R(this,cr)]),Vi(R(this,Ue),"aria-labelledby",R(this,li)))},sr=function(){R(this,Ue)&&(Ji(R(this,Ue),"aria-describedby",R(this,ci)),re(this,ci,[R(this,ur),R(this,dr),R(this,hr)]),Vi(R(this,Ue),"aria-describedby",R(this,ci)))},sl=function(){R(this,Ue)&&(["input","textarea"].includes(R(this,Ue).localName)||st(R(this,Ue),"aria-required",R(this,ar)))};var ct=document.createElement("div");ct.style.position="fixed";ct.style.clip="rect(0px, 0px, 0px, 0px)";ct.setAttribute("aria-live","polite");document.body.appendChild(ct);var jo;function rp(e,n={}){let t=n.mode||"polite",i=n.timeout??150;t==="alert"?(ct.removeAttribute("aria-live"),ct.removeAttribute("role"),jo=xt.debounce(jo,ch,()=>{ct.setAttribute("role","alert")})):(jo&&jo.cancel(),ct.removeAttribute("role"),ct.setAttribute("aria-live",t)),ct.textContent="",setTimeout(()=>{ct.textContent=e},i)}var En,ui,Uo,Gt=class extends Re{constructor(t,i,r,o={}){super(t,i,r,{...o,useUniqueId:!0});U(this,ui);U(this,En)}initCustomNode(t){I(this,ui,Uo).call(this,t),this._notifyChange(t)}teardownNode(t){let i=this.getSlotChild();i&&i!==this.defaultNode?this._notifyChange(i):(this.restoreDefaultNode(),this.updateDefaultNode(this.node))}attachDefaultNode(){let t=super.attachDefaultNode();return t&&I(this,ui,Uo).call(this,t),t}restoreDefaultNode(){}updateDefaultNode(t){this._notifyChange(t)}observeNode(t){R(this,En)&&R(this,En).disconnect(),re(this,En,new MutationObserver(i=>{i.forEach(r=>{let o=r.target,s=o===this.node;r.type==="attributes"?s&&I(this,ui,Uo).call(this,o):(s||o.parentElement===this.node)&&this._notifyChange(this.node)})})),R(this,En).observe(t,{attributes:!0,attributeFilter:["id"],childList:!0,subtree:!0,characterData:!0})}_notifyChange(t){this.dispatchEvent(new CustomEvent("slot-content-changed",{detail:{hasContent:qu(t),node:t}}))}};En=new WeakMap,ui=new WeakSet,Uo=function(t){let i=!this.nodes||t===this.nodes[0];t.nodeType===Node.ELEMENT_NODE&&(!this.multiple||i)&&!t.id&&(t.id=this.defaultId)};var Ho=class extends Gt{constructor(n){super(n,"error-message","div")}setErrorMessage(n){this.errorMessage=n,this.updateDefaultNode(this.node)}setInvalid(n){this.invalid=n,this.updateDefaultNode(this.node)}initAddedNode(n){n!==this.defaultNode&&this.initCustomNode(n)}initNode(n){this.updateDefaultNode(n)}initCustomNode(n){n.textContent&&!this.errorMessage&&(this.errorMessage=n.textContent.trim()),super.initCustomNode(n)}restoreDefaultNode(){this.attachDefaultNode()}updateDefaultNode(n){let{errorMessage:t,invalid:i}=this,r=!!(i&&t&&t.trim()!=="");n&&(n.textContent=r?t:"",n.hidden=!r,r&&rp(t,{mode:"assertive"})),super.updateDefaultNode(n)}};var qo=class extends Gt{constructor(n){super(n,"helper",null)}setHelperText(n){this.helperText=n,this.getSlotChild()||this.restoreDefaultNode(),this.node===this.defaultNode&&this.updateDefaultNode(this.node)}restoreDefaultNode(){let{helperText:n}=this;if(n&&n.trim()!==""){this.tagName="div";let t=this.attachDefaultNode();this.observeNode(t)}}updateDefaultNode(n){n&&(n.textContent=this.helperText),super.updateDefaultNode(n)}initCustomNode(n){super.initCustomNode(n),this.observeNode(n)}};var Wo=class extends Gt{constructor(n){super(n,"label","label")}setLabel(n){this.label=n,this.getSlotChild()||this.restoreDefaultNode(),this.node===this.defaultNode&&this.updateDefaultNode(this.node)}restoreDefaultNode(){let{label:n}=this;if(n&&n.trim()!==""){let t=this.attachDefaultNode();this.observeNode(t)}}updateDefaultNode(n){n&&(n.textContent=this.label),super.updateDefaultNode(n)}initCustomNode(n){super.initCustomNode(n),this.observeNode(n)}};var op=e=>class extends e{static get properties(){return{label:{type:String,observer:"_labelChanged"}}}constructor(){super(),this._labelController=new Wo(this),this._labelController.addEventListener("slot-content-changed",t=>{this.toggleAttribute("has-label",t.detail.hasContent)})}get _labelId(){return this._labelNode?.id}get _labelNode(){return this._labelController.node}ready(){super.ready(),this.addController(this._labelController)}_labelChanged(t){this._labelController.setLabel(t)}};var e0=e=>class extends e{static get properties(){return{invalid:{type:Boolean,reflectToAttribute:!0,notify:!0,value:!1,sync:!0},manualValidation:{type:Boolean,value:!1},required:{type:Boolean,reflectToAttribute:!0,sync:!0}}}validate(){let n=this.checkValidity();return this._setInvalid(!n),this.dispatchEvent(new CustomEvent("validated",{detail:{valid:n}})),n}checkValidity(){return!this.required||!!this.value}_setInvalid(n){this._shouldSetInvalid(n)&&(this.invalid=n)}_shouldSetInvalid(n){return!0}_requestValidation(){this.manualValidation||this.validate()}},Vo=_e(e0);var sp=e=>{var n,ap,lp,cp,o;return o=class extends Vo(op(e)){constructor(){super();U(this,n);this._labelController.addEventListener("slot-content-changed",l=>{I(this,n,ap).call(this,l)}),this._helperController=new qo(this),this._helperController.addEventListener("slot-content-changed",l=>{I(this,n,lp).call(this,l)}),this._errorController=new Ho(this),this._errorController.addEventListener("slot-content-changed",l=>{I(this,n,cp).call(this,l)}),this._fieldAriaController=new Bo(this)}static get properties(){return{ariaTarget:{type:Object},errorMessage:{type:String},helperText:{type:String},accessibleName:{type:String},accessibleNameRef:{type:String},accessibleDescriptionRef:{type:String}}}get _errorNode(){return this._errorController.node}get _helperNode(){return this._helperController.node}ready(){super.ready(),this.addController(this._fieldAriaController),this.addController(this._helperController),this.addController(this._errorController)}updated(l){super.updated(l),l.has("invalid")&&this._errorController.setInvalid(this.invalid),l.has("errorMessage")&&this._errorController.setErrorMessage(this.errorMessage),l.has("helperText")&&this._helperController.setHelperText(this.helperText),l.has("ariaTarget")&&this._fieldAriaController.setTarget(this.ariaTarget),l.has("required")&&this._fieldAriaController.setRequired(this.required),l.has("accessibleName")&&this.__updateFieldAriaControllerLabel(),(l.has("accessibleName")||l.has("accessibleNameRef"))&&this.__updateFieldAriaControllerLabelledBy(),l.has("accessibleDescriptionRef")&&this.__updateFieldAriaControllerDescribedBy()}__updateFieldAriaControllerLabel(){this._fieldAriaController.setLabel(this.accessibleName)}__updateFieldAriaControllerLabelledBy(){let l=null;this.accessibleNameRef?l=this.accessibleNameRef:this.hasAttribute("has-label")&&!this.accessibleName&&(l=this._labelNode?.id),this._fieldAriaController.setLabelledBy(l)}__updateFieldAriaControllerDescribedBy(){this._fieldAriaController.setDescribedBy(this.accessibleDescriptionRef)}},n=new WeakSet,ap=function(l){this.__updateFieldAriaControllerLabelledBy()},lp=function(l){let{hasContent:c}=l.detail;this.toggleAttribute("has-helper",c),c?this._fieldAriaController.setHelperId(this._helperNode?.id):this._fieldAriaController.setHelperId(null)},cp=function(l){this.toggleAttribute("has-error-message",l.detail.hasContent),setTimeout(()=>{this.invalid?this._fieldAriaController.setErrorId(this._errorNode?.id):this._fieldAriaController.setErrorId(null)})},o};var t0=e=>class extends e{static get properties(){return{stateTarget:{type:Object,observer:"_stateTargetChanged"}}}static get delegateAttrs(){return[]}static get delegateProps(){return[]}ready(){super.ready(),this._createDelegateAttrsObserver(),this._createDelegatePropsObserver()}_stateTargetChanged(t){t&&(this._ensureAttrsDelegated(),this._ensurePropsDelegated())}_createDelegateAttrsObserver(){this._createMethodObserver(`_delegateAttrsChanged(${this.constructor.delegateAttrs.join(", ")})`)}_createDelegatePropsObserver(){this._createMethodObserver(`_delegatePropsChanged(${this.constructor.delegateProps.join(", ")})`)}_ensureAttrsDelegated(){this.constructor.delegateAttrs.forEach(t=>{this._delegateAttribute(t,this[t])})}_ensurePropsDelegated(){this.constructor.delegateProps.forEach(t=>{this._delegateProperty(t,this[t])})}_delegateAttrsChanged(...t){this.constructor.delegateAttrs.forEach((i,r)=>{this._delegateAttribute(i,t[r])})}_delegatePropsChanged(...t){this.constructor.delegateProps.forEach((i,r)=>{this._delegateProperty(i,t[r])})}_delegateAttribute(t,i){this.stateTarget&&(t==="invalid"&&this._delegateAttribute("aria-invalid",i?"true":!1),typeof i=="boolean"?this.stateTarget.toggleAttribute(t,i):st(this.stateTarget,t,i))}_delegateProperty(t,i){this.stateTarget&&(this.stateTarget[t]=i)}},up=_e(t0);var n0=e=>class extends up(Vo(ai(e))){static get constraints(){return["required"]}static get delegateAttrs(){return[...super.delegateAttrs,"required"]}ready(){super.ready(),this._createConstraintsObserver()}checkValidity(){return this.inputElement&&this._hasValidConstraints(this.constructor.constraints.map(t=>this[t]))?this.inputElement.checkValidity():!this.invalid}_hasValidConstraints(t){return t.some(i=>this.__isValidConstraint(i))}_createConstraintsObserver(){this._createMethodObserver(`_constraintsChanged(stateTarget, ${this.constructor.constraints.join(", ")})`)}_constraintsChanged(t,...i){if(!t)return;let r=this._hasValidConstraints(i),o=this.__previousHasConstraints&&!r;(this._hasValue||this.invalid)&&r?this._requestValidation():o&&!this.manualValidation&&this._setInvalid(!1),this.__previousHasConstraints=r}_onChange(t){t.stopPropagation(),this._requestValidation(),this.dispatchEvent(new CustomEvent("change",{detail:{sourceEvent:t},bubbles:t.bubbles,cancelable:t.cancelable}))}__isValidConstraint(t){return!!t||t===0}},hp=_e(n0);var dp=e=>class extends zo(np(hp(sp(ip(si(e)))))){static get properties(){return{allowedCharPattern:{type:String,observer:"_allowedCharPatternChanged"},autoselect:{type:Boolean,value:!1},name:{type:String,reflectToAttribute:!0},placeholder:{type:String,reflectToAttribute:!0},readonly:{type:Boolean,value:!1,reflectToAttribute:!0},title:{type:String,reflectToAttribute:!0}}}static get delegateAttrs(){return[...super.delegateAttrs,"name","type","placeholder","readonly","invalid","title"]}constructor(){super(),this._boundOnPaste=this._onPaste.bind(this),this._boundOnDrop=this._onDrop.bind(this),this._boundOnBeforeInput=this._onBeforeInput.bind(this)}get slotStyles(){let t=this.localName;return[`
          /* Needed for Safari, where ::slotted(...)::placeholder does not work */
          ${t} > :is(input[slot='input'], textarea[slot='textarea'])::placeholder {
            font: inherit;
            color: inherit;
          }

          /* Override built-in autofill styles */
          ${t} > input[slot='input']:autofill {
            -webkit-text-fill-color: var(--vaadin-input-field-autofill-color, black) !important;
            background-clip: text !important;
          }

          ${t}:has(> input[slot='input']:autofill)::part(input-field) {
            --vaadin-input-field-background: var(--vaadin-input-field-autofill-background, lightyellow) !important;
            --vaadin-input-field-value-color: var(--vaadin-input-field-autofill-color, black) !important;
            --vaadin-input-field-button-text-color: var(--vaadin-input-field-autofill-color, black) !important;
          }
        `]}_onFocus(t){super._onFocus(t),this.autoselect&&this.inputElement&&this.inputElement.select()}_addInputListeners(t){super._addInputListeners(t),t.addEventListener("paste",this._boundOnPaste),t.addEventListener("drop",this._boundOnDrop),t.addEventListener("beforeinput",this._boundOnBeforeInput)}_removeInputListeners(t){super._removeInputListeners(t),t.removeEventListener("paste",this._boundOnPaste),t.removeEventListener("drop",this._boundOnDrop),t.removeEventListener("beforeinput",this._boundOnBeforeInput)}_onKeyDown(t){super._onKeyDown(t),this.allowedCharPattern&&!this.__shouldAcceptKey(t)&&t.target===this.inputElement&&(t.preventDefault(),this._markInputPrevented())}_markInputPrevented(){this.setAttribute("input-prevented",""),this._preventInputDebouncer=xt.debounce(this._preventInputDebouncer,lh.after(200),()=>{this.removeAttribute("input-prevented")})}_shouldAcceptText(t){return this.__allowedTextRegExp.test(t)}__shouldAcceptKey(t){return t.metaKey||t.ctrlKey||!t.key||t.key.length!==1||this.__allowedCharRegExp.test(t.key)}_onPaste(t){if(this.allowedCharPattern){let i=t.clipboardData.getData("text");this._shouldAcceptText(i)||(t.preventDefault(),this._markInputPrevented())}}_onDrop(t){if(this.allowedCharPattern){let i=t.dataTransfer.getData("text");this._shouldAcceptText(i)||(t.preventDefault(),this._markInputPrevented())}}_onBeforeInput(t){this.allowedCharPattern&&t.data&&!this._shouldAcceptText(t.data)&&(t.preventDefault(),this._markInputPrevented())}_allowedCharPatternChanged(t){if(t)try{this.__allowedCharRegExp=new RegExp(`^${t}$`,"u"),this.__allowedTextRegExp=new RegExp(`^${t}*$`,"u")}catch(i){console.error(i)}}};var Jo=e=>class extends dp(e){static get properties(){return{autocomplete:{type:String},autocorrect:{type:String,reflectToAttribute:!0},autocapitalize:{type:String,reflectToAttribute:!0}}}static get delegateAttrs(){return[...super.delegateAttrs,"autocapitalize","autocomplete","autocorrect"]}_inputElementChanged(t,i){super._inputElementChanged(t,i),t&&(t.value&&t.value!==this.value&&(console.warn(`Please define value on the <${this.localName}> component!`),t.value=""),this.value&&(t.value=this.value))}_setFocused(t){super._setFocused(t),!t&&document.hasFocus()&&this._requestValidation()}_onInput(t){super._onInput(t),this.invalid&&this._requestValidation()}_valueChanged(t,i){super._valueChanged(t,i),i!==void 0&&this.invalid&&this._requestValidation()}};var pr,al,Zo,hi=class{constructor(n,t){U(this,pr);U(this,Zo,()=>{let n=t=>{t.stopImmediatePropagation(),this.input.removeEventListener("click",n)};this.input.addEventListener("click",n)});this.input=n,t.addEventListener("slot-content-changed",i=>{I(this,pr,al).call(this,i.detail.node)}),I(this,pr,al).call(this,t.node)}};pr=new WeakSet,al=function(n){n&&(n.addEventListener("click",R(this,Zo)),this.input&&n.setAttribute("for",this.input.id))},Zo=new WeakMap;var Go=class extends Re{constructor(n,t){super(n,"textarea","textarea",{initializer:(i,r)=>{let o=r.getAttribute("value");o&&(i.value=o);let s=r.getAttribute("name");s&&i.setAttribute("name",s),i.id=this.defaultId,typeof t=="function"&&t(i)},useUniqueId:!0})}};var pp=e=>class extends tp(Jo(e)){static get properties(){return{maxlength:{type:Number},minlength:{type:Number},pattern:{type:String},minRows:{type:Number,value:2,observer:"__minRowsChanged"},maxRows:{type:Number}}}static get delegateAttrs(){return[...super.delegateAttrs,"maxlength","minlength","pattern"]}static get constraints(){return[...super.constraints,"maxlength","minlength","pattern"]}static get observers(){return["__updateMinHeight(minRows, inputElement)","__updateMaxHeight(maxRows, inputElement, _inputField)"]}get clearElement(){return this.$.clearButton}_onResize(){this._updateHeight(),this.__scrollPositionUpdated()}_onScroll(){this.__scrollPositionUpdated()}ready(){super.ready(),this.__textAreaController=new Go(this,t=>{this._setInputElement(t),this._setFocusElement(t),this.stateTarget=t,this.ariaTarget=t}),this.addController(this.__textAreaController),this.addController(new hi(this.inputElement,this._labelController)),this._inputField=this.shadowRoot.querySelector("[part=input-field]"),this._inputField.addEventListener("wheel",t=>{let i=this._inputField.scrollTop;this._inputField.scrollTop+=t.deltaY,i!==this._inputField.scrollTop&&(t.preventDefault(),this.__scrollPositionUpdated())}),this._updateHeight(),this.__scrollPositionUpdated()}__scrollPositionUpdated(){this._inputField.style.setProperty("--_text-area-vertical-scroll-position","0px"),this._inputField.style.setProperty("--_text-area-vertical-scroll-position",`${this._inputField.scrollTop}px`)}_valueChanged(t,i){super._valueChanged(t,i),this._updateHeight()}_updateHeight(){let t=this.inputElement,i=this._inputField;if(!t||!i)return;let r=i.scrollTop,o=parseFloat(t.style.height),s=this.value?this.value.length:0;if(this._oldValueLength>=s){let l=getComputedStyle(i).height,c=getComputedStyle(t).width;i.style.height=l,t.style.maxWidth=c,t.style.alignSelf="flex-start",t.style.height="auto"}this._oldValueLength=s;let a=t.scrollHeight;Math.abs(a-o)<=1?t.style.height=`${o}px`:a>t.clientHeight&&(t.style.height=`${a}px`),t.style.removeProperty("max-width"),t.style.removeProperty("align-self"),i.style.removeProperty("height"),i.scrollTop=r,this.__updateMaxHeight(this.maxRows)}__updateMinHeight(t){this.inputElement&&this.inputElement===this.__textAreaController.defaultNode&&(this.inputElement.rows=Math.max(t,1))}__updateMaxHeight(t){if(!(!this._inputField||!this.inputElement))if(t){let i=getComputedStyle(this.inputElement),r=getComputedStyle(this._inputField),s=parseFloat(i.lineHeight)*t,a=parseFloat(i.paddingTop)+parseFloat(i.paddingBottom)+parseFloat(i.marginTop)+parseFloat(i.marginBottom)+parseFloat(r.borderTopWidth)+parseFloat(r.borderBottomWidth)+parseFloat(r.paddingTop)+parseFloat(r.paddingBottom),l=Math.ceil(s+a);this._inputField.style.setProperty("max-height",`${l}px`)}else this._inputField.style.removeProperty("max-height")}__minRowsChanged(t){t<1&&console.warn("<vaadin-text-area> minRows must be at least 1.")}scrollToStart(){this._inputField.scrollTop=0}scrollToEnd(){this._inputField.scrollTop=this._inputField.scrollHeight}checkValidity(){if(!super.checkValidity())return!1;if(!this.pattern||!this.inputElement.value)return!0;try{let t=this.inputElement.value.match(this.pattern);return t?t[0]===t.input:!1}catch{return!0}}};var ll=class extends pp(Se(Xe(Ee(Te(se))))){static get is(){return"vaadin-text-area"}static get styles(){return[Oo,ep]}render(){return Y`
      <div class="vaadin-text-area-container">
        <div part="label">
          <slot name="label"></slot>
          <span part="required-indicator" aria-hidden="true" @click="${this.focus}"></span>
        </div>

        <vaadin-input-container
          part="input-field"
          .readonly="${this.readonly}"
          .disabled="${this.disabled}"
          .invalid="${this.invalid}"
          theme="${bt(this._theme)}"
          @scroll="${this._onScroll}"
        >
          <slot name="prefix" slot="prefix"></slot>
          <slot name="textarea"></slot>
          <slot name="suffix" slot="suffix"></slot>
          <div id="clearButton" part="field-button clear-button" slot="suffix" aria-hidden="true"></div>
        </vaadin-input-container>

        <div part="helper-text">
          <slot name="helper"></slot>
        </div>

        <div part="error-message">
          <slot name="error-message"></slot>
        </div>

        <slot name="tooltip"></slot>
      </div>
    `}ready(){super.ready(),this._tooltipController=new kt(this),this._tooltipController.setPosition("top"),this._tooltipController.setAriaTarget(this.inputElement),this.addController(this._tooltipController)}};xe(ll);var Xo=K`
  :host {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: var(--vaadin-button-gap, 0 var(--vaadin-gap-s));
    white-space: var(--vaadin-button-label-wrap, normal);
    -webkit-tap-highlight-color: transparent;
    -webkit-user-select: none;
    user-select: none;
    cursor: var(--vaadin-clickable-cursor);
    box-sizing: border-box;
    flex-shrink: 0;
    height: var(--vaadin-button-height, fit-content);
    margin: var(--vaadin-button-margin, 0);
    padding: var(--vaadin-button-padding, var(--vaadin-padding-block-container) var(--vaadin-padding-inline-container));
    font-family: var(--vaadin-button-font-family, inherit);
    font-size: var(--vaadin-button-font-size, inherit);
    line-height: var(--vaadin-button-line-height, inherit);
    font-weight: var(--vaadin-button-font-weight, 500);
    color: var(--vaadin-button-text-color, var(--vaadin-text-color));
    background: var(--vaadin-button-background, var(--vaadin-background-container));
    background-origin: border-box;
    border: var(--vaadin-button-border-width, 1px) solid
      var(--vaadin-button-border-color, var(--vaadin-border-color-secondary));
    border-radius: var(--vaadin-button-border-radius, var(--vaadin-radius-m));
    touch-action: manipulation;
  }

  :host([hidden]) {
    display: none !important;
  }

  .vaadin-button-container,
  [part='prefix'],
  [part='suffix'] {
    display: contents;
  }

  [part='label'] {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  :host(:is([focus-ring], :focus-visible)) {
    outline: var(--vaadin-focus-ring-width) solid var(--vaadin-focus-ring-color);
    outline-offset: 1px;
  }

  :host([theme~='primary']) {
    --vaadin-button-background: var(--vaadin-text-color);
    --vaadin-button-text-color: var(--vaadin-background-color);
    --vaadin-button-border-color: transparent;
  }

  :host([theme~='tertiary']) {
    background: transparent;
    border-color: transparent;
  }

  :host([disabled]) {
    pointer-events: var(--_vaadin-button-disabled-pointer-events, none);
    cursor: var(--vaadin-disabled-cursor);
    opacity: 0.5;
  }

  :host([disabled][theme~='primary']) {
    --vaadin-button-text-color: var(--vaadin-background-container-strong);
    --vaadin-button-background: var(--vaadin-text-color-disabled);
  }

  @media (forced-colors: active) {
    :host {
      --vaadin-button-border-width: 1px;
      --vaadin-button-background: ButtonFace;
      --vaadin-button-text-color: ButtonText;
    }

    :host([theme~='primary']) {
      forced-color-adjust: none;
      --vaadin-button-background: CanvasText;
      --vaadin-button-text-color: Canvas;
      --vaadin-icon-color: Canvas;
    }

    ::slotted(*) {
      forced-color-adjust: auto;
    }

    :host([disabled]) {
      --vaadin-button-background: transparent !important;
      --vaadin-button-border-color: GrayText !important;
      --vaadin-button-text-color: GrayText !important;
      opacity: 1;
    }
  }
`;var i0=!1,r0=e=>e,pl=typeof document.head.style.touchAction=="string",hl="__polymerGestures",cl="__polymerGesturesHandled",dl="__polymerGesturesTouchAction",fp=25,mp=5,o0=2,s0=["mousedown","mousemove","mouseup","click"],a0=[0,1,4,2],l0=(function(){try{return new MouseEvent("test",{buttons:1}).buttons===1}catch{return!1}})();function fl(e){return s0.indexOf(e)>-1}var vp=!1;(function(){try{let e=Object.defineProperty({},"passive",{get(){vp=!0}});window.addEventListener("test",null,e),window.removeEventListener("test",null,e)}catch{}})();function c0(e){if(!(fl(e)||e==="touchend")&&pl&&vp&&i0)return{passive:!0}}var u0=navigator.userAgent.match(/iP(?:[oa]d|hone)|Android/u),h0={button:!0,command:!0,fieldset:!0,input:!0,keygen:!0,optgroup:!0,option:!0,select:!0,textarea:!0};function Tn(e){let n=e.type;if(!fl(n))return!1;if(n==="mousemove"){let i=e.buttons??1;return e instanceof window.MouseEvent&&!l0&&(i=a0[e.which]||0),!!(i&1)}return(e.button??0)===0}function d0(e){if(e.type==="click"){if(e.detail===0)return!0;let n=Xt(e);if(!n.nodeType||n.nodeType!==Node.ELEMENT_NODE)return!0;let t=n.getBoundingClientRect(),i=e.pageX,r=e.pageY;return!(i>=t.left&&i<=t.right&&r>=t.top&&r<=t.bottom)}return!1}var Lt={mouse:{target:null,mouseIgnoreJob:null},touch:{x:0,y:0,id:-1,scrollDecided:!1}};function p0(e){let n="auto",t=xp(e);for(let i=0,r;i<t.length;i++)if(r=t[i],r[dl]){n=r[dl];break}return n}function bp(e,n,t){e.movefn=n,e.upfn=t,document.addEventListener("mousemove",n),document.addEventListener("mouseup",t)}function di(e){document.removeEventListener("mousemove",e.movefn),document.removeEventListener("mouseup",e.upfn),e.movefn=null,e.upfn=null}var xp=window.ShadyDOM&&window.ShadyDOM.noPatch?window.ShadyDOM.composedPath:e=>e.composedPath&&e.composedPath()||[],ml={},Rn=[];function f0(e,n){let t=document.elementFromPoint(e,n),i=t;for(;i?.shadowRoot&&!window.ShadyDOM;){let r=i;if(i=i.shadowRoot.elementFromPoint(e,n),r===i)break;i&&(t=i)}return t}function Xt(e){let n=xp(e);return n.length>0?n[0]:e.target}function m0(e){let n=e.type,i=e.currentTarget[hl];if(!i)return;let r=i[n];if(!r)return;if(!e[cl]&&(e[cl]={},n.startsWith("touch"))){let s=e.changedTouches[0];if(n==="touchstart"&&e.touches.length===1&&(Lt.touch.id=s.identifier),Lt.touch.id!==s.identifier)return;pl||(n==="touchstart"||n==="touchmove")&&g0(e)}let o=e[cl];if(!o.skip){for(let s=0,a;s<Rn.length;s++)a=Rn[s],r[a.name]&&!o[a.name]&&a.flow&&a.flow.start.indexOf(e.type)>-1&&a.reset&&a.reset();for(let s=0,a;s<Rn.length;s++)a=Rn[s],r[a.name]&&!o[a.name]&&(o[a.name]=!0,a[n](e))}}function g0(e){let n=e.changedTouches[0],t=e.type;if(t==="touchstart")Lt.touch.x=n.clientX,Lt.touch.y=n.clientY,Lt.touch.scrollDecided=!1;else if(t==="touchmove"){if(Lt.touch.scrollDecided)return;Lt.touch.scrollDecided=!0;let i=p0(e),r=!1,o=Math.abs(Lt.touch.x-n.clientX),s=Math.abs(Lt.touch.y-n.clientY);e.cancelable&&(i==="none"?r=!0:i==="pan-x"?r=s>o:i==="pan-y"&&(r=o>s)),r?e.preventDefault():Ko("track")}}function gl(e,n,t){return ml[n]?(_0(e,n,t),!0):!1}function _0(e,n,t){let i=ml[n],r=i.deps,o=i.name,s=e[hl];s||(e[hl]=s={});for(let a=0,l,c;a<r.length;a++)l=r[a],!(u0&&fl(l)&&l!=="click")&&(c=s[l],c||(s[l]=c={_count:0}),c._count===0&&e.addEventListener(l,m0,c0(l)),c[o]=(c[o]||0)+1,c._count=(c._count||0)+1);e.addEventListener(n,t),i.touchAction&&b0(e,i.touchAction)}function _l(e){Rn.push(e),e.emits.forEach(n=>{ml[n]=e})}function v0(e){for(let n=0,t;n<Rn.length;n++){t=Rn[n];for(let i=0,r;i<t.emits.length;i++)if(r=t.emits[i],r===e)return t}return null}function b0(e,n){pl&&e instanceof HTMLElement&&uo.run(()=>{e.style.touchAction=n}),e[dl]=n}function vl(e,n,t){let i=new Event(n,{bubbles:!0,cancelable:!0,composed:!0});if(i.detail=t,r0(e).dispatchEvent(i),i.defaultPrevented){let r=t.preventer||t.sourceEvent;r?.preventDefault&&r.preventDefault()}}function Ko(e){let n=v0(e);n.info&&(n.info.prevent=!0)}_l({name:"downup",deps:["mousedown","touchstart","touchend"],flow:{start:["mousedown","touchstart"],end:["mouseup","touchend"]},emits:["down","up"],info:{movefn:null,upfn:null},reset(){di(this.info)},mousedown(e){if(!Tn(e))return;let n=Xt(e),t=this,i=o=>{Tn(o)||(fr("up",n,o),di(t.info))},r=o=>{Tn(o)&&fr("up",n,o),di(t.info)};bp(this.info,i,r),fr("down",n,e)},touchstart(e){fr("down",Xt(e),e.changedTouches[0],e)},touchend(e){fr("up",Xt(e),e.changedTouches[0],e)}});function fr(e,n,t,i){n&&vl(n,e,{x:t.clientX,y:t.clientY,sourceEvent:t,preventer:i,prevent(r){return Ko(r)}})}_l({name:"track",touchAction:"none",deps:["mousedown","touchstart","touchmove","touchend"],flow:{start:["mousedown","touchstart"],end:["mouseup","touchend"]},emits:["track"],info:{x:0,y:0,state:"start",started:!1,moves:[],addMove(e){this.moves.length>o0&&this.moves.shift(),this.moves.push(e)},movefn:null,upfn:null,prevent:!1},reset(){this.info.state="start",this.info.started=!1,this.info.moves=[],this.info.x=0,this.info.y=0,this.info.prevent=!1,di(this.info)},mousedown(e){if(!Tn(e))return;let n=Xt(e),t=this,i=o=>{let s=o.clientX,a=o.clientY;gp(t.info,s,a)&&(t.info.state=t.info.started?o.type==="mouseup"?"end":"track":"start",t.info.state==="start"&&Ko("tap"),t.info.addMove({x:s,y:a}),Tn(o)||(t.info.state="end",di(t.info)),n&&ul(t.info,n,o),t.info.started=!0)},r=o=>{t.info.started&&i(o),di(t.info)};bp(this.info,i,r),this.info.x=e.clientX,this.info.y=e.clientY},touchstart(e){let n=e.changedTouches[0];this.info.x=n.clientX,this.info.y=n.clientY},touchmove(e){let n=Xt(e),t=e.changedTouches[0],i=t.clientX,r=t.clientY;gp(this.info,i,r)&&(this.info.state==="start"&&Ko("tap"),this.info.addMove({x:i,y:r}),ul(this.info,n,t),this.info.state="track",this.info.started=!0)},touchend(e){let n=Xt(e),t=e.changedTouches[0];this.info.started&&(this.info.state="end",this.info.addMove({x:t.clientX,y:t.clientY}),ul(this.info,n,t))}});function gp(e,n,t){if(e.prevent)return!1;if(e.started)return!0;let i=Math.abs(e.x-n),r=Math.abs(e.y-t);return i>=mp||r>=mp}function ul(e,n,t){if(!n)return;let i=e.moves.at(-2),r=e.moves.at(-1),o=r.x-e.x,s=r.y-e.y,a,l=0;i&&(a=r.x-i.x,l=r.y-i.y),vl(n,"track",{state:e.state,x:t.clientX,y:t.clientY,dx:o,dy:s,ddx:a,ddy:l,sourceEvent:t,hover(){return f0(t.clientX,t.clientY)}})}_l({name:"tap",deps:["mousedown","click","touchstart","touchend"],flow:{start:["mousedown","touchstart"],end:["click","touchend"]},emits:["tap"],info:{x:NaN,y:NaN,prevent:!1},reset(){this.info.x=NaN,this.info.y=NaN,this.info.prevent=!1},mousedown(e){Tn(e)&&(this.info.x=e.clientX,this.info.y=e.clientY)},click(e){Tn(e)&&_p(this.info,e)},touchstart(e){let n=e.changedTouches[0];this.info.x=n.clientX,this.info.y=n.clientY},touchend(e){_p(this.info,e.changedTouches[0],e)}});function _p(e,n,t){let i=Math.abs(n.clientX-e.x),r=Math.abs(n.clientY-e.y),o=Xt(t||n);!o||h0[o.localName]&&o.hasAttribute("disabled")||(isNaN(i)||isNaN(r)||i<=fp&&r<=fp||d0(n))&&(e.prevent||vl(o,"tap",{x:n.clientX,y:n.clientY,sourceEvent:n,preventer:t}))}var yp=e=>class extends oi(si(e)){get _activeKeys(){return[" "]}ready(){super.ready(),gl(this,"down",t=>{this._shouldSetActive(t)&&this._setActive(!0)}),gl(this,"up",()=>{this._setActive(!1)})}disconnectedCallback(){super.disconnectedCallback(),this._setActive(!1)}_shouldSetActive(t){return!this.disabled}_onKeyDown(t){super._onKeyDown(t),this._shouldSetActive(t)&&this._activeKeys.includes(t.key)&&(this._setActive(!0),document.addEventListener("keyup",i=>{this._activeKeys.includes(i.key)&&this._setActive(!1)},{once:!0}))}_setActive(t){this.toggleAttribute("active",t)}};var x0=["mousedown","mouseup","click","dblclick","keypress","keydown","keyup"],Yo=e=>class extends yp($o(Qe(e))){constructor(){super(),this.__onInteractionEvent=this.__onInteractionEvent.bind(this),x0.forEach(t=>{this.addEventListener(t,this.__onInteractionEvent,!0)}),this.tabindex=0}get _activeKeys(){return["Enter"," "]}ready(){super.ready(),this.hasAttribute("role")||this.setAttribute("role","button"),this.__shouldAllowFocusWhenDisabled()&&this.style.setProperty("--_vaadin-button-disabled-pointer-events","auto")}_onKeyDown(t){super._onKeyDown(t),!(t.altKey||t.shiftKey||t.ctrlKey||t.metaKey)&&this._activeKeys.includes(t.key)&&(t.preventDefault(),this.click())}__onInteractionEvent(t){this.__shouldSuppressInteractionEvent(t)&&t.stopImmediatePropagation()}__shouldSuppressInteractionEvent(t){return this.disabled}};var kp=K`
  :host {
    flex: none;
    align-self: end;
    --vaadin-button-border-width: 0;
    --vaadin-button-background: transparent;
    --vaadin-button-text-color: var(--vaadin-text-color-secondary);
    --vaadin-button-padding: 0;
    --vaadin-button-border-radius: var(--vaadin-radius-s);
  }

  :host(:is([focus-ring], :focus-visible)) {
    outline-offset: 0.125em;
  }

  :host(:hover) {
    --vaadin-button-text-color: var(--vaadin-text-color);
  }
`;var bl=class extends Yo(gt(Se(Ee(Te(se))))){static get is(){return"vaadin-message-input-button"}static get styles(){return[Xo,kp]}render(){return Y`
      <div class="vaadin-button-container" role="presentation">
        <span part="label">
          <slot></slot>
        </span>
      </div>
    `}};xe(bl);var wp=K`
  :host {
    box-sizing: border-box;
    display: flex;
    flex-wrap: wrap;
    max-height: 50vh;
    flex-shrink: 0;
    border: var(--vaadin-input-field-border-width, 1px) solid
      var(--vaadin-input-field-border-color, var(--vaadin-border-color));
    --_radius: var(--vaadin-input-field-border-radius, var(--vaadin-radius-m));
    border-radius:
      /* See https://developer.mozilla.org/en-US/docs/Web/CSS/border-radius */
      var(--vaadin-input-field-top-start-radius, var(--_radius))
      var(--vaadin-input-field-top-end-radius, var(--_radius))
      var(--vaadin-input-field-bottom-end-radius, var(--_radius))
      var(--vaadin-input-field-bottom-start-radius, var(--_radius));
    background: var(--vaadin-input-field-background, var(--vaadin-background-color));
    padding: var(
      --vaadin-input-field-padding,
      var(--vaadin-padding-block-container) var(--vaadin-padding-inline-container)
    );
    gap: var(--vaadin-input-field-gap, var(--vaadin-gap-s));
  }

  :host([dir='rtl']) {
    border-radius:
      /* Don't use logical props, see https://github.com/vaadin/vaadin-time-picker/issues/145 */
      var(--vaadin-input-field-top-end-radius, var(--_radius))
      var(--vaadin-input-field-top-start-radius, var(--_radius))
      var(--vaadin-input-field-bottom-start-radius, var(--_radius))
      var(--vaadin-input-field-bottom-end-radius, var(--_radius));
  }

  :host([hidden]) {
    display: none !important;
  }

  :host([focused]) {
    outline: var(--vaadin-focus-ring-width) solid var(--vaadin-focus-ring-color);
    outline-offset: calc(var(--vaadin-input-field-border-width, 1px) * -1);
  }

  :host([disabled]) {
    --vaadin-input-field-value-color: var(--vaadin-input-field-disabled-text-color, var(--vaadin-text-color-disabled));
    --vaadin-input-field-background: var(
      --vaadin-input-field-disabled-background,
      var(--vaadin-background-container-strong)
    );
    --vaadin-input-field-border-color: transparent;
  }

  ::slotted([slot='textarea']) {
    flex: 1;
    --vaadin-input-field-padding: 0px !important;
    --vaadin-input-field-border-width: 0px !important;
    --vaadin-focus-ring-width: 0;
    --vaadin-input-field-background: transparent !important;
    --vaadin-input-field-disabled-background: transparent !important;
    --vaadin-input-field-border-radius: 0px !important;
    --vaadin-field-default-width: 8em;
    align-self: center;
  }

  ::slotted([slot='button']) {
    margin-inline-start: auto;
  }

  slot:is([name='header'], [name='footer'])::slotted(*) {
    width: 100%;
  }
`;function y0(e){return Array.from(e.childNodes).some(n=>n.nodeType===Node.TEXT_NODE?!ro(n):n.nodeType!==Node.ELEMENT_NODE?!1:!n.slot&&n.getAttribute("aria-hidden")!=="true"&&n.textContent.trim()!=="")}var pi,Qo=class extends Re{constructor(t,i){super(t,"button","vaadin-message-input-button",{initializer:i});U(this,pi)}setLabel(t){let{node:i}=this;if(!i)return;if(i===this.defaultNode){i.textContent=t;return}let r=i.getAttribute("aria-label");if(r!==null&&r!==R(this,pi))return;let o=!y0(i)&&!i.hasAttribute("aria-labelledby");re(this,pi,o?t:void 0),st(i,"aria-label",R(this,pi))}};pi=new WeakMap;var k0={send:"Send",message:"Message"},w0=["header","prefix","footer"],Cp=e=>class extends Po(Qe(e)){static get properties(){return{value:{type:String,value:"",sync:!0},disabled:{type:Boolean,value:!1,reflectToAttribute:!0,sync:!0},submitDisabled:{type:Boolean,value:!1,sync:!0},_button:{type:Object,sync:!0},_textArea:{type:Object,sync:!0}}}static get observers(){return["__buttonPropsChanged(_button, disabled, submitDisabled, __effectiveI18n, value)","__textAreaPropsChanged(_textArea, disabled, __effectiveI18n, value)"]}static get defaultI18n(){return k0}get i18n(){return super.i18n}set i18n(t){super.i18n=t}ready(){super.ready(),this._buttonController=new Qo(this,t=>{t.addEventListener("click",()=>{this.__submit()}),this._button=t}),this.addController(this._buttonController),this._textAreaController=new Re(this,"textarea","vaadin-text-area",{initializer:t=>{t.addEventListener("value-changed",i=>{this.value=i.detail.value}),t.addEventListener("keydown",i=>{i.isComposing||i.keyCode===229||i.key==="Enter"&&!i.shiftKey&&(i.preventDefault(),i.stopImmediatePropagation(),this.__submit())}),t.minRows=1,(t.inputElement||t).setAttribute("enterkeyhint","send"),this._textArea=t}}),this.addController(this._textAreaController),this._tooltipController=new kt(this),this.addController(this._tooltipController),this.__slotObserver=new Wn(this.shadowRoot,()=>{w0.forEach(t=>{this.toggleAttribute(`has-${t}`,!!this.querySelector(`:scope > [slot="${t}"]`))})},{syncInitial:!0}),this.addEventListener("mousedown",t=>{t.target===this&&(t.preventDefault(),this.focus({focusVisible:!1}))})}focus(t){this._textArea&&!this.disabled&&(this._textArea.focus(t),super.focus(t))}_shouldSetFocus(t){return t.composedPath().includes(this._textArea)}__buttonPropsChanged(t,i,r,o,s){t&&(t.disabled=i||r||!s,this._buttonController.setLabel(o.send))}__textAreaPropsChanged(t,i,r,o){if(t){t.disabled=i,t.value=o;let s=r.message;t.placeholder=s,t.accessibleName=s}}__submit(){this.submitDisabled||(this.value!==""&&(this.dispatchEvent(new CustomEvent("submit",{detail:{value:this.value}})),this.value=""),this._textArea.focus())}};var xl=class extends Cp(Xe(Se(Ee(Te(se))))){static get is(){return"vaadin-message-input"}static get styles(){return wp}render(){return Y`
      <slot name="header"></slot>

      <slot name="prefix"></slot>

      <slot name="textarea"></slot>

      <slot name="button"></slot>

      <slot name="footer"></slot>

      <slot name="tooltip"></slot>
    `}};xe(xl);var C0=K`
  :host {
    --vaadin-button-background: transparent;
    --vaadin-button-padding: 0;
    color: var(--vaadin-input-field-button-text-color, inherit);
    display: block;
    border: none;
    cursor: var(--vaadin-clickable-cursor);
  }

  :host::before {
    background: currentColor;
    content: '';
    display: block;
    height: var(--vaadin-icon-size, 1lh);
    mask: var(--_vaadin-icon-eye) 50% / var(--vaadin-icon-visual-size, 100%) no-repeat;
    width: var(--vaadin-icon-size, 1lh);
  }

  :host([aria-pressed='true'])::before {
    mask-image: var(--_vaadin-icon-eye-slash);
  }

  @media (forced-colors: active) {
    :host::before {
      background: CanvasText;
    }

    :host([disabled])::before {
      background: GrayText;
    }
  }
`,Ap=[Xo,C0];var yl=class extends Yo(gt(Se(Ee(Te(se))))){static get is(){return"vaadin-password-field-button"}static get styles(){return Ap}render(){return Y``}};xe(yl);var es=class extends Re{constructor(n,t,i={}){let{uniqueIdPrefix:r}=i;super(n,"input","input",{initializer:(o,s)=>{s.value&&(o.value=s.value),s.type&&o.setAttribute("type",s.type),o.id=this.defaultId,typeof t=="function"&&t(o)},useUniqueId:!0,uniqueIdPrefix:r})}};var Ep=e=>class extends Jo(e){static get properties(){return{maxlength:{type:Number},minlength:{type:Number},pattern:{type:String},inputMode:{type:String,attribute:"inputmode"}}}static get delegateAttrs(){return[...super.delegateAttrs,"maxlength","minlength","pattern","inputMode"]}static get constraints(){return[...super.constraints,"maxlength","minlength","pattern"]}constructor(){super(),this._setType("text")}get clearElement(){return this.$.clearButton}ready(){super.ready(),this.addController(new es(this,t=>{this._setInputElement(t),this._setFocusElement(t),this.stateTarget=t,this.ariaTarget=t})),this.addController(new hi(this.inputElement,this._labelController))}};var mr=class extends Ep(Se(Xe(Ee(Te(se))))){static get is(){return"vaadin-text-field"}static get styles(){return[Oo]}render(){return Y`
      <div class="vaadin-field-container">
        <div part="label">
          <slot name="label"></slot>
          <span part="required-indicator" aria-hidden="true" @click="${this.focus}"></span>
        </div>

        <vaadin-input-container
          part="input-field"
          .readonly="${this.readonly}"
          .disabled="${this.disabled}"
          .invalid="${this.invalid}"
          theme="${bt(this._theme)}"
        >
          <slot name="prefix" slot="prefix"></slot>
          <slot name="input"></slot>
          ${this._renderSuffix()}
        </vaadin-input-container>

        <div part="helper-text">
          <slot name="helper"></slot>
        </div>

        <div part="error-message">
          <slot name="error-message"></slot>
        </div>
        <slot name="tooltip"></slot>
      </div>
    `}ready(){super.ready(),this._tooltipController=new kt(this),this._tooltipController.setPosition("top"),this._tooltipController.setAriaTarget(this.inputElement),this.addController(this._tooltipController)}_renderSuffix(){return Y`
      <slot name="suffix" slot="suffix"></slot>
      <div id="clearButton" part="field-button clear-button" slot="suffix" aria-hidden="true"></div>
    `}};xe(mr);var Rp=K`
  [part~='reveal-button']::before {
    display: none;
  }

  [part='input-field']:has([part~='reveal-button']:focus-within) {
    outline: none;
    --vaadin-input-field-border-color: inherit;
  }

  :host([readonly]) [part~='reveal-button'] {
    color: var(--vaadin-input-field-button-text-color, var(--vaadin-text-color-secondary));
  }
`;var Tp=e=>class extends zo(oi(Qe(ai(e)))){static get properties(){return{revealButtonHidden:{type:Boolean,value:!1},passwordVisible:{type:Boolean,value:!1,reflectToAttribute:!0,readOnly:!0},i18n:{type:Object,value:()=>({reveal:"Show password"})}}}static get delegateAttrs(){return super.delegateAttrs.filter(t=>t!=="autocapitalize")}constructor(){super(),this._setType("password"),this.__boundRevealButtonClick=this._onRevealButtonClick.bind(this),this.__boundRevealButtonMouseDown=this._onRevealButtonMouseDown.bind(this),this.__lastChange=""}get slotStyles(){let t=this.localName;return[...super.slotStyles,`
          ${t} [slot="input"]::-ms-reveal {
            display: none;
          }
        `]}ready(){super.ready(),this._revealPart=this.shadowRoot.querySelector('[part~="reveal-button"]'),this._revealButtonController=new Re(this,"reveal","vaadin-password-field-button",{initializer:t=>{this._revealNode=t,t.addEventListener("click",this.__boundRevealButtonClick),t.addEventListener("mousedown",this.__boundRevealButtonMouseDown)}}),this.addController(this._revealButtonController),this.inputElement&&(this.inputElement.autocapitalize="off")}updated(t){super.updated(t),t.has("disabled")&&(this._revealNode.disabled=this.disabled),t.has("revealButtonHidden")&&this._toggleRevealHidden(this.revealButtonHidden),t.has("passwordVisible")&&(this._setType(this.passwordVisible?"text":"password"),this._revealNode.setAttribute("aria-pressed",this.passwordVisible?"true":"false")),t.has("i18n")&&this.i18n&&this.i18n.reveal&&this._revealNode.setAttribute("aria-label",this.i18n.reveal)}_onChange(t){super._onChange(t),this.__lastChange=this.inputElement.value}_shouldSetFocus(t){return t.target===this.inputElement||t.target===this._revealNode}_shouldRemoveFocus(t){return!(t.relatedTarget===this._revealNode||t.relatedTarget===this.inputElement&&t.target===this._revealNode)}_setFocused(t){if(super._setFocused(t),!t)this._setPasswordVisible(!1),this.__lastChange!==this.inputElement.value&&(this.__lastChange=this.inputElement.value,this.dispatchEvent(new CustomEvent("change",{bubbles:!0})));else{let i=this.getRootNode().activeElement===this._revealNode;this.toggleAttribute("focus-ring",this._keyboardActive&&!i)}}_onRevealButtonClick(){this._setPasswordVisible(!this.passwordVisible)}_onRevealButtonMouseDown(t){t.preventDefault(),this.inputElement.focus()}_toggleRevealHidden(t){this._revealNode&&(t?(this._revealPart.setAttribute("hidden",""),this._revealNode.setAttribute("tabindex","-1"),this._revealNode.setAttribute("aria-hidden","true")):(this._revealPart.removeAttribute("hidden"),this._revealNode.setAttribute("tabindex","0"),this._revealNode.removeAttribute("aria-hidden")))}};var kl=class extends Tp(mr){static get is(){return"vaadin-password-field"}static get styles(){return[...super.styles,Rp]}_renderSuffix(){return Y`
      ${super._renderSuffix()}
      <div part="field-button reveal-button" slot="suffix">
        <slot name="reveal"></slot>
      </div>
    `}};xe(kl);var A0=200;function E0(e){let n=e.ownerDocument?.defaultView,t=n?Number.parseFloat(n.getComputedStyle(e).maxHeight):Number.NaN;return Number.isFinite(t)?t:A0}function Sp(e){let n=e.scrollTop;e.style.height="auto",e.style.height=`${e.value?Math.min(e.scrollHeight,E0(e)):e.clientHeight}px`,e.style.overflowY=e.value&&e.scrollHeight>e.clientHeight?"auto":"hidden",e.scrollTop=n,e.value&&R0(e)}function R0(e){e.selectionEnd===e.value.length&&(e.scrollTop=e.scrollHeight)}var T0=/^([ \t]*)([-*+])([ \t]+)(\[[ xX]\](?:[ \t]+|$))?/,S0=/^([ \t]*)(\d{1,9})([.)])([ \t]+)(\[[ xX]\](?:[ \t]+|$))?/,D0=/^([ \t]*)(\d{1,3})(、)([ \t]*)/,M0=/^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/,I0=/^[ \t]{0,3}(`{3,}(?!.*`)|~{3,})/;function Mp(e){if(M0.test(e))return null;let n=T0.exec(e);if(n)return{indent:n[1],marker:n[2],number:null,delimiter:"",spacing:n[3],task:n[4]!==void 0,length:n[0].length};let t=S0.exec(e)??D0.exec(e);return t?{indent:t[1],marker:"",number:t[2],delimiter:t[3],spacing:t[4],task:t[5]!==void 0,length:t[0].length}:null}function F0(e,n){let t=I0.exec(n)?.[1];return t?e===null?t:t[0]===e[0]&&t.length>=e.length&&n.trim()===t?null:e:e}function L0(e){return e.split(`
`).reduce(F0,null)!==null}function P0(e){let n=e.number===null?e.marker:`${String(Number(e.number)+1).padStart(e.number.length,"0")}${e.delimiter}`;return`${e.indent}${n}${e.spacing}${e.task?"[ ] ":""}`}function Ip(e,n){let t=e.indexOf(`
`,n);return t===-1?e.length:t}function Dp(e,n,t,i,r){if(t.number===null)return i;let o=Number(t.number)+1,{text:s,end:a}=i;for(;n<e.length;){let l=n+1;n=Ip(e,l);let c=Mp(e.slice(l,n));if(!c||!c.indent.startsWith(t.indent))break;if(c.indent!==t.indent)continue;if(c.delimiter!==t.delimiter||c.number===null||Number(c.number)!==o)break;let u=l+c.indent.length,d=c.number.startsWith("0")?c.number.length:1;s+=e.slice(a,u)+String(o+r).padStart(d,"0"),a=u+c.number.length,o++}return{...i,end:a,text:s}}function Fp(e,n,t){if(n!==t)return null;let i=e.lastIndexOf(`
`,n-1)+1,r=Ip(e,n),o=e.slice(i,r),s=Mp(o);if(!s||n-i<s.length||L0(e.slice(0,i)))return null;if(o.slice(s.length).trim()==="")return Dp(e,r,s,{start:i,end:r,text:"",caret:i},-1);let a=`
${P0(s)}`;return Dp(e,r,s,{start:n,end:n,text:a,caret:n+a.length},1)}var O0={attribute:!0,type:String,converter:Ci,reflect:!1,hasChanged:$n},N0=(e=O0,n,t)=>{let{kind:i,metadata:r}=t,o=globalThis.litPropertyMetadata.get(r);if(o===void 0&&globalThis.litPropertyMetadata.set(r,o=new Map),i==="setter"&&((e=Object.create(e)).wrapped=!0),o.set(t.name,e),i==="accessor"){let{name:s}=t;return{set(a){let l=n.get.call(this);n.set.call(this,a),this.requestUpdate(s,l,e,!0,a)},init(a){return a!==void 0&&this.C(s,void 0,e,a),a}}}if(i==="setter"){let{name:s}=t;return function(a){let l=this[s];n.call(this,a),this.requestUpdate(s,l,e,!0,a)}}throw Error("Unsupported decorator location: "+i)};function Sn(e){return(n,t)=>typeof t=="object"?N0(e,n,t):((i,r,o)=>{let s=r.hasOwnProperty(o);return r.constructor.createProperty(o,i),s?Object.getOwnPropertyDescriptor(r,o):void 0})(e,n,t)}var{I:$0}=uc,Lp=e=>e;var Pp=()=>document.createComment(""),fi=(e,n,t)=>{let i=e._$AA.parentNode,r=n===void 0?e._$AB:n._$AA;if(t===void 0){let o=i.insertBefore(Pp(),r),s=i.insertBefore(Pp(),r);t=new $0(o,s,e,e.options)}else{let o=t._$AB.nextSibling,s=t._$AM,a=s!==e;if(a){let l;t._$AQ?.(e),t._$AM=e,t._$AP!==void 0&&(l=e._$AU)!==s._$AU&&t._$AP(l)}if(o!==r||a){let l=t._$AA;for(;l!==o;){let c=Lp(l).nextSibling;Lp(i).insertBefore(l,r),l=c}}}return t},Kt=(e,n,t=e)=>(e._$AI(n,t),e),z0={},Op=(e,n=z0)=>e._$AH=n,Np=e=>e._$AH,ns=e=>{e._$AR(),e._$AA.remove()};var $p=(e,n,t)=>{let i=new Map;for(let r=n;r<=t;r++)i.set(e[r],r);return i},zp=Br(class extends Bn{constructor(e){if(super(e),e.type!==zr.CHILD)throw Error("repeat() can only be used in text expressions")}dt(e,n,t){let i;t===void 0?t=n:n!==void 0&&(i=n);let r=[],o=[],s=0;for(let a of e)r[s]=i?i(a,s):s,o[s]=t(a,s),s++;return{values:o,keys:r}}render(e,n,t){return this.dt(e,n,t).values}update(e,[n,t,i]){let r=Np(e),{values:o,keys:s}=this.dt(n,t,i);if(!Array.isArray(r))return this.ut=s,o;let a=this.ut??(this.ut=[]),l=[],c,u,d=0,f=r.length-1,m=0,p=o.length-1;for(;d<=f&&m<=p;)if(r[d]===null)d++;else if(r[f]===null)f--;else if(a[d]===s[m])l[m]=Kt(r[d],o[m]),d++,m++;else if(a[f]===s[p])l[p]=Kt(r[f],o[p]),f--,p--;else if(a[d]===s[p])l[p]=Kt(r[d],o[p]),fi(e,l[p+1],r[d]),d++,p--;else if(a[f]===s[m])l[m]=Kt(r[f],o[m]),fi(e,r[d],r[f]),f--,m++;else if(c===void 0&&(c=$p(s,m,p),u=$p(a,d,f)),c.has(a[d]))if(c.has(a[f])){let y=u.get(s[m]),v=y!==void 0?r[y]:null;if(v===null){let k=fi(e,r[d]);Kt(k,o[m]),l[m]=k}else l[m]=Kt(v,o[m]),fi(e,r[d],v),r[y]=null;m++}else ns(r[f]),f--;else ns(r[d]),d++;for(;m<=p;){let y=fi(e,l[p+1]);Kt(y,o[m]),l[m++]=y}for(;d<=f;){let y=r[d++];y!==null&&ns(y)}return this.ut=s,Op(e,l),rt}});var Bp=new Map;function is(e,n){Bp.set(e,n)}function jp(e){return Bp.get(e.role)?.render(e)}var gr=function(e,n,t,i){var r=arguments.length,o=r<3?n:i===null?i=Object.getOwnPropertyDescriptor(n,t):i,s;if(typeof Reflect=="object"&&typeof Reflect.decorate=="function")o=Reflect.decorate(e,n,t,i);else for(var a=e.length-1;a>=0;a--)(s=e[a])&&(o=(r<3?s(o):r>3?s(n,t,o):s(n,t))||o);return r>3&&o&&Object.defineProperty(n,t,o),o},Yt=class extends se{constructor(){super(...arguments),this.messages=[],this.tools=[],this.isStreaming=!1}createRenderRoot(){return this}connectedCallback(){super.connectedCallback(),this.style.display="block"}buildRenderItems(){let n=new Map;for(let r of this.messages)r.role==="toolResult"&&n.set(r.toolCallId,r);let t=[],i=0;for(let r of this.messages){if(r.role==="artifact")continue;let o=jp(r);if(o){t.push({key:`msg:${i}`,template:o}),i++;continue}if(r.role==="user"||r.role==="user-with-attachments")t.push({key:`msg:${i}`,template:Y`<user-message .message=${r}></user-message>`}),i++;else if(r.role==="assistant"){let s=r;t.push({key:`msg:${i}`,template:Y`<assistant-message
						.message=${s}
						.tools=${this.tools}
						.isStreaming=${!1}
						.pendingToolCalls=${this.pendingToolCalls}
						.toolResultsById=${n}
						.hideToolCalls=${!1}
						.hidePendingToolCalls=${this.isStreaming}
						.onCostClick=${this.onCostClick}
					></assistant-message>`}),i++}}return t}render(){let n=this.buildRenderItems();return Y`<div class="flex flex-col gap-3">
			${zp(n,t=>t.key,t=>t.template)}
		</div>`}};gr([Sn({type:Array})],Yt.prototype,"messages",void 0);gr([Sn({type:Array})],Yt.prototype,"tools",void 0);gr([Sn({type:Object})],Yt.prototype,"pendingToolCalls",void 0);gr([Sn({type:Boolean})],Yt.prototype,"isStreaming",void 0);gr([Sn({attribute:!1})],Yt.prototype,"onCostClick",void 0);customElements.get("message-list")||customElements.define("message-list",Yt);var B0=new _u({html:!1,linkify:!1,typographer:!1}).disable(["link","image","autolink"]);function j0(e){return"<div data-ai-markdown>"+B0.render(String(e??""))+"</div>"}is("waveacross-turn",{render:e=>Y`<vaadin-message data-chat-role=${e.kind} .userName=${e.label} .time=${e.time}>
    <vaadin-avatar slot="avatar" hidden></vaadin-avatar>
    <div class="wa-message-body">${e.kind==="user"?e.body:Rs(e.body)}</div>
    ${e.actions?Y`<div class="wa-message-actions">${Rs(e.actions)}</div>`:pe}
  </vaadin-message>`});is("waveacross-status",{render:e=>Y`<p role="status" class="chat-empty">${e.text}</p>`});is("waveacross-start",{render:e=>Y`<div class="chat-start-state"><p class="chat-empty">${e.text}</p>
    ${e.sources?Y`<button type="button" data-chat-connection="sources">查看来源 <span aria-hidden="true">›</span></button>`:pe}
  </div>`});function U0(e,n){let t=e.firstElementChild;if(t?.localName!=="message-list"){if(!n.length)return;t=document.createElement("message-list"),e.replaceChildren(t)}let i=t.messages;if(!(n.length===i.length&&n.every((r,o)=>Object.keys(r).every(s=>r[s]===i[o][s]))))return t.messages=n,t.updateComplete.then(()=>t.messages===n&&t.parentNode===e)}function H0(e,n){let t=e.querySelector("vaadin-message-input"),i=t.querySelector("textarea"),r=t.querySelector('[slot="button"]'),o=matchMedia("(pointer: coarse)"),s=!1,a=-1/0,l,c;function u(){let f=i.clientWidth;!f||c===f&&l===i.value||(c=f,l=i.value,Sp(i))}new ResizeObserver(u).observe(i),t.i18n={message:i.placeholder,send:r.getAttribute("aria-label")};function d(){let f=r.disabled||!i.value.trim();t.value=i.value,t.submitDisabled=f,i.setAttribute("enterkeyhint",o.matches?"enter":"send"),u()}return i.addEventListener("input",()=>{t.value=i.value}),i.addEventListener("compositionstart",()=>{s=!0}),i.addEventListener("beforeinput",f=>{if(f.inputType!=="insertLineBreak"||!f.cancelable||f.defaultPrevented||f.isComposing||s)return;let{selectionStart:m,selectionEnd:p}=i,y=Fp(i.value,m,p);y&&(i.setSelectionRange(y.start,y.end),document.execCommand(y.text?"insertText":"delete",!1,y.text)?(f.preventDefault(),i.setSelectionRange(y.caret,y.caret)):i.setSelectionRange(m,p))}),i.addEventListener("compositionend",()=>{s=!1,a=performance.now()}),i.addEventListener("keydown",f=>{if(!(f.key!=="Enter"||f.shiftKey)){if(f.isComposing||f.keyCode===229||s){f.stopImmediatePropagation();return}if(performance.now()-a<100){f.preventDefault(),f.stopImmediatePropagation();return}o.matches&&!f.ctrlKey&&!f.metaKey&&f.stopImmediatePropagation()}},!0),t.addEventListener("submit",f=>{f.target!==t||!f.detail?.value.trim()||(e.requestSubmit(),queueMicrotask(()=>{e.isConnected&&(n&&!i.value&&(t.value=n()),d())}))}),r.addEventListener("click",f=>f.preventDefault()),d}window.WaveChat=Object.freeze({render:U0,bindComposer:H0,markdownText:j0});})();
/*! Bundled license information:

dompurify/dist/purify.es.mjs:
  (*! @license DOMPurify 3.5.2 | (c) Cure53 and other contributors | Released under the Apache license 2.0 and Mozilla Public License 2.0 | github.com/cure53/DOMPurify/blob/3.5.2/LICENSE *)
  (*! regenerator-runtime -- Copyright (c) 2014-present, Facebook, Inc. -- license (MIT): https://github.com/babel/babel/blob/main/packages/babel-helpers/LICENSE *)

@vaadin/markdown/src/markdown-helpers.js:
@vaadin/component-base/src/warnings.js:
@vaadin/vaadin-themable-mixin/src/lumo-modules.js:
@vaadin/a11y-base/src/aria-element-reference.js:
  (**
   * @license
   * Copyright (c) 2000 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@lit/reactive-element/css-tag.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

@lit/reactive-element/reactive-element.js:
lit-html/lit-html.js:
lit-element/lit-element.js:
lit-html/directive.js:
lit-html/directives/unsafe-html.js:
@lit/reactive-element/decorators/custom-element.js:
@lit/reactive-element/decorators/property.js:
@lit/reactive-element/decorators/state.js:
@lit/reactive-element/decorators/event-options.js:
@lit/reactive-element/decorators/base.js:
@lit/reactive-element/decorators/query.js:
@lit/reactive-element/decorators/query-all.js:
@lit/reactive-element/decorators/query-async.js:
@lit/reactive-element/decorators/query-assigned-nodes.js:
lit-html/directives/repeat.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

lit-html/is-server.js:
  (**
   * @license
   * Copyright 2022 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

markdown-it/dist/markdown-it.mjs:
  (*! markdown-it 15.2.2 https://github.com/markdown-it/markdown-it @license MIT *)

@vaadin/component-base/src/define.js:
@vaadin/component-base/src/dir-mixin.js:
@vaadin/component-base/src/polylit-mixin.js:
@vaadin/component-base/src/browser-utils.js:
@vaadin/a11y-base/src/focus-utils.js:
@vaadin/a11y-base/src/focus-restoration-controller.js:
@vaadin/a11y-base/src/focus-trap-controller.js:
@vaadin/component-base/src/dom-utils.js:
@vaadin/vaadin-themable-mixin/src/css-property-observer.js:
@vaadin/vaadin-themable-mixin/src/css-utils.js:
@vaadin/vaadin-themable-mixin/src/lumo-injector.js:
@vaadin/vaadin-themable-mixin/lumo-injection-mixin.js:
@vaadin/component-base/src/element-mixin.js:
@vaadin/component-base/src/unique-id-utils.js:
@vaadin/component-base/src/slot-controller.js:
@vaadin/a11y-base/src/focus-mixin.js:
@vaadin/message-list/src/styles/vaadin-message-base-styles.js:
@vaadin/message-list/src/vaadin-message-mixin.js:
@vaadin/message-list/src/vaadin-message.js:
@vaadin/input-container/src/styles/vaadin-input-container-base-styles.js:
@vaadin/input-container/src/vaadin-input-container.js:
@vaadin/field-base/src/styles/button-base-styles.js:
@vaadin/field-base/src/styles/field-base-styles.js:
@vaadin/field-base/src/styles/input-field-shared-styles.js:
@vaadin/text-area/src/styles/vaadin-text-area-base-styles.js:
@vaadin/component-base/src/resize-mixin.js:
@vaadin/a11y-base/src/disabled-mixin.js:
@vaadin/a11y-base/src/tabindex-mixin.js:
@vaadin/a11y-base/src/delegate-focus-mixin.js:
@vaadin/a11y-base/src/keyboard-mixin.js:
@vaadin/component-base/src/slot-styles-mixin.js:
@vaadin/field-base/src/input-mixin.js:
@vaadin/field-base/src/clear-button-mixin.js:
@vaadin/a11y-base/src/field-aria-controller.js:
@vaadin/field-base/src/error-controller.js:
@vaadin/field-base/src/helper-controller.js:
@vaadin/field-base/src/label-controller.js:
@vaadin/field-base/src/label-mixin.js:
@vaadin/field-base/src/validate-mixin.js:
@vaadin/field-base/src/field-mixin.js:
@vaadin/component-base/src/delegate-state-mixin.js:
@vaadin/field-base/src/input-constraints-mixin.js:
@vaadin/field-base/src/input-control-mixin.js:
@vaadin/field-base/src/input-field-mixin.js:
@vaadin/field-base/src/labelled-input-controller.js:
@vaadin/field-base/src/text-area-controller.js:
@vaadin/text-area/src/vaadin-text-area-mixin.js:
@vaadin/text-area/src/vaadin-text-area.js:
@vaadin/a11y-base/src/active-mixin.js:
@vaadin/message-input/src/styles/vaadin-message-input-button-styles.js:
@vaadin/message-input/src/vaadin-message-input-button.js:
@vaadin/message-input/src/styles/vaadin-message-input-base-styles.js:
@vaadin/message-input/src/button-controller.js:
@vaadin/message-input/src/vaadin-message-input-mixin.js:
@vaadin/message-input/src/vaadin-message-input.js:
@vaadin/password-field/src/styles/vaadin-password-field-button-base-styles.js:
@vaadin/password-field/src/vaadin-password-field-button.js:
@vaadin/field-base/src/input-controller.js:
@vaadin/text-field/src/vaadin-text-field-mixin.js:
@vaadin/password-field/src/styles/vaadin-password-field-base-styles.js:
@vaadin/password-field/src/vaadin-password-field-mixin.js:
@vaadin/password-field/src/vaadin-password-field.js:
  (**
   * @license
   * Copyright (c) 2021 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@vaadin/component-base/src/path-utils.js:
@vaadin/component-base/src/slot-observer.js:
  (**
   * @license
   * Copyright (c) 2023 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@vaadin/component-base/src/css-utils.js:
@vaadin/component-base/src/i18n-mixin.js:
  (**
   * @license
   * Copyright (c) 2025 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@vaadin/component-base/src/styles/style-props.js:
@vaadin/overlay/src/styles/vaadin-overlay-animation-base-styles.js:
@vaadin/overlay/src/styles/vaadin-overlay-base-styles.js:
@vaadin/overlay/src/vaadin-overlay-focus-mixin.js:
@vaadin/overlay/src/vaadin-overlay-stack-mixin.js:
@vaadin/overlay/src/vaadin-overlay-mixin.js:
@vaadin/overlay/src/vaadin-overlay-position-mixin.js:
@vaadin/vaadin-themable-mixin/vaadin-theme-property-mixin.js:
@vaadin/vaadin-themable-mixin/vaadin-themable-mixin.js:
@vaadin/component-base/src/styles/user-colors.js:
@vaadin/avatar/src/vaadin-avatar-mixin.js:
@vaadin/button/src/styles/vaadin-button-base-styles.js:
@vaadin/button/src/vaadin-button-mixin.js:
@vaadin/text-field/src/vaadin-text-field.js:
  (**
   * @license
   * Copyright (c) 2017 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@vaadin/component-base/src/event-utils.js:
@vaadin/tooltip/src/vaadin-tooltip-aria-mixin.js:
@vaadin/component-base/src/object-utils.js:
  (**
   * @license
   * Copyright (c) 2026 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@vaadin/overlay/src/vaadin-overlay-utils.js:
@vaadin/popover/src/vaadin-popover-position-mixin.js:
@vaadin/popover/src/vaadin-popover-target-mixin.js:
  (**
   * @license
   * Copyright (c) 2024 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@vaadin/popover/src/vaadin-popover-overlay-mixin.js:
@vaadin/tooltip/src/styles/vaadin-tooltip-overlay-base-styles.js:
@vaadin/tooltip/src/vaadin-tooltip-overlay.js:
@vaadin/tooltip/src/vaadin-tooltip-mixin.js:
@vaadin/tooltip/src/vaadin-tooltip.js:
@vaadin/component-base/src/tooltip-controller.js:
@vaadin/a11y-base/src/announce.js:
@vaadin/component-base/src/slot-child-observe-controller.js:
  (**
   * @license
   * Copyright (c) 2022 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

lit-html/directives/if-defined.js:
  (**
   * @license
   * Copyright 2018 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

@vaadin/component-base/src/async.js:
  (**
   * @license
   * Copyright (c) 2017 The Polymer Project Authors. All rights reserved.
   * This code may only be used under the BSD style license found at http://polymer.github.io/LICENSE.txt
   * The complete set of authors may be found at http://polymer.github.io/AUTHORS.txt
   * The complete set of contributors may be found at http://polymer.github.io/CONTRIBUTORS.txt
   * Code distributed by Google as part of the polymer project is also
   * subject to an additional IP rights grant found at http://polymer.github.io/PATENTS.txt
   *)

@vaadin/component-base/src/debounce.js:
@vaadin/component-base/src/gestures.js:
  (**
  @license
  Copyright (c) 2017 The Polymer Project Authors. All rights reserved.
  This code may only be used under the BSD style license found at http://polymer.github.io/LICENSE.txt
  The complete set of authors may be found at http://polymer.github.io/AUTHORS.txt
  The complete set of contributors may be found at http://polymer.github.io/CONTRIBUTORS.txt
  Code distributed by Google as part of the polymer project is also
  subject to an additional IP rights grant found at http://polymer.github.io/PATENTS.txt
  *)

@vaadin/avatar/src/styles/vaadin-avatar-base-styles.js:
@vaadin/avatar/src/vaadin-avatar.js:
  (**
   * @license
   * Copyright (c) 2020 - 2026 Vaadin Ltd.
   * This program is available under Apache License Version 2.0, available at https://vaadin.com/license/
   *)

@lit/reactive-element/decorators/query-assigned-elements.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

lit-html/directive-helpers.js:
  (**
   * @license
   * Copyright 2020 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)
*/

/* Third-party notices
Pi Web UI 0.75.3

MIT License

Copyright (c) 2025 Mario Zechner

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Pi Web 0.26.0 composer-textarea and markdown-list-continuation

MIT License

Copyright (c) 2026 agegr

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

@lit/reactive-element 2.1.2
lit 3.3.3
lit-element 4.2.2
lit-html 3.3.3

BSD 3-Clause License

Copyright (c) 2017 Google LLC. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

@open-wc/dedupe-mixin 1.4.0

MIT License

Copyright (c) 2020 open-wc

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

@picocss/pico 2.1.1

MIT License

Copyright (c) 2019-2024 Pico

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

@vaadin/a11y-base 25.4.1

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2023 Vaadin Ltd.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

@vaadin/avatar 25.4.1
@vaadin/button 25.4.1
@vaadin/component-base 25.4.1
@vaadin/input-container 25.4.1
@vaadin/markdown 25.4.1
@vaadin/message-input 25.4.1
@vaadin/message-list 25.4.1
@vaadin/password-field 25.4.1
@vaadin/text-area 25.4.1
@vaadin/text-field 25.4.1

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2021 Vaadin Ltd.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

@vaadin/field-base 25.4.1

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2021 - 2022 Vaadin Ltd..

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License

@vaadin/overlay 25.4.1
@vaadin/vaadin-themable-mixin 25.4.1

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2017 Vaadin Ltd.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

@vaadin/popover 25.4.1

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2024 Vaadin Ltd.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

@vaadin/tooltip 25.4.1

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2022 Vaadin Ltd.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

@vaadin/vaadin-usage-statistics 2.1.3

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2018 Vaadin Ltd.

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

dompurify 3.5.2

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

Mozilla Public License Version 2.0
==================================

1. Definitions
--------------

1.1. "Contributor"
    means each individual or legal entity that creates, contributes to
    the creation of, or owns Covered Software.

1.2. "Contributor Version"
    means the combination of the Contributions of others (if any) used
    by a Contributor and that particular Contributor's Contribution.

1.3. "Contribution"
    means Covered Software of a particular Contributor.

1.4. "Covered Software"
    means Source Code Form to which the initial Contributor has attached
    the notice in Exhibit A, the Executable Form of such Source Code
    Form, and Modifications of such Source Code Form, in each case
    including portions thereof.

1.5. "Incompatible With Secondary Licenses"
    means

    (a) that the initial Contributor has attached the notice described
        in Exhibit B to the Covered Software; or

    (b) that the Covered Software was made available under the terms of
        version 1.1 or earlier of the License, but not also under the
        terms of a Secondary License.

1.6. "Executable Form"
    means any form of the work other than Source Code Form.

1.7. "Larger Work"
    means a work that combines Covered Software with other material, in 
    a separate file or files, that is not Covered Software.

1.8. "License"
    means this document.

1.9. "Licensable"
    means having the right to grant, to the maximum extent possible,
    whether at the time of the initial grant or subsequently, any and
    all of the rights conveyed by this License.

1.10. "Modifications"
    means any of the following:

    (a) any file in Source Code Form that results from an addition to,
        deletion from, or modification of the contents of Covered
        Software; or

    (b) any new file in Source Code Form that contains any Covered
        Software.

1.11. "Patent Claims" of a Contributor
    means any patent claim(s), including without limitation, method,
    process, and apparatus claims, in any patent Licensable by such
    Contributor that would be infringed, but for the grant of the
    License, by the making, using, selling, offering for sale, having
    made, import, or transfer of either its Contributions or its
    Contributor Version.

1.12. "Secondary License"
    means either the GNU General Public License, Version 2.0, the GNU
    Lesser General Public License, Version 2.1, the GNU Affero General
    Public License, Version 3.0, or any later versions of those
    licenses.

1.13. "Source Code Form"
    means the form of the work preferred for making modifications.

1.14. "You" (or "Your")
    means an individual or a legal entity exercising rights under this
    License. For legal entities, "You" includes any entity that
    controls, is controlled by, or is under common control with You. For
    purposes of this definition, "control" means (a) the power, direct
    or indirect, to cause the direction or management of such entity,
    whether by contract or otherwise, or (b) ownership of more than
    fifty percent (50%) of the outstanding shares or beneficial
    ownership of such entity.

2. License Grants and Conditions
--------------------------------

2.1. Grants

Each Contributor hereby grants You a world-wide, royalty-free,
non-exclusive license:

(a) under intellectual property rights (other than patent or trademark)
    Licensable by such Contributor to use, reproduce, make available,
    modify, display, perform, distribute, and otherwise exploit its
    Contributions, either on an unmodified basis, with Modifications, or
    as part of a Larger Work; and

(b) under Patent Claims of such Contributor to make, use, sell, offer
    for sale, have made, import, and otherwise transfer either its
    Contributions or its Contributor Version.

2.2. Effective Date

The licenses granted in Section 2.1 with respect to any Contribution
become effective for each Contribution on the date the Contributor first
distributes such Contribution.

2.3. Limitations on Grant Scope

The licenses granted in this Section 2 are the only rights granted under
this License. No additional rights or licenses will be implied from the
distribution or licensing of Covered Software under this License.
Notwithstanding Section 2.1(b) above, no patent license is granted by a
Contributor:

(a) for any code that a Contributor has removed from Covered Software;
    or

(b) for infringements caused by: (i) Your and any other third party's
    modifications of Covered Software, or (ii) the combination of its
    Contributions with other software (except as part of its Contributor
    Version); or

(c) under Patent Claims infringed by Covered Software in the absence of
    its Contributions.

This License does not grant any rights in the trademarks, service marks,
or logos of any Contributor (except as may be necessary to comply with
the notice requirements in Section 3.4).

2.4. Subsequent Licenses

No Contributor makes additional grants as a result of Your choice to
distribute the Covered Software under a subsequent version of this
License (see Section 10.2) or under the terms of a Secondary License (if
permitted under the terms of Section 3.3).

2.5. Representation

Each Contributor represents that the Contributor believes its
Contributions are its original creation(s) or it has sufficient rights
to grant the rights to its Contributions conveyed by this License.

2.6. Fair Use

This License is not intended to limit any rights You have under
applicable copyright doctrines of fair use, fair dealing, or other
equivalents.

2.7. Conditions

Sections 3.1, 3.2, 3.3, and 3.4 are conditions of the licenses granted
in Section 2.1.

3. Responsibilities
-------------------

3.1. Distribution of Source Form

All distribution of Covered Software in Source Code Form, including any
Modifications that You create or to which You contribute, must be under
the terms of this License. You must inform recipients that the Source
Code Form of the Covered Software is governed by the terms of this
License, and how they can obtain a copy of this License. You may not
attempt to alter or restrict the recipients' rights in the Source Code
Form.

3.2. Distribution of Executable Form

If You distribute Covered Software in Executable Form then:

(a) such Covered Software must also be made available in Source Code
    Form, as described in Section 3.1, and You must inform recipients of
    the Executable Form how they can obtain a copy of such Source Code
    Form by reasonable means in a timely manner, at a charge no more
    than the cost of distribution to the recipient; and

(b) You may distribute such Executable Form under the terms of this
    License, or sublicense it under different terms, provided that the
    license for the Executable Form does not attempt to limit or alter
    the recipients' rights in the Source Code Form under this License.

3.3. Distribution of a Larger Work

You may create and distribute a Larger Work under terms of Your choice,
provided that You also comply with the requirements of this License for
the Covered Software. If the Larger Work is a combination of Covered
Software with a work governed by one or more Secondary Licenses, and the
Covered Software is not Incompatible With Secondary Licenses, this
License permits You to additionally distribute such Covered Software
under the terms of such Secondary License(s), so that the recipient of
the Larger Work may, at their option, further distribute the Covered
Software under the terms of either this License or such Secondary
License(s).

3.4. Notices

You may not remove or alter the substance of any license notices
(including copyright notices, patent notices, disclaimers of warranty,
or limitations of liability) contained within the Source Code Form of
the Covered Software, except that You may alter any license notices to
the extent required to remedy known factual inaccuracies.

3.5. Application of Additional Terms

You may choose to offer, and to charge a fee for, warranty, support,
indemnity or liability obligations to one or more recipients of Covered
Software. However, You may do so only on Your own behalf, and not on
behalf of any Contributor. You must make it absolutely clear that any
such warranty, support, indemnity, or liability obligation is offered by
You alone, and You hereby agree to indemnify every Contributor for any
liability incurred by such Contributor as a result of warranty, support,
indemnity or liability terms You offer. You may include additional
disclaimers of warranty and limitations of liability specific to any
jurisdiction.

4. Inability to Comply Due to Statute or Regulation
---------------------------------------------------

If it is impossible for You to comply with any of the terms of this
License with respect to some or all of the Covered Software due to
statute, judicial order, or regulation then You must: (a) comply with
the terms of this License to the maximum extent possible; and (b)
describe the limitations and the code they affect. Such description must
be placed in a text file included with all distributions of the Covered
Software under this License. Except to the extent prohibited by statute
or regulation, such description must be sufficiently detailed for a
recipient of ordinary skill to be able to understand it.

5. Termination
--------------

5.1. The rights granted under this License will terminate automatically
if You fail to comply with any of its terms. However, if You become
compliant, then the rights granted under this License from a particular
Contributor are reinstated (a) provisionally, unless and until such
Contributor explicitly and finally terminates Your grants, and (b) on an
ongoing basis, if such Contributor fails to notify You of the
non-compliance by some reasonable means prior to 60 days after You have
come back into compliance. Moreover, Your grants from a particular
Contributor are reinstated on an ongoing basis if such Contributor
notifies You of the non-compliance by some reasonable means, this is the
first time You have received notice of non-compliance with this License
from such Contributor, and You become compliant prior to 30 days after
Your receipt of the notice.

5.2. If You initiate litigation against any entity by asserting a patent
infringement claim (excluding declaratory judgment actions,
counter-claims, and cross-claims) alleging that a Contributor Version
directly or indirectly infringes any patent, then the rights granted to
You by any and all Contributors for the Covered Software under Section
2.1 of this License shall terminate.

5.3. In the event of termination under Sections 5.1 or 5.2 above, all
end user license agreements (excluding distributors and resellers) which
have been validly granted by You or Your distributors under this License
prior to termination shall survive termination.

************************************************************************
*                                                                      *
*  6. Disclaimer of Warranty                                           *
*  -------------------------                                           *
*                                                                      *
*  Covered Software is provided under this License on an "as is"       *
*  basis, without warranty of any kind, either expressed, implied, or  *
*  statutory, including, without limitation, warranties that the       *
*  Covered Software is free of defects, merchantable, fit for a        *
*  particular purpose or non-infringing. The entire risk as to the     *
*  quality and performance of the Covered Software is with You.        *
*  Should any Covered Software prove defective in any respect, You     *
*  (not any Contributor) assume the cost of any necessary servicing,   *
*  repair, or correction. This disclaimer of warranty constitutes an   *
*  essential part of this License. No use of any Covered Software is   *
*  authorized under this License except under this disclaimer.         *
*                                                                      *
************************************************************************

************************************************************************
*                                                                      *
*  7. Limitation of Liability                                          *
*  --------------------------                                          *
*                                                                      *
*  Under no circumstances and under no legal theory, whether tort      *
*  (including negligence), contract, or otherwise, shall any           *
*  Contributor, or anyone who distributes Covered Software as          *
*  permitted above, be liable to You for any direct, indirect,         *
*  special, incidental, or consequential damages of any character      *
*  including, without limitation, damages for lost profits, loss of    *
*  goodwill, work stoppage, computer failure or malfunction, or any    *
*  and all other commercial damages or losses, even if such party      *
*  shall have been informed of the possibility of such damages. This   *
*  limitation of liability shall not apply to liability for death or   *
*  personal injury resulting from such party's negligence to the       *
*  extent applicable law prohibits such limitation. Some               *
*  jurisdictions do not allow the exclusion or limitation of           *
*  incidental or consequential damages, so this exclusion and          *
*  limitation may not apply to You.                                    *
*                                                                      *
************************************************************************

8. Litigation
-------------

Any litigation relating to this License may be brought only in the
courts of a jurisdiction where the defendant maintains its principal
place of business and such litigation shall be governed by laws of that
jurisdiction, without reference to its conflict-of-law provisions.
Nothing in this Section shall prevent a party's ability to bring
cross-claims or counter-claims.

9. Miscellaneous
----------------

This License represents the complete agreement concerning the subject
matter hereof. If any provision of this License is held to be
unenforceable, such provision shall be reformed only to the extent
necessary to make it enforceable. Any law or regulation which provides
that the language of a contract shall be construed against the drafter
shall not be used to construe this License against a Contributor.

10. Versions of the License
---------------------------

10.1. New Versions

Mozilla Foundation is the license steward. Except as provided in Section
10.3, no one other than the license steward has the right to modify or
publish new versions of this License. Each version will be given a
distinguishing version number.

10.2. Effect of New Versions

You may distribute the Covered Software under the terms of the version
of the License under which You originally received the Covered Software,
or under the terms of any subsequent version published by the license
steward.

10.3. Modified Versions

If you create software not governed by this License, and you want to
create a new license for such software, you may create and use a
modified version of this License if you rename the license and remove
any references to the name of the license steward (except to note that
such modified license differs from this License).

10.4. Distributing Source Code Form that is Incompatible With Secondary
Licenses

If You choose to distribute Source Code Form that is Incompatible With
Secondary Licenses under the terms of this version of the License, the
notice described in Exhibit B of this License must be attached.

Exhibit A - Source Code Form License Notice
-------------------------------------------

  This Source Code Form is subject to the terms of the Mozilla Public
  License, v. 2.0. If a copy of the MPL was not distributed with this
  file, You can obtain one at http://mozilla.org/MPL/2.0/.

If it is not possible or desirable to put the notice in a particular
file, then You may include the notice in a location (such as a LICENSE
file in a relevant directory) where a recipient would be likely to look
for such a notice.

You may add additional accurate notices of copyright ownership.

Exhibit B - "Incompatible With Secondary Licenses" Notice
---------------------------------------------------------

  This Source Code Form is "Incompatible With Secondary Licenses", as
  defined by the Mozilla Public License, v. 2.0.

entities 8.1.0

Copyright (c) Felix Böhm
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

THIS IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS,
EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

linkify-it 6.1.2

Copyright (c) 2015 Vitaly Puzrin.

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.

markdown-it 15.2.2

Copyright (c) 2014 Vitaly Puzrin, Alex Kocharin.

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.

marked 18.4.4

# License information

## Contribution License Agreement

If you contribute code to this project, you are implicitly allowing your code
to be distributed under the MIT license. You are also implicitly verifying that
all code is your original work. `</legalese>`

## Marked

Copyright (c) 2018+, MarkedJS (https://github.com/markedjs/)
Copyright (c) 2011-2018, Christopher Jeffrey (https://github.com/chjj/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## Markdown

Copyright © 2004, John Gruber
http://daringfireball.net/
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
* Neither the name “Markdown” nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

This software is provided by the copyright holders and contributors “as is” and any express or implied warranties, including, but not limited to, the implied warranties of merchantability and fitness for a particular purpose are disclaimed. In no event shall the copyright owner or contributors be liable for any direct, indirect, incidental, special, exemplary, or consequential damages (including, but not limited to, procurement of substitute goods or services; loss of use, data, or profits; or business interruption) however caused and on any theory of liability, whether in contract, strict liability, or tort (including negligence or otherwise) arising in any way out of the use of this software, even if advised of the possibility of such damage.

mdurl 2.1.0

Copyright (c) 2015 Vitaly Puzrin, Alex Kocharin.

Permission is hereby granted, free of charge, to any person
obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without
restriction, including without limitation the rights to use,
copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the
Software is furnished to do so, subject to the following
conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.

--------------------------------------------------------------------------------

.parse() is based on Joyent's node.js `url` code:

Copyright Joyent, Inc. and other Node contributors. All rights reserved.
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to
deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
IN THE SOFTWARE.

punycode.js 2.3.1
uc.micro 3.0.0

Copyright Mathias Bynens <https://mathiasbynens.be/>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
*/
