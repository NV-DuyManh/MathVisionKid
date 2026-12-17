import {test,expect,sites,login} from '../browser/fixtures.mjs';

test('desktop sidebar animates labels and width together without moving navigation icons', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'Desktop sidebar');
  app.realStudent = true;
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'STUDENT');
  const sidebar = page.locator('.student-workspace-sidebar');
  const home = page.getByRole('navigation', { name: 'Điều hướng học sinh' }).getByRole('link', { name: 'Trang chủ' });
  const safety = page.getByRole('link', { name: 'Học vui, an toàn' });
  await expect(safety.getByText('Bảo vệ thông tin cá nhân', { exact: true })).toBeVisible();
  const safetySize = () => safety.evaluate(element => ({ width: element.offsetWidth, height: element.offsetHeight }));
  const expandedSafety = await safetySize();
  expect(expandedSafety.height).toBeGreaterThanOrEqual(44);
  expect(expandedSafety.height).toBeLessThanOrEqual(53);
  expect(expandedSafety.width).toBeLessThan(200);
  const safetyInsets = await safety.evaluate(element => {
    const sidebarBounds = element.closest('aside').getBoundingClientRect();
    const cardBounds = element.getBoundingClientRect();
    return [cardBounds.left - sidebarBounds.left, sidebarBounds.right - cardBounds.right];
  });
  expect(Math.abs(safetyInsets[0] - safetyInsets[1])).toBeLessThanOrEqual(1);
  const label = home.locator('> span:last-child');
  const icon = home.locator('> :first-child');
  const iconX = (await icon.boundingBox()).x;
  await sidebar.evaluate(element => {
    element.addEventListener('transitionrun', event => {
      if (event.target === element && event.propertyName === 'width') element.dataset.widthTransition = 'true';
      if (event.target.matches('nav a > span:last-child') && event.propertyName === 'opacity') element.dataset.labelTransition = 'true';
    });
  });
  const toggle = page.getByRole('button', { name: /^(Thu gọn|Mở rộng) menu$/ });
  await toggle.press('Enter');
  await expect(sidebar).toHaveAttribute('data-width-transition', 'true');
  await expect(sidebar).toHaveAttribute('data-label-transition', 'true');
  await expect.poll(() => sidebar.evaluate(element => element.offsetWidth)).toBe(80);
  await expect(label).toHaveCSS('visibility', 'hidden');
  const collapsedSafety = await safetySize();
  expect(collapsedSafety.width).toBeLessThanOrEqual(53);
  expect(collapsedSafety.height).toBeGreaterThanOrEqual(44);
  expect((await icon.boundingBox()).x).toBeCloseTo(iconX, 0);
  await toggle.press('Enter');
  await expect.poll(() => sidebar.evaluate(element => element.offsetWidth)).toBe(208);
  await expect(label).toHaveCSS('opacity', '1');
  await expect(home).toHaveAccessibleName('Trang chủ');
});

const routes=['','lessons','quiz','games','games/arithmetic-quest','achievements','saved','profile','account'];

test('desktop destinations open at the top after using the sidebar', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'Desktop sidebar');
  app.realStudent = true;
  await page.setViewportSize({ width: 1280, height: 490 });
  await login(page, 'STUDENT');
  const menu = page.getByRole('navigation', { name: 'Điều hướng học sinh', exact: true });
  const activePage = page.locator('[data-testid="student-page-scroll"]:not([inert] *):not([aria-hidden="true"] *)').filter({ visible: true });
  const scrollTop = () => activePage.evaluate(element => element.scrollTop);
  const open = async name => {
    const link = menu.getByRole('link', { name, exact: true });
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(activePage).toHaveCount(1);
  };
  const scrollDown = async () => {
    await expect.poll(() => activePage.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(80);
    await activePage.evaluate(element => { element.scrollTop = 450; });
    await expect.poll(scrollTop).toBeGreaterThan(80);
  };

  await expect(page.getByTestId('home-hero')).toBeVisible();
  await scrollDown();
  await open('Trò chơi');
  await scrollDown();
  await open('Trang chủ');
  await expect.poll(scrollTop).toBe(0);
  await open('Trò chơi');
  await expect.poll(scrollTop).toBe(0);
  for (const name of ['Bài học', 'Thành tích', 'Của em', 'Câu đố']) {
    await open(name);
    await scrollDown();
    await open('Trang chủ');
    await open(name);
    await expect.poll(scrollTop).toBe(0);
  }
});

