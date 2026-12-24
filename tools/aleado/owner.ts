import {readCollectionControls} from '../../apps/web/lib/catalog/collection-controls';
import {collectionEnabled} from '../../apps/web/lib/catalog/collection-controls-schema';
async function allowed(){
 if(process.env.JSON_STORAGE_DRIVER!=='object')return false;
 const value=await readCollectionControls();
 return collectionEnabled(value,'aleado_japan_feed');
}
allowed().then(ok=>{if(!ok)process.exitCode=2}).catch(()=>{process.exitCode=1});
