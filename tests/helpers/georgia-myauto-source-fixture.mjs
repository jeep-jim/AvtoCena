// Synthetic values in the observed public schema; no real vehicle or seller.
export const myAutoRow=(overrides={})=>({car_id:71352619,man_name:'Toyota',model_name:'Example',car_model:'Example trim',
  prod_year:2015,price_usd:12000,price_value:32000,currency_id:1,car_run_km:12000,engine_volume:2000,hp:0,
  photo:'1/2/3/4/5',pic_number:2,photo_ver:1,fuel_type_id:2,gear_type_id:2,category_id:1,for_rent:false,vehicle_type:0,...overrides});
export function myAutoJson({page=1,total=2,perPage=1,rows,version='1.9.26'}={}){
  return JSON.stringify({statusCode:1,statusMessage:'statusSuccess',data:{items:rows??[myAutoRow({car_id:71352618+page})],
    meta:{total,per_page:perPage,current_page:page,last_page:Math.max(1,Math.ceil(total/perPage))}},versioning:{app_data_version:version}});
}
