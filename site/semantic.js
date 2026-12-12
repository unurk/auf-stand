// Opt-in only. This worker receives private text only after all assets have loaded.
const runtime = 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js';
async function prepare() {
  const response = await fetch(runtime, {
    integrity:'sha256-vPfPME5R9HDtWUCWIrnW/7rYDfz1uvakDJGeS5xP+BI=',
    credentials:'omit', referrerPolicy:'no-referrer'
  });
  if (!response.ok) throw Error('Runtime');
  const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], {type:'text/javascript'}));
  try {
    const {env, pipeline} = await import(url);
    env.allowLocalModels = false;
    env.backends.onnx.wasm.numThreads = 1;
    env.backends.onnx.wasm.proxy = false;
    const encode = await pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', {
      quantized:true, revision:'2c4055b12046f11709e9df2c122e59ffbdc2f900'
    });
    await encode(['Auf Stand'], settings);
    return encode;
  } finally { URL.revokeObjectURL(url); }
}

const settings = {pooling:'mean',normalize:true};
function cosine(a,b) {
  // The model returns unit vectors.
  return a.reduce((sum,value,i)=>sum+value*b[i],0);
}
async function compare(encode,{interests,questions,avoid,stories},progress) {
  const prompts = [...interests,...questions,...avoid];
  const texts = [...prompts,...stories.map(s=>s.text)];
  const vectors = [];
  for(let i=0;i<texts.length;i+=4) {
    const output = await encode(texts.slice(i,i+4),settings);
    vectors.push(...output.tolist());
    progress(Math.round(100*vectors.length/texts.length));
  }
  const q = interests.length, n = q+questions.length;
  return Object.fromEntries(stories.map(({id},i)=>{
    const scores = vectors.slice(0,prompts.length).map(v=>cosine(v,vectors[prompts.length+i]));
    return [id,{interests:scores.slice(0,q),questions:scores.slice(q,n),avoid:Math.max(0,...scores.slice(n))}];
  }));
}

if (typeof self==='undefined') {
  module.exports={compare};
} else {
  const fail=()=>self.postMessage({error:true});
  prepare().then(encode=>{
    self.fetch=()=>Promise.reject(Error('Offline'));
    self.onmessage=async e=>{
      try {
        const scores=await compare(encode,e.data,progress=>self.postMessage({progress}));
        self.postMessage({scores});
      } catch { fail(); }
    };
    self.postMessage({ready:true});
  }).catch(fail);
}
