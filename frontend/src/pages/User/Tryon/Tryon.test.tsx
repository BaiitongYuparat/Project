import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, fireEvent, within } from '@testing-library/react'
import MockAdapter from 'axios-mock-adapter'

import TryOnPage from './index'
import api from '../../../services/api'
import { addLook, saveSession, type SavedLook, type TryOnSession } from '../../../store/tryonSlice'
import { advance, firstThen, makeProduct, renderPage, testUser } from '../../../test/utils'

let mock: MockAdapter

const top = makeProduct('top', { name: 'เสื้อขาว' })
const top2 = makeProduct('top2', { name: 'เสื้อดำ' })
const bottom = makeProduct('bottom', { name: 'กางเกงยีนส์', category: 'bottom' })
const dress = makeProduct('dress', { name: 'เดรสแดง', category: 'dress' })
const hat = makeProduct('hat', { name: 'หมวก', category: 'accessories' })
const both = makeProduct('both', {
  name: 'เสื้อสองมุม',
  images: ['FRONT', 'BACK'].map((view, i) => ({ id: `both-${i}`, sort_order: i, image_url: `https://img.test/b${i}.png`, view: view as 'FRONT' | 'BACK' })),
})

const model = {
  id: 'm1', name: 'พิม', gender: 'FEMALE', bust: 32, waist: 25, hips: 35, height: 165,
  image_front: 'https://img.test/m-front.png', image_back: 'https://img.test/m-back.png', image_left: null, image_right: null, supported_sizes: [],
}
const success = { id: 't1', status: 'SUCCESS', error_code: null, view: 'front', image_url: 'https://img.test/result.png', created_at: '' }

const quota = (remaining: number) => ({ unlimited: false, limit: 3, used: 3 - remaining, remaining, resets_at: '' })
const tab = (label: string) => fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${label}`) })[0])
const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}.*฿`) }))
const selected = () => screen.queryAllByRole('button', { name: /^เอา .* ออก$/ }).map((b) => b.getAttribute('aria-label')!.slice(4, -4))
const generateButton = () => screen.getByRole('button', { name: /สร้างภาพสวมใส่|สร้างภาพใหม่|กำลังสร้างภาพ/ })
const lastBody = () => JSON.parse(mock.history.post.at(-1)!.data)

const open = async (options: Parameters<typeof renderPage>[1] = {}) => {
  const view = renderPage(<TryOnPage />, { user: testUser, path: '/tryon', ...options })
  await advance(50) // โหลดสินค้า
  await advance(50) // กู้คืน session
  return view
}
const chooseModel = async () => {
  fireEvent.click(screen.getByRole('button', { name: /เลือกโมเดล/ }))
  await advance(50)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
  mock.onGet('/products').reply(200, { products: [top, top2, bottom, dress, hat, both] })
  mock.onGet('/models').reply(200, [model])
  mock.onGet('/tryon/quota').reply(200, quota(3))
  mock.onGet('/favorites/ids').reply(200, { ids: [] })
})

afterEach(() => {
  mock.restore()
  vi.useRealTimers()
})

describe('เลือกเสื้อผ้า', () => {
  it('เลือกเสื้อ + กางเกง + เครื่องประดับพร้อมกันได้ แต่เสื้อ 2 ตัวไม่ได้', async () => {
    await open()
    pick('เสื้อขาว')
    tab('กระโปรง')
    pick('กางเกงยีนส์')
    tab('เครื่องประดับ')
    pick('หมวก')
    expect(selected()).toEqual(['เสื้อขาว', 'กางเกงยีนส์', 'หมวก'])
    tab('เสื้อ')
    pick('เสื้อดำ')
    expect(selected()).toEqual(['กางเกงยีนส์', 'หมวก', 'เสื้อดำ'])
  })

  it('เลือกเดรส → เอาเสื้อและกางเกงออก แต่เก็บเครื่องประดับ', async () => {
    await open({ state: { productIds: ['top', 'bottom', 'hat'] } })
    expect(selected()).toHaveLength(3)
    tab('เดรส')
    pick('เดรสแดง')
    expect(selected()).toEqual(['หมวก', 'เดรสแดง'])
  })

  it('กดชิ้นเดิมซ้ำ หรือกด × → เอาออก', async () => {
    await open({ state: { productIds: ['top', 'hat'] } })
    pick('เสื้อขาว')
    fireEvent.click(screen.getByRole('button', { name: 'เอา หมวก ออก' }))
    expect(selected()).toEqual([])
  })

  it('เปลี่ยนมุม → เอาชิ้นที่ไม่มีรูปมุมนั้นออกพร้อมแจ้งชื่อ', async () => {
    await open({ state: { productIds: ['both', 'hat'] } })
    await chooseModel()
    fireEvent.click(screen.getByRole('button', { name: 'หลัง' }))
    expect(selected()).toEqual(['เสื้อสองมุม'])
    expect(screen.getByText(/เอาออก 1 ชิ้นที่ไม่มีรูปมุมนี้: หมวก/)).toBeInTheDocument()
  })

  it('โหลดสินค้าไม่สำเร็จ → แจ้งข้อความ', async () => {
    mock.onGet('/products').reply(500)
    await open()
    expect(screen.getByText('โหลดสินค้าไม่สำเร็จ')).toBeInTheDocument()
  })
})

