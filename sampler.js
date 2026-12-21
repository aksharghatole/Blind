(function(root){
  function analyzeRgba(data){
    if(!data||!Number.isInteger(data.length)||data.length%4!==0)return null;
    if(!(data instanceof Uint8ClampedArray)&&!(data instanceof Uint8Array)){for(let i=0;i<data.length;i++)if(!Number.isInteger(data[i])||data[i]<0||data[i]>255)return null;}
    let total=0,dark=0,clipped=0;const sum=[0,0,0];
    for(let i=0;i+3<data.length;i+=4){const a=data[i+3]/255;if(!a)continue;const r=data[i],g=data[i+1],b=data[i+2];sum[0]+=r*a;sum[1]+=g*a;sum[2]+=b*a;total+=a;const luminance=.2126*r+.7152*g+.0722*b;if(luminance<=28)dark+=a;if(Math.max(r,g,b)>=250)clipped+=a;}
    if(!total)return null;
    const rgb=sum.map(v=>v/total);let variance=0;
    for(let i=0;i+3<data.length;i+=4){const a=data[i+3]/255;if(!a)continue;for(let c=0;c<3;c++)variance+=a*(data[i+c]-rgb[c])**2/3;}
    const deviation=Math.sqrt(variance/total),warnings=[];
    if(dark/total>=.6)warnings.push('This sample is very dark. Add light or point at a brighter area.');
    if(clipped/total>=.15)warnings.push('Highlights are clipped. Reduce glare or point away from reflections.');
    if(deviation>=40)warnings.push('Mixed colours in the sampling area. Try a smaller area or tap a more uniform spot.');
    return {rgb,deviation,warnings};
  }
  function createStabilityGate(required=3,maxDelta=18){
    if(!Number.isInteger(required)||required<2)throw new RangeError('required must be an integer of at least 2');
    if(!Number.isFinite(maxDelta)||maxDelta<0)throw new RangeError('maxDelta must be a non-negative number');
    let samples=[];
    return {
      push(rgb){
        if(!Array.isArray(rgb)||rgb.length!==3||[rgb[0],rgb[1],rgb[2]].some(v=>!Number.isFinite(v)||v<0||v>255)){this.reset();return false}
        const sample=rgb.slice();
        if(samples.some(previous=>sample.some((value,index)=>Math.abs(value-previous[index])>maxDelta)))samples=[sample];
        else samples.push(sample);
        if(samples.length>required)samples.shift();
        return samples.length>=required;
      },
      reset(){samples=[]}
    };
  }
  function createSourceGuard(){
    let generation=0;
    return {
      begin(){return ++generation},
      invalidate(){return ++generation},
      isCurrent(token){return Number.isInteger(token)&&token>0&&token===generation}
    };
  }
  const api={analyzeRgba,createStabilityGate,createSourceGuard};root.BlindSampleQuality=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis==='object'?globalThis:this);
