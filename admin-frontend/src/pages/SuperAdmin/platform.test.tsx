import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import ModelManagement from './modelmanagement/ModelManagement'
import System from './System'
import Dashboard from './Dashboard'
import ShopDashboard from '../AdminStore/Dashboard'
import api from '../../services/api'
import { formOf, renderPage, shopAdmin } from '../../test/utils'

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  URL.createObjectURL = vi.fn(() => 'blob:new')
  URL.revokeObjectURL = vi.fn()
  mock = new MockAdapter(api)
})
afterEach(() => mock.restore())

const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const png = () => new File(['x'], 'a.png', { type: 'image/png' })

describe('ModelManagement', () => {
  const model = (id: string, over = {}) => ({
    id, name: `โมเดล ${id}`, gender: 'FEMALE', bust: 80, waist: null, hips: null, height: 170, image_front: 'https://img.test/f', image_back: 'https://img.test/b',
    image_left: null, image_right: null, supported_sizes: ['S'], is_active: true, is_selectable: true, created_at: '2026-01-01', ...over,
  })
  const open = async () => {
    mock.onGet('/admin/models').reply(200, [model('1'), model('2', { gender: 'MALE', is_selectable: false })])
    const view = renderPage(<ModelManagement />)
    await screen.findByText('โมเดล 1')
    return view
  }
  const upload = (slot: string) => userEvent.upload(document.getElementById(`model-image-${slot}`) as HTMLInputElement, png())

  it('กรองเพศ/สถานะ', async () => {
    await open()
    await userEvent.selectOptions(screen.getByLabelText('กรองตามเพศ'), 'MALE')
    expect(screen.queryByText('โมเดล 1')).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('กรองตามสถานะ'), 'ACTIVE')
    expect(screen.getByText('ไม่พบโมเดลที่ตรงกับเงื่อนไข')).toBeInTheDocument()
  })

  it('เพิ่ม: ตรวจข้อมูลก่อน แล้วส่งรูป/ไซส์ครบ', async () => {
    await open()
    await click('+ เพิ่มโมเดล')
    const modal = within(screen.getByRole('dialog'))
    await userEvent.click(modal.getByRole('button', { name: 'บันทึก' }))
    for (const text of ['กรุณากรอกชื่อโมเดล', 'กรุณากรอกส่วนสูง', 'กรุณาเลือกรูปด้านหน้า']) expect(modal.getByText(text)).toBeInTheDocument()

    const [name, height] = modal.getAllByRole('textbox')
    await userEvent.type(name, 'ใหม่')
    await userEvent.type(height, 'abc')
    await upload('image_front')
    await userEvent.click(modal.getByRole('button', { name: 'บันทึก' }))
    expect(modal.getByText('ส่วนสูงต้องเป็นตัวเลข')).toBeInTheDocument()

    await userEvent.clear(height)
    await userEvent.type(height, '165')
    await userEvent.click(modal.getByRole('button', { name: 'L' }))
    await userEvent.click(modal.getByRole('button', { name: 'S' }))
    mock.onPost('/admin/models').reply(201, model('3'))
    await userEvent.click(modal.getByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByText('โมเดล 3')).toBeInTheDocument()
    const form = formOf(mock.history.post[0])
    expect(form.json('supported_sizes')).toEqual(['S', 'L'])
    expect(form.text('image_front')).toBeInstanceOf(File)
    expect(form.text('remove_images')).toBeNull()
  })

  const openEdit = async () => {
    await open()
    await userEvent.click(screen.getAllByRole('button', { name: 'แก้ไข' })[0])
    return within(screen.getByRole('dialog'))
  }

  it('แก้ไข: ล้างรูปด้านหลัง → แจ้ง server / ล้างรูปหน้าโดยไม่ใส่ใหม่ → บันทึกไม่ได้', async () => {
    const modal = await openEdit()
    mock.onPut('/admin/models/1').reply(400, { error: 'บันทึกไม่ได้' })
    await userEvent.click(modal.getByRole('button', { name: 'ล้างรูปด้านหลัง' }))
    await userEvent.click(modal.getByRole('button', { name: 'บันทึก' }))
    expect(await modal.findByText('บันทึกไม่ได้')).toBeInTheDocument()
    expect(formOf(mock.history.put[0]).json('remove_images')).toEqual(['image_back'])
    await userEvent.click(modal.getByRole('button', { name: 'ล้างรูปด้านหน้า' }))
    await userEvent.click(modal.getByRole('button', { name: 'บันทึก' }))
    expect(modal.getByText('กรุณาเลือกรูปด้านหน้า')).toBeInTheDocument()
    expect(mock.history.put).toHaveLength(1)
  })

  it('แก้ไข: ล้างรูปด้านหลัง → รูปต้องหายจากฟอร์ม', async () => {
    const modal = await openEdit()
    await userEvent.click(modal.getByRole('button', { name: 'ล้างรูปด้านหลัง' }))
    expect(modal.queryByAltText('รูปด้านหลัง')).not.toBeInTheDocument()
  })

  it('สวิตช์ซ่อนจากลูกค้า และลบแบบยืนยันก่อน', async () => {
    await open()
    mock.onPut('/admin/models/1/status').reply(200, model('1', { is_selectable: false }))
    await userEvent.click(screen.getAllByRole('switch')[0])
    await waitFor(() => expect(screen.getAllByText('ซ่อนจากลูกค้า')).toHaveLength(2))
    expect(JSON.parse(mock.history.put[0].data)).toEqual({ is_selectable: false })

    mock.onDelete('/admin/models/1').reply(204)
    await userEvent.click(screen.getAllByRole('button', { name: 'ลบ' })[0])
    expect(mock.history.delete).toHaveLength(0)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ยืนยัน' }))
    await waitFor(() => expect(screen.queryByText('โมเดล 1')).not.toBeInTheDocument())
  })
})