describe('เลือกผู้ลอง', () => {
  it('ยังไม่ login กด "รูปภาพของฉัน" → เด้ง login', async () => {
    const { store } = await open({ user: null })
    fireEvent.click(screen.getByRole('button', { name: /ใช้รูปภาพของฉัน/ }))
    expect(store.getState().ui.isLoginOpen).toBe(true)
    expect(screen.getByText('ใครจะเป็นคนลอง?')).toBeInTheDocument()
  })

  it('รูปของฉัน → ส่ง source = body', async () => {
    mock.onGet('/body/latest').reply(200, { id: 'body-1', height: 160, weight: 50 })
    mock.onGet('/images/body/body-1').reply(200, { data: [{ angle: 'FRONT', s3: 'https://img.test/me.png' }] })
    mock.onGet('/body-type').reply(404)
    mock.onPost('/tryon').reply(202, { id: 't1', status: 'SUCCESS' })
    mock.onGet('/tryon/t1').reply(200, success)
    await open({ state: { productId: 'top' } })
    fireEvent.click(screen.getByRole('button', { name: /ใช้รูปภาพของฉัน/ }))
    await advance(50)
    fireEvent.click(generateButton())
    await advance(50)
    expect(lastBody().source).toEqual({ type: 'body' })
  })

  it('ยังไม่เคยอัปโหลดรูปตัวเอง → บอกให้อัปโหลด และสร้างภาพไม่ได้', async () => {
    mock.onGet('/body/latest').reply(404)
    await open({ state: { productId: 'top' } })
    fireEvent.click(screen.getByRole('button', { name: /ใช้รูปภาพของฉัน/ }))
    await advance(50)
    expect(screen.getByText(/ยังไม่มีรูปของคุณ/)).toBeInTheDocument()
    expect(generateButton()).toBeDisabled()
  })
})

describe('สร้างภาพ', () => {
  const ready = async (options: Parameters<typeof renderPage>[1] = {}) => {
    const view = await open({ state: { productIds: ['top', 'bottom'] }, ...options })
    await chooseModel()
    return view
  }

  it('กดได้เมื่อเลือกครบทั้งผู้ลองและเสื้อผ้า', async () => {
    await open()
    expect(generateButton()).toBeDisabled()
    await chooseModel()
    expect(generateButton()).toBeDisabled()
    pick('เสื้อขาว')
    expect(generateButton()).toBeEnabled()
  })

  it('ยังไม่ login → เด้ง login ไม่ยิง API', async () => {
    const { store } = await ready({ user: null })
    fireEvent.click(generateButton())
    expect(store.getState().ui.isLoginOpen).toBe(true)
    expect(mock.history.post).toHaveLength(0)
  })

  it('ส่งทุกชิ้นในครั้งเดียว → poll จนเสร็จ → แสดงภาพ และครั้งต่อไปขอภาพใหม่', async () => {
    mock.onPost('/tryon').reply(202, { id: 't1', status: 'PENDING' })
    mock.onGet('/tryon/t1').reply(firstThen([200, { ...success, status: 'PENDING', image_url: null }], [200, success]))
    const { store } = await ready()
    fireEvent.click(generateButton())
    await advance(50)

    expect(lastBody()).toEqual({
      view: 'front', source: { type: 'model', model_id: 'm1' },
      items: [{ product_id: 'top' }, { product_id: 'bottom' }], regenerate: false,
    })
    expect(store.getState().tryon.session?.pendingJob?.id).toBe('t1')
    // ระหว่างสร้าง เปลี่ยนเสื้อผ้าไม่ได้
    expect(screen.getByRole('button', { name: 'เอา เสื้อขาว ออก' })).toBeDisabled()

    await advance(4100)
    expect(screen.getByRole('img', { name: 'พิม · หน้า' })).toHaveAttribute('src', success.image_url)
    expect(store.getState().tryon.session).toMatchObject({ pendingJob: null, result: { id: 't1' } })

    fireEvent.click(generateButton())
    await advance(50)
    expect(lastBody().regenerate).toBe(true)
  })

  it.each([
    ['BFL_MODERATED', /ระบบตรวจสอบรูปไม่ผ่าน/],
    ['BFL_TIMEOUT', /ใช้เวลานานเกินไป/],
    [null, /สร้างภาพไม่สำเร็จ/],
  ])('งานล้มเหลว (%s) → แจ้งสาเหตุและกดใหม่ได้', async (error_code, message) => {
    mock.onPost('/tryon').reply(202, { id: 't1', status: 'PENDING' })
    mock.onGet('/tryon/t1').reply(200, { ...success, status: 'FAILED', image_url: null, error_code })
    await ready()
    fireEvent.click(generateButton())
    await advance(2100)
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(generateButton()).toBeEnabled()
  })

  it('โควตาหมด (429) → แสดงข้อความจาก backend และโควตาล่าสุด', async () => {
    mock.onPost('/tryon').reply(429, { message: 'ใช้ครบโควตาแล้ว' })
    await ready()
    expect(screen.getByRole('status')).toHaveTextContent('เหลือ 3/3')
    mock.onGet('/tryon/quota').reply(200, quota(0))
    fireEvent.click(generateButton())
    await advance(50)
    expect(screen.getByText('ใช้ครบโควตาแล้ว')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('ใช้ครบโควตาวันนี้แล้ว (3/3 รูป)')
  })

  it('เปลี่ยนเสื้อผ้าหลังได้ภาพ → บอกให้สร้างใหม่ และบันทึกลุคไม่ได้', async () => {
    mock.onPost('/tryon').reply(202, { id: 't1', status: 'SUCCESS' })
    mock.onGet('/tryon/t1').reply(200, success)
    await ready()
    fireEvent.click(generateButton())
    await advance(50)
    expect(screen.getByRole('button', { name: 'บันทึกเป็นลุค/ชุด' })).toBeInTheDocument()
    pick('เสื้อดำ')
    expect(screen.getByText(/ตัวเลือกเปลี่ยนแล้ว/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'บันทึกเป็นลุค/ชุด' })).not.toBeInTheDocument()
  })

  it('บันทึกลุค → เก็บชื่อ ผู้ลอง และทุกชิ้น', async () => {
    mock.onPost('/tryon').reply(202, { id: 't1', status: 'SUCCESS' })
    mock.onGet('/tryon/t1').reply(200, success)
    const { store } = await ready()
    fireEvent.click(generateButton())
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: 'บันทึกเป็นลุค/ชุด' }))
    fireEvent.change(screen.getByPlaceholderText('ตั้งชื่อลุค'), { target: { value: ' ไปทำงาน ' } })
    mock.onPut('/tryon/t1/look').reply(200)
    fireEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
    await advance(50)
    expect(JSON.parse(mock.history.put.at(-1)!.data)).toEqual({ name: 'ไปทำงาน' })
    expect(store.getState().tryon.looksByUser[testUser.id]).toEqual([
      expect.objectContaining({
        name: 'ไปทำงาน', subjectKey: 'model:m1', resultId: 't1',
        items: [{ product_id: 'top', color_id: null }, { product_id: 'bottom', color_id: null }],
      }),
    ])
    expect(screen.getByRole('button', { name: 'บันทึกลุคนี้แล้ว' })).toBeDisabled()
  })
})

