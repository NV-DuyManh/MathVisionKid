import { test, expect, sites, login } from '../browser/fixtures.mjs';

async function prepare(page, app, mobile) {
  app.realStudent = true;
  await page.setViewportSize({ width: mobile ? 900 : 1440, height: mobile ? 500 : 900 });
  await page.addInitScript(() => { HTMLElement.prototype.requestFullscreen = async () => { throw new Error('No fullscreen in browser checks'); }; });
  let remaining = 300000, last = Date.now();
  const active = new Set(), closed = new Set();
  await page.route('**/api/v1/student/app-usage/game-heartbeat', route => {
    const at=Date.now(); if(active.size)remaining=Math.max(0,remaining-at+last);last=at;
    const body=route.request().postDataJSON();
    if(!body.active){active.delete(body.connectionId);if(body.terminal)closed.add(body.connectionId);}
    else if(!closed.has(body.connectionId)&&remaining>0)active.add(body.connectionId);
    return route.fulfill({json:{remainingMillis:remaining,leaseMillis:body.active&&!closed.has(body.connectionId)?Math.min(10000,remaining):0,gameLimitReached:remaining===0}});
  });
  await login(page,'STUDENT');
  await expect(page.getByText('Tiện ích nhanh',{exact:true})).toBeVisible();
}
async function start(page, game) {
  await page.goto(`${sites.portal.origin}/study/games/${game}`);
  if(game==='race-to-finish') { await expect(page.getByTestId('start-race-button')).toContainText('XUẤT PHÁT ĐUA NGAY', {timeout: 20000}); await page.getByTestId('start-race-button').click(); await expect(page.getByTestId('roll-dice-button')).toBeEnabled({timeout:20000}); await page.getByTestId('roll-dice-button').click(); await expect(page.getByTestId('question-countdown')).toBeVisible({timeout:15000}); }
  if(game==='energy-defense') await page.getByTestId('energy-start').click();
  if(game==='planet-rescue'){await page.getByTestId('rescue-mode-medium').click();await page.getByTestId('rescue-start').click();await expect(page.getByTestId('rescue-arena')).toBeVisible();}
  if(game==='block-island'){await page.getByTestId('island-start').click();await page.getByTestId('island-confirm-new').click();}
  if(game==='terrain-racing')await expect(page.getByTestId('supercar-question')).toBeVisible({timeout:18000});
}
async function checkpoint(page, game) {
  return page.evaluate(game=>{const key=Object.keys(localStorage).find(key=>key.includes(`:${game}:`) && key.includes('continuation%3Av1%3A'));return key?JSON.parse(localStorage.getItem(key)):null;},game);
}
const stateKeys={ 'race-to-finish':s=>[s.state.gamePhase,s.state.question,s.state.players], 'terrain-racing':s=>[s.simulation.stage,s.question], 'energy-defense':s=>[s.state.problem,s.state.selected,s.state.hp], 'planet-rescue':s=>[s.state.mode,s.state.index,s.state.a,s.state.b,s.state.score], 'block-island':s=>[s.state.index,s.state.blocks,s.state.material] };
for(const game of Object.keys(stateKeys))test(`${game} saves a paused game and offers continue or new`,async({page,app,isMobile},info)=>{
  test.setTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await prepare(page,app,isMobile);await start(page,game);
  const typed = game === 'race-to-finish' && await page.getByTestId('math-answer-input').isVisible();
  if (typed) await page.getByTestId('math-answer-input').fill('2');
  if (game === 'block-island') await page.getByTestId('island-coach-skip').click();
  if(game==='energy-defense')await page.locator('[data-testid^="energy-crystal-"]').first().click();
  await page.getByRole('button',{name:'Tạm dừng trò chơi',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Trò chơi đã tạm dừng',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Lưu và thoát',exact:true}).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/games`);
  const saved=await checkpoint(page,game);expect(saved?.payload).toBeTruthy();
  await page.goto(`${sites.portal.origin}/study/games/${game}`);
  await expect(page.getByRole('heading',{name:'Em có ván chơi đang dở',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Chơi tiếp',exact:true}).click();
  await expect(page.getByTestId('game-playback-ready')).toBeVisible();
  await expect(page.getByTestId(({ 'race-to-finish':'question-countdown', 'terrain-racing':'supercar-question', 'energy-defense':'energy-console', 'planet-rescue':'rescue-arena', 'block-island':'island-play' })[game])).toBeVisible();
  if (typed) await expect(page.getByTestId('math-answer-input')).toHaveValue('2');
  if (game === 'block-island') {
    expect(saved.payload.guide).toBe(-1);
    await expect(page.getByTestId('island-coach-skip')).toHaveCount(0);
  }
  await page.screenshot({path:info.outputPath('resumed.png')});
  await page.getByRole('button',{name:'Tạm dừng trò chơi',exact:true}).click();
  await page.getByRole('button',{name:'Lưu và thoát',exact:true}).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/games`);
  const resumed=await checkpoint(page,game);expect(stateKeys[game](resumed.payload)).toEqual(stateKeys[game](saved.payload));
  if(game==='terrain-racing')expect(resumed.payload.simulation.time).toBeGreaterThanOrEqual(saved.payload.simulation.time);
  if(game==='race-to-finish')expect(resumed.payload.questionRemaining).toBeLessThanOrEqual(saved.payload.questionRemaining);
  await page.goto(`${sites.portal.origin}/study/games/${game}`);
  await page.getByRole('button',{name:'Chơi mới',exact:true}).click();
  if(game!=='terrain-racing')await expect(page.getByRole('heading',{name:'Em có ván chơi đang dở',exact:true})).toHaveCount(0);
  await info.attach(`${game}-new`,{body:await page.screenshot(),contentType:'image/png'});
  expect(errors).toEqual([]);
});

