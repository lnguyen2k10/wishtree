import { expect, test, type APIRequest, type APIRequestContext } from '@playwright/test'

const origin = 'http://127.0.0.1:5173'
const gift = () => ({
  name:'Minh', wish:'Chúc bạn một mùa Giáng sinh bình an.',
  style:1, requestId:crypto.randomUUID(), guestKey:crypto.randomUUID()
})

async function publishCampaign(owner:APIRequestContext,requests:APIRequest,slug:string){
  const admin=await requests.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}})
  try{
    expect((await admin.post('/api/account/login',{data:{username:'review_admin',password:'fixture-review-password'}})).ok()).toBeTruthy()
    const path='/api/campaigns/'+slug+'/publication'
    expect((await owner.post(path,{data:{action:'submit'}})).ok()).toBeTruthy()
    expect((await admin.post(path,{data:{action:'approve'}})).ok()).toBeTruthy()
    expect((await owner.post(path,{data:{action:'schedule',startsAt:new Date(Date.now()-1000).toISOString()}})).ok()).toBeTruthy()
  }finally{await admin.dispose()}
}

test('mobile visitor can send a wish and share the tree when the 3D model fails', async ({page}) => {
  await page.route('**/media/fir.glb',route=>route.abort())
  await page.setViewportSize({width:390,height:844})
  await page.goto('/cay/giang-sinh')
  await expect(page.getByRole('heading',{level:1})).toBeVisible()
  await expect(page.locator('.app')).toHaveAttribute('data-anchor-count','1000')
  await expect(page.getByRole('button',{name:'Bật cảnh 3D'})).toBeVisible()
  await page.getByRole('button',{name:'Gửi lời chúc'}).click()
  await page.getByLabel('Tên của bạn').fill('Minh')
  await page.getByLabel('Lời chúc',{exact:true}).fill('Giáng sinh an lành!')
  await page.getByRole('button',{name:'Chọn quà'}).click()
  await page.getByRole('radio',{name:'Vàng ánh kim'}).check()
  await expect(page.locator('.wrapping-preview')).toHaveAttribute('data-wrap','1')
  await page.getByRole('button',{name:'Gửi quà'}).click()
  await expect(page.getByRole('heading',{name:'Đã gửi lời chúc'})).toBeVisible()
  await expect(page.locator('.tree-parcels [data-wrap="1"]').first()).toBeVisible()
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
  expect(Object.keys(first)).toEqual(['id','slot'])
  expect(first.slot).toEqual(expect.any(Number))
  const markers=await (await request.get('/api/trees/giang-sinh/scene')).json()
  expect(markers.gifts).toContainEqual({s:first.slot,v:data.style})
  expect(JSON.stringify(markers)).not.toContain(data.wish)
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
    await expect(page.locator('.app')).toHaveAttribute('data-anchor-count','1000',{timeout:20000})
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
    await publishCampaign(brand,playwright.request,campaignSlug)
    const data = gift()
    const sent = await request.post('/api/trees/'+campaignSlug+'/gifts',{data,headers:{Origin:origin}})
    expect(sent.status()).toBe(201)
    const {id,returnGift,guestTree} = await sent.json()
    expect(returnGift).toBe(true)
    expect((await request.get('/api/trees/'+guestTree)).status()).toBe(404)
    const proof={data:{guestKey:data.guestKey},headers:{Origin:origin}}
    const temporary=await request.post('/api/guest-trees/'+guestTree+'/read',proof)
    expect(temporary.status()).toBe(200)
    expect((await temporary.json()).sceneGifts).toEqual([{s:0,v:1}])
    expect((await request.post('/api/guest-trees/'+guestTree+'/open',proof)).status()).toBe(404)
    expect((await user.get('/api/trees/'+campaignSlug+'/inbox')).status()).toBe(404)
    const inbox = await (await brand.get('/api/trees/'+campaignSlug+'/inbox')).json()
    expect(inbox).toMatchObject({open:false,gifts:[{id,style:1,openedAt:null}]})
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
    expect((await request.post('/api/guest-trees/'+guestTree+'/read',proof)).status()).toBe(404)
    const reset = {username,recoveryCode,password:'new-testing-password-2026'}
    const recovered=await user.post('/api/account/recover',{data:reset})
    expect(recovered.status()).toBe(200)
    expect((await recovered.json()).recoveryCode).toMatch(/^[a-f0-9]{64}$/)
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
  await page.getByRole('button',{name:'Chọn Wonderland'}).click()
  const username = 'mobile_' + crypto.randomUUID().slice(0,8)
  await page.getByLabel('Tên đăng nhập',{exact:true}).fill(username)
  await page.getByLabel('Tên hiển thị').fill('An')
  const password=page.getByLabel('Mật khẩu',{exact:true})
  await password.fill('test-password-2026')
  await page.getByRole('button',{name:'Hiện mật khẩu'}).click()
  await expect(password).toHaveAttribute('type','text')
  await page.getByRole('button',{name:'Ẩn mật khẩu'}).click()
  await page.getByRole('button',{name:'Tạo cây cá nhân'}).click()
  await expect(page.getByLabel('Mã khôi phục',{exact:true})).toHaveValue(/^[a-f0-9]{64}$/)
  const enter=page.getByRole('button',{name:'Mở cây của tôi'})
  await expect(enter).toBeDisabled()
  await page.getByLabel('Tôi đã lưu mã khôi phục').check()
  await enter.click()
  await expect(page).toHaveURL(new RegExp('/cay/ca-nhan-' + username + '$'))
  await expect(page.getByText('Cây Giáng sinh của An')).toBeVisible()
  await page.getByRole('button',{name:'Quà của tôi'}).click()
  await expect(page.getByText('Chưa có hộp quà nào.')).toBeVisible()
})

