const http=require('http');
function req(m,p,b){return new Promise((res,rej)=>{const d=b?JSON.stringify(b):null;const r=http.request({host:'127.0.0.1',port:8741,path:p,method:m,headers:d?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(d)}:{}},x=>{let s='';x.on('data',c=>s+=c);x.on('end',()=>res(JSON.parse(s)))});r.on('error',rej);if(d)r.write(d);r.end()})}
const cmd=(c,a)=>req('POST','/api/cmd',{cmd:c,args:a||{}});
const out=[]; const ok=(l,c,d)=>out.push((c?'PASS ':'FAIL ')+l+(d?'  ['+d+']':''));
(async()=>{
 await cmd('parl.open',{venue:'uk'});
 await cmd('roster.presentAll',{venue:'uk',present:true,voting:true});
 /* 死锁1 */
 let r=await cmd('motion.propose',{venue:'uk',type:'moderated_debate',title:'A',detail:{topic:'T',totalMin:10,perMin:2}});
 const m1=r.result.motionId;
 await cmd('motion.accept',{venue:'uk',id:m1,force:true});
 r=await cmd('motion.openvote',{venue:'uk',id:m1,method:'voice'});
 ok('进入表决态', r.snapshot.parliaments.uk.status==='voting');
 r=await cmd('motion.propose',{venue:'uk',type:'recess',title:'B',detail:{until:'18:00'}});
 ok('表决态下仍可提动议（原死锁）', r.ok===true, r.error||'');
 r=await cmd('parl.unstick',{venue:'uk'});
 ok('可作废未完成表决并恢复', r.snapshot.parliaments.uk.status==='in_session', 'cleared='+r.result.cleared);
 /* 死锁2 */
 r=await cmd('bill.submit',{venue:'uk',title:'案',clauses:['第一条 甲。']});
 const bid=r.result.billId;
 await cmd('bill.distribute',{venue:'uk',id:bid});
 await cmd('bill.stage',{venue:'uk',id:bid,stage:'consultation'});
 r=await cmd('bill.amend',{venue:'uk',id:bid,target:'第 1 条',text:'改为乙。'});
 const am=r.result.amendId;
 await cmd('bill.amend.pending',{venue:'uk',id:bid,amendId:am});
 let s=await req('GET','/api/snapshot');
 ok('异议修正案进入待定', (s.parliaments.uk.bills.find(b=>b.id===bid).pending||[]).length===1);
 r=await cmd('bill.stage',{venue:'uk',id:bid,stage:'final'});
 ok('有待定时禁止终表', r.ok===false, r.error||'');
 await cmd('bill.amend.vote',{venue:'uk',id:bid,amendId:am});
 s=await req('GET','/api/snapshot');
 const av=s.parliaments.uk.votes.filter(v=>v.status==='open').pop();
 await cmd('vote.manual',{venue:'uk',voteId:av.id,for:7,against:0,abstain:0,wfor:587,wagainst:0,wabstain:0});
 r=await cmd('vote.close',{venue:'uk',voteId:av.id});
 const bb=r.snapshot.parliaments.uk.bills.find(b=>b.id===bid);
 ok('修正案表决后自动出待定清单（原死锁）', (bb.pending||[]).length===0, '待定='+(bb.pending||[]).length+' 状态='+bb.amendments[bb.amendments.length-1].status);
 r=await cmd('bill.stage',{venue:'uk',id:bid,stage:'final'});
 ok('随后可进入最终表决', r.ok===true, r.error||'');
 console.log(out.join('\n'));
})();
