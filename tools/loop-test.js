const http=require('http');
function req(m,p,b){return new Promise((res,rej)=>{const d=b?JSON.stringify(b):null;const r=http.request({host:'127.0.0.1',port:8741,path:p,method:m,headers:d?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(d)}:{}},x=>{let s='';x.on('data',c=>s+=c);x.on('end',()=>res(JSON.parse(s)))});r.on('error',rej);if(d)r.write(d);r.end()})}
const cmd=(c,a)=>req('POST','/api/cmd',{cmd:c,args:a||{}});
const snap=()=>req('GET','/api/snapshot');
const R=[]; const ok=(n,c,d)=>R.push((c?'PASS ':'FAIL ')+n+(d?' ['+d+']':''));
(async()=>{
 await cmd('parl.open',{venue:'uk'});
 await cmd('roster.presentAll',{venue:'uk',present:true,voting:true});
 // 1) 失败指令不占撤销栈
 let s=await snap();
 const d0=(await cmd('sys.undoInfo')).result.depth;
 const bad=await cmd('motion.accept',{venue:'uk',id:'nope'});
 const d1=(await cmd('sys.undoInfo')).result.depth;
 ok('失败指令不入撤销栈', bad.ok===false && d1===d0, 'depth '+d0+'→'+d1);
 // 2) 辩论闭环：结束辩论清计时
 let r=await cmd('motion.propose',{venue:'uk',type:'moderated_debate',title:'闭环',detail:{topic:'T',totalMin:5,perMin:1}});
 const mid=r.result.motionId;
 await cmd('motion.accept',{venue:'uk',id:mid,force:true});
 r=await cmd('motion.openvote',{venue:'uk',id:mid,method:'voice'});
 await cmd('vote.manual',{venue:'uk',voteId:r.result.voteId,for:9,against:0,abstain:0,wfor:500,wagainst:0,wabstain:0});
 await cmd('vote.close',{venue:'uk',voteId:r.result.voteId});
 r=await cmd('parl.speakers.addAll',{venue:'uk'});
 s=await snap();
 const sp=s.parliaments.uk.speakers;
 if(sp.length) await cmd('parl.speakers.pick',{venue:'uk',id:sp[0].id,perMin:1});
 s=await snap();
 ok('点名后起表', !!s.parliaments.uk.timer && !!s.parliaments.uk.speakerTimer);
 await cmd('parl.debate.end',{venue:'uk'});
 s=await snap();
 ok('结束辩论清空计时', !s.parliaments.uk.timer && !s.parliaments.uk.speakerTimer, 'timer='+!!s.parliaments.uk.timer+' spk='+!!s.parliaments.uk.speakerTimer);
 // 3) 读档清空撤销栈
 await cmd('sys.save',{venue:'uk',name:'闭环存档'});
 s=await snap();
 const before=(await cmd('sys.undoInfo')).result.depth;
 await cmd('sys.load',{venue:'uk',kind:'save',name:'闭环存档.json'});
 const after=(await cmd('sys.undoInfo')).result.depth;
 ok('读档后撤销栈清空', after===0, 'depth '+before+'→'+after);
 // 4) 议案撤回后可重提
 r=await cmd('bill.submit',{venue:'uk',title:'闭环案',clauses:['第一条 甲。']});
 const bid=r.result.billId;
 await cmd('bill.withdraw',{venue:'uk',id:bid});
 r=await cmd('bill.submit',{venue:'uk',title:'闭环案2',clauses:['第一条 乙。']});
 ok('撤回后可重提议案', r.ok===true, r.error||'');
 // 5) 关会后不能再表决
 await cmd('parl.adjourn',{venue:'uk'});
 s=await snap();
 r=await cmd('motion.openvote',{venue:'uk',id:mid,method:'voice'});
 ok('闭会时不可开表决', r.ok===false, r.error||'');
 console.log(R.join('\n'));
})();
