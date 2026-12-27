/* Units are whole pieces, milligrams and minutes. Prices are integer US cents/kg.
   Among ties prefer fewer extras, then the other measure, then fewer plates. */
function comparePlates({order, price, a, b, goal}){
  for (const [value, min, max] of [[order,1,10000],[price,0,100000],...[a,b].flatMap(p=>[[p.parts,1,10000],[p.mg,1,20000000],[p.min,1,100000]])]){
    if(!Number.isSafeInteger(value) || value<min || value>max) throw new RangeError('Input outside supported range');
  }
  if(!['mg','min'].includes(goal))throw new Error('Unknown goal');
  const make=(na,nb)=>{
    const mg=na*a.mg+nb*b.mg, min=na*a.min+nb*b.min, extra=na*a.parts+nb*b.parts-order;
    // Split the kilogram component to keep intermediate products within safe integer precision.
    const cents=Math.floor(mg/1000000)*price+Math.round((mg%1000000)*price/1000000);
    return {na,nb,mg,min,extra,cents};
  };
  const other=goal==='mg'?'min':'mg';
  function better(p,q){
    return (p[goal]-q[goal] || p.extra-q.extra || p[other]-q[other] || (p.na+p.nb)-(q.na+q.nb) || p.nb-q.nb)<0;
  }
  const onlyA=make(Math.ceil(order/a.parts),0), onlyB=make(0,Math.ceil(order/b.parts));
  let best=onlyA;
  // At any fixed A count, extra B plates can only increase material and time.
  for(let na=0;na<=onlyA.na;na++){
    const nb=Math.max(0,Math.ceil((order-na*a.parts)/b.parts));
    const choice=make(na,nb);
    if(better(choice,best)) best=choice;
  }
  return {best,onlyA,onlyB};
}
if(typeof module!=='undefined')module.exports=comparePlates;
