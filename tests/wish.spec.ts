import { expect, test } from '@playwright/test'

const origin = 'http://127.0.0.1:5173'
const gift = () => ({
  name:'Minh', wish:'Chúc bạn một mùa Giáng sinh bình an.',
  style:1, requestId:crypto.randomUUID(), guestKey:crypto.randomUUID()
})

test('mobile visitor can send a wish and share the tree when the 3D model fails', async ({page}) => {
  await page.route('**/media/fir.glb',route=>route.abort())
  await page.setViewportSize({width:390,height:844})
  await page.goto('/cay/giang-sinh')
  await expect(page.getByRole('heading',{level:1})).toBeVisible()
  await page.getByRole('button',{name:'Gửi lời chúc'}).click()
  await page.getByLabel('Tên của bạn').fill('Minh')
  await page.getByLabel('Lời chúc',{exact:true}).fill('Giáng sinh an lành!')
  await page.getByRole('button',{name:'Chọn quà'}).click()
  await page.getByRole('radio',{name:'Vàng ánh kim'}).check()
  await page.getByRole('button',{name:'Gửi quà'}).click()
  await expect(page.getByRole('heading',{name:'Đã gửi lời chúc'})).toBeVisible()
  await page.getByRole('button',{name:'Về cây điều ước'}).click()
  await page.getByRole('button',{name:'Chia sẻ cây'}).click()
  await expect(page.getByRole('img',{name:'Mã QR dẫn đến cây điều ước'})).toBeVisible()
  await expect(page.getByLabel('Liên kết')).toHaveValue(origin + '/cay/giang-sinh')
})

