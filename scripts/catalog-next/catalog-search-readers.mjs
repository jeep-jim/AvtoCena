// The two readers are siblings. The published data plan still pins all
// source and pricing inputs. Only the observed app may use this extra SHA.
export const CATALOG_SEARCH_RUNTIME='0b4841bcc6ce0642f4617a3fd075040e8cf48b30';
export function catalogReaders(choices){
 return choices.at(-2)==='6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
  &&choices.at(-1)==='f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'
  ?[...choices,CATALOG_SEARCH_RUNTIME]:choices;
}