test('browser background events pause the countdown and keep the mounted game',async({page,app,isMobile})=>{
  test.setTimeout(60000);await prepare(page,app,isMobile);await start(page,'terrain-racing');
  await expect(page.getByTestId('game-time-remaining')).toContainText('04:');
  const original=await page.getByTestId('supercar-question').innerText();
  const mounted=await page.getByTestId('training-player-terrain-racing').elementHandle();
  // Headless Chromium keeps sibling pages visible. Dispatch the browser's blur
  // event explicitly; native AppState is exercised separately in Jest.
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await expect(page.getByRole('heading',{name:'Trò chơi đã tạm dừng',exact:true})).toBeVisible();
  const clock=await page.getByTestId('game-time-remaining').innerText();
  await new Promise(resolve=>setTimeout(resolve,1400));
  expect(await page.getByTestId('game-time-remaining').innerText()).toBe(clock);
  await page.bringToFront();
  await page.getByRole('button',{name:'Tiếp tục chơi',exact:true}).click();
  await expect(page.getByTestId('supercar-question')).toHaveText(original,{useInnerText:true});
  expect(await mounted.evaluate(element=>element.isConnected)).toBe(true);
  await expect(page.getByTestId('supercar-status')).toHaveCount(0);
});

test('a failed save keeps the live game and offers a working save retry',async({page,app,isMobile})=>{
  test.setTimeout(60000);await prepare(page,app,isMobile);await start(page,'terrain-racing');
  await page.evaluate(()=>{window.restoreGameStorage=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.includes('continuation%3A'))throw new DOMException('Storage full','QuotaExceededError');return window.restoreGameStorage.call(this,key,value);};});
  await page.getByRole('button',{name:'Lưu và thoát trò chơi',exact:true}).click();
  await expect(page.getByRole('alert').filter({hasText:'Chưa lưu được ván chơi. Em thử thoát lại để lưu nhé.'})).toBeVisible();
  await expect(page).toHaveURL(/\/study\/games\/terrain-racing$/);
  await page.evaluate(()=>{Storage.prototype.setItem=window.restoreGameStorage;});
  await page.getByRole('button',{name:'Lưu và thoát',exact:true}).click();
  await expect(page).toHaveURL(`${sites.portal.origin}/study/games`);
  expect((await checkpoint(page,'terrain-racing'))?.payload).toBeTruthy();
});

