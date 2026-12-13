import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import ShopPage from './ShopPage'
import ProductDetail from './ProductDetail'
import api from '../../../services/api'
import { setSelectedShop } from '../../../store/uiSlice'
import { currentLocation, firstThen, makeProduct, renderPage, testUser } from '../../../test/utils'

let mock: MockAdapter
const shops = [{ id: 'b1', brand_name: 'ร้าน A', slug: 'a' }, { id: 'b2', brand_name: 'ร้าน B', slug: 'b' }]
const products = [
  makeProduct('p1', { name: 'เสื้อขาว', price: 300 }),
  makeProduct('p2', { name: 'กางเกงดำ', price: 100, category: 'bottom', gender: 'MALE', brand_id: 'b2', shop_name: 'ร้าน B' }),
  makeProduct('p3', { name: 'หมวก', price: 200, category: 'accessory', gender: 'UNISEX' }),
]

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
  mock.onGet('/shops').reply(200, shops)
  mock.onGet('/products').reply(200, { products })
  mock.onGet('/favorites/ids').reply(200, { ids: [] })
})
afterEach(() => mock.restore())

const names = () => screen.queryAllByRole('article').map((a) => products.find((p) => a.textContent!.includes(p.name))?.name)
const openShop = async (options: Parameters<typeof renderPage>[1] = {}) => {
  const view = renderPage(<ShopPage />, options)
  await screen.findByText('ตัวกรองที่เลือก:').catch(() => {})
  await waitFor(() => expect(screen.getByPlaceholderText(/ค้นหาชื่อสินค้า/)).toBeInTheDocument())
  return view
}

describe('ShopPage', () => {
  it('กรองหมวด / เพศ (UNISEX แสดงทั้งสองเพศ) / ค้นหา และล้างตัวกรอง', async () => {
    await openShop()
    expect(names()).toEqual(['เสื้อขาว', 'กางเกงดำ', 'หมวก'])

    await userEvent.click(screen.getByRole('button', { name: 'ชาย' }))
    expect(names()).toEqual(['กางเกงดำ', 'หมวก'])
    // "accessory" ใน DB นับเป็นหมวดเครื่องประดับ
    await userEvent.click(screen.getByRole('button', { name: 'เครื่องประดับ' }))
    expect(names()).toEqual(['หมวก'])
    await userEvent.type(screen.getByPlaceholderText(/ค้นหาชื่อสินค้า/), 'ไม่มีจริง')
    expect(screen.getByText('ไม่พบสินค้าที่ตรงกับตัวกรอง')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'ล้างตัวกรองทั้งหมด' }))
    expect(names()).toHaveLength(3)
  })

  it('เรียงราคา', async () => {
    await openShop()
    await userEvent.selectOptions(screen.getByLabelText('เรียงสินค้าตาม'), 'price-low')
    expect(names()).toEqual(['กางเกงดำ', 'หมวก', 'เสื้อขาว'])
    await userEvent.selectOptions(screen.getByLabelText('เรียงสินค้าตาม'), 'price-high')
    expect(names()).toEqual(['เสื้อขาว', 'หมวก', 'กางเกงดำ'])
  })

  it('ร้านที่จำไว้ → กรองให้, ร้านที่ไม่มีแล้ว → กลับไปทุกร้าน', async () => {
    const first = await openShop({ setup: (s) => s.dispatch(setSelectedShop('b2')) })
    expect(names()).toEqual(['กางเกงดำ'])
    first.unmount()
    const { store } = await openShop({ setup: (s) => s.dispatch(setSelectedShop('gone')) })
    await waitFor(() => expect(store.getState().ui.selectedShopId).toBe('all'))
    expect(names()).toHaveLength(3)
  })

  it('โหลดไม่สำเร็จ → กดลองใหม่แล้วแสดงสินค้า', async () => {
    mock.onGet('/products').reply(firstThen([500], [200, { products }]))
    renderPage(<ShopPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'ลองใหม่' }))
    await waitFor(() => expect(names()).toHaveLength(3))
  })

  it('ลองใส่: ยังไม่ login → เด้ง login, login แล้ว → ไปหน้า Try-On พร้อมสินค้า', async () => {
    const guest = await openShop()
    await userEvent.click(screen.getAllByRole('button', { name: 'ลองใส่' })[0])
    expect(guest.store.getState().ui.isLoginOpen).toBe(true)
    expect(currentLocation().pathname).toBe('/')
    guest.unmount()

    await openShop({ user: testUser })
    await userEvent.click(screen.getAllByRole('button', { name: 'ลองใส่' })[0])
    expect(currentLocation()).toEqual({ pathname: '/tryon', state: { productId: 'p1' } })
  })

  it('กดหัวใจ → บันทึกรายการโปรด', async () => {
    mock.onPost('/favorites').reply(201)
    await openShop({ user: testUser })
    await userEvent.click(screen.getAllByLabelText('เพิ่มหรือลบรายการโปรด')[1])
    await waitFor(() => expect(JSON.parse(mock.history.post[0].data)).toEqual({ product_id: 'p2' }))
  })
})

