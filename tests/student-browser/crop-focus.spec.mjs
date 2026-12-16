import { test, expect, sites, login } from '../browser/fixtures.mjs';

async function picture(page, width, height, rotated) {
  const base64 = await page.evaluate(({width,height,rotated}) => {
    const canvas=document.createElement('canvas'); canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#f33';ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#0d7';const region=rotated?[.42,.06,.52,.5]:[.44,.42,.5,.52];
    ctx.fillRect(region[0]*width,region[1]*height,region[2]*width,region[3]*height);
    ctx.fillStyle='#003b2c';ctx.font='bold 32px sans-serif';
    ctx.fillText('24 + 18 = 42', (rotated ? .51 : .58)*width, (rotated ? .28 : .62)*height);
    return canvas.toDataURL('image/png').split(',')[1];
  },{width,height,rotated});
  return {name:`crop-${width}x${height}.png`,mimeType:'image/png',buffer:Buffer.from(base64,'base64')};
}

async function drag(page,touch,selector,point) {
  const handle = await page.getByLabel(selector,{exact:true}).boundingBox();
  const x=handle.x+handle.width/2,y=handle.y+handle.height/2;
  if(touch){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=8;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(point.x-x)*i/8,y:y+(point.y-y)*i/8}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  } else {
    await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(point.x,point.y,{steps:8}); await page.mouse.up();
  }
}

for (const [width,height,rotate] of [[800,600,false],[660,920,false],[2160,3000,true]]) {
 test(`refits ${width}×${height}${rotate?' / rotated':''} without changing uploaded crop pixels`,async({page,app},testInfo)=>{
   const touch=testInfo.project.name==='mobile';
   app.realStudent=true;
   await login(page,'STUDENT');
   await expect(page.getByText('Tiện ích nhanh',{exact:true})).toBeVisible();
   const upload=await picture(page,width,height,rotate);
   await page.goto(`${sites.portal.origin}/study/camera?mode=MATH_TUTOR`);
   const chooser=page.waitForEvent('filechooser');
   await page.getByRole('button',{name:'Chọn ảnh từ thư viện',exact:true}).click();
   await (await chooser).setFiles(upload);
   await page.getByRole('checkbox',{name:'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh'}).click();
   await page.getByRole('button',{name:'Tiếp tục xem lại',exact:true}).click();
   const photo=page.getByLabel('Ảnh bài tập đang căn chỉnh');
   await expect(photo).toBeVisible();
   if(rotate) await page.getByRole('button',{name:'Xoay ảnh 90 độ'}).click();
   const before=await photo.boundingBox();
   const towards=async(x,y)=>{const b=await photo.boundingBox();return{x:b.x+b.width*x,y:b.y+b.height*y};};
   await page.screenshot({path:testInfo.outputPath('01-before.png')});
   await page.evaluate(expected => {
     window.__mvkCropRefitMs = null;
     document.addEventListener('pointerup', () => {
       const start = performance.now();
       const frame = () => {
         const image = document.querySelector('[aria-label="Ảnh bài tập đang căn chỉnh"]');
         if (image?.getBoundingClientRect().width > expected * 1.15) {
           window.__mvkCropRefitMs = performance.now() - start;
         } else if (performance.now() - start < 1500) requestAnimationFrame(frame);
       };
       requestAnimationFrame(frame);
     }, {once:true,capture:true});
   },before.width);
   await drag(page,touch,'Kéo góc trên trái',await towards(.51,.49));
   await expect.poll(async()=> (await photo.boundingBox()).width).toBeGreaterThan(before.width*1.15);
   await expect.poll(async()=>await page.evaluate(()=>window.__mvkCropRefitMs),{intervals:[16,30,60]}).not.toBeNull();
   const pointerReleaseToRefitMs = await page.evaluate(()=>window.__mvkCropRefitMs);
   await drag(page,touch,'Kéo góc dưới phải',await towards(.87,.86));
   // Zooming out preserves the selection while making a later expansion possible.
   await page.getByRole('button',{name:'Thu nhỏ, giữ vùng cắt'}).click();
   await expect.poll(async()=>Math.abs((await photo.boundingBox()).width-before.width)).toBeLessThan(2);
   await drag(page,touch,'Kéo góc dưới phải',await towards(.91,.90));
   await drag(page,touch,'Kéo góc dưới phải',await towards(.87,.86));
   await page.screenshot({path:testInfo.outputPath('02-after-refit.png')});
   await page.getByRole('button',{name:'Thu nhỏ, giữ vùng cắt'}).click();
   await expect.poll(async()=>Math.abs((await photo.boundingBox()).width-before.width)).toBeLessThan(2);
   const edge=await page.getByLabel('Kéo góc trên trái',{exact:true}).boundingBox();
   const expectedX=before.x+before.width*.51;
   const expectedY=before.y+before.height*.49;
   expect(Math.abs(edge.x+edge.width/2-expectedX),'first handle x in original view').toBeLessThan(touch?7:5);
   expect(Math.abs(edge.y+edge.height/2-expectedY),'first handle y in original view').toBeLessThan(touch?7:5);
   const sent=page.waitForRequest(r=>r.url().endsWith('/api/v1/student/tutor/inspect')&&r.method()==='POST');
   await page.route('**/api/v1/student/tutor/inspect',r=>r.fulfill({json:{kind:'PROBLEM',problemText:'Tính 24 + 18',problemNeedsReview:false,lines:[],needsProblem:false}}));
   await page.route('**/api/v1/student/tutor/lesson/prepare', r => r.fulfill({ json: { phase: 'ready' } }));
   const startExport=Date.now();
   await page.getByRole('button',{name:'Xác nhận cắt ảnh'}).click();
   const request=await sent;
   console.log(JSON.stringify({viewport:testInfo.project.name,width,height,rotate,pointerReleaseToRefitMs,exportToInspectRequestMs:Date.now()-startExport}));
   const bytes=request.postDataBuffer();
   const sep=Buffer.from('\r\n\r\n');
   const file=bytes.subarray(bytes.indexOf(sep)+sep.length,bytes.lastIndexOf(Buffer.from('\r\n--'),bytes.indexOf(Buffer.from('name="privacyConfirmed"'))));
   expect(file.length).toBeGreaterThan(50);
   const actual=await page.evaluate(async data=>{
     const image=new Image();image.src='data:image/jpeg;base64,'+data;await image.decode();
     const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
     const c=canvas.getContext('2d');c.drawImage(image,0,0);
     return {w:canvas.width,h:canvas.height,colors:[[.05,.05],[.95,.05],[.05,.95],[.95,.95]].map(([x,y])=>Array.from(c.getImageData(x*canvas.width,y*canvas.height,1,1).data).slice(0,3))};
   },file.toString('base64'));
   expect(actual.w).toBeGreaterThan(100);
   expect(actual.w).toBeLessThan((rotate?height:width)*.50);
   expect(actual.h).toBeLessThan((rotate?width:height)*.54);
   for(const [r,g,b] of actual.colors) expect(g-r).toBeGreaterThan(90);
 });
}