test('owner settings persist and only the owner can change them',async ({playwright,request})=>{
  const owner=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}})
  try{
    const registered=await owner.post('/api/account/register',{
      data:{username:'decor_'+crypto.randomUUID().slice(0,8),displayName:'An',password:'testing-tree-secret-123'}
    })
    expect(registered.status()).toBe(200)
    const {slug}=await registered.json()
    const settings={title:'Cây của An',theme:'tet',opensAt:'2027-02-05T17:00:00Z',backdrop:'lodge',garland:'rainbow',music:'celebration'}
    expect((await request.post('/api/trees/'+slug+'/settings',{data:settings,headers:{Origin:origin}})).status()).toBe(404)
    expect((await owner.post('/api/trees/'+slug+'/settings',{data:settings})).status()).toBe(200)
    expect(await (await request.get('/api/trees/'+slug)).json()).toMatchObject({
      title:'Cây của An',ownerName:'An',theme:'tet',backdrop:'lodge',garland:'rainbow',music:'celebration',ownsTree:false
    })
  }finally{await owner.dispose()}
})

test('store QR attributes visits and wishes to the correct campaign',async ({playwright,request})=>{
  const owner=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{Origin:origin}})
  try{
    await owner.post('/api/account/register',{
      data:{username:'shop_'+crypto.randomUUID().slice(0,8),displayName:'Chủ cửa hàng',password:'testing-tree-secret-123'}
    })
    const config={title:'Cây cửa hàng',returnWish:'Hẹn gặp lại!',opensAt:'2027-02-05T17:00:00Z',theme:'tet',brandColor:'#cc9933',brandName:'Cửa hàng An',terms:'Một quà mỗi lượt.'}
    const campaign=await owner.post('/api/campaigns',{data:config})
    expect(campaign.status()).toBe(201)
    const {slug}=await campaign.json()
    await publishCampaign(owner,playwright.request,slug)
    const loc=await owner.post('/api/campaigns/'+slug+'/locations',{data:{label:'Chi nhánh 1'}})
    expect(loc.status()).toBe(201)
    const {id}=await loc.json()
    const headers={Origin:origin}
    expect((await request.post('/api/campaigns/'+slug+'/visit',{data:{location:id},headers})).status()).toBe(204)
    const optedIn={...gift(),location:id,contactEmail:'guest@example.test'}
    expect((await request.post('/api/trees/'+slug+'/gifts',{data:optedIn,headers})).status()).toBe(400)
    const stored=await request.post('/api/trees/'+slug+'/gifts',{data:{...optedIn,contactConsent:true},headers})
    expect(stored.status()).toBe(201)
    const saved=await stored.json()
    const contacts='/api/campaigns/'+slug+'/contacts'
    expect((await request.get(contacts)).status()).toBe(404)
    expect((await (await owner.get(contacts)).json()).contacts).toMatchObject([{id:saved.id,email:optedIn.contactEmail}])
    expect((await request.post(contacts+'/revoke',{data:{id:saved.id,guestKey:optedIn.guestKey},headers})).status()).toBe(200)
    expect((await (await owner.get(contacts)).json()).contacts).toEqual([])
    expect(await (await owner.get('/api/campaigns/'+slug+'/locations')).json()).toEqual({
      slug,locations:[{id,label:'Chi nhánh 1',visits:1,gifts:1}]
    })
    const reportPath='/api/campaigns/'+slug+'/report'
    expect((await request.get(reportPath)).status()).toBe(404)
    expect(await (await owner.get(reportPath)).json()).toEqual({
      slug,qrVisits:1,qrSent:1,rows:[{id,label:'Chi nhánh 1',visits:1,sent:1,claimed:0,opened:0,allocated:0,redeemed:0}]
    })
    expect((await owner.post('/api/campaigns',{data:{...config,slug,title:'Cây chi nhánh',opensAt:'2028-01-01T00:00:00Z'}})).status()).toBe(404)
    const renamed=await (await request.get('/api/trees/'+slug)).json()
    expect(renamed.title).toBe(config.title)
    expect(Date.parse(renamed.opensAt)).toBe(Date.parse(config.opensAt))
  }finally{await owner.dispose()}
})

