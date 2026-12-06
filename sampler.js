(function(root){
  function analyzeRgba(data){
    let total=0,dark=0,clipped=0;const sum=[0,0,0];
    for(let i=0;i+3<data.length;i+=4){const a=data[i+3]/255;if(!a)continue;const rgb=[data[i],data[i+1],data[i+2]];for(let c=0;c<3;c++)sum[c]+=rgb[c]*a;total+=a;const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];if(luminance<=28)dark+=a;if(Math.max(...rgb)>=250)clipped+=a;}
    if(!total)return null;
    const rgb=sum.map(v=>v/total);let variance=0;
    for(let i=0;i+3<data.length;i+=4){const a=data[i+3]/255;if(!a)continue;for(let c=0;c<3;c++)variance+=a*(data[i+c]-rgb[c])**2/3;}
    const deviation=Math.sqrt(variance/total),warnings=[];
    if(dark/total>=.6)warnings.push('This sample is very dark. Add light or point at a brighter area.');
    if(clipped/total>=.15)warnings.push('Highlights are clipped. Reduce glare or point away from reflections.');
    if(deviation>=40)warnings.push('Mixed colours in the sampling area. Try a smaller area or tap a more uniform spot.');
    return {rgb,deviation,warnings};
  }
  const api={analyzeRgba};root.BlindSampleQuality=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis==='object'?globalThis:this);