test('Star Race resumes the verified question and its draft, and can start a fresh run',async({page,app,isMobile},info)=>{
  test.setTimeout(60000);await prepare(page,app,isMobile);
  let question=2,correct=2,starts=0,resumes=0;
  await page.route('**/api/v1/student/game-runs**',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/resume'))resumes++;
    else if(url.pathname.endsWith('/answers')){expect(route.request().postDataJSON().answer).toBe(63);question++;correct++;}
    else if(route.request().method()==='POST'){starts++;if(url.searchParams.get('fresh')==='true')question=correct=0;}
    return route.fulfill({json:{id:'55555555-5555-4555-8555-555555555555',question,correct,length:5,completed:false,stars:0,prompt:'36 + 27'}});
  });
  await page.goto(`${sites.portal.origin}/study/games/arithmetic-quest`);await page.getByRole('button',{name:'Bắt đầu đường đua',exact:true}).click();
  await page.getByRole('textbox',{name:'Đáp án',exact:true}).fill('63');
  await page.getByRole('button',{name:'Lưu và thoát trò chơi',exact:true}).click();await expect(page).toHaveURL(`${sites.portal.origin}/study/games`);
  await page.goto(`${sites.portal.origin}/study/games/arithmetic-quest`);await expect(page.getByRole('heading',{name:'Chơi tiếp hành trình?',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Chơi tiếp',exact:true}).click();await expect(page.getByRole('textbox',{name:'Đáp án',exact:true})).toHaveValue('63');expect(resumes).toBe(1);
  await page.getByRole('button',{name:'Gửi đáp án',exact:true}).click();await expect(page.getByTestId('quest-question')).toContainText('Chặng 4/5');
  await info.attach('star-race',{body:await page.screenshot(),contentType:'image/png'});
  await page.getByRole('button',{name:'Lưu và thoát trò chơi',exact:true}).click();await expect(page).toHaveURL(`${sites.portal.origin}/study/games`);
  await page.goto(`${sites.portal.origin}/study/games/arithmetic-quest`);await page.getByRole('button',{name:'Chơi mới',exact:true}).click();await expect(page.getByTestId('quest-question')).toContainText('Chặng 1/5');expect(starts).toBe(2);
});

test('race entry keeps the board visible and toolbar save resumes before the first roll', async ({page, app, isMobile}) => {
  test.setTimeout(90000);
  await prepare(page, app, isMobile);
  const catalog = sites.portal.origin + '/study/games';
  const openRace = () => page.getByTestId('training-card-race-to-finish').getByRole('button').first().click();
  await page.goto(catalog);
  await openRace();
  await expect(page.getByTestId('start-race-button')).toContainText('XUẤT PHÁT ĐUA NGAY', {timeout: 20000});
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  await page.route('**/api/v1/student/app-usage/game-heartbeat', async route => {
    if (route.request().postDataJSON().active) await wait;
    await route.fallback();
  });
  await page.getByTestId('start-race-button').click();
  const roll = page.getByTestId('roll-dice-button');
  await expect(page.getByTestId('camera-world')).toBeVisible();
  try {
    await expect(page.getByTestId('game-playback-blocked')).toBeVisible();
    await expect.soft(page.getByLabel('Đang kiểm tra thời gian chơi')).toBeHidden({timeout: 700});
    await expect(roll).toBeHidden();
  } finally { release(); }
  await expect(roll).toBeEnabled({timeout: 15000});
  await page.getByRole('button', {name: 'Lưu và thoát trò chơi', exact: true}).click();
  await expect(page).toHaveURL(catalog);
  const saved = await checkpoint(page, 'race-to-finish');
  expect(saved.payload.state.gamePhase).toBe('ready_to_roll');
  await openRace();
  await page.getByRole('button', {name: 'Chơi tiếp', exact: true}).click();
  await expect(roll).toBeEnabled({timeout: 15000});
  await roll.click();
  await expect(page.getByTestId('question-countdown')).toBeVisible({timeout: 15000});
  await page.getByRole('button', {name: 'Lưu và thoát trò chơi', exact: true}).click();
  await expect(page).toHaveURL(catalog);
  const next = await checkpoint(page, 'race-to-finish');
  expect(next.payload.state.startedAt).toBe(saved.payload.state.startedAt);
  expect(next.payload.state.question).toBeTruthy();
});
