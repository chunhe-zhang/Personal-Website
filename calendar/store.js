import {collection,doc,onSnapshot,runTransaction,serverTimestamp} from '../study/firebase.js';

export function planner(db,uid,receive,unavailable) {
  const plans=collection(db,'users',uid,'planner');
  const stop=onSnapshot(plans,{includeMetadataChanges:true},snapshot=>{
    if(snapshot.metadata.hasPendingWrites)return;
    receive(snapshot.docs.map(s=>({id:s.id,...s.data()})),!snapshot.metadata.fromCache);
  },unavailable);
  // One transaction per gesture, including a batch or a recurring exception.
  // Compare the original version on edits and undo, so a second device wins
  // over a stale dialog. Never write the entire schedule back as a single blob.
  async function commit(changes) {
    if(!changes.length || changes.length>100)throw Error('Select between 1 and 100 items.');
    const writes=changes.map(([old,value])=>{
      const ref=old?doc(plans,old.id):value.id?doc(plans,value.id):doc(plans);
      if(!value)return {ref,old,value:null};
      const {id,at,version,...data}=value;
      return {ref,old,value:{...data,version:doc(plans).id,at:serverTimestamp()}};
    });
    await runTransaction(db,async tx=>{
      const current=await Promise.all(writes.map(w=>tx.get(w.ref)));
      for(const [i,{ref,old,value}] of writes.entries()){
        if(current[i].data()?.version!==old?.version)throw Error('This item changed on another device. Reopen it and try again.');
        if(value)tx.set(ref,value);else tx.delete(ref);
      }
    });
    return writes.map(({ref,old,value})=>[value?{id:ref.id,...value}:null,old]);
  }
  return {stop,commit};
}