test('voucher stock is allocated and redeemed once across concurrent requests',async ({playwright,request})=>{
  const headers={Origin:origin}
  const [brand,first,second]=await Promise.all(Array.from({length:3},()=>playwright.request.newContext({baseURL:origin,extraHTTPHeaders:headers})))
  try{
    for(const participant of [brand,first,second]){
      expect((await participant.post('/api/account/register',{
        data:{username:'vr_'+crypto.randomUUID().slice(0,8),displayName:'Kiểm thử',password:'testing-tree-secret-123'}
      })).status()).toBe(200)
    }
    const campaign=await brand.post('/api/campaigns',{
      data:{title:'Kho kiểm thử',returnWish:'Cảm ơn bạn!',terms:'Mỗi tài khoản một lượt.',opensAt:new Date(Date.now()+4400).toISOString()}
    })
    expect(campaign.status()).toBe(201)
    const {slug}=await campaign.json()
    await publishCampaign(brand,playwright.request,slug)
    const merchant='/api/campaigns/'+slug+'/vouchers'
    expect((await brand.post(merchant+'/stock',{data:{codes:['TEST_VOUCHER_1'],label:'Quà kiểm thử'}})).status()).toBe(201)
    expect((await brand.post(merchant+'/draw-config',{data:{mode:'draw',odds:10000}})).status()).toBe(200)
    expect((await brand.post(merchant+'/enable',{data:{enabled:true}})).status()).toBe(200)
    expect((await brand.post(merchant+'/draw-config',{data:{mode:'draw',odds:2000}})).status()).toBe(409)
    const claimPaths=await Promise.all([first,second].map(async user=>{
      const data=gift()
      const issued=await request.post('/api/trees/'+slug+'/gifts',{data,headers})
      expect(issued.status()).toBe(201)
      const {id}=await issued.json()
      const claimed=await user.post('/api/claims',{data:{id,guestKey:data.guestKey}})
      expect(claimed.status()).toBe(201)
      const received=await claimed.json()
      const profile=await (await user.get('/api/account/me')).json()
      const voucherPath='/api/vouchers/'+received.id+'/open'
      expect(await (await user.post(voucherPath)).json()).toEqual({voucher:null})
      return {user,voucherPath,revealPath:'/api/trees/'+profile.slug+'/gifts/'+received.id+'/reveal'}
    }))
    await expect.poll(async()=>{
      const response=await claimPaths[0].user.post(claimPaths[0].revealPath,{data:{}})
      return response.status()
    },{timeout:10000}).toBe(200)
    expect((await second.post(claimPaths[1].revealPath,{data:{}})).status()).toBe(200)
    const campaignCard=await (await first.post(claimPaths[0].revealPath+'?scene=1',{data:{}})).json()
    expect(campaignCard.source).toBe('Kho kiểm thử')
    const allocations=await Promise.all(claimPaths.map(async ({user,voucherPath})=>
      (await user.post(voucherPath)).json()
    ))
    expect(allocations.filter(result=>result.voucher?.code==='TEST_VOUCHER_1' && result.voucher.mode==='draw')).toHaveLength(1)
    const winner=claimPaths[allocations.findIndex(result=>result.voucher)]
    expect((await (await winner.user.post(winner.voucherPath)).json()).voucher.code).toBe('TEST_VOUCHER_1')
    expect((await first.post(merchant+'/redeem',{data:{code:'TEST_VOUCHER_1'}})).status()).toBe(404)
    const redeemed=await Promise.all([0,1].map(()=>brand.post(merchant+'/redeem',{data:{code:'TEST_VOUCHER_1'}})))
    expect(redeemed.map(response=>response.status()).sort()).toEqual([200,409])
    expect((await (await winner.user.post(winner.voucherPath)).json()).voucher.redeemed).toBe(true)
    expect((await (await brand.get('/api/campaigns/'+slug+'/report')).json()).rows).toEqual([
      {id:null,label:'Không qua QR',visits:null,sent:2,claimed:2,opened:2,allocated:1,redeemed:1}
    ])
  }finally{await Promise.all([brand,first,second].map(context=>context.dispose()))}
})