test('desktop preview respects reduced motion and can be replayed', async ({page}) => {
  await page.setViewportSize({width:1440,height:900})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await page.getByRole('button',{name:'Xem thử mở quà'}).click()
  await expect(page.getByText('Lời chúc xem thử',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Xem lại hiệu ứng'}).click()
  await expect(page.getByText('Lời chúc xem thử',{exact:true})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('API gates private content by server time, tree, and secret', async ({request}) => {
  const data = gift()
  const headers = {Origin:origin}
  const sealed = '/api/trees/giang-sinh/gifts'
  const open = '/api/trees/da-mo/gifts'
  const responses = await Promise.all([request.post(sealed,{data,headers}),request.post(sealed,{data,headers})])
  expect(responses.map(response => response.status())).toEqual([201,201])
  const first = await responses[0].json()
  expect(await responses[1].json()).toEqual(first)
  expect(Object.keys(first)).toEqual(['id'])
  expect((await request.get('/api/trees/giang-sinh')).headers()['cache-control']).toBe('no-store')
  const reveal = (path:string,id:string,guestKey:string) => request.post(path + '/' + id + '/reveal',{data:{guestKey},headers})
  expect((await reveal(sealed,first.id,data.guestKey)).status()).toBe(404)
  const opened = await request.post(open,{data,headers})
  expect(opened.status()).toBe(201)
  const {id} = await opened.json()
  expect((await reveal(open,id,crypto.randomUUID())).status()).toBe(404)
  expect((await reveal(sealed,id,data.guestKey)).status()).toBe(404)
  expect(await (await reveal(open,id,data.guestKey)).json()).toEqual({wish:data.wish,sender:data.name})
  expect((await request.post(open,{data,headers:{Origin:'https://example.com'}})).status()).toBe(403)
})

test('captures the desktop and mobile visual slice', async ({page}) => {
  test.skip(process.env.WISHTREE_SCREENSHOTS !== '1', 'Run when refreshing review screenshots')
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const [name,width,height] of [['desktop',1440,900],['mobile',390,844]] as const) {
    await page.setViewportSize({width,height})
    await page.goto('/')
    await expect(page.getByRole('heading',{level:1})).toBeVisible()
    await expect(page.locator('.app')).toHaveAttribute('data-live-scene','true',{timeout:20000})
    expect(await page.locator('body').evaluate(el => el.scrollWidth)).toBe(width)
    await page.screenshot({path:'docs/screenshots/' + name + '.jpg', fullPage:true, quality:88})
  }
  await page.getByRole('button',{name:'Xem thử mở quà'}).click()
  await expect(page.getByRole('img',{name:'Hộp quà nhung mở ra trong ánh vàng'})).toBeVisible()
  await page.screenshot({path:'docs/screenshots/reveal-mobile.jpg', fullPage:true, quality:88})
})

test('accounts, campaign tenant access and one-time return claims', async ({playwright,request}) => {
  const user = await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}})
  const brand = await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}})
  const username = 'u_' + crypto.randomUUID().slice(0,8)
  const password = 'test-password-2026'
  try {
    const created = await user.post('/api/account/register',{data:{username,password,displayName:'Minh'}})
    expect(created.status()).toBe(200)
    const {slug,recoveryCode} = await created.json()
    expect(recoveryCode).toMatch(/^[a-f0-9]{64}$/)
    expect((await (await user.get('/api/account/me')).json()).slug).toBe(slug)
    const brandAccount = await brand.post('/api/account/register',{
      data:{username:username+'_brand',password,displayName:'Thương hiệu thử'}
    })
    expect(brandAccount.status()).toBe(200)
    const campaign = await brand.post('/api/campaigns',{data:{title:'Mùa tuyết',returnWish:'Cảm ơn bạn!',opensAt:'2027-12-01T12:00:00Z'}})
    expect(campaign.status()).toBe(201)
    const {slug:campaignSlug} = await campaign.json()
    const data = gift()
    const sent = await request.post('/api/trees/'+campaignSlug+'/gifts',{data,headers:{Origin:origin}})
    expect(sent.status()).toBe(201)
    const {id,returnGift} = await sent.json()
    expect(returnGift).toBe(true)
    expect((await user.get('/api/trees/'+campaignSlug+'/inbox')).status()).toBe(404)
    const inbox = await (await brand.get('/api/trees/'+campaignSlug+'/inbox')).json()
    expect(inbox).toEqual({open:false,gifts:[{id,style:1}]})
    expect(await (await user.get('/api/campaigns')).json()).toEqual([])
    const hidePath = '/api/trees/'+campaignSlug+'/gifts/'+id+'/hide'
    expect((await user.post(hidePath)).status()).toBe(404)
    expect((await brand.post(hidePath)).status()).toBe(200)
    expect((await (await brand.get('/api/trees/'+campaignSlug+'/inbox')).json()).gifts).toEqual([])
    const claims = await Promise.all([
      user.post('/api/claims',{data:{id,guestKey:data.guestKey}}),
      user.post('/api/claims',{data:{id,guestKey:data.guestKey}})
    ])
    expect(claims.map(response=>response.status()).sort()).toEqual([201,409])
    expect((await (await user.get('/api/trees/'+slug+'/inbox')).json()).gifts).toHaveLength(1)
    const reset = {username,recoveryCode,password:'new-testing-password-2026'}
    expect((await user.post('/api/account/recover',{data:reset})).status()).toBe(200)
    expect((await user.get('/api/account/me')).status()).toBe(401)
    expect((await user.post('/api/account/recover',{data:reset})).status()).toBe(403)
    expect((await user.post('/api/account/login',{data:{username,password}})).status()).toBe(403)
    expect((await user.post('/api/account/login',{data:{username,password:reset.password}})).status()).toBe(200)
  } finally {
    await user.dispose()
    await brand.dispose()
  }
})

test('creates and opens a personal tree from the mobile account dialog',async ({page})=>{
  await page.setViewportSize({width:360,height:800})
  await page.goto('/')
  await page.getByRole('button',{name:'Cây của tôi',exact:true}).click()
  await page.getByRole('button',{name:'Tạo tài khoản'}).click()
  const username = 'mobile_' + crypto.randomUUID().slice(0,8)
  await page.getByLabel('Tên đăng nhập',{exact:true}).fill(username)
  await page.getByLabel('Tên hiển thị').fill('An')
  await page.getByLabel('Mật khẩu',{exact:true}).fill('test-password-2026')
  await page.getByRole('button',{name:'Tạo cây cá nhân'}).click()
  await expect(page.getByLabel('Mã khôi phục')).toHaveValue(/^[a-f0-9]{64}$/)
  await page.getByRole('link',{name:'Mở cây của tôi'}).click()
  await expect(page).toHaveURL(new RegExp('/cay/ca-nhan-' + username + '$'))
  await expect(page.getByText('Cây Giáng sinh của An')).toBeVisible()
  await page.getByRole('button',{name:'Quà của tôi'}).click()
  await expect(page.getByText('Chưa có hộp quà nào.')).toBeVisible()
})
