import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import AIStylistPage from './index'
import api from '../../../services/api'
import type { StylistLook } from '../../../types/stylist'
import { currentLocation, firstThen, makeProduct, renderPage, testUser } from '../../../test/utils'

let mock: MockAdapter
const body = { id: 'b', height: 165, weight: 50, chest: 34, waist: 26, hips: 36 }
const bodyType = { body_type: 'hourglass', description: 'สมส่วน' }
const look = (n: number): StylistLook => ({
  name: `ลุคที่ ${n}`, reason: 'เข้ากับรูปร่าง', source: 'ai',
  items: [
    { id: `t${n}`, name: `เสื้อ ${n}`, category: 'top', price: 100, image_url: null, brand_name: 'ร้าน A', brand_slug: 'a' },
    { id: `b${n}`, name: `กางเกง ${n}`, category: 'bottom', price: 250, image_url: null, brand_name: 'ร้าน A', brand_slug: 'a' },
  ],
})
const looksReply = (count: number, notice: string | null = null) => [
  200, { data: { occasion: '', body_type: 'hourglass', looks: Array.from({ length: count }, (_, i) => look(i + 1)), notice } },
] as const
const posted = () => mock.history.post.filter((r) => r.url === '/stylist/looks').map((r) => JSON.parse(r.data))
const open = () => renderPage(<AIStylistPage />, { user: testUser, path: '/ai' })

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Element.prototype.scrollIntoView = vi.fn()
  mock = new MockAdapter(api)
  mock.onGet('/shops').reply(200, [{ id: 'b1', brand_name: 'ร้าน A', slug: 'a' }])
  mock.onGet('/favorites/ids').reply(200, { ids: [] })
  mock.onGet('/body/latest').reply(200, body)
  mock.onGet('/body-type').reply(200, { data: bodyType })
  mock.onPost('/stylist/looks').reply(...looksReply(1))
})
afterEach(() => mock.restore())

describe('วิเคราะห์รูปร่าง', () => {
  it('ยังไม่ login → กดวิเคราะห์แล้วเด้ง login', async () => {
    const { store } = renderPage(<AIStylistPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'วิเคราะห์' }))
    expect(store.getState().ui.isLoginOpen).toBe(true)
  })

  it('ยังไม่มีผล → วิเคราะห์แล้วแสดงผลและโหลดลุค', async () => {
    mock.onGet('/body-type').reply(404)
    mock.onPost('/body-type/analyze').reply(200, { data: bodyType })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'วิเคราะห์' }))
    expect(await screen.findByRole('heading', { name: /Hourglass/ })).toBeInTheDocument()
    expect(await screen.findByText('ลุคที่ 1')).toBeInTheDocument()
  })

  it('วิเคราะห์ไม่สำเร็จ → แสดงข้อความจาก backend', async () => {
    mock.onGet('/body-type').reply(404)
    mock.onPost('/body-type/analyze').reply(422, { message: 'กรอกสัดส่วนก่อน' })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'วิเคราะห์' }))
    expect(await screen.findByText('กรอกสัดส่วนก่อน')).toBeInTheDocument()
  })

  it('โหลดข้อมูลไม่สำเร็จ → ลองใหม่ได้', async () => {
    mock.onGet('/body/latest').reply(firstThen([500], [200, body]))
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'ลองใหม่' }))
    expect(await screen.findByRole('heading', { name: /Hourglass/ })).toBeInTheDocument()
  })
})

describe('ลุคจาก AI', () => {
  it('เปลี่ยนโอกาส → ขอลุคใหม่, สุ่มใหม่ → ข้าม cache', async () => {
    open()
    await screen.findByText('ลุคที่ 1')
    await userEvent.click(screen.getByRole('button', { name: 'เดท' }))
    await waitFor(() => expect(posted().at(-1)).toMatchObject({ occasion: 'เดท', refresh: false, brand_id: null }))
    await userEvent.click(await screen.findByRole('button', { name: 'สุ่มลุคใหม่' }))
    await waitFor(() => expect(posted().at(-1)).toMatchObject({ occasion: 'เดท', refresh: true }))
  })

  it('เกิน 6 ลุค → แบ่งหน้า', async () => {
    mock.onPost('/stylist/looks').reply(...looksReply(8, 'สินค้ามีน้อย'))
    open()
    expect(await screen.findByText('ลุคที่ 1')).toBeInTheDocument()
    expect(screen.getByText('สินค้ามีน้อย')).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(6)
    await userEvent.click(screen.getByRole('button', { name: /^(หน้า )?2$/ }))
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  it('โหลดลุคไม่สำเร็จ → แสดงข้อความและลองใหม่ได้', async () => {
    mock.onPost('/stylist/looks').reply(firstThen([429, { message: 'เรียกถี่เกินไป' }], [...looksReply(1)]))
    open()
    expect(await screen.findByText('เรียกถี่เกินไป')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
    expect(await screen.findByText('ลุคที่ 1')).toBeInTheDocument()
  })

  it('ลองใส่จากการ์ด → ไปหน้า Try-On พร้อมทุกชิ้น', async () => {
    open()
    await screen.findByText('ลุคที่ 1')
    await userEvent.click(screen.getByRole('button', { name: 'ลองใส่' }))
    expect(currentLocation()).toEqual({ pathname: '/tryon', state: { productIds: ['t1', 'b1'] } })
  })

  it('เปิดรายละเอียดลุค → เห็นเหตุผล ราคารวม และไปหน้าสินค้าได้', async () => {
    open()
    await userEvent.click(await screen.findByText('ลุคที่ 1'))
    const dialog = screen.getByRole('dialog', { name: 'ลุคที่ 1' })
    expect(dialog).toHaveTextContent('เข้ากับรูปร่าง')
    expect(dialog).toHaveTextContent('฿350')
    await userEvent.click(within(dialog).getByText('กางเกง 1'))
    expect(currentLocation().pathname).toBe('/product/b1')
  })
})

describe('เลือกทีละชิ้น', () => {
  it('โหลดสินค้าจริงโดยไม่เรียก AI ซ้ำ', async () => {
    mock.onGet('/stylist/products').reply(200, {
      products: [{ ...makeProduct('p1', { name: 'เชิ้ตทำงาน' }), occasions: ['Work'], occasion_keys: ['ทำงาน'] }],
    })
    open()
    await screen.findByText('ลุคที่ 1')
    const before = posted().length
    await userEvent.click(screen.getByRole('tab', { name: 'เลือกทีละชิ้น' }))
    expect(await screen.findByText('เชิ้ตทำงาน')).toBeInTheDocument()
    expect(posted()).toHaveLength(before)
  })

  it('โหลดสินค้าไม่สำเร็จ → แสดงข้อความ', async () => {
    mock.onGet('/stylist/products').reply(500, { message: 'ระบบขัดข้อง' })
    open()
    await userEvent.click(await screen.findByRole('tab', { name: 'เลือกทีละชิ้น' }))
    expect(await screen.findByText('ระบบขัดข้อง')).toBeInTheDocument()
  })
})