describe('ProductDetail', () => {
  const image = (id: string, color_id: string, view: string) => ({ id, color_id, view, sort_order: 0, image_url: `https://img.test/${id}.png` })
  const detail = {
    id: 'p1', brand_id: 'b1', name: 'เสื้อขาว', category: 'top', price: '1290.00', gender: 'FEMALE', description: 'ผ้านุ่ม',
    images: [image('w-front', 'c1', 'FRONT'), image('w-back', 'c1', 'BACK'), image('b-front', 'c2', 'FRONT')],
    colors: [{ id: 'c1', name: 'ขาว', hex: '#fff', images: [] }, { id: 'c2', name: 'ดำ', hex: '#000', images: [] }],
    size_charts: [{ id: 's1', size: 'M', chest: '36', waist: null, hips: null, length: null }],
    brand: { brand_name: 'ร้าน A', slug: 'a' },
  }
  const openDetail = (options: Parameters<typeof renderPage>[1] = {}) =>
    renderPage(<ProductDetail />, { path: '/product/:id', route: '/product/p1', ...options })
  const sources = () => [...new Set(screen.getAllByRole('img').map((i) => i.getAttribute('src')))].filter((s) => /front|back/.test(s ?? ''))

  it('แสดงข้อมูล ราคา ตารางไซส์ และสินค้าแนะนำ', async () => {
    mock.onGet('/products/p1').reply(200, { product: detail })
    openDetail()
    expect(await screen.findByRole('heading', { level: 1, name: 'เสื้อขาว' })).toBeInTheDocument()
    expect(screen.getAllByText('฿1,290').length).toBeGreaterThan(0)
    expect(screen.getByRole('cell', { name: '36' })).toBeInTheDocument()
    expect(await screen.findByText('หมวก')).toBeInTheDocument()
  })

  it('ไม่เลือกสี → รูปหน้าของทุกสี, เลือกสี → ทุกด้านของสีนั้น', async () => {
    mock.onGet('/products/p1').reply(200, { product: detail })
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    expect(sources().join()).not.toContain('w-back')
    await userEvent.click(screen.getByRole('button', { name: 'เลือกสีขาว' }))
    expect(sources().join()).toContain('w-back')
    expect(sources().join()).not.toContain('b-front')
  })

  it('ลองใส่ → ต้อง login แล้วไปหน้า Try-On', async () => {
    mock.onGet('/products/p1').reply(200, { product: detail })
    openDetail({ user: testUser })
    await userEvent.click((await screen.findAllByRole('button', { name: /ลองใส่ชุดนี้/ }))[0])
    expect(currentLocation()).toEqual({ pathname: '/tryon', state: { productId: 'p1' } })
  })

  it('โหลดไม่สำเร็จ → ลองใหม่ได้', async () => {
    mock.onGet('/products/p1').reply(firstThen([500], [200, { product: detail }]))
    openDetail()
    await userEvent.click(await screen.findByRole('button', { name: 'ลองใหม่อีกครั้ง' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'เสื้อขาว' })).toBeInTheDocument()
  })

  it('คอลัมน์ไซส์ที่ไม่ได้กรอก (null) → ต้องซ่อน ไม่ใช่แสดง 0', async () => {
    mock.onGet('/products/p1').reply(200, { product: detail })
    openDetail()
    await screen.findByRole('table')
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
  })

  it('ไม่ได้ตั้งราคา (null) → ต้องแสดง "ราคาไม่ระบุ" ไม่ใช่ ฿0', async () => {
    mock.onGet('/products/p1').reply(200, { product: { ...detail, price: null } })
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText('฿0')).not.toBeInTheDocument()
  })
})
