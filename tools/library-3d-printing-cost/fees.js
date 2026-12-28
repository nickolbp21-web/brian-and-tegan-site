'use strict';
// Prices are integers. Material is in hundredths of a gram or metre.
// Its rate is ten-thousandths of a currency unit. All other money is cents.
const FeeSheet=(()=>{
  const currencies=['USD','CAD','GBP','EUR','AUD','NZD','INR','ZAR','SGD','PHP','MXN'];
  const rules={
    burton:['USD','g',500,1,0,0,0,100],
    greene:['USD','g',1000,0,0,0,0,0],
    greeneFlex:['USD','g',2500,0,0,0,0,0],
    tusc:['USD','g',0,0,100,0,0,100],
    ofallon:['USD','g',2000,0,0,0,100,0],
    tameside:['GBP','m',13200,0,65,60,0,0]
  };
  const examples={
    burton:[920,0,2],greene:[2000,0,1],greeneFlex:[2000,0,1],
    tusc:[0,120,1],ofallon:[3000,0,1],tameside:[200,180,1]
  };
  function validRate(a){
    if(!Array.isArray(a)||a.length!==8||!currencies.includes(a[0])||!['g','m'].includes(a[1])) return false;
    if(!a.slice(2).every(v=>Number.isSafeInteger(v)&&v>=0))return false;
    const [, ,unit,round,hour,step,fixed,min]=a;
    return unit<=1000000&&round<=1&&hour<=999999&&[0,5,10,15,30,60].includes(step)&&fixed<=999999&&min<=999999;
  }
  function amount(str,precision,max){
    if(typeof str!=='string'||str.length>18||!Number.isInteger(precision)||precision<0||precision>4)return null;
    // Periods are decimal separators. Thousands separators are rejected.
    let raw=str.trim();
    if(!/^(?:\d+|\d*\.\d+)$/.test(raw))return null;
    const [whole,part='']=raw.split('.');
    if(part.length>precision)return null;
    const n=Number(whole+part.padEnd(precision,'0'));
    return Number.isSafeInteger(n)&&n<=max?n:null;
  }
  function decimal(n,precision=2,trim=true){
    const s=String(n).padStart(precision+1,'0');
    const digits=s.slice(-precision);
    const tail=trim?digits.replace(/0+$/,''):digits;
    return s.slice(0,-precision)+(tail?'.'+tail:'');
  }
  const roundHalfUp=(n,d)=>Math.floor((n+d/2)/d);
  function price(rate,q,m){
    const [currency,units,unit,round,hour,step,fixed,min]=rate;
    const material=round?Math.ceil(q/100)*100:q;
    const time=step?Math.ceil(m/step)*step:m;
    const stock=roundHalfUp(material*unit,10000);
    const runtime=roundHalfUp(time*hour,60);
    const floor=Math.max(0,min-(stock+runtime+fixed));
    return {material,time,stock,runtime,fixed,floor,cost:stock+runtime+fixed+floor};
  }
  function inputOK(rate,q,m,n){
    return validRate(rate)&&Number.isInteger(q)&&q>=0&&q<=1000000&&Number.isInteger(m)&&m>=0&&m<=59999&&Number.isInteger(n)&&n>=1&&n<=99;
  }
  function quote(rate,q,m,n){
    if(!inputOK(rate,q,m,n))throw RangeError('Check the rate and job size.');
    const single=price(rate,q,m);
    const allInOne=price(rate,q*n,m*n);
    return {single,allInOne,total:n*single.cost,diff:n*single.cost-allInOne.cost};
  }
  function threshold(rate,q,m,field){
    if(!inputOK(rate,q,m,1)||!['material','time'].includes(field))throw RangeError('Check the rate and job size.');
    const byTime=field==='time';
    const first=byTime?m:q;
    const base=price(rate,q,m).cost;
    const cost=x=>byTime?price(rate,q,x).cost:price(rate,x,m).cost;
    let lo=first+1,hi=byTime?59999:1000000;
    if(lo>hi||cost(hi)<=base)return null;
    while(lo<hi){
      const mid=Math.floor((lo+hi)/2);
      if(cost(mid)>base)hi=mid;
      else lo=mid+1;
    }
    return [lo,cost(lo)];
  }
  function address(rate,frame=false){
    if(!validRate(rate))throw RangeError('Rates are outside the supported range.');
    return '#rates1='+rate.join(',')+(frame?'&embed=1':'');
  }
  function decode(s){
    if(typeof s!=='string'||s.length>110)return null;
    const r=/^#rates1=([A-Z]{3}),([gm]),(\d{1,7}),([01]),(\d{1,6}),(\d{1,2}),(\d{1,6}),(\d{1,6})(&embed=1)?$/.exec(s);
    if(!r)return null;
    const rate=[r[1],r[2],...r.slice(3,9).map(Number)];
    return validRate(rate)&&address(rate,!!r[9])===s?{rate,frame:!!r[9]}:null;
  }
  return {currencies,rules,examples,amount,decimal,validRate,quote,threshold,address,decode};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FeeSheet;
