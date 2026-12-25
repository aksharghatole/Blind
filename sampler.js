(function(root){
  function analyzeRgba(data){
    if(!data||!Number.isInteger(data.length)||data.length%4!==0)return null;
    if(!(data instanceof Uint8ClampedArray)&&!(data instanceof Uint8Array)){for(let i=0;i<data.length;i++)if(!Number.isInteger(data[i])||data[i]<0||data[i]>255)return null;}
    let total=0,dark=0,clipped=0;const sum=[0,0,0];
    for(let i=0;i+3<data.length;i+=4){const a=data[i+3]/255;if(!a)continue;const r=data[i],g=data[i+1],b=data[i+2];sum[0]+=r*a;sum[1]+=g*a;sum[2]+=b*a;total+=a;const luminance=.2126*r+.7152*g+.0722*b;if(luminance<=28)dark+=a;if(Math.max(r,g,b)>=250)clipped+=a;}
    if(!total)return null;
    const rgb=sum.map(v=>v/total),coverage=total/(data.length/4);let variance=0;
    for(let i=0;i+3<data.length;i+=4){const a=data[i+3]/255;if(!a)continue;for(let c=0;c<3;c++)variance+=a*(data[i+c]-rgb[c])**2/3;}
    const deviation=Math.sqrt(variance/total),warnings=[];
    if(coverage<.5)warnings.push('Most of this sampling area is transparent. Choose a more solid part of the image.');
    if(dark/total>=.6)warnings.push('This sample is very dark. Add light or point at a brighter area.');
    if(clipped/total>=.15)warnings.push('Highlights are clipped. Reduce glare or point away from reflections.');
    if(deviation>=40)warnings.push('Mixed colours in the sampling area. Try a smaller area or tap a more uniform spot.');
    return {rgb,deviation,coverage,warnings};
  }
  function createStabilityGate(required=3,maxDelta=18){
    if(!Number.isInteger(required)||required<2||required>10)throw new RangeError('required must be an integer between 2 and 10');
    if(!Number.isFinite(maxDelta)||maxDelta<0)throw new RangeError('maxDelta must be a non-negative number');
    let samples=[];
    function reset(){samples=[];}
    function push(rgb){
      if(!Array.isArray(rgb)||rgb.length!==3||[rgb[0],rgb[1],rgb[2]].some(v=>!Number.isFinite(v)||v<0||v>255)){reset();return false;}
      const sample=rgb.slice();
      if(samples.some(previous=>sample.reduce((sum,value,index)=>sum+(value-previous[index])**2,0)>maxDelta**2))samples=[sample];
      else samples.push(sample);
      if(samples.length>required)samples.shift();
      return samples.length>=required;
    }
    return {push,reset};
  }
  // Build a bounded white-balance estimate from an explicitly selected matte neutral reference.
  // The raw camera sample is never mutated; callers must label corrected values separately.
  function calibrateNeutralReference(rgb,target=128){
    if(!Array.isArray(rgb)||rgb.length!==3||rgb.some(v=>!Number.isFinite(v)||v<0||v>255))return null;
    if(!Number.isInteger(target)||target<96||target>240)return null;
    const [r,g,b]=rgb;
    if(Math.max(r,g,b)-Math.min(r,g,b)>24)return null;
    if(Math.min(r,g,b)<35||Math.max(r,g,b)>245)return null;
    const gains=rgb.map(v=>target/v);
    if(gains.some(gain=>gain<0.8||gain>1.25))return null;
    return {gains,target,reference:rgb.slice()};
  }
  function applyNeutralCalibration(rgb,calibration){
    if(!Array.isArray(rgb)||rgb.length!==3||rgb.some(v=>!Number.isFinite(v)||v<0||v>255))return null;
    if(!calibration||!Array.isArray(calibration.gains)||calibration.gains.length!==3||
      calibration.gains.some(gain=>!Number.isFinite(gain)||gain<0.8||gain>1.25))return null;
    return rgb.map((value,index)=>Math.max(0,Math.min(255,Math.round(value*calibration.gains[index]))));
  }
  function createSourceGuard(){
    let generation=0;
    return {
      begin(){return ++generation},
      invalidate(){return ++generation},
      isCurrent(token){return Number.isInteger(token)&&token>0&&token===generation}
    };
  }
  const api={analyzeRgba,createStabilityGate,createSourceGuard,calibrateNeutralReference,applyNeutralCalibration};root.BlindSampleQuality=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis==='object'?globalThis:this);