test('only the personal tree owner can send a single reply to a linked guest',async ({playwright,request})=>{
  const headers={Origin:origin}
  const [owner,sender]=await Promise.all([0,1].map(()=>playwright.request.newContext({baseURL:origin,extraHTTPHeaders:headers})))
  try{
    const profile=async (user:typeof owner,displayName:string)=>{
      const created=await user.post('/api/account/register',{data:{
        username:'reply_'+crypto.randomUUID().slice(0,8),displayName,password:'testing-tree-secret-123'
      }})
      expect(created.status()).toBe(200)
      return (await created.json()).slug as string
    }
    const tree=await profile(owner,'Chủ cây')
    const data=gift()
    const received=await request.post('/api/trees/'+tree+'/gifts',{headers,data})
    expect(received.status()).toBe(201)
    const {id,slot}=await received.json()
    const recipient=await profile(sender,'Người gửi')
    const giftPath='/api/trees/'+tree+'/gifts/'+id
    expect((await sender.post(giftPath+'/link-sender',{data:{guestKey:data.guestKey}})).status()).toBe(200)
    expect((await sender.post(giftPath+'/reveal',{data:{guestKey:data.guestKey}})).status()).toBe(404)
    const reply={wish:'Cảm ơn bạn đã gửi quà!',style:2}
    expect((await owner.post(giftPath+'/reply',{data:reply})).status()).toBe(409)
    expect((await owner.post('/api/trees/'+tree+'/settings',{data:{title:'Cây của chủ nhà',theme:'tet',opensAt:new Date(Date.now()-800).toISOString()}})).status()).toBe(200)
    const privateBranch='/api/trees/'+tree+'/inbox?slot='+slot
    expect((await sender.get(privateBranch)).status()).toBe(404)
    expect((await (await owner.get(privateBranch)).json()).gifts).toEqual([expect.objectContaining({id})])
    const opened=await owner.post(giftPath+'/reveal?scene=1',{data:{}})
    expect(await opened.json()).toMatchObject({wish:data.wish,canReply:true,slot,style:data.style})
    expect((await sender.post(giftPath+'/reply',{data:reply})).status()).toBe(409)
    const results=await Promise.all([0,1].map(()=>owner.post(giftPath+'/reply',{data:reply})))
    expect(results.map(result=>result.status()).sort()).toEqual([201,409])
    const inbox=await (await sender.get('/api/trees/'+recipient+'/inbox')).json()
    expect(inbox.gifts).toHaveLength(1)
    expect(inbox.gifts[0].style).toBe(2)
    expect(JSON.stringify(inbox)).not.toContain(reply.wish)
    const scene=await (await sender.get('/api/trees/'+recipient+'/scene')).json()
    expect(scene.gifts).toEqual([{s:0,v:2}])
  }finally{await Promise.all([owner,sender].map(user=>user.dispose()))}
})

test('a guest sends to a real personal tree and the owner opens the same gift after reload',async ({page,request})=>{
  await page.route('**/media/fir.glb',route=>route.abort())
  await page.emulateMedia({reducedMotion:'reduce'})
  const headers={Origin:origin}
  const owner=await page.request.post('/api/account/register',{headers,data:{
    username:'live_'+crypto.randomUUID().slice(0,8),displayName:'Chủ Wonderland',password:'testing-tree-secret-123'
  }})
  expect(owner.status()).toBe(200)
  const {slug}=await owner.json()
  const tree='/cay/'+slug
  const visitor=await request.post('/api/trees/'+slug+'/gifts',{headers,data:{
    ...gift(),style:2,wish:'Chúc chủ Wonderland một mùa lễ bình an.'
  }})
  expect(visitor.status()).toBe(201)
  const {slot}=await visitor.json()
  const published=await (await request.get('/api/trees/'+slug+'/scene')).json()
  expect(published.gifts).toContainEqual({s:slot,v:2})
  expect((await request.get('/api/trees/'+slug+'/inbox?slot='+slot)).status()).toBe(404)

  await page.goto(tree)
  await expect(page.getByText('Chủ cây · Chủ Wonderland')).toBeVisible()
  await page.getByRole('button',{name:'Quà của tôi'}).click()
  await expect(page.getByRole('button',{name:/Quà 1 · Xanh thông/})).toBeDisabled()
  const status=page.getByRole('combobox',{name:'Trạng thái quà'})
  await status.selectOption('ready')
  await expect(page.getByText('Chưa có hộp quà nào.')).toBeVisible()
  await status.selectOption('locked')
  await expect(page.getByRole('button',{name:/Quà 1 · Xanh thông/})).toBeDisabled()
  const settings=await page.request.post('/api/trees/'+slug+'/settings',{headers,data:{
    title:'Wonderland của tôi',theme:'christmas',opensAt:new Date(Date.now()-1000).toISOString(),
    backdrop:'lodge',garland:'rainbow',music:'celebration'
  }})
  expect(settings.status()).toBe(200)
  await page.reload()
  await expect(page.getByRole('heading',{name:'Wonderland của tôi'})).toBeVisible()
  await expect(page.locator('.app')).toHaveAttribute('data-backdrop','lodge')
  await page.getByRole('button',{name:'Quà của tôi'}).click()
  await page.getByRole('button',{name:/Quà 1 · Xanh thông/}).click()
  await expect(page.getByText('Chúc chủ Wonderland một mùa lễ bình an.')).toBeVisible()
  await page.reload()
  await page.getByRole('button',{name:'Quà của tôi'}).click()
  await status.selectOption('opened')
  await expect(page.getByRole('button',{name:/Quà 1 · Xanh thông · Đã mở/})).toBeVisible()
})