describe('กลับมาหน้านี้อีกครั้ง', () => {
  const session: TryOnSession = {
    userId: testUser.id, mode: 'model', subjectKey: 'model:m1', angle: 'front', selectedIds: ['top', 'deleted'],
    colorSelection: {}, result: null, pendingJob: { id: 't1', signature: 'model:m1|front|top:', label: 'พิม · หน้า' },
  }

  it('งานค้างอยู่ → poll ต่อจนได้ภาพ และตัดสินค้าที่ไม่มีแล้วออก', async () => {
    mock.onGet('/tryon/t1').reply(200, success)
    await open({ setup: (store) => store.dispatch(saveSession(session)) })
    expect(generateButton()).toBeDisabled()
    expect(selected()).toEqual(['เสื้อขาว'])
    await advance(2100)
    expect(screen.getByRole('img', { name: 'พิม · หน้า' })).toHaveAttribute('src', success.image_url)
    expect(mock.history.post).toHaveLength(0)
  })

  it('session ของบัญชีอื่น → ไม่กู้คืน', async () => {
    await open({ setup: (store) => store.dispatch(saveSession({ ...session, userId: 'someone-else' })) })
    expect(selected()).toEqual([])
    expect(screen.getByText('ใครจะเป็นคนลอง?')).toBeInTheDocument()
    expect(mock.history.get.some((r) => r.url === '/tryon/t1')).toBe(false)
  })

  it('เปิดจากลุคที่บันทึกไว้ → โหลดชุดและภาพเดิม, ลบลุคได้', async () => {
    const look: SavedLook = {
      id: 'l1', name: 'ลุคโปรด', created_at: '2026-01-01T00:00:00Z', mode: 'model', subjectKey: 'model:m1', subjectName: 'พิม', angle: 'front',
      items: [{ product_id: 'dress', color_id: null }], resultId: 't1',
    }
    mock.onGet('/tryon/t1').reply(200, success)
    await open({ state: { lookId: 'l1' }, setup: (store) => store.dispatch(addLook({ userId: testUser.id, look })) })
    await advance(50)
    expect(selected()).toEqual(['เดรสแดง'])
    expect(within(screen.getByRole('main')).getByRole('img', { name: 'พิม · หน้า' })).toHaveAttribute('src', success.image_url)
  })
})
