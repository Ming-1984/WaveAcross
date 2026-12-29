(()=>{
  panel.addEventListener('input',event=>{
    const field=event.target,form=field.form;
    if(form)form.dataset.dirty='1';
    if(form?.id!=='import-form')return;
    if(field.name==='sourceOrg'||field.id==='filter-meeting'){
      const meeting=form.elements.meetingId,selected=field.name==='sourceOrg'?meeting.value:'';
      meeting.innerHTML='<option value="">独立材料</option>'+meetingOptions(form.querySelector('#filter-meeting').value,selected,form.elements.sourceOrg.value);
    }
    if(field.name==='body'&&form.dataset.fileLocator){
      if(form.elements.locator.value===form.dataset.fileLocator)form.elements.locator.value='';
      delete form.dataset.fileLocator;
    }
    if(field.name==='sourceOrg'){
      for(const option of form.elements.topic.options)if(option.dataset.org){
        option.hidden=option.disabled=option.dataset.org!==field.value;
        if(option.selected&&option.disabled)form.elements.topic.value='';
      }
    }
  });
  function subtitleCues(text){
    // Keep original offsets for selection, including repeated phrases.
    const timing=/^(\S+)\s+-->\s+(\S+)(?:\s.*)?$/;
    const stamp=value=>window.parseVTTTimestamp(value.replace(',','.'));
    const cues=[];
    let offset=0,block=[];
    for(const line of text.split('\n').concat('')){
      if(line.trim())block.push({line,offset});
      else if(block.length){
        const metadata=/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block[0].line);
        const header=timing.test(block[0].line.trim())?0:1;
        // A missing blank line must not attach another speaker's words to this cue.
        for(let i=metadata?1:header+1;i<block.length;i++){
          const text=block[i].line.trim(),arrow=text.indexOf('-->');
          if(arrow<0)continue;
          const end=timing.exec(text)?.[2];
          if(stamp(text.slice(0,arrow).trim())!==null||(end&&stamp(end)!==null))return null;
        }
        if(!metadata){
          const times=block[header]?.line.trim().match(timing);
          if(!times||block.length<=header+1)return null;
          const from=stamp(times[1]),until=stamp(times[2]);
          if(from===null||until===null||until<=from)return null;
          const last=block[block.length-1];
          cues.push({at:times[1],until:times[2],start:block[header+1].offset,end:last.offset+last.line.length});
        }
        block=[];
      }
      offset+=line.length+1;
    }
    return cues;
  }
  function applySourceExcerpt(form,fileName,fullText,start,end,cues){
    const fields=form.elements;
    let text=fullText.slice(start,end),timeRange='';
    if(cues.length){
      const overlap=cues.filter(c=>c.start<end&&c.end>start&&fullText.slice(Math.max(start,c.start),Math.min(end,c.end)).trim());
      if(!overlap.length)return false;
      const first=overlap[0],last=overlap[overlap.length-1];
      text=overlap.map(c=>fullText.slice(Math.max(start,c.start),Math.min(end,c.end))).join('\n');
      start=Math.max(start,first.start);end=Math.min(end,last.end);
      timeRange=' · '+first.at+'–'+last.until;
      if(fields.kind.value==='研究材料')fields.kind.value='会议纪要';
    }
    const line=fullText.slice(0,start).split('\n').length;
    const last=line+fullText.slice(start,end).trimEnd().split('\n').length-1;
    const location=' · 第 '+(line===last?line:line+'–'+last)+' 行'+timeRange;
    fields.body.value=text;
    fields.body.setCustomValidity('');
    fields.locator.value=fileName.slice(0,260-location.length)+location;
    form.dataset.fileLocator=fields.locator.value;
    if(!fields.name.value||fields.name.value===form.dataset.importedTitle){
      fields.name.value=fileName.slice(0,80);form.dataset.importedTitle=fields.name.value;
    }
    form.dataset.dirty='1';
    return true;
  }
  function chooseSourceExcerpt(form,fileName,text,cues){
    const box=document.createElement('section');
    box.id='source-excerpt';
    box.innerHTML='<label class="field">选择要引用的原文片段<textarea rows="7" readonly aria-label="完整文件，选取引用片段"></textarea></label>'
      +'<p role="status" class="hint"></p><div class="actions"><button type="button" class="secondary" data-excerpt>使用选中片段</button><button type="button" data-cancel>取消选择</button></div>';
    const preview=box.querySelector('textarea'),hint=box.querySelector('[role=status]');
    preview.value=text;
    hint.textContent='文件共 '+text.length.toLocaleString()+' 个字符，请选中 5 至 6,000 个字符作为引用。';
    form.elements.body.setCustomValidity('请先选取文件中的引用片段，或取消选择。');
    box.onclick=e=>{
      if(e.target.closest('[data-cancel]')){
        form.elements.body.setCustomValidity('');box.remove();form.elements.body.focus();return;
      }
      if(!e.target.closest('[data-excerpt]'))return;
      const {selectionStart:a,selectionEnd:b,value}=preview;
      if(b-a>6000 || value.slice(a,b).trim().length<5){
        hint.textContent='已选 '+(b-a)+' 个字符，请选取 5 至 6,000 个字符。';preview.focus();return;
      }
      if(!applySourceExcerpt(form,fileName,value,a,b,cues)){
        hint.textContent='请选中字幕正文以定位起止时间。';preview.focus();return;
      }
      box.remove();form.elements.body.focus();
    };
    form.elements.body.closest('label').after(box);preview.focus();
  }
  function calendarFeedback(form,message){
    const output=form.querySelector('#calendar-feedback');
    output.textContent=message;
    output.hidden=!message;
  }
  panel.addEventListener('input',e=>{
    if(e.target.form?.id==='snapshot-client'&&e.target.name){
      const result=e.target.form.querySelector('[data-client-result]');
      result.hidden=true;result.querySelector('textarea').value='';return;
    }
    if(!e.target.matches('#ics-form [name=ics]'))return;
    const form=e.target.form;
    form.querySelector('button.primary').disabled=!e.target.value.trim();
    calendarFeedback(form,'');
  });
  panel.addEventListener('change',async e=>{
    if(e.target.id==='ics-file'){
      const input=e.target,file=input.files[0],form=input.form,text=form.elements.ics,submit=form.querySelector('button.primary');
      text.value='';text.readOnly=false;submit.disabled=true;
      if(!file){calendarFeedback(form,'');return;}
      if(file.size>180000){calendarFeedback(form,'文件超过 180 KB。请选择较小的日历文件，或粘贴日程原文。');return;}
      text.readOnly=true;
      calendarFeedback(form,'正在读取日历文件…');
      try{
        const value=await file.text();
        if(!form.isConnected||input.files[0]!==file)return;
        text.value=value;
        submit.disabled=!value.trim();
        calendarFeedback(form,submit.disabled?'日历文件为空。请选择其他文件或粘贴日程原文。':'');
      }catch{
        if(form.isConnected&&input.files[0]===file)calendarFeedback(form,'日历文件读取失败。请重新选择文件或粘贴日程原文。');
      }finally{
        if(input.files[0]===file)text.readOnly=false;
      }
      return;
    }
    if(e.target.id!=='source-file'||!e.target.files.length)return;
    const input=e.target,file=input.files[0],form=input.form;
    form.querySelector('#source-excerpt')?.remove();
    form.elements.body.setCustomValidity('');
    if(file.size>120000){toast('支持 120 KB 以内的文本。');return;}
    try{
      const value=(await file.text()).replace(/\r\n?/g,'\n');
      if(!form.isConnected||input.files[0]!==file)return;
      input.value='';
      const captions=/\.(?:vtt|srt)$/i.test(file.name);
      const cues=captions?subtitleCues(value):[];
      if(captions&&!cues?.length){
        toast('未能核对字幕时间，请检查文件或粘贴原文。');
        return;
      }
      if(value.length>6000)chooseSourceExcerpt(form,file.name,value,cues);
      else applySourceExcerpt(form,file.name,value,0,value.length,cues);
    }catch{toast('读取失败，请粘贴文本后重试。');}
  });
  panel.addEventListener('submit',async e=>{
    e.preventDefault();const form=e.target,f=new FormData(form),val=k=>String(f.get(k)||'').trim(),id=page()?.id;
    switch(form.id){
        case 'snapshot-client':{
          const result=form.querySelector('[data-client-result]');
          const paths=['server','snapshot'].map(name=>val(name));
          if(paths.some(path=>!(/^(?:[a-z]:[\\/]|\/|\\\\)/i.test(path)))){
            result.hidden=true;toast('请填写脚本和 JSON 文件的完整路径。');return;
          }
          result.hidden=false;
          const output=result.querySelector('textarea');
          output.value=JSON.stringify({mcpServers:{waveacross:{command:val('python'),args:paths}}},null,2);
          output.focus();output.select();return;
        }
      case 'account-issue':await issueMemberAccess('account',{name:val('name')},form.querySelector('button'));return;
      case 'topic-form':{
        if(!val('title')||!val('task')||!inScope([val('org')]))return;
        const unassigned=id?.startsWith('material/')?getMaterial(id.slice(9)):null;
        if(id?.startsWith('material/')&&(!pendingAssignment(unassigned)||unassigned.sourceOrg!==val('org'))){toast('材料或来源组织已变更。请返回资料箱核对。');return;}
        const key=newId('topic');const item={org:val('org'),title:val('title'),task:val('task'),finding:'等待第一份有出处的判断。',sources:[],keywords:[val('title'),...val('keywords').split(/[,，、]/).map(x=>x.trim()).filter(Boolean)]};
        local.topics[key]=datasets[key]=item;if(unassigned)unassigned.topic=key;persist();
        if(unassigned)openPanel('material',unassigned.id);
        else if(id?.startsWith('channel/')&&Object.hasOwn(manualSources,id.slice(8)))openPanel('import-channel',id.slice(8));
        else if(id?.startsWith('meeting/')&&linkedMeeting(id.slice(8)))openPanel('meeting-import',id.slice(8));
        else openPanel(id==='import'?'import':'topic',key);
        return;
      }
      case 'note-form':if(!canTopic(id))return;mine().notes[id]=val('body');persist();toast('私人笔记已保存');return;
      case 'result-form':{
        const t=taskFor(id);if(!canTopic(id)||t.owner!==state.member||!['已认领','待补充'].includes(t.stage)||!val('body')||!val('locator')||!val('conditions'))return;
        const sourceOrg=state.org!=='all'?state.org:inOrg(datasets[id].org)?datasets[id].org:owner().orgs[0];
        const m=newDraft({topic:id,sourceOrg,name:'验证报告 · '+owner().name,kind:'实验报告',origin:'verification',relation:'验证',body:val('body'),locator:val('locator'),conditions:val('conditions')});
        t.stage=m.published?'已复核':'待复核';t.submission=m.id;persist();openPanel('topic',id,true);toast('报告已提交，等待复核');return;
      }
      case 'ics-form':{
        if(form.elements.ics.readOnly||!val('ics'))return;
        try{
          const org=val('org'),res=importCalendar(val('ics'),org),single=res.entries.length===1&&res.entries[0];
          const current=single&&getMeeting(single.id);
          if(current&&!current.calendarCopies?.length&&single.status!=='已撤出'&&visibilityMinute()>=local.calendarImports[org].at){
            openPanel('meeting',single.id);
            toast(single.status==='无变化'?'日程无变化':single.status==='更新'?'日程已更新':'日程已导入');
          }
          else openPanel('calendar-import',org);
        }catch(err){calendarFeedback(form,err.message||'导入失败，请检查日历原文。');}return;
      }
      case 'new-org-form':case 'bulk-import-form':await submitArchiveForm(form);return;
      case 'create-form':{
        if(form.dataset.busy||!val('title')||!inScope([val('org')]))return;
        const submit=form.querySelector('button.primary');submit.disabled=true;form.dataset.busy='1';
        try{
          const invite=val('invitation'),fields=invitationFields(invite);
          const city=!invite&&f.get('allowCity')?await captureCity():null;
          if(!form.isConnected||!inScope([val('org')]))return;
          const received=minuteOfDate(Date.now()),start=fields.at??received;
          const spots=city?[city]:fields.cities;
          const m={id:form.dataset.catalogKey||(form.dataset.catalogKey=newId('local')),title:val('title'),org:[val('org')],start,end:fields.endAt??(start+1),pub:received,cities:spots,planned:spots,multi:spots.length>2,
            timeSource:fields.at!==null?fields.timeSource:invite?'邀请收录时间':'发起时间',sourceZone:fields.sourceZone,placeSource:city?(city.startsWith('area-')?'已授权设备 · 约 0.1° 区域':'浏览器授权 · 城市级'):fields.placeSource,
            pointEvent:fields.endAt==null,instantDiscussion:!invite,invitationOnly:!!invite&&fields.at===null,scheduledOnly:!!invite,level:null,
            topic:id&&canTopic(id)?id:null,platform:invite?'外部邀请':'工作区讨论',joinUrl:fields.url,sourceUrl:fields.sourceUrl,blurb:''};
          let publishedId;
          if(memberAtlas||liveConfig?.catalog&&val('org')==='lab')publishedId=await writeCatalog(m.id,cardFromMeeting(m,!!f.get('allowJoin')),val('org'));
          let saved=true;
          if(!memberAtlas){
            local.meetings.push(m);saved=persist(false);
            if(!saved&&!publishedId){
              local.meetings.pop();invalidateAtlas();
              toast('讨论未保存。请保留本页，恢复浏览器存储后重试。');return;
            }
          }
          refreshClock();state.day=dayOf(start);state.t=start;
          closePanel();selectMeeting(memberAtlas?publishedId:m.id);
          toast(saved?(spots.length?'已加入时间线与地图':'已加入时间线 · 地点未提供'):'组织会议已发布，本机副本暂未保存。');
        }catch(err){toast(err.message||'发起未确认，请重试');}finally{delete form.dataset.busy;submit.disabled=false;}return;
      }
      case 'import-form':{
        const body=val('body'),sourceOrg=val('sourceOrg'),topic=val('topic')||null;
        if(!body||!inScope([sourceOrg])){toast('请确认原文和可见组织。');return;}
        const meeting=linkedMeeting(val('meetingId'));
        if(topic&&(!canTopic(topic)||datasets[topic].org!==sourceOrg)||val('meetingId')&&(!meeting||!meeting.org.includes(sourceOrg))){
          toast('所选议题或会议不属于原文可见组织。请核对后保存。');return;
        }
        const first=body.split(/[\n。！？]/u).find(line=>line.trim())||body;
        const name=val('name')||Array.from(first.trim()).slice(0,64).join('');
        const item=newDraft({topic,sourceOrg,meetingId:meeting?.id||null,kind:val('kind'),relation:val('relation'),
          conditions:val('conditions'),locator:val('locator')||'手动摘录 · 未提供上游定位',name,body});
        openPanel('material',item.id);return;
      }
      case 'assign-topic-form':{
        const m=getMaterial(id),topic=val('topic');
        if(!pendingAssignment(m)||!canTopic(topic)||datasets[topic].org!==m.sourceOrg){toast('议题或组织已变更。请重新核对。');return;}
        m.topic=topic;persist();openPanel('material',m.id);return;
      }
      case 'candidate-pair':{
        const m=getMaterial(id),chat=m?.refs?.map(receiptByKey).find(e=>e?.provider==='feishu');
        if(!rawVisible(m)||!chat||!canReview(m.topic)||m.published||m.rejected)return;
        const key=val('recording'),chosen=key?receiptByKey(key):null;
        if(key&&(!canReadReceipt(chosen)||chosen.provider!=='tencent'||chosen.org!==chat.org||chosen.topic!==chat.topic)){toast('录制已不可用，请重新选择');return;}
        const review=byId('publish-form');
        if(review){m.summary=review.elements.summary.value;m.conditions=review.elements.conditions.value;m.proposedChange=review.elements.change.value;}
        m.refs=chosen?[key,chat.key]:[chat.key];m.meetingId=chosen?.meetingId||null;m.pairEdited=true;
        persist();renderPanel();toast('已保存会议关联');return;
      }
      case 'publish-form':{
        const item=getMaterial(id);if(!rawVisible(item)||!canReview(item.topic)||!val('conditions'))return;
        const pair=byId('candidate-pair');
        if(pair&&pair.elements.recording.value!==(item.refs.map(receiptByKey).find(e=>e?.provider==='tencent')?.key||'')){
          toast('请先保存刚选择的会议关联');pair.elements.recording.focus();return;
        }
        item.conditions=val('conditions');if(!reviewDraft(item,val('summary'),val('change')))return;
        openPanel('topic',item.topic,true);toast('判断及依据已发布为新版本');finishReviewedCandidate(item);return;
      }
    }
  });
})();
