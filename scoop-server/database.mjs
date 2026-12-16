import { get, head, put, BlobPreconditionFailedError } from '@vercel/blob';
import { GameError, initialState } from './service.mjs';

export function blobDatabase(token, sandbox) {
  const key = 'arcade/' + (sandbox ? 'sandbox' : 'production') + '/campaign-v1.json';
  const options = { access:'private', token };
  async function snapshot(forWrite=false) {
    const before = forWrite ? await head(key,{ token }).catch(error => {
      if (error.constructor.name === 'BlobNotFoundError') return null;
      throw error;
    }) : null;
    const source = await get(before?.url ?? key,{ ...options, useCache:false });
    if (!source && !before) return { state:initialState(), etag:null };
    if (source?.statusCode !== 200 || !source.stream) throw new Error('Campaign storage unavailable');
    const state = await new Response(source.stream).json();
    if (state.version !== 1 || !source.blob?.etag) throw new Error('Unexpected campaign storage format');
    if (!forWrite) return { state, etag:source.blob.etag };
    if (!before) return null;
    const after = await head(before.url,{ token });
    if (before.etag !== after.etag) return null;
    return { state, etag:after.etag };
  }
  return {
    async read() { return (await snapshot()).state; },
    async transact(update) {
      for (let attempt=0;attempt<6;attempt++) {
        const current = await snapshot(true);
        if (!current) continue;
        const { state, etag } = current;
        const result = update(state);
        try {
          await put(key,JSON.stringify(state),{
            ...options, contentType:'application/json', addRandomSuffix:false,
            ...(etag ? { allowOverwrite:true, ifMatch:etag } : { allowOverwrite:false })
          });
          return result;
        } catch (error) {
          if (!(error instanceof BlobPreconditionFailedError)) {
            if (etag || !(await snapshot()).etag) throw error;
          }
          await new Promise(resolve => setTimeout(resolve,25*(attempt+1)+Math.random()*40));
        }
      }
      throw new GameError(503,'Arcade storage is busy. Please retry.');
    }
  };
}