test('resizes the same bottom grip in both directions without resetting the crop', async ({page,app}, testInfo)=>{
  app.realStudent=true;
  await login(page,'STUDENT');
  await expect(page.getByText('Tiện ích nhanh',{exact:true})).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/camera?mode=MATH_TUTOR`);
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Chọn ảnh từ thư viện',exact:true}).click();
  await (await chooser).setFiles(await picture(page,800,600,false));
  await page.getByRole('checkbox',{name:'Tôi đã kiểm tra và che thông tin riêng tư trong ảnh'}).click();
  await page.getByRole('button',{name:'Tiếp tục xem lại',exact:true}).click();
  const photo=page.getByLabel('Ảnh bài tập đang căn chỉnh');
  const grip=page.getByLabel('Kéo cạnh dưới',{exact:true});
  await expect(photo).toBeVisible();
  await expect(page.getByRole('button',{name:'Dùng toàn ảnh'})).toHaveCount(0);
  await grip.scrollIntoViewIfNeeded();
  // Do not click another control between drags. That would clear Chrome's selection.
  for(const fraction of [.75,.89,.66,.82]){
    const frame=await photo.boundingBox();
    await drag(page,testInfo.project.name==='mobile','Kéo cạnh dưới',{
      x:frame.x+frame.width/2,y:frame.y+frame.height*fraction,
    });
    await expect(grip).toHaveCSS('outline-style','none');
    await expect.poll(async()=>{
      const box=await grip.boundingBox(), image=await photo.boundingBox();
      return Math.abs((box.y+box.height/2-image.y)/image.height-fraction);
    }).toBeLessThan(.025);
  }
});

test('missing crop input opens recovery without submitting an image', async ({page,app})=>{
  app.realStudent=true;
  await login(page,'STUDENT');
  await expect(page.getByText('Tiện ích nhanh',{exact:true})).toBeVisible();
  await page.goto(`${sites.portal.origin}/study/crop`);
  const recovery=page.getByRole('alertdialog',{name:'Chưa mở được ảnh để cắt'});
  await expect(recovery).toBeVisible();
  await expect(recovery.getByRole('button',{name:'Chọn lại ảnh',exact:true})).toBeVisible();
  expect(app.requests.some(r=>r.path==='/student/tutor/inspect')).toBe(false);
});