describe('System — Rate Limit', () => {
  const config = { limit_enabled: true, daily_limit: 3, max_pending: 2 }
  const url = '/admin/ai-config/tryon'
  const set = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

  it('ค่านอกช่วงบันทึกไม่ได้ / ยกเลิกคืนค่าเดิม / บันทึกส่งเป็นตัวเลข', async () => {
    mock.onGet(url).reply(200, config)
    renderPage(<System />)
    await screen.findByLabelText(/โควตาต่อบัญชีต่อวัน/)
    for (const [label, bad] of [[/โควตาต่อบัญชี/, '1001'], [/งานที่ประมวลผล/, '0']] as const) {
      set(label, bad)
      expect(screen.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
      await click('ยกเลิกการแก้ไข')
    }
    expect(screen.getByLabelText(/โควตาต่อบัญชี/)).toHaveValue(3)

    set(/โควตาต่อบัญชี/, '10')
    mock.onPut(url).replyOnce(500).onPut(url).reply(200, { ...config, daily_limit: 10 })
    await click('บันทึก')
    expect(await screen.findByText('บันทึกไม่สำเร็จ กรุณาลองใหม่')).toBeInTheDocument()
    await click('บันทึก')
    expect(await screen.findByText('บันทึก Rate Limit แล้ว')).toBeInTheDocument()
    expect(JSON.parse(mock.history.put[0].data)).toEqual({ ...config, daily_limit: 10 })
  })

  it('โหลดไม่ได้ → ลองใหม่ได้', async () => {
    mock.onGet(url).reply(500)
    renderPage(<System />)
    await screen.findByText('ไม่สามารถโหลดค่า Rate Limit ได้')
    mock.onGet(url).reply(200, config)
    await click('ลองใหม่')
    expect(await screen.findByLabelText(/โควตาต่อบัญชี/)).toHaveValue(3)
  })
})

describe('Dashboard', () => {
  const brands = ['A', 'B'].map((id) => ({ id, brand_name: `ร้าน ${id}`, owner_name: 'x', email: null, status: id === 'A' ? 'APPROVED' : 'PENDING', products: 1, tryons: 1, cost: 0.1 }))
  const stats = {
    range: { from: '2026-12-12', to: '2026-12-12', unit: 'day' },
    totals: { brands: 2, users: 5, requests: 1234, failed: 1, cost: 1, avgDurationMs: 1000, cacheHits: 1 },
    byProvider: [{ provider: 'fal', count: 1, cost: 1 }], pending: { brands: 1, appeals: 0, ownerTransfers: 0, aiReports: 0 },
    series: [{ date: '2026-12-12', requests: 2, success: 1, cost: 1 }], topBrands: [{ id: 'A', brand_name: 'ร้าน A', count: 3 }], brands,
  }

  it('super admin: เปลี่ยนช่วงเวลาแล้วโหลดใหม่ ช่วงกำหนดเองส่งวันที่', async () => {
    mock.onGet('/admin/dashboard').reply(200, stats)
    renderPage(<Dashboard />)
    expect((await screen.findAllByText('1,234')).length).toBeGreaterThan(0)
    const tabs = within(screen.getByRole('group', { name: 'เลือกช่วงเวลา' })).getAllByRole('button')
    await userEvent.click(tabs.at(-1)!)
    fireEvent.change(screen.getByLabelText('วันที่เริ่มต้น'), { target: { value: '2026-12-01' } })
    await waitFor(() => expect(mock.history.get.at(-1)!.params).toMatchObject({ range: 'custom', from: '2026-12-01' }))
  })

  it('super admin: โหลดไม่ได้ → แจ้ง', async () => {
    mock.onGet('/admin/dashboard').reply(500)
    renderPage(<Dashboard />)
    expect(await screen.findByText('ไม่สามารถโหลดสถิติการใช้งานได้')).toBeInTheDocument()
  })

  it('ร้าน: แสดงสถิติร้านตัวเอง เปลี่ยนจำนวนวัน / ไม่มีข้อมูล / โหลดไม่ได้', async () => {
    const shop = {
      range: { days: 30, from: '', to: '' }, totals: { tryons: { value: 50, change: -12.5 }, users: { value: 7, change: null }, activeProducts: 4 },
      series: [{ date: '2026-12-11', count: 1 }, { date: '2026-12-12', count: 3 }],
      topProducts: [{ id: 'p1', name: 'เดรสแดง', category: 'dress', image_url: null, count: 9 }], categories: [{ category: 'dress', count: 9 }],
    }
    const url = '/brands/shop-a/dashboard'
    mock.onGet(url).reply(200, shop)
    renderPage(<ShopDashboard />, { admin: shopAdmin, path: '/shopadmin/:slug', route: '/shopadmin/shop-a' })
    expect(await screen.findByText('เดรสแดง')).toBeInTheDocument()
    expect(screen.getByText('12.5%')).toBeInTheDocument()
    expect(screen.getByText('12/12')).toBeInTheDocument()
    mock.onGet(url).reply(200, { ...shop, series: [], topProducts: [], categories: [] })
    await userEvent.selectOptions(screen.getByRole('combobox'), '7')
    expect(await screen.findByText('ยังไม่มีการลองสินค้าในช่วงเวลานี้')).toBeInTheDocument()
    expect(mock.history.get.map((r) => r.params.days)).toEqual([30, 7])
    mock.onGet(url).reply(500)
    await userEvent.selectOptions(screen.getByRole('combobox'), '90')
    expect(await screen.findByText('ไม่สามารถโหลดข้อมูล Dashboard ได้')).toBeInTheDocument()
  })
})
