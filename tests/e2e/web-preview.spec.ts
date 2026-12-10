import { test, expect } from '@playwright/test';
const headers = {Authorization:'Bearer publish-test'};
function wave() { const b=Buffer.alloc(44+16000); b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(16000,40); return b; }
test('publish, sandbox, audio, versions and revoke',async({page,request,context})=>{
 const audio=wave().toString('base64');
 const html=`<!doctype html><button id="play">Play</button><audio id="audio" src="data:audio/wav;base64,${audio}"></audio><script>
 let storageBlocked=false,cookieBlocked=false,fetchBlocked=false;
 try{localStorage.getItem('x')}catch{storageBlocked=true}
 try{document.cookie}catch{cookieBlocked=true}
 fetch('/api/v1/projects').catch(()=>fetchBlocked=true);
 document.querySelector('button').onclick=()=>document.querySelector('audio').play();
 </script>`;
 const publish=async(content:string,url='/api/v1/web-previews')=>request.post(url,{headers,multipart:{metadata:JSON.stringify({title:'Audio demo'}),file:{name:'demo.html',mimeType:'text/html',buffer:Buffer.from(content)}}});
 expect((await request.post('/api/v1/web-previews',{headers:{Authorization:'Bearer screenshot-token'}})).status()).toBe(403);
 const response=await publish(html);expect(response.status()).toBe(201);const result=await response.json();
 await context.addCookies([{name:'main-secret',value:'secret',url:'http://127.0.0.1:4088'}]);
 await page.goto(result.previewUrl); const frame=page.frameLocator('iframe'); await frame.locator('#play').click();
 await expect.poll(()=>frame.locator('#audio').evaluate((a:HTMLAudioElement)=>a.currentTime)).toBeGreaterThan(0);
 const child=page.frames()[1]!;
 expect(await child.evaluate('storageBlocked && cookieBlocked && fetchBlocked')).toBe(true);
 expect(await child.evaluate(async()=>{try{await fetch('https://example.com');return false}catch{return true}})).toBe(true);
 const direct=await request.get(child.url());expect(direct.headers()['content-security-policy']).toContain('sandbox allow-scripts;');
 expect(direct.headers()['content-security-policy']).not.toContain('allow-same-origin');
 await child.evaluate(async()=>{const a=document.querySelector('audio')!;const bytes=Uint8Array.from(atob(a.src.split(',')[1]!),c=>c.charCodeAt(0));a.src=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));await a.play()});
 await expect.poll(()=>frame.locator('#audio').evaluate((a:HTMLAudioElement)=>a.currentTime)).toBeGreaterThan(0);
 const oldUrl=child.url();expect((await publish('<h1>Version two</h1>',`/api/v1/web-previews/${result.id}/versions`)).status()).toBe(201);
 await page.reload();await expect(page.frameLocator('iframe').locator('h1')).toHaveText('Version two');expect((await request.get(oldUrl)).status()).toBe(200);
 expect((await request.delete(`/api/v1/web-previews/${result.id}`,{headers})).status()).toBe(204);
 expect((await request.get(result.previewUrl)).status()).toBe(404);expect((await request.get(oldUrl)).status()).toBe(404);
});

test('ZIP validation, media Range and resource allowlist',async({page,request})=>{
 const {readFile}=await import('node:fs/promises');
 const upload=async(name:string)=>request.post('/api/v1/web-previews',{headers,multipart:{metadata:'{"title":"ZIP demo"}',file:{name,mimeType:'application/zip',buffer:await readFile(`tests/e2e/fixtures/${name}`)}}});
 expect((await upload('traversal.zip')).status()).toBe(400);
 expect((await upload('symlink.zip')).status()).toBe(400);
 expect((await upload('bomb.zip')).status()).toBe(413);
 const res=await upload('media.zip');expect(res.status()).toBe(201);const result=await res.json();
 const media=`/preview/${result.id}/v/1/audio.wav`;
 const range=await request.get(media,{headers:{Range:'bytes=100-199'}});expect(range.status()).toBe(206);expect(range.headers()['content-type']).toBe('audio/wav');expect((await range.body()).length).toBe(100);
 expect((await request.get(media,{headers:{Range:'bytes=999999-'}})).status()).toBe(416);
 let cdn=false,fonts=false,blocked=false;
 await page.route('https://cdnjs.cloudflare.com/**',async route=>{cdn=true;await route.fulfill({contentType:'application/javascript',body:'window.cdnLoaded=true;'})});
 await page.route('https://fonts.googleapis.com/**',async route=>{fonts=true;await route.fulfill({contentType:'text/css',body:'body{color:rgb(1,2,3)}'})});
 await page.route('https://blocked.example/**',async route=>{blocked=true;await route.fulfill({body:''})});
 await page.goto(result.previewUrl);await expect.poll(()=>cdn&&fonts).toBe(true);
 const frame=page.frames()[1]!;
 expect(await frame.evaluate('window.cdnLoaded')).toBe(true);
 await frame.evaluate(async()=>{const a=document.querySelector('audio')!;await a.play();a.currentTime=5});
 await expect.poll(()=>frame.locator('audio').evaluate((a:HTMLAudioElement)=>a.currentTime)).toBeGreaterThanOrEqual(5);
 expect(blocked).toBe(false);
 await request.delete(`/api/v1/web-previews/${result.id}`,{headers});
});

test('deployed preview smoke',async({page})=>{
 test.skip(!process.env.VERIFY_PREVIEW_SMOKE_URL,'Set VERIFY_PREVIEW_SMOKE_URL for deployed smoke');
 await page.goto(process.env.VERIFY_PREVIEW_SMOKE_URL!);
 const frame=page.frameLocator('iframe');await frame.locator('button').click();
 await expect(frame.locator('button')).toContainText('交互正常');
 const content=page.frames()[1]!;
 expect(await content.evaluate(()=>{try{document.cookie;return false}catch{return true}})).toBe(true);
});

test('20 MiB upload boundary',async({request})=>{
 const send=async(size:number)=>request.post('/api/v1/web-previews',{headers,multipart:{metadata:'{"title":"Limit"}',file:{name:'limit.html',mimeType:'text/html',buffer:Buffer.alloc(size,32)}}});
 const ok=await send(20*1024*1024);expect(ok.status()).toBe(201);
 expect((await send(20*1024*1024+1)).status()).toBe(413);
 await request.delete(`/api/v1/web-previews/${(await ok.json()).id}`,{headers});
});