test('owners publish and remove a tree background visible in a separate browser',async ({page,browser,request})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  const headers={Origin:origin}
  const registration=await page.request.post('/api/account/register',{headers,data:{
    username:'photo_'+crypto.randomUUID().slice(0,8),displayName:'Minh',password:'testing-tree-secret-123'
  }})
  expect(registration.status()).toBe(200)
  const {slug}=await registration.json()
  const api='/api/trees/'+slug
  const metadata=await (await request.get(api)).json()
  expect(metadata).toMatchObject({size:'medium',backgroundVersion:null})
  await page.goto('/cay/'+slug+'?trangtri=1')
  await page.getByRole('button',{name:'Lớn',exact:true}).click()
  const jpeg=await page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=16
    canvas.height=16
    const context=canvas.getContext('2d')!
    context.fillStyle='#c9a075'
    context.fillRect(0,0,16,16)
    return canvas.toDataURL('image/jpeg')
  })
  const settings={title:metadata.title,theme:metadata.theme,opensAt:metadata.opensAt}
  expect((await request.post(api+'/settings',{headers,data:{...settings,size:'small',photo:jpeg}})).status()).toBe(404)
  expect((await page.request.post(api+'/settings',{headers,data:{...settings,photo:'data:image/jpeg;base64,aGVsbG8='}})).status()).toBe(400)
  await page.getByLabel('Ảnh nền riêng').setInputFiles({name:'house.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg.split(',')[1],'base64')})
  await expect(page.locator('.tree-own-background')).toHaveAttribute('src',/^data:image\/jpeg/)
  const saved=page.waitForResponse(response=>response.url().endsWith(api+'/settings') && response.request().method()==='POST')
  await page.getByRole('button',{name:'Lưu cây',exact:true}).click()
  expect((await saved).status()).toBe(200)
  const design=await (await request.get(api)).json()
  expect(design).toMatchObject({size:'large',backgroundVersion:expect.any(String)})
  expect(JSON.stringify(design)).not.toContain('base64')
  const photoUrl=api+'/background?v='+design.backgroundVersion
  const image=await request.get(photoUrl)
  expect(image.status()).toBe(200)
  expect(image.headers()['content-type']).toBe('image/jpeg')
  expect(image.headers()['cache-control']).toBe('no-store')
  expect((await image.body()).subarray(0,3)).toEqual(Buffer.from([255,216,255]))

  const guest=await browser.newContext({reducedMotion:'reduce'})
  try{
    const visitor=await guest.newPage()
    await visitor.goto(origin+'/cay/'+slug)
    await expect(visitor.locator('.tree-own-background')).toHaveAttribute('src',photoUrl)
    await expect(visitor.locator('.app')).toHaveCSS('--live-tree-scale','1.08')
    await expect(visitor.getByRole('button',{name:'Trang trí cây'})).toHaveCount(0)
  }finally{await guest.close()}

  // Clients using the previous settings payload preserve the existing image and size.
  expect((await page.request.post(api+'/settings',{headers,data:settings})).status()).toBe(200)
  expect((await (await request.get(api)).json()).backgroundVersion).toBe(design.backgroundVersion)
  await page.reload()
  await page.getByRole('button',{name:'Gỡ ảnh nền'}).click()
  await page.getByRole('button',{name:'Lưu cây',exact:true}).click()
  await expect(page.locator('.tree-own-background')).toHaveCount(0)
  await expect.poll(async()=> (await request.get(photoUrl)).status()).toBe(404)
})

test('server-backed anonymous wishes support six wraps and 500 characters',async ({page,request})=>{
  await page.route('**/media/fir.glb',route=>route.abort())
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/cay/da-mo')
  await page.getByRole('button',{name:'Gửi lời chúc'}).click()
  await page.getByLabel('Gửi ẩn danh').check()
  await expect(page.getByLabel('Tên của bạn')).toBeDisabled()
  const message='🎄'.repeat(500)
  await page.getByRole('textbox',{name:'Lời chúc',exact:true}).fill(message)
  await page.getByText('Kèm thiệp ảnh hoặc nhạc',{exact:true}).click()
  await page.getByRole('combobox',{name:'Thiệp ảnh'}).selectOption('forest')
  await page.getByRole('combobox',{name:'Nhạc kèm thiệp'}).selectOption('celebration')
  await page.getByRole('button',{name:'Chọn quà'}).click()
  await expect(page.getByRole('radio')).toHaveCount(6)
  await page.getByRole('radio',{name:'Pearl'}).check()
  await page.getByRole('button',{name:'Gửi quà',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Đã gửi lời chúc'})).toBeVisible()
  await page.getByRole('button',{name:'Về cây điều ước'}).click()
  await page.getByRole('button',{name:'Mở quà',exact:true}).click()
  await expect(page.getByText('Từ Ẩn danh')).toBeVisible()
  const card=page.getByRole('article',{name:'Thiệp lời chúc'})
  await expect(card.getByRole('img',{name:'Rừng Giáng sinh'})).toBeVisible()
  await expect(card.getByText(/Nguồn · Gửi trực tiếp/)).toBeVisible()
  const music=card.getByRole('button',{name:/Nghe nhạc kèm thiệp/})
  await music.click()
  await expect(card.getByRole('button',{name:/Dừng nhạc kèm thiệp/})).toHaveAttribute('aria-pressed','true')
  await card.getByRole('button',{name:/Dừng nhạc kèm thiệp/}).click()
  await expect(page.getByText(message,{exact:true})).toBeVisible()
  const bad={...gift(),wish:'x'.repeat(501),style:5,anonymous:true}
  expect((await request.post('/api/trees/da-mo/gifts',{headers:{Origin:origin},data:bad})).status()).toBe(400)
  const markers=await (await request.get('/api/trees/da-mo/scene')).json()
  expect(markers.gifts).toContainEqual(expect.objectContaining({v:4}))
  expect(JSON.stringify(markers)).not.toContain('Ẩn danh')
})

test('campaign owners can download a store QR as PDF',async ({page})=>{
  const headers={Origin:origin}
  const owner=await page.request.post('/api/account/register',{headers,data:{
    username:'qrpdf_'+crypto.randomUUID().slice(0,8),displayName:'Minh',password:'testing-tree-secret-123'
  }})
  expect(owner.ok()).toBeTruthy()
  const campaign=await page.request.post('/api/campaigns',{headers,data:{
    title:'Cây thử QR PDF',returnWish:'Chúc Giáng sinh vui vẻ!',opensAt:new Date(Date.now()+86_400_000).toISOString()
  }})
  expect(campaign.status()).toBe(201)
  const {slug}=await campaign.json()
  expect((await page.request.post('/api/campaigns/'+slug+'/locations',{headers,data:{label:'Quầy một'}})).ok()).toBeTruthy()
  await page.goto('/')
  await page.getByRole('button',{name:'Cây công ty'}).click()
  await page.getByRole('combobox',{name:'Chiến dịch',exact:true}).selectOption(slug)
  await page.getByRole('button',{name:'Điểm bán',exact:true}).click()
  await page.getByRole('button',{name:'QR Quầy một'}).click()
  await expect(page.getByRole('link',{name:'Tải QR PNG'})).toHaveAttribute('download','wishtree-qr.png')
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:'Tải QR PDF'}).click()
  expect((await download).suggestedFilename()).toBe('wishtree-qr.pdf')
  await page.getByRole('button',{name:'Báo cáo',exact:true}).click()
  await expect(page.getByRole('rowheader',{name:'Quầy một'})).toBeVisible()
  const exportReport=page.waitForEvent('download')
  await page.getByRole('button',{name:'Tải báo cáo CSV'}).click()
  expect((await exportReport).suggestedFilename()).toBe('wishtree-'+slug+'-bao-cao.csv')
})

