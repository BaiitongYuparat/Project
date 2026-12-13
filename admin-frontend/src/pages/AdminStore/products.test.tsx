import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import ProductWizard from './ProductWizard'
import ProductManagement from './ProductManagement'
import api from '../../services/api'
import { formOf, renderPage, shopAdmin } from '../../test/utils'

const summary = (id: string, over = {}) => ({
  id, brand_id: 'b1', name: `สินค้า ${id}`, category: 'top', gender: 'UNISEX', fabric: null, seasons: [], occasions: [], price: 100, description: null,
  sku: `SKU-${id}`, is_active: true, created_at: '2026-01-01', updated_at: '2026-01-01', colors: [],
  images: [{ id: `i-${id}`, color_id: null, s3_key: '', image_url: 'https://img.test/a', sort_order: 0, quality_status: 'PASSED', view: 'FRONT' }], ...over,
})
const failed = summary('B', { category: 'dress', images: [{ ...summary('B').images[0], quality_status: 'FAILED', quality_reason: 'ภาพเบลอ' }] })

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  mock = new MockAdapter(api)
  mock.onGet('/brands/size-chart-templates').reply(200, { templates: [] })
  mock.onGet('/brands/product-options').reply(200, { options: { seasons: [], occasions: [] } })
  mock.onGet('/brands/shop-a/size-charts').reply(200, { charts: [] })
  mock.onGet('/brands/shop-a/products').reply(200, { products: [summary('A'), failed] })
})
afterEach(() => mock.restore())

const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const location = () => screen.getByTestId('location').textContent

describe('ProductWizard', () => {
  it('กรอกครบทุกขั้นแล้วบันทึก → ส่งข้อมูลและกลับหน้ารายการ', async () => {
    mock.onPost('/brands/shop-a/products').reply(201, {})
    const { container } = renderPage(<ProductWizard />, { admin: shopAdmin, path: '/shopadmin/:slug/products/new', route: '/shopadmin/shop-a/products/new' })
    await userEvent.type(await screen.findByLabelText('ชื่อสินค้า'), 'ต่างหู')
    await userEvent.selectOptions(screen.getByLabelText(/หมวดหมู่/), 'accessories')
    await click('ถัดไป')
    await click('ถัดไป')
    await click('ถัดไป')
    expect(screen.getByText(/ต้องมีสีสินค้าอย่างน้อย 1 สี/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มสี' }))
    await userEvent.type(screen.getByPlaceholderText('เช่น Black, Beige'), 'ทอง')
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'a.png', { type: 'image/png' }))
    await click('ถัดไป')
    expect(screen.getByText('ต่างหู')).toBeInTheDocument()
    await click('บันทึกสินค้า')
    await waitFor(() => expect(location()).toBe('/shopadmin/shop-a/products'))
    expect(formOf(mock.history.post[0]).text('name')).toBe('ต่างหู')
  })

  it('ปุ่มเริ่มใหม่ต้องกด 2 ครั้ง', async () => {
    renderPage(<ProductWizard />, { admin: shopAdmin, path: '/shopadmin/:slug/products/new', route: '/shopadmin/shop-a/products/new' })
    const name = await screen.findByLabelText('ชื่อสินค้า')
    await userEvent.type(name, 'x')
    await click(/เริ่มกรอกใหม่/)
    expect(name).toHaveValue('x')
    await click(/เริ่มกรอกใหม่/)
    expect(name).toHaveValue('')
  })

  it('แก้สินค้าที่ไม่มีอยู่ → กลับหน้ารายการ', async () => {
    mock.onGet('/brands/shop-a/products/gone').reply(404)
    renderPage(<ProductWizard />, { admin: shopAdmin, path: '/shopadmin/:slug/products/:id/edit', route: '/shopadmin/shop-a/products/gone/edit' })
    await waitFor(() => expect(location()).toBe('/shopadmin/shop-a/products'))
  })
})

describe('ProductManagement', () => {
  const open = async () => {
    renderPage(<ProductManagement />, { admin: shopAdmin, path: '/shopadmin/:slug/products', route: '/shopadmin/shop-a/products' })
    return within(await screen.findByRole('table'))
  }

  it('ค้นหา SKU / กรองหมวด / กรองสถานะรูป', async () => {
    const table = await open()
    const names = () => table.queryAllByText(/^สินค้า [AB]$/).map((n) => n.textContent)
    await userEvent.type(screen.getByPlaceholderText('ค้นหาชื่อสินค้า / SKU'), 'sku-a')
    expect(names()).toEqual(['สินค้า A'])
    await userEvent.clear(screen.getByPlaceholderText('ค้นหาชื่อสินค้า / SKU'))
    await userEvent.selectOptions(screen.getByLabelText('กรองตามหมวดหมู่'), 'dress')
    expect(names()).toEqual(['สินค้า B'])
    await userEvent.selectOptions(screen.getByLabelText('กรองตามหมวดหมู่'), '')
    await click('ไม่ผ่าน')
    expect(names()).toEqual(['สินค้า B'])
  })

  const removeA = async (table: Awaited<ReturnType<typeof open>>) => {
    mock.onDelete('/brands/shop-a/products/A').reply(200)
    await userEvent.click(within(table.getByText('สินค้า A').closest('tr')!).getByRole('button', { name: 'ลบ' }))
    expect(mock.history.delete).toHaveLength(0)
    mock.onGet('/brands/shop-a/products').reply(200, { products: [failed] })
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ลบสินค้า' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(mock.history.delete).toHaveLength(1)
  }

  it('ลบ 1 รายการ: ยืนยันก่อนถึงยิงลบ', async () => {
    await removeA(await open())
  })

  it('ลบแล้ว → สินค้าต้องหายจากตาราง', async () => {
    const table = await open()
    await removeA(table)
    await waitFor(() => expect(table.queryByText('สินค้า A')).not.toBeInTheDocument())
  })

  it('ลบหลายรายการ: ส่ง id ที่เลือก และบอกเมื่อลบไม่ครบ', async () => {
    const table = await open()
    mock.onPost('/brands/shop-a/products/bulk-delete').reply(200, { deletedCount: 1, deletedIds: ['A'] })
    await userEvent.click(table.getByLabelText('เลือกสินค้าทั้งหมด'))
    await click('ลบที่เลือก')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ลบสินค้าที่เลือก' }))
    expect(await screen.findByText('ลบสินค้าไม่สำเร็จ 1 รายการ')).toBeInTheDocument()
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ productIds: ['A', 'B'] })
  })

  it('โหลดไม่ได้ → แจ้ง', async () => {
    mock.onGet('/brands/shop-a/products').reply(500)
    renderPage(<ProductManagement />, { admin: shopAdmin, path: '/shopadmin/:slug/products', route: '/shopadmin/shop-a/products' })
    expect(await screen.findByText('ไม่สามารถโหลดรายการสินค้าได้')).toBeInTheDocument()
  })
})
