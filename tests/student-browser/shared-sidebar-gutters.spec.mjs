import {test,expect,sites,login} from '../browser/fixtures.mjs';

const routes=['','lessons','quiz','games','games/arithmetic-quest','achievements','saved','profile','account'];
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
  test.setTimeout(120000);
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
      expect(expanded.width).toBe(width<=1050?224:240);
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