function geometry(scroll) {
  const inner=scroll.firstElementChild;
  const bounds=inner.getBoundingClientRect();
  const viewport=scroll.getBoundingClientRect();
  const sidebar=document.querySelector('.student-workspace-sidebar');
  const toggle=document.querySelector('.student-workspace-toggle').getBoundingClientRect();
  const search=document.querySelector('.student-workspace-search')?.getBoundingClientRect();
  const right=sidebar.getBoundingClientRect().right;
  const css=getComputedStyle(inner);
  const zoom=viewport.width/scroll.offsetWidth;
  return {
    width:sidebar.offsetWidth,
    left:(bounds.left-right)/zoom+parseFloat(css.paddingLeft),
    right:(viewport.right-bounds.right)/zoom+parseFloat(css.paddingRight)-scroll.clientLeft,
    content:bounds.width/zoom,
    toggleOffset:toggle.left+toggle.width/2-right,
    header:search&&(search.left-right)/zoom,
    overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
  };
}
test('desktop routes keep Home gutters while the desktop sidebar changes width',async({page,app,isMobile})=>{
  test.skip(isMobile,'Desktop sidebar');
  // Seven widths each exercise every route and both sidebar states.
  // This is a functional sweep; individual geometry assertions are unchanged.
  test.setTimeout(300000);
  app.realStudent=true;
  await page.emulateMedia({reducedMotion:'reduce'});
  await login(page,'STUDENT');
  await expect(page.getByText('Tiện ích nhanh',{exact:true})).toBeVisible();
  const toggle=page.getByRole('button',{name:/^(Thu gọn|Mở rộng) menu$/});
  for(const width of [768,1024,1050,1051,1440,1920,2560]){
    await page.setViewportSize({width,height:width===1280?720:900});
    for(const route of routes){
      await page.goto(new URL('/study/'+route,sites.portal.origin).href);
      const scroll=page.getByTestId('student-page-scroll').filter({visible:true});
      await expect(scroll).toHaveCount(1);
      const visiblePage=scroll.first();
      await expect(toggle).toBeVisible();
      if(await toggle.getAttribute('aria-expanded')==='false')await toggle.press('Enter');
      const expanded=await visiblePage.evaluate(geometry);
      await toggle.press('Space');
      await expect(toggle).toHaveAccessibleName('Mở rộng menu');
      const collapsed=await visiblePage.evaluate(geometry);
      for(const measure of [expanded,collapsed]){
        expect(Math.abs(measure.left-24),route+' left '+width).toBeLessThanOrEqual(1);
        expect(Math.abs(measure.right-24),route+' right '+width).toBeLessThanOrEqual(1);
        expect(Math.abs(measure.toggleOffset)).toBeLessThanOrEqual(1);
        expect(measure.overflow).toBeLessThanOrEqual(1);
        if(measure.header!=null)expect(Math.abs(measure.header-24)).toBeLessThanOrEqual(1);
      }
      expect(expanded.width).toBe(208);
      expect(collapsed.width).toBe(80);
      expect(Math.abs(collapsed.content-expanded.content-(expanded.width-collapsed.width))).toBeLessThanOrEqual(2);
    }
  }
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(page.getByRole('navigation',{name:'Điều hướng học sinh'}).getByRole('link',{name:'Của em'})).toHaveAttribute('aria-current','page');
  await page.setViewportSize({width:767,height:900});
  await expect(toggle).toBeHidden();
  await page.setViewportSize({width:768,height:900});
  await expect(toggle).toHaveAccessibleName('Mở rộng menu');
});
