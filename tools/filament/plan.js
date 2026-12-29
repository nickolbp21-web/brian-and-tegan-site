/* Quantities are pieces, milligrams and minutes. Rates are integer US cents per kg
   or per hour. Round each cost on the full job once, including the spare pieces. */
function comparePlates({order, price, a, b, goal, machine, setup, labor}){
  for (const [value, min, max] of [[order,1,10000],[price,0,100000],...[a,b].flatMap(p=>[[p.parts,1,10000],[p.mg,1,20000000],[p.min,1,100000]])]){
    if(!Number.isSafeInteger(value) || value<min || value>max) throw new RangeError('Input outside supported range');
  }
  if(!['mg','min','run'].includes(goal))throw new Error('Unknown goal');
  const pricing=goal==='run';
  if(pricing) for(const [value,max] of [[machine,100000],[setup,1440],[labor,100000]]){
    if(!Number.isSafeInteger(value)||value<0||value>max)throw new RangeError('Rate or setup outside supported range');
  }
  // At most 10,000 useful runs. Even 10,000 × 100,000 min × 100,000 cents/h
  // stays below the safe integer limit. Half cents round up.
  const hourly=(mins,rate)=>Math.floor((mins*rate+30)/60);
  const make=(na,nb)=>{
    const mg=na*a.mg+nb*b.mg, min=na*a.min+nb*b.min, extra=na*a.parts+nb*b.parts-order;
    // Split the kilogram component to keep intermediate products within safe integer precision.
    const cents=Math.floor(mg/1000000)*price+Math.floor(((mg%1000000)*price+500000)/1000000);
    const p={na,nb,mg,min,extra,cents};
    if(pricing){
      p.work=(na+nb)*setup;
      p.machineCost=hourly(min,machine);
      p.workCost=hourly(p.work,labor);
      p.run=cents+p.machineCost+p.workCost;
    }
    return p;
  };
  function better(p,q,by){
    return (p[by]-q[by] || p.extra-q.extra || p.min-q.min || p.mg-q.mg ||
      (p.na+p.nb)-(q.na+q.nb) || p.nb-q.nb)<0;
  }
  const onlyA=make(Math.ceil(order/a.parts),0), onlyB=make(0,Math.ceil(order/b.parts));
  let best=onlyA,fastest=onlyA,lightest=onlyA;
  // For a fixed A count, more than the minimum B cannot lower any
  // nonnegative cost. If rounding ties, excess pieces break the tie.
  for(let na=0;na<=onlyA.na;na++){
    const nb=Math.max(0,Math.ceil((order-na*a.parts)/b.parts));
    const choice=make(na,nb);
    if(better(choice,best,goal))best=choice;
    if(pricing){
      if(better(choice,fastest,'min'))fastest=choice;
      if(better(choice,lightest,'mg'))lightest=choice;
    }
  }
  return pricing?{best,onlyA,onlyB,fastest,lightest}:{best,onlyA,onlyB};
}
if(typeof module!=='undefined')module.exports=comparePlates;
