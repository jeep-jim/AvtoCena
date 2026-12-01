import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {japanSanctionsDescription} from '../apps/web/lib/catalog/japan-sanctions-display';
import {assessJapanExportRestriction, JAPAN_EXPORT_RULE_URL} from '../apps/web/lib/catalog/japan-export-restriction';
import {japanMildHybridReference, japanMildHybridReferenceNotes} from '../apps/web/lib/catalog/japan-sanctions-reference';

test('shown Japan displacement triggers review without requiring or inventing horsepower', () => {
  const offer = Object.freeze({market:'japan',engineCc:2000});
  assert.equal(assessJapanExportRestriction(offer as any), undefined);
  assert.match(japanSanctionsDescription(offer), /свыше 1 900 см³/);
  assert.match(japanSanctionsDescription(offer), /проверить/);
  assert.deepEqual(offer, {market:'japan',engineCc:2000});
  assert.equal(assessJapanExportRestriction(offer as any), undefined, 'a visual review notice does not promote the accepted assessment');
  for (const engineCc of [0, undefined, NaN, Infinity, 1899, 1900, 10001]) assert.equal(japanSanctionsDescription({market:'japan',engineCc}), '');
  assert.equal(japanSanctionsDescription({market:'japan',engineCc:1901}).length > 0, true);
  assert.equal(japanSanctionsDescription({market:'korea',engineCc:2000}), '');
  assert.equal(japanSanctionsDescription({market:'japan',vehicleCategory:'N1',engineCc:2000}), '');
});

test('hybrid and electric notices survive absent displacement, subtype and horsepower', () => {
  for (const fuel of ['hybrid','hev','phev','mhev','electric','bev']) {
    assert.ok(japanSanctionsDescription({market:'japan',fuel}), fuel);
  }
  for (const powertrainKind of ['electric','series_hybrid','other_hybrid']) {
    assert.ok(japanSanctionsDescription({market:'japan',powertrainKind}), powertrainKind);
  }
  assert.equal(japanSanctionsDescription({market:'japan'}), '');
});

test('reference body codes do not clear a restriction or mutate an offer', () => {
  const restriction = Object.freeze({status:'restricted',reason:'hybrid',ruleVersion:'jp-2023-08-09',ruleUrl:JAPAN_EXPORT_RULE_URL});
  const offer = Object.freeze({market:'japan',fuel:'hybrid',chassisCode:'3AA-GYDLA',japanExportRestriction:restriction});
  assert.match(japanSanctionsDescription(offer as any), /гибридная силовая установка/);
  assert.equal(offer.japanExportRestriction, restriction);
  assert.equal(japanMildHybridReference.length,36);
  assert.equal(new Set(japanMildHybridReference.map(row=>row.brand)).size,8);
  assert.equal(japanMildHybridReference.reduce((sum,row)=>sum+row.bodyCodes.length,0),75);
  assert.ok(japanMildHybridReference.some(row=>row.brand==='MAZDA'&&row.model==='FLAIR'&&row.bodyCodes.includes('MM53S')));
  assert.ok(japanMildHybridReference.some(row=>row.model==='GOLV VARIANT'&&row.bodyCodes.includes('3AA-CDDLAV')));
  assert.ok(japanMildHybridReferenceNotes.some(note=>note.includes('PB05A')));
});

const renderedPrices = () => JSON.parse(execFileSync(process.execPath,['--import','tsx','-e',`
 const React=require('react');globalThis.React=React;
 const {renderToStaticMarkup}=require('react-dom/server');
 const {SellerPrice}=require('./apps/web/components/catalog/SellerPrice');
 const {AuctionCardPrice}=require('./apps/web/components/catalog/AuctionCardPrice');
 const {JapanSanctionsGuide}=require('./apps/web/components/catalog/JapanSanctionsGuide');
 const base={id:'fixture-japan',market:'japan',engineCc:2000,auctionGrade:'4',sellerPriceRub:997209,totalRub:1719682,auctionDate:'2026-11-30',fuel:'petrol',offerType:'auction',sourceId:'fixture'};
 const render=(component,offer,extra={})=>renderToStaticMarkup(React.createElement(component,{offer,label:'2024 г.',panel:false,...extra}));
 const results={};
 for(const [name,component] of [['seller',SellerPrice],['calculated',AuctionCardPrice]]) {
  results[name]={sanctioned:render(component,base),ordinary:render(component,{...base,engineCc:1500}),hybrid:render(component,{...base,engineCc:660,fuel:'hybrid'}),electric:render(component,{...base,engineCc:undefined,fuel:'electric'}),list:render(component,base,{showSaleDate:true}),withoutGrade:render(component,{...base,auctionGrade:undefined})};
 }
 results.hiddenBadges=render(SellerPrice,base,{hideJapanBadges:true});
 results.detail=renderToStaticMarkup(React.createElement(JapanSanctionsGuide,{description:'Описание ограничения',variant:'detail'}));
 console.log(JSON.stringify(results));
`],{encoding:'utf8',env:{...process.env,TSX_TSCONFIG_PATH:'apps/web/tsconfig.json'}}));

test('seller and calculated cards show one actionable sanction badge in place of sold text', () => {
  const results=renderedPrices();
  for (const name of ['seller','calculated']) {
    for (const kind of ['sanctioned','hybrid','electric','list','withoutGrade']) {
      const html=results[name][kind];
      assert.doesNotMatch(html,/Лот продан/,`${name}/${kind}`);
      assert.equal((html.match(/data-japan-sanctions-trigger="badge"/g)||[]).length,1,`${name}/${kind}`);
      assert.match(html,/aria-haspopup="dialog"/);
      assert.match(html,/2024 г\./);
      if(kind!=='withoutGrade')assert.match(html,/Оценка 4/);
    }
    assert.match(results[name].ordinary,/Лот продан/);
    assert.doesNotMatch(results[name].ordinary,/data-japan-sanctions-trigger/);
  }
  assert.match(results.seller.sanctioned,/997\s209/);
  assert.match(results.calculated.sanctioned,/1\s719\s682/);
  assert.match(results.hiddenBadges,/Лот продан/,'hiding the badge preserves the independent normal label');
  assert.doesNotMatch(results.hiddenBadges,/data-japan-sanctions-trigger/);
  assert.match(results.detail,/data-japan-sanctions-trigger="detail"/);
  assert.match(results.detail,/Условия и исключения/);
  assert.doesNotMatch(results.detail,/Описание ограничения|<table|role="dialog"/,'the explanation and table mount only when opened');
});

test('detail removes the extra power paragraph while preserving the real parameter editor', () => {
  const page=fs.readFileSync('apps/web/app/(public)/cars/offer/[id]/page.tsx','utf8');
  const parameters=fs.readFileSync('apps/web/components/catalog/InlineOfferParameters.tsx','utf8');
  assert.doesNotMatch(page,/data-japan-supplier-power|data-japan-power-unknown|japanSupplierPowerLabel/);
  assert.match(page,/initial=\{preparedCity.initialDraft\}/);
  assert.match(page,/draft: offerParameterDraft\(offer,raw\)/);
  assert.match(parameters,/<OfferParameterEditors/);
  assert.match(parameters,/<JapanSanctionsGuide description=\{exportWarning\} variant="detail"/);
});