test('the server starts a tree ceremony once and the owner can replay it',async ({page,request})=>{
  await page.route('**/media/fir.glb',route=>route.abort())
  const headers={Origin:origin}
  const registered=await page.request.post('/api/account/register',{headers,data:{
    username:'ceremony_'+crypto.randomUUID().slice(0,8),displayName:'Minh',password:'testing-tree-secret-123'
  }})
  expect(registered.ok()).toBeTruthy()
  const {slug}=await registered.json()
  const api='/api/trees/'+slug
  const send=await request.post(api+'/gifts',{headers,data:gift()})
  expect(send.status()).toBe(201)
  const start=(replay=false)=>page.request.post(api+'/ceremony',{headers,data:{replay}})
  expect(await (await start()).json()).toEqual({state:'locked'})
  expect((await request.post(api+'/ceremony',{headers,data:{replay:false}})).status()).toBe(404)
  expect((await page.request.post(api+'/settings',{headers,data:{
    title:'Cây lễ khai mở',theme:'christmas',opensAt:new Date(Date.now()-1000).toISOString()
  }})).ok()).toBeTruthy()
  const attempts=await Promise.all([start(),start()])
  const outcomes=await Promise.all(attempts.map(response=>response.json()))
  expect(outcomes.map(result=>result.state).sort()).toEqual(['play','seen'])
  expect(await (await start()).json()).toEqual({state:'seen'})

  await page.goto('/cay/'+slug)
  await page.getByRole('button',{name:'Mở quà',exact:true}).click()
  await expect(page.getByRole('dialog',{name:'Quà trên cây của tôi'})).toBeVisible()
  await expect(page.getByRole('button',{name:/Quà 1/})).toBeVisible()
  await page.getByRole('button',{name:'Đóng'}).click()

  await page.clock.install()
  const replay=page.getByRole('button',{name:'Xem lại lễ khai mở'})
  await replay.click()
  const skip=page.getByRole('button',{name:'Bỏ qua hiệu ứng'})
  await expect(skip).toBeVisible()
  await page.clock.fastForward(16100)
  await expect(page.getByRole('dialog',{name:'Quà trên cây của tôi'})).toBeVisible()
  await page.getByRole('button',{name:'Đóng'}).click()
  await replay.click()
  await skip.click()
  await expect(page.getByRole('dialog',{name:'Quà trên cây của tôi'})).toBeVisible()
})

