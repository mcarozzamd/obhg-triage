const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs');
const path=require('path');

const src=fs.readFileSync(path.join(__dirname,'../js/ld-board.js'),'utf8');
const m=src.match(/function normalizeGa\(raw\) \{[\s\S]*?\n\}/);
assert.ok(m,'normalizeGa is defined in ld-board.js');
const normalizeGa=new Function(m[0]+'\nreturn normalizeGa;')();

test('normalizeGa converts weeks.days 0-6 in the 4-44 week range to NwNd',()=>{
  const ok={
    '40.1':'40w1d','40.3':'40w3d','EGA40.1':'40w1d','EGA 40.3':'40w3d','ega 36.2':'36w2d',
    '36.2':'36w2d','39.6':'39w6d','24.0':'24w0d','41.0':'41w0d','42.6':'42w6d',
    '4.0':'4w0d','44.6':'44w6d','GA 39.2':'39w2d','ega: 28.4':'28w4d'
  };
  for(const [raw,exp] of Object.entries(ok)) assert.equal(normalizeGa(raw),exp,raw);
  for(const d of [0,1,2,3,4,5,6]) assert.equal(normalizeGa('39.'+d),'39w'+d+'d','day '+d);
});

test('normalizeGa rejects invalid days .7-.9 and weeks outside 4-44',()=>{
  for(const raw of ['40.7','40.8','40.9','EGA 38.7','ega40.8','24.9','42.7','3.2','45.0','40.10']) {
    assert.equal(normalizeGa(raw),'',raw);
  }
});

test('normalizeGa still accepts 39w2d, 39 weeks, 39+2, and GA 38',()=>{
  assert.equal(normalizeGa('39w2d'),'39w2d');
  assert.equal(normalizeGa('40w4d'),'40w4d');
  assert.equal(normalizeGa('39 weeks 2 days'),'39w2d');
  assert.equal(normalizeGa('31 wks'),'31w');
  assert.equal(normalizeGa('39+5'),'39w5d');
  assert.equal(normalizeGa('GA 38'),'38w');
  assert.equal(normalizeGa(''), '');
});
