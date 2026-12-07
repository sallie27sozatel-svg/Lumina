// Independent executable mathematical oracle; no real catalogue data.
function run() {
 const assert=(p,msg)=>{if(!p)throw new Error(msg)};
 const max=(1n<<64n)-1n;
 function lookup(xs,key) {
   let lo=0,hi=xs.length,steps=0;
   while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);steps++;if(xs[mid]<key)lo=mid+1;else hi=mid;}
   return {index:lo<xs.length&&xs[lo]===key?lo:-1,steps};
 }
 function valid(offset,length,size){return offset>=0n&&length>=0n&&size>=0n&&size<=max&&offset<=size&&length<=size-offset;}
 let lookupChecks=0,maxSteps=0;
 const universe=[0n,1n,2n,7n,8n,9007199254740991n,9007199254740992n,9007199254740993n,max-1n,max];
 const keys=[...universe,3n,6n,9n,max-2n];
 for(let mask=0;mask<(1<<universe.length);mask++){
   const xs=universe.filter((_,i)=>mask&(1<<i));
   for(const key of keys){const got=lookup(xs,key);assert(got.index===xs.indexOf(key),"lookup mismatch");assert(got.steps<=Math.ceil(Math.log2(xs.length+1)),"comparison bound");lookupChecks++;maxSteps=Math.max(maxSteps,got.steps);}
 }
 let boundsChecks=0;
 for(const s of universe)for(const o of universe)for(const l of universe){assert(valid(o,l,s)===(o+l<=s),"range mismatch");boundsChecks++;}
 // Exhaustive bounded pipeline state model. Records are indistinguishable tokens;
 // one transition dispatches, completes or dequeues one token.
 const N=10, q=2, caps=[4,8,4];
 const seen=new Set(), todo=[[0,0,0,0,0,0,0]];
 let transitions=0,terminal=0,peak=0;
 while(todo.length){
   const a=todo.pop();const k=a.join(",");if(seen.has(k))continue;seen.add(k);
   const [issued,r,q1,w,q2,t,done]=a;
   assert(issued===r+q1+w+q2+t+done,"conservation");
   assert(issued<=N&&r<=caps[0]&&w<=caps[1]&&t<=caps[2]&&q1<=q&&q2<=q,"capacity");
   peak=Math.max(peak,r+q1+w+q2+t);
   const moves=[];
   if(issued<N&&r<caps[0])moves.push([issued+1,r+1,q1,w,q2,t,done]);
   if(r>0&&q1<q)moves.push([issued,r-1,q1+1,w,q2,t,done]);
   if(q1>0&&w<caps[1])moves.push([issued,r,q1-1,w+1,q2,t,done]);
   if(w>0&&q2<q)moves.push([issued,r,q1,w-1,q2+1,t,done]);
   if(q2>0&&t<caps[2])moves.push([issued,r,q1,w,q2-1,t+1,done]);
   if(t>0)moves.push([issued,r,q1,w,q2,t-1,done+1]);
   if(moves.length===0){assert(done===N,"deadlock");terminal++;}
   transitions+=moves.length;todo.push(...moves);
 }
 return {lookupChecks,maxSteps,boundsChecks,queueStates:seen.size,transitions,terminal,peak,N,q,caps};
}
console.log(JSON.stringify(run(), null, 2));