test('campaign review, scheduling and pause gate real gift submissions',async ({page,browser,request})=>{
  const headers={Origin:origin}
  expect((await page.request.post('/api/account/register',{headers,data:{
    username:'publish_'+crypto.randomUUID().slice(0,8),displayName:'Chủ chiến dịch',password:'testing-tree-secret-123'
  }})).ok()).toBeTruthy()
  const title='Đợt duyệt '+crypto.randomUUID().slice(0,6)
  const campaign=await page.request.post('/api/campaigns',{headers,data:{
    title,returnWish:'Hẹn gặp lại!',opensAt:new Date(Date.now()+86_400_000).toISOString()
  }})
  expect(campaign.status()).toBe(201)
  const {slug}=await campaign.json()
  const tree='/api/trees/'+slug
  const path='/api/campaigns/'+slug+'/publication'
  const send=(data=gift())=>request.post(tree+'/gifts',{headers,data})
  expect((await request.get(tree)).status()).toBe(404)
  expect((await send()).status()).toBe(409)
  expect((await page.request.post(path,{headers,data:{action:'approve'}})).status()).toBe(404)

  await page.goto('/')
  await page.getByRole('button',{name:'Cây công ty'}).click()
  await page.getByRole('combobox',{name:'Chiến dịch',exact:true}).selectOption(slug)
  await page.getByRole('button',{name:'Gửi duyệt'}).click()
  await expect(page.getByText('Chờ duyệt',{exact:true})).toBeVisible()

  const admin=await browser.newContext()
  try{
    expect((await admin.request.post(origin+'/api/account/login',{headers,data:{
      username:'review_admin',password:'fixture-review-password'
    }})).ok()).toBeTruthy()
    const panel=await admin.newPage()
    await panel.goto(origin+'/admin/campaigns')
    const card=panel.locator('article').filter({has:panel.getByRole('heading',{name:title})})
    await card.getByRole('button',{name:'Duyệt chiến dịch'}).click()
    await expect(card.getByText(/^Đã duyệt · Mở quà/)).toBeVisible()
    expect((await send()).status()).toBe(409)
    await page.reload()
    await page.getByRole('button',{name:'Cây công ty'}).click()
    await page.getByRole('combobox',{name:'Chiến dịch',exact:true}).selectOption(slug)
    await page.getByRole('button',{name:'Lên lịch nhận lời chúc'}).click()
    await expect(page.getByText('Đã lên lịch',{exact:true})).toBeVisible()
    expect((await (await request.get(tree)).json()).campaignAccepting).toBe(true)
    const payload=gift()
    const accepted=await send(payload)
    expect(accepted.status()).toBe(201)
    await panel.reload()
    await card.getByRole('button',{name:'Tạm dừng',exact:true}).click()
    await expect(card.getByText(/^Tạm dừng · Mở quà/)).toBeVisible()
    expect((await send()).status()).toBe(409)
    expect(await (await send(payload)).json()).toEqual(await accepted.json())
    expect((await page.request.post(path,{headers,data:{
      action:'schedule',startsAt:new Date(Date.now()+3_600_000).toISOString()
    }})).status()).toBe(200)
    expect((await (await request.get(tree)).json()).campaignAccepting).toBe(false)
    expect((await send()).status()).toBe(409)
  }finally{await admin.close()}
})

test('admin user suspension revokes sessions and blocks account recovery until restored',async ({page,browser,request})=>{
  const headers={Origin:origin}
  const username='managed_'+crypto.randomUUID().slice(0,8)
  const password='testing-tree-secret-123'
  const registered=await page.request.post('/api/account/register',{headers,data:{username,password,displayName:'Tài khoản kiểm thử'}})
  expect(registered.ok()).toBeTruthy()
  const {slug,recoveryCode}=await registered.json()
  expect((await page.request.get('/api/account/me')).ok()).toBeTruthy()
  expect((await page.request.get('/api/admin/users')).status()).toBe(403)
  expect((await request.get('/api/admin/overview')).status()).toBe(403)
  expect((await request.get('/api/account/privacy')).status()).toBe(401)
  await page.goto('/')
  await page.getByRole('button',{name:'Cây của tôi',exact:true}).click()
  await page.getByRole('button',{name:'Yêu cầu về dữ liệu'}).click()
  await page.getByLabel('Loại yêu cầu').selectOption('correction')
  const details='Xin chỉnh tên hiển thị cho '+username
  await page.getByLabel('Nội dung yêu cầu').fill(details)
  await page.getByRole('button',{name:'Gửi yêu cầu dữ liệu'}).click()
  await expect(page.getByText(details,{exact:true})).toBeVisible()
  expect((await page.request.post('/api/account/privacy',{headers,data:{kind:'correction',details}})).status()).toBe(409)

  const administrator=await browser.newContext()
  try{
    expect((await administrator.request.post(origin+'/api/account/login',{headers,data:{
      username:'review_admin',password:'fixture-review-password'
    }})).ok()).toBeTruthy()
    const admin=await administrator.newPage()
    await admin.goto(origin+'/admin')
    await expect(admin.getByText(/Đã kết nối cơ sở dữ liệu/)).toBeVisible()
    await admin.getByRole('link',{name:'Yêu cầu dữ liệu'}).click()
    const privacy=admin.locator('article').filter({hasText:details})
    const responseText='Đã xác nhận và phản hồi yêu cầu.'
    await privacy.getByLabel('Phản hồi sau khi xử lý').fill(responseText)
    await privacy.getByRole('button',{name:'Đánh dấu đã xử lý'}).click()
    await expect(privacy.getByText(/Đã xử lý/)).toBeVisible()
    expect((await (await page.request.get('/api/account/privacy')).json()).requests).toMatchObject([{details,response:responseText}])
    await admin.getByRole('link',{name:'Người dùng'}).click()
    await admin.getByRole('searchbox',{name:'Tên đăng nhập hoặc tên hiển thị'}).fill(username)
    await admin.getByRole('button',{name:'Tìm tài khoản'}).click()
    const user=admin.locator('article').filter({hasText:'@'+username})
    await expect(user).toBeVisible()
    const response=await administrator.request.get(origin+'/api/admin/users?q='+username)
    const {users}=await response.json()
    expect(Object.keys(users[0]).sort()).toEqual(['displayName','id','isAdmin','suspendedAt','username'])
    const status='/api/admin/users/'+users[0].id+'/status'
    expect((await page.request.post(status,{headers,data:{suspended:true}})).status()).toBe(403)
    await user.getByRole('button',{name:'Khóa tài khoản'}).click()
    await user.getByRole('button',{name:'Xác nhận khóa'}).click()
    await expect(user.getByText(/Đã khóa/)).toBeVisible()

    expect((await page.request.get('/api/account/me')).status()).toBe(401)
    expect((await page.request.get('/api/trees/'+slug+'/inbox')).status()).toBe(404)
    expect((await request.post('/api/account/login',{headers,data:{username,password}})).status()).toBe(403)
    expect((await request.post('/api/account/recover',{headers,data:{username,password,recoveryCode}})).status()).toBe(403)

    await user.getByRole('button',{name:'Mở khóa tài khoản'}).click()
    await user.getByRole('button',{name:'Xác nhận mở khóa'}).click()
    await expect(user.getByText(/Đang hoạt động/)).toBeVisible()
    expect((await page.request.get('/api/account/me')).status()).toBe(401)
    expect((await page.request.post('/api/account/login',{headers,data:{username,password}})).ok()).toBeTruthy()
    expect((await page.request.get('/api/account/me')).ok()).toBeTruthy()
  }finally{await administrator.close()}
})

