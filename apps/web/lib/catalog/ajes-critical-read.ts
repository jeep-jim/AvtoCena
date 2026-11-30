function criticalReadTimedOut(error:unknown):boolean {
  try {
    const message=error&&typeof error==='object'?Object.getOwnPropertyDescriptor(error,'message')?.value:undefined;
    return typeof message==='string'&&/^object_storage_(?:GET|HEAD)_unreachable:object_storage_(?:response_timeout|read_deadline)(?::path=[^\r\n]{1,240}:bytes=0)?$/.test(message);
  } catch {return false;}
}
/** Retry only completed, read-only control/configuration callbacks. Each of
 * these two operations keeps its storage transport limits; this is not one
 * shared deadline. Never use this around quota writes or supplier requests. */
export async function readCriticalAjesSetting<T>(read:()=>T|Promise<T>):Promise<T> {
  try {return await read();}
  catch(error){if(!criticalReadTimedOut(error))throw error;return read();}
}
