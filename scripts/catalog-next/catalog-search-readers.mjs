import {contract, compatible} from './web-readers.mjs';
// The two readers are siblings. The published data plan still pins all
// source and pricing inputs. Only the observed app may use this extra SHA.
export const CATALOG_SEARCH_RUNTIME='0b4841bcc6ce0642f4617a3fd075040e8cf48b30';
export function catalogReaders(choices){
 return choices.at(-2)==='6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
  &&choices.at(-1)==='f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296'
  ?[...choices,CATALOG_SEARCH_RUNTIME]:choices;
}

// The live web process may read these unchanged generation formats. Never
// substitute its SHA for a pricing checkout or persist a fictional process ID.
export const aleadoReaders=Object.freeze(['2259a5debec4f98f6ffed3de4dd280fef00c5f84','52c997ecc419047720ae0b8c162ff9cbc25ac67e','b363b879d448b8c4498c4890cba324fdb3f9b61b','6803798325288437d32528a270b2e59447167043','f2ba9c563fa06ca87eddafa22bddc31ae7d3dd27','0debcf853fd69fefdec39ebf44119ea0d46aebd2','ebe5cac0c347427ee1d412d07f1ba3f2c4aa2e25','57c99d70b295b7ffbc48c7538fe6d80022f4bb98','d42c030372026089c2e6a7340abf07444a718c0b','72f9fed03f38821986f5b1d23c452a219c3504d5','81fa8745ad6dfe54a2e2b3423669a3afe911bd77','8b06e19f168bf4d869b00de9a28a9173d54a16bf','87390daea4d7a6bdc7c67db791bcdfdf783b0d97','3c4f712ead60d0b62789a7cb9ba4f9ff4f33adfc','aeac41c5a617c3c48217f7a9032628754070774f']);
export function acceptsWebReader(choices,sha){
 return choices.includes(sha)||(choices.at(-1)===CATALOG_SEARCH_RUNTIME&&choices.length>1&&aleadoReaders.includes(sha));
}

// Opt in only from market cycles that independently validate the full chain.
export const CHINA_INVOICE_WEB_RUNTIME='ece80d7832ce36461d229fd60c7016eb18a77031';
export const SAFARI_WEB_RUNTIME='491eebd917b45a9beb5cde6694d7b4f870fc30ea';
export const CHINA_PRICE_WEB_RUNTIME='e0f7abc5a31cc38c9f2c2dfe99f57e3648ab77e3';
const AGE_FILTER_HELP_WEB_RUNTIME='58b9f63171b221e52104981a0bb839db1f784260';
const MESSENGER_PREVIEW_WEB_RUNTIME='cc34bda98c52cc922a8ac9f48625d53c34655fd8';
const MESSENGER_PREVIEW_FOLLOWUP_WEB_RUNTIME='758a17a9032348772ae8b12b82efb301177f2769';
const MESSENGER_PREVIEW_CARD_LAYOUT_WEB_RUNTIME='36a04a9611c4389a112ba30e25991dcf8e37acbf';
const MESSENGER_PREVIEW_ANONYMOUS_WEB_RUNTIME='a96c7914679b4256b33f5b3474be6b85bf2cbea3';
const SHARE_COPY_PANELS_WEB_RUNTIME='61c95691298392332cf16987bd7a3d09f3595689';
const DEALER_USD_SPOT_WEB_RUNTIME='f9b2af5f42fe98c222592dcd06eec601e203e534';
const CHINA_VTB_HISTORY_WEB_RUNTIME='eef58928b89550c8a9e935441e91538d3191971f';
const CITY_LINKS_WEB_RUNTIME='583fe72e081b42f4358b4c6a2e95bac7f0b5ac11';
const DEALER_FILTER_WEB_RUNTIME='1cf2a3d8b9c5a7c3c285d18ed8a03a71000274b1';
const ZVW30_WEB_RUNTIME='d082325924a10f159f6aae3a3c0c58ef813e5d6c';
const CONFIRMED_FUEL_WEB_RUNTIME='318a46d56d2589db8210427aa581473da73370a5';
const MODEL_FAMILY_FILTER_WEB_RUNTIME='b074442b85a9a7efcd00d7d21daf8617d810e58d';
export function acceptsInvoiceWebReader(choices,sha){
 return acceptsWebReader(choices,sha)||(choices.length>1&&choices.at(-1)===CATALOG_SEARCH_RUNTIME
   &&[CHINA_INVOICE_WEB_RUNTIME,CHINA_PRICE_WEB_RUNTIME,SAFARI_WEB_RUNTIME,
      AGE_FILTER_HELP_WEB_RUNTIME,MESSENGER_PREVIEW_WEB_RUNTIME,MESSENGER_PREVIEW_FOLLOWUP_WEB_RUNTIME,
      MESSENGER_PREVIEW_CARD_LAYOUT_WEB_RUNTIME,MESSENGER_PREVIEW_ANONYMOUS_WEB_RUNTIME,
      SHARE_COPY_PANELS_WEB_RUNTIME,DEALER_USD_SPOT_WEB_RUNTIME,CHINA_VTB_HISTORY_WEB_RUNTIME,
      CITY_LINKS_WEB_RUNTIME,DEALER_FILTER_WEB_RUNTIME,MODEL_FAMILY_FILTER_WEB_RUNTIME,CONFIRMED_FUEL_WEB_RUNTIME,ZVW30_WEB_RUNTIME,contract,...compatible].includes(sha));
}