test('only the recipient can report an opened wish and admin review hides the gift',async ({page,browser,request})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.route('**/media/fir.glb',route=>route.abort())
  const headers={Origin:origin}
  const owner=await page.request.post('/api/account/register',{headers,data:{
    username:'report_'+crypto.randomUUID().slice(0,8),displayName:'Người nhận',password:'testing-tree-secret-123'
  }})
  expect(owner.ok()).toBeTruthy()
  const {slug}=await owner.json()
  const tree='/api/trees/'+slug
  const message='Lời chúc cần xem xét '+crypto.randomUUID()
  const send=await request.post(tree+'/gifts',{headers,data:{...gift(),wish:message}})
  expect(send.status()).toBe(201)
  const {id,slot}=await send.json()
  const report=tree+'/gifts/'+id+'/report'
  const body={headers,data:{reason:'spam'}}
  expect((await page.request.post(report,body)).status()).toBe(404)
  expect((await page.request.post(tree+'/settings',{headers,data:{
    title:'Cây thử kiểm duyệt',theme:'christmas',opensAt:new Date(Date.now()-1000).toISOString()
  }})).ok()).toBeTruthy()
  await page.goto('/cay/'+slug)
  await page.getByRole('button',{name:'Quà của tôi'}).click()
  await page.getByRole('button',{name:/Quà 1/}).click()
  await expect(page.getByText(message,{exact:true})).toBeVisible()
  expect((await request.post(report,body)).status()).toBe(404)
  expect((await page.request.get('/api/admin/moderation')).status()).toBe(403)
  await page.getByText('Báo cáo lời chúc',{exact:true}).click()
  await page.getByRole('button',{name:'Gửi báo cáo'}).click()
  await expect(page.getByText(/Đã ghi nhận báo cáo/)).toBeVisible()
  expect((await page.request.post(report,body)).status()).toBe(409)
  const {reports}=await (await page.request.get('/api/account/wish-reports')).json()
  expect(reports).toHaveLength(1)
  expect(reports[0]).toMatchObject({reason:'spam',outcome:null})
  expect(JSON.stringify(reports)).not.toContain(message)
  expect((await page.request.post('/api/admin/moderation/'+reports[0].id+'/review',{
    headers,data:{outcome:'hidden'}
  })).status()).toBe(403)

  const administrator=await browser.newContext()
  try{
    expect((await administrator.request.post(origin+'/api/account/login',{headers,data:{
      username:'review_admin',password:'fixture-review-password'
    }})).ok()).toBeTruthy()
    const admin=await administrator.newPage()
    await admin.goto(origin+'/admin/moderation')
    const card=admin.locator('article').filter({hasText:message})
    await card.getByRole('button',{name:'Ẩn lời chúc',exact:true}).click()
    await expect(card.getByText(/Đã ẩn lời chúc/)).toBeVisible()
    const after=await (await page.request.get('/api/account/wish-reports')).json()
    expect(after.reports[0]).toMatchObject({outcome:'hidden',reviewedAt:expect.any(String)})
    expect((await (await request.get(tree+'/scene')).json()).gifts).not.toContainEqual(expect.objectContaining({s:slot}))
    expect((await page.request.post(tree+'/gifts/'+id+'/reveal',{headers,data:{}})).status()).toBe(404)
    expect((await administrator.request.post(origin+'/api/admin/moderation/'+reports[0].id+'/review',{
      headers,data:{outcome:'dismissed'}
    })).status()).toBe(409)
  }finally{await administrator.close()}
})
