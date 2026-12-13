// MIT. With Playwright installed and the project served over HTTP:
// node vector.browser.mjs http://localhost:8000/editor/
import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
const browser=await chromium.launch({headless:true});
const url=process.argv[2]||'http://localhost:8000/editor/';
try{
  for(const width of [1280,390]){
    const page=await browser.newPage({viewport:{width,height:850}});
    page.setDefaultTimeout(10000);
    await page.goto(url);
    await page.locator('#tab-vector').click();
    const root=page.locator('#panel-vector'),command=c=>root.locator('[data-c="'+c+'"]').click();
    const snapshot=()=>page.evaluate(async()=> (await window.JoshEditor.saveProject()).modes.vector);
    const art=root.locator('.ve-board > svg');
    const layers=()=>root.locator('[data-pane="layers"]').click();
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320"><rect fill="#ff0000" width="480" height="320"/><path fill="#0022ff" d="M60 180 C110 35 220 45 330 130 L330 245 L60 245Z"/></svg>';
    await page.locator('#je-media-files').setInputFiles({name:'test.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)});
    await root.locator('[data-pane="layers"]').filter({hasText:'2'}).waitFor();
    await layers();
    const layer=i=>root.locator('.ve-layer[data-row="'+i+'"]');
    await layer(1).locator('button[data-index]').click();
    const name=root.locator('[data-field="name"]');
    await name.fill('Wave');
    await name.press('Tab');
    await layer(0).locator('[data-action="hidden"]').click();
    await layer(0).locator('[data-action="locked"]').click();
    await layer(1).locator('button[data-index]').click();
    await command('down');assert.equal((await snapshot()).layers[0].name,'Wave');
    await command('undo');assert.equal((await snapshot()).layers[1].name,'Wave');
    await command('redo');await command('up');
    const drag=async(id,dx,dy)=>{
      const handle=art.locator('[data-handle="'+id+'"]');
      const b=await handle.boundingBox();
      assert(b,'missing handle: '+id);
      const x=b.x+b.width/2,y=b.y+b.height/2;
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();
    };
    await root.locator('[data-tool="Nodes"]').click();
    await drag('pt:1:0',10,13);
    const edited=await snapshot();
    assert.match(edited.layers[1].attrs.d,/^M60 180 C/);
    assert.doesNotMatch(edited.layers[1].attrs.d,/C110 35/);
    await root.locator('[data-tool="Select"]').click();
    await drag('se',15,10);
    const resized=(await snapshot()).layers[1].attrs.transform;
    assert.match(resized,/^matrix/);
    await drag('rotate',21,10);
    const rotated=await snapshot();
    assert.notEqual(rotated.layers[1].attrs.transform,resized);
    const project=await page.evaluate(()=>window.JoshEditor.saveProject());
    await command('blank');assert.equal((await snapshot()).layers.length,0);
    await page.evaluate(data=>window.JoshEditor.openProject(data),project);
    assert.deepEqual(await snapshot(),rotated);
    assert(rotated.layers[0].locked&&rotated.layers[0].hidden);
    assert.equal(await page.evaluate(()=>{try{window.JoshEditor.apply({index:0,attrs:{opacity:0}});return false}catch{return true}}),true);
    const download=async(key)=>{
      const [file]=await Promise.all([page.waitForEvent('download'),command(key)]);
      const stream=await file.createReadStream(), bytes=[];
      for await(const chunk of stream)bytes.push(chunk);
      return Buffer.concat(bytes);
    };
    const xml=(await download('svg')).toString();
    assert.match(xml,/<path/);assert.doesNotMatch(xml,/<rect|locked|hidden|data-handle|Wave/);
    const png=await download('png');
    assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),480);assert.equal(png.readUInt32BE(20),320);
    const invalid=await page.evaluate(async()=>{try{await window.JoshEditor.importFiles([new File(['<svg viewBox="0 0 20 20"><script>alert(1)</script></svg>'],'bad.svg',{type:'image/svg+xml'})]);return false}catch{return true}});
    assert(invalid);assert.deepEqual(await snapshot(),rotated);
    console.log('PASS: vector tools, layer state, project restore, both exports & rejection at '+width+'px');
    await page.close();
  }
}finally{await browser.close()}
