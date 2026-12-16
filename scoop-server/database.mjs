import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { GameError, initialState } from './service.mjs';

export function blobDatabase(token, sandbox) {
  const key = 'arcade/' + (sandbox ? 'sandbox' : 'production') + '/campaign-v1.json';
  const options = { access:'private', token };
  async function snapshot() {
    const blob = await get(key,{ ...options, useCache:false });
    if (!blob) return { state:initialState(), etag:null };
    if (blob.statusCode !== 200 || !blob.stream) throw new Error('Campaign storage unavailable');
    const state = await new Response(blob.stream).json();
    if (state.version !== 1 || !blob.blob?.etag) throw new Error('Unexpected campaign storage format');
    return { state, etag:blob.blob.etag };
  }
  return {
    async read() { return (await snapshot()).state; },
    async transact(update) {
      for (let attempt=0;attempt<6;attempt++) {
        const { state, etag } = await snapshot();
        const result = update(state);
        try {
          await put(key,JSON.stringify(state),{
            ...options, contentType:'application/json', addRandomSuffix:false, allowOverwrite:Boolean(etag),
            ...(etag ? { ifMatch:etag } : {})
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
